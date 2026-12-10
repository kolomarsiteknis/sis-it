import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SisitDatabase, UserAccount } from '../src/shared/types';
import { createSeedDatabase } from './seedData';
import { getDefaultNewModulePermissions } from '../src/shared/sisitLogic';

interface AuthCredentialRecord {
  userId: string;
  salt: string;
  hash: string;
}

interface PersistedBundle {
  db: SisitDatabase;
  credentials: Record<string, AuthCredentialRecord>;
}

// On Vercel the project filesystem is read-only; /tmp is the only writable
// (ephemeral) location, so the store seeds fresh there on cold start.
const DATA_DIR = process.env.SISIT_DATA_DIR
  ? path.resolve(process.env.SISIT_DATA_DIR)
  : process.env.VERCEL
    ? '/tmp/sisit-data'
    : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'sisit-store.json');

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export class SisitStore {
  private bundle: PersistedBundle;
  private sessions = new Map<string, { userId: string; createdAt: number }>();

  constructor() {
    this.bundle = this.loadOrInitialize();
  }

  private migrateExistingBundle(bundle: PersistedBundle): boolean {
    let changed = false;
    const db = bundle.db;
    const seed = createSeedDatabase();

    // 1. Backfill permissions for the 5 new modules once if none are present across non-Yayasan users
    const newKeys = new Set([
      'kalender_akademik',
      'kalender_mapel',
      'manajemen_pengguna',
      'guru_pegawai',
      'laporan_dokumen',
    ]);
    const hasMigratedPermissions = db.users.some(
      (u) => u.role !== 'YAYASAN' && u.permissions.some((p) => newKeys.has(p))
    );
    if (!hasMigratedPermissions) {
      for (const u of db.users) {
        const additions = getDefaultNewModulePermissions(u.role);
        for (const k of additions) {
          if (!u.permissions.includes(k)) {
            u.permissions.push(k);
          }
        }
      }
      changed = true;
    }

    // 2. Backfill staffType on existing teachers and ensure seeded PEGAWAI records exist if missing
    for (const t of db.teachers) {
      if (!t.staffType) {
        t.staffType = 'GURU';
        changed = true;
      }
    }
    if (!db.teachers.some((t) => t.staffType === 'PEGAWAI')) {
      for (const seedStaff of seed.teachers.filter((t) => t.staffType === 'PEGAWAI')) {
        if (!db.teachers.some((t) => t.id === seedStaff.id)) {
          db.teachers.push(seedStaff);
          changed = true;
        }
      }
    }

    // 3. Backfill registrationChannel on PPDB applicants and ensure sample OFFLINE applicant exists if none
    for (const app of db.ppdbApplicants) {
      if (!app.registrationChannel) {
        app.registrationChannel = app.registrationNumber.includes('-OFF-') ? 'OFFLINE' : 'ONLINE';
        changed = true;
      }
    }
    if (!db.ppdbApplicants.some((a) => a.registrationChannel === 'OFFLINE')) {
      for (const seedOff of seed.ppdbApplicants.filter((a) => a.registrationChannel === 'OFFLINE')) {
        if (!db.ppdbApplicants.some((a) => a.id === seedOff.id)) {
          db.ppdbApplicants.push(seedOff);
          changed = true;
        }
      }
    }

    // 4. Backfill expenses and historical cashflow payments for multi-month finance visualizations
    if (!Array.isArray(db.expenses) || db.expenses.length === 0) {
      db.expenses = seed.expenses;
      changed = true;
    }
    if (!db.payments.some((p) => p.id.startsWith('pay-hist-'))) {
      for (const seedPay of seed.payments.filter((p) => p.id.startsWith('pay-hist-') || p.id === 'pay-3')) {
        if (!db.payments.some((p) => p.id === seedPay.id)) {
          db.payments.push(seedPay);
          changed = true;
        }
      }
    }

    // 5. Migrate school name from SIT Al-Hikmah Nusantara to SISIT International School
    if (db.identity && db.identity.schoolName === 'SIT Al-Hikmah Nusantara') {
      db.identity.schoolName = 'SISIT International School';
      changed = true;
    }
    for (const ann of db.announcements || []) {
      if (ann.content.includes('SIT Al-Hikmah Nusantara')) {
        ann.content = ann.content.replaceAll('SIT Al-Hikmah Nusantara', 'SISIT International School');
        changed = true;
      }
    }
    for (const log of db.auditLogs || []) {
      if (log.detail.includes('SIT Al-Hikmah Nusantara')) {
        log.detail = log.detail.replaceAll('SIT Al-Hikmah Nusantara', 'SISIT International School');
        changed = true;
      }
    }
    for (const stu of db.students || []) {
      for (const hist of stu.classHistory || []) {
        if (hist.className === '6A - SD Al-Hikmah') {
          hist.className = '6A - SD SISIT International School';
          changed = true;
        }
      }
    }

    // 6. Backfill notification module permission, exam scheduledDate, emailLogs, and notificationPreferences
    for (const u of db.users || []) {
      if (!u.permissions.includes('notifikasi')) {
        u.permissions.push('notifikasi');
        changed = true;
      }
    }
    if (!Array.isArray(db.emailLogs) || db.emailLogs.length === 0) {
      db.emailLogs = seed.emailLogs || [];
      changed = true;
    }
    if (!Array.isArray(db.notificationPreferences) || db.notificationPreferences.length === 0) {
      db.notificationPreferences = seed.notificationPreferences || [];
      changed = true;
    }
    for (const seedCourse of seed.lmsCourses || []) {
      const existingCourse = (db.lmsCourses || []).find((c) => c.id === seedCourse.id);
      if (existingCourse) {
        for (const seedExm of seedCourse.exams) {
          const ex = existingCourse.exams.find((e) => e.id === seedExm.id);
          if (ex && !ex.scheduledDate && seedExm.scheduledDate) {
            ex.scheduledDate = seedExm.scheduledDate;
            changed = true;
          }
        }
        for (const seedAsg of seedCourse.assignments) {
          if (!existingCourse.assignments.some((a) => a.id === seedAsg.id)) {
            existingCourse.assignments.push(seedAsg);
            changed = true;
          }
        }
      }
    }
    if (db.notifications && !db.notifications.some((n) => n.id === 'ntf-3')) {
      const ntf3 = seed.notifications.find((n) => n.id === 'ntf-3');
      if (ntf3) {
        db.notifications.push(ntf3);
        changed = true;
      }
    }
    for (const seedEv of seed.calendarEvents || []) {
      if (!(db.calendarEvents || []).some((e) => e.id === seedEv.id)) {
        db.calendarEvents.push(seedEv);
        changed = true;
      }
    }
    for (const ntf of db.notifications || []) {
      if (!ntf.category) {
        ntf.category = ntf.id === 'ntf-1' ? 'SPP_REMINDER' : 'ACADEMIC';
        ntf.channels = ntf.id === 'ntf-1' ? ['IN_APP', 'PUSH', 'EMAIL'] : ['IN_APP', 'PUSH'];
        if (ntf.id === 'ntf-1' && !ntf.dueDate) {
          ntf.dueDate = '2026-12-10';
          ntf.referenceId = 'inv-2';
        }
        changed = true;
      }
    }

    // 7. Backfill modul Keislaman (setoran/target/tahsin/mutaba'ah) + izinnya
    if (!Array.isArray(db.tahfidzSetoran) || !Array.isArray(db.tahfidzTargets) ||
        !Array.isArray(db.tahsinRecords) || !Array.isArray(db.mutabaah)) {
      db.tahfidzSetoran = db.tahfidzSetoran || seed.tahfidzSetoran;
      db.tahfidzTargets = db.tahfidzTargets || seed.tahfidzTargets;
      db.tahsinRecords = db.tahsinRecords || seed.tahsinRecords;
      db.mutabaah = db.mutabaah || seed.mutabaah;
      changed = true;
    }
    for (const u of db.users || []) {
      if (u.permissions.includes('nilai_tahfidz') && !u.permissions.includes('keislaman')) {
        u.permissions.push('keislaman');
        changed = true;
      }
    }

    return changed;
  }

  private loadOrInitialize(): PersistedBundle {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      try {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as PersistedBundle;
        if (parsed && parsed.db && parsed.credentials) {
          if (this.migrateExistingBundle(parsed)) {
            this.saveBundle(parsed);
          }
          return parsed;
        }
      } catch {
        // fallback to fresh seed if corrupted
      }
    }

    const db = createSeedDatabase();
    const credentials: Record<string, AuthCredentialRecord> = {};
    // Default initial password for seeded demonstration accounts
    const defaultPass = process.env.SISIT_INITIAL_PASSWORD || 'amanah123';
    for (const user of db.users) {
      const { salt, hash } = hashPassword(defaultPass);
      credentials[user.id] = { userId: user.id, salt, hash };
    }
    const bundle: PersistedBundle = { db, credentials };
    this.saveBundle(bundle);
    return bundle;
  }

  private saveBundle(bundle: PersistedBundle = this.bundle): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(bundle, null, 2), 'utf-8');
      fs.renameSync(tmpPath, STORE_PATH);
    } catch (err) {
      // Read-only/full filesystem (e.g. serverless): keep running in memory
      // instead of crashing; data simply will not persist across restarts.
      console.warn('SISIT store: gagal menyimpan ke disk, lanjut di memori.', err);
    }
  }

  public getDb(): SisitDatabase {
    return this.bundle.db;
  }

  public persist(): void {
    this.saveBundle(this.bundle);
  }

  public addAuditLog(actor: Pick<UserAccount, 'name' | 'role'>, action: string, entity: string, detail: string): void {
    this.bundle.db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      entity,
      detail,
      timestamp: new Date().toISOString(),
    });
    if (this.bundle.db.auditLogs.length > 250) {
      this.bundle.db.auditLogs = this.bundle.db.auditLogs.slice(0, 250);
    }
  }

  public authenticate(email: string, password: string): { token: string; user: UserAccount } | null {
    const normalized = email.trim().toLowerCase();
    const user = this.bundle.db.users.find((u) => u.email.toLowerCase() === normalized);
    if (!user || !user.active) return null;
    const cred = this.bundle.credentials[user.id];
    if (!cred) return null;
    if (!verifyPassword(password, cred.salt, cred.hash)) return null;

    const token = crypto.randomBytes(32).toString('hex');
    this.sessions.set(token, { userId: user.id, createdAt: Date.now() });
    return { token, user };
  }

  public getUserByToken(token: string | undefined): UserAccount | null {
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session) return null;
    const user = this.bundle.db.users.find((u) => u.id === session.userId);
    if (!user || !user.active) return null;
    return user;
  }

  public revokeToken(token: string): void {
    this.sessions.delete(token);
  }

  public setUserPassword(userId: string, newPassword: string): void {
    const { salt, hash } = hashPassword(newPassword);
    this.bundle.credentials[userId] = { userId, salt, hash };
    this.saveBundle();
  }

  public getPublicPayload() {
    const db = this.bundle.db;
    const visibleAnnouncements = db.announcements.filter((a) => a.publishToWeb);
    const totalAlumniByPathway = {
      KULIAH: db.alumni.filter((a) => a.pathway === 'KULIAH').length,
      BEKERJA: db.alumni.filter((a) => a.pathway === 'BEKERJA').length,
      MONDOK: db.alumni.filter((a) => a.pathway === 'MONDOK').length,
      LANJUT_JENJANG: db.alumni.filter((a) => a.pathway === 'LANJUT_JENJANG').length,
    };
    return {
      identity: db.identity,
      webSections: [...db.webSections].sort((a, b) => a.order - b.order),
      ppdbWaves: db.ppdbWaves.filter((w) => w.active),
      announcements: visibleAnnouncements,
      facilities: db.facilities,
      gallery: db.gallery,
      alumniSummary: {
        total: db.alumni.length,
        byPathway: totalAlumniByPathway,
        featured: db.alumni.slice(0, 4),
      },
      unitStats: {
        TK: db.students.filter((s) => s.unit === 'TK' && s.status === 'AKTIF').length,
        SD: db.students.filter((s) => s.unit === 'SD' && s.status === 'AKTIF').length,
        SMP: db.students.filter((s) => s.unit === 'SMP' && s.status === 'AKTIF').length,
      },
    };
  }
}
