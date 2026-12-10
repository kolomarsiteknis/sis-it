// Static prototype mode for GitHub Pages (no backend, no database).
//
// Enabled when VITE_STATIC_DEMO=true at build time or when served from
// *.github.io. All /api/* calls are answered in the browser from the seed
// database, persisted to localStorage so edits survive reloads on the same
// device. This is a clickable prototype only: data is per-browser, role
// scoping is not enforced server-side, and the demo password is the one
// prefilled on the login form.
import { createSeedDatabase } from '../../server/seedData';
import { formatPpdbRegistrationNumber, verifyStudentQrToken } from '../shared/sisitLogic';
import type { SisitDatabase, UnitCode, UserAccount } from '../shared/types';

export const isStaticDemo: boolean =
  import.meta.env.VITE_STATIC_DEMO === 'true' ||
  (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io'));

const DB_KEY = 'sisit-static-demo-db-v2';

export const PROTOTYPE_BUILD_LABEL = 'Prototipe · 9 Des 2026';

/** Hapus data demo di browser ini dan muat ulang ke data contoh awal (seed). */
export function resetStaticDemo(): void {
  try {
    localStorage.removeItem(DB_KEY);
    localStorage.removeItem(PASS_KEY);
  } catch {
    // abaikan: tetap muat ulang
  }
  cachedDb = null;
  currentUserId = null;
  window.location.reload();
}
const PASS_KEY = 'sisit-static-demo-passwords-v1';
const DEMO_PASSWORD = 'amanah123';

type AnyRecord = Record<string, any>;

let cachedDb: SisitDatabase | null = null;
let currentUserId: string | null = null;

function loadDb(): SisitDatabase {
  if (cachedDb) return cachedDb;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      cachedDb = JSON.parse(raw) as SisitDatabase;
      // DB lama (sebelum modul Keislaman) belum punya koleksi ini:
      // isi dari seed agar modul langsung hidup, tanpa mengganti kunci storage.
      if (!Array.isArray(cachedDb.tahfidzSetoran) || !Array.isArray(cachedDb.tahfidzTargets) ||
          !Array.isArray(cachedDb.tahsinRecords) || !Array.isArray(cachedDb.mutabaah)) {
        const seed = createSeedDatabase();
        cachedDb.tahfidzSetoran = cachedDb.tahfidzSetoran || seed.tahfidzSetoran;
        cachedDb.tahfidzTargets = cachedDb.tahfidzTargets || seed.tahfidzTargets;
        cachedDb.tahsinRecords = cachedDb.tahsinRecords || seed.tahsinRecords;
        cachedDb.mutabaah = cachedDb.mutabaah || seed.mutabaah;
        saveDb();
      }
      // Izin modul baru untuk pengguna lama yang sudah punya akses nilai/tahfidz.
      for (const u of cachedDb.users) {
        if (u.permissions.includes('nilai_tahfidz') && !u.permissions.includes('keislaman')) {
          u.permissions.push('keislaman');
        }
      }
      return cachedDb;
    }
  } catch {
    // corrupted storage -> reseed below
  }
  cachedDb = createSeedDatabase();
  saveDb();
  return cachedDb;
}

function saveDb(): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(cachedDb));
  } catch {
    // Penyimpanan penuh (mis. unggahan berkas besar): tetap jalan di memori,
    // tapi beri tahu UI agar pengguna tidak mengira perubahan tersimpan.
    console.warn('[static-demo] localStorage penuh; perubahan hanya tersimpan di memori.');
    window.dispatchEvent(new Event('sisit-storage-full'));
  }
}

function loadPasswords(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(PASS_KEY) || '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function currentUser(db: SisitDatabase): UserAccount {
  const user = db.users.find((u) => u.id === currentUserId) || db.users[0];
  return user;
}

/** Rewrite root-absolute asset paths so they work under /<repo>/ on Pages. */
function fixAssets<T>(value: T): T {
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/') return value;
  const json = JSON.stringify(value).replaceAll('"/src/', `"${base}src/`);
  return JSON.parse(json) as T;
}

function publicPayload(db: SisitDatabase) {
  const byPathway = (p: string) => db.alumni.filter((a) => a.pathway === p).length;
  return fixAssets({
    identity: db.identity,
    webSections: [...db.webSections].sort((a, b) => a.order - b.order),
    ppdbWaves: db.ppdbWaves.filter((w) => w.active),
    announcements: db.announcements.filter((a) => a.publishToWeb),
    facilities: db.facilities,
    gallery: db.gallery,
    alumniSummary: {
      total: db.alumni.length,
      byPathway: {
        KULIAH: byPathway('KULIAH'),
        BEKERJA: byPathway('BEKERJA'),
        MONDOK: byPathway('MONDOK'),
        LANJUT_JENJANG: byPathway('LANJUT_JENJANG'),
      },
      featured: db.alumni.slice(0, 4),
    },
    unitStats: {
      TK: db.students.filter((s) => s.unit === 'TK' && s.status === 'AKTIF').length,
      SD: db.students.filter((s) => s.unit === 'SD' && s.status === 'AKTIF').length,
      SMP: db.students.filter((s) => s.unit === 'SMP' && s.status === 'AKTIF').length,
    },
  });
}

const COLLECTIONS: Record<string, keyof SisitDatabase> = {
  users: 'users',
  'master/students': 'students',
  'master/classrooms': 'classrooms',
  'master/subjects': 'subjects',
  'master/calendar': 'calendarEvents',
  staff: 'teachers',
  schedules: 'schedules',
  'attendance/record': 'attendance',
  journals: 'journals',
  'leave-requests': 'leaveRequests',
  grades: 'grades',
  'tk-reports': 'tkReports',
  tahfidz: 'tahfidz',
  'keislaman/setoran': 'tahfidzSetoran',
  'keislaman/targets': 'tahfidzTargets',
  'keislaman/tahsin': 'tahsinRecords',
  'keislaman/mutabaah': 'mutabaah',
  'finance/payments': 'payments',
  'finance/expenses': 'expenses',
  'finance/waivers': 'waivers',
  announcements: 'announcements',
  messages: 'messages',
  letters: 'letters',
  guestbook: 'guestbook',
  uks: 'uksVisits',
  syllabus: 'syllabus',
  'kesiswaan/achievement': 'achievements',
  'kesiswaan/behavior': 'behaviors',
  'kesiswaan/ekskul': 'extracurriculars',
};

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function createIn(db: SisitDatabase, key: keyof SisitDatabase, body: AnyRecord): AnyRecord {
  const list = db[key] as unknown as AnyRecord[];
  const created: AnyRecord = { id: genId(key), createdAt: new Date().toISOString(), ...body };
  list.unshift(created);
  saveDb();
  return created;
}

function findIn(db: SisitDatabase, key: keyof SisitDatabase, id: string): AnyRecord | undefined {
  return (db[key] as unknown as AnyRecord[]).find((item) => item.id === id);
}

export async function staticApiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const db = loadDb();
  const method = (options.method || 'GET').toUpperCase();
  const path = url.split('?')[0].replace(/^\/api\//, '');
  const body: AnyRecord = options.body ? JSON.parse(String(options.body)) : {};
  const seg = path.split('/');

  // --- public ---
  if (method === 'GET' && path === 'public') return publicPayload(db) as T;
  if (method === 'GET' && seg[0] === 'ppdb' && seg[1] === 'status') {
    const reg = decodeURIComponent(seg[2] || '').trim().toUpperCase();
    const applicant = db.ppdbApplicants.find((a) => a.registrationNumber.toUpperCase() === reg);
    if (!applicant) throw new Error('Nomor pendaftaran tidak ditemukan.');
    return {
      registrationNumber: applicant.registrationNumber,
      studentName: applicant.studentName,
      unit: applicant.unit,
      docsStatus: applicant.docsStatus,
      docsNote: applicant.docsNote,
      selectionDate: applicant.selectionDate,
      selectionResult: applicant.selectionResult,
      decisionStatus: applicant.decisionStatus,
    } as T;
  }
  if (method === 'POST' && (path === 'public/ppdb' || path === 'ppdb/offline')) {
    const channel = path === 'ppdb/offline' ? 'OFFLINE' : 'ONLINE';
    const created = createIn(db, 'ppdbApplicants', {
      registrationNumber: formatPpdbRegistrationNumber(body.unit as UnitCode, channel, db.ppdbApplicants.length + 1),
      registrationChannel: channel,
      docsStatus: 'LENGKAP',
      docsNote: '',
      selectionDate: '',
      selectionResult: 'MENUNGGU',
      decisionStatus: 'MENUNGGU',
      uploadedDocs: [],
      ...body,
    });
    return created as T;
  }
  if (method === 'POST' && path === 'public/guestbook') {
    return createIn(db, 'guestbook', { checkInTime: new Date().toISOString(), checkOutTime: null, selfCheckIn: true, ...body }) as T;
  }

  // --- auth ---
  if (method === 'POST' && path === 'auth/login') {
    const user = db.users.find((u) => u.email.toLowerCase() === String(body.email || '').toLowerCase());
    const expected = (user && loadPasswords()[user.id]) || DEMO_PASSWORD;
    if (!user || !user.active || body.password !== expected) {
      throw new Error('Email atau kata sandi tidak sesuai, atau akun nonaktif.');
    }
    currentUserId = user.id;
    return { token: `static-demo-${user.id}`, user } as T;
  }
  if (method === 'POST' && path === 'auth/logout') {
    currentUserId = null;
    return { ok: true } as T;
  }
  if (method === 'POST' && path === 'auth/change-password') {
    const passwords = loadPasswords();
    passwords[currentUser(db).id] = String(body.newPassword || '');
    localStorage.setItem(PASS_KEY, JSON.stringify(passwords));
    return { ok: true } as T;
  }
  if (method === 'GET' && path === 'workspace') {
    return fixAssets({ user: currentUser(db), data: db }) as T;
  }
  if (method === 'GET' && path === 'backup') {
    return { exportedAt: new Date().toISOString(), data: db } as T;
  }
  if (method === 'GET' && path === 'reminders/preview') {
    return { spp: [], exams: [], generatedAt: new Date().toISOString() } as T;
  }
  if (method === 'POST' && path === 'reminders/dispatch') {
    return { sentPushCount: 0, sentEmailCount: 0, note: 'Mode prototipe statis: pengingat tidak benar-benar dikirim.' } as T;
  }
  if (method === 'POST' && path === 'finance/generate-monthly') {
    return { created: 0, note: 'Mode prototipe statis.' } as T;
  }
  if (method === 'POST' && path === 'master/import') {
    return { valid: [], errors: [], note: 'Mode prototipe statis: impor tidak diproses.' } as T;
  }
  if (method === 'POST' && path === 'attendance/qr-confirm') {
    const verification = verifyStudentQrToken(String(body.qrToken || ''), db.students);
    if (!verification.valid || !verification.student) {
      throw new Error(verification.reason || 'Kode QR tidak valid.');
    }
    const student = verification.student;
    const classroom = db.classrooms.find((c) => c.id === student.classId);
    if (!body.confirm) {
      return { verified: true, student, classroomName: classroom?.name || '-' } as T;
    }
    const targetDate = String(body.date || new Date().toISOString().slice(0, 10));
    const existing = db.attendance.find(
      (a) => a.studentId === student.id && a.date === targetDate && (a.scheduleId || '') === (body.scheduleId || '')
    );
    if (existing) {
      existing.status = 'HADIR';
      existing.method = 'QR_SCAN';
      existing.recordedBy = currentUser(db).name;
      existing.recordedAt = new Date().toISOString();
    } else {
      db.attendance.unshift({
        id: genId('att-qr'),
        date: targetDate,
        unit: student.unit,
        classId: student.classId,
        studentId: student.id,
        scheduleId: body.scheduleId || undefined,
        status: 'HADIR',
        method: 'QR_SCAN',
        recordedBy: currentUser(db).name,
        recordedAt: new Date().toISOString(),
      });
    }
    saveDb();
    return { verified: true, confirmed: true, student, classroomName: classroom?.name || '-' } as T;
  }
  if (method === 'POST' && path === 'finance/payments') {
    const inv = db.invoices.find((i) => i.id === body.invoiceId);
    if (!inv) throw new Error('Tagihan tidak ditemukan.');
    const payAmt = Number(body.amount);
    if (!payAmt || payAmt <= 0) throw new Error('Nominal pembayaran harus lebih dari 0.');
    inv.paidAmount += payAmt;
    const netDue = Math.max(0, inv.amount - inv.discountAmount);
    inv.status = inv.paidAmount >= netDue ? 'LUNAS' : 'CICIL';
    const receipt = {
      id: genId('pay'),
      receiptNumber: `KW/${inv.unit}/${Date.now().toString().slice(-6)}`,
      invoiceId: inv.id,
      studentId: inv.studentId,
      unit: inv.unit,
      amount: payAmt,
      method: ['TRANSFER', 'QRIS'].includes(body.method) ? body.method : 'TUNAI',
      date: new Date().toISOString().slice(0, 10),
      recordedBy: currentUser(db).name,
      note: body.note || undefined,
    };
    db.payments.unshift(receipt as never);
    saveDb();
    return receipt as T;
  }

  // --- notifications ---
  if (method === 'PATCH' && path === 'notifications/read-all') {
    db.notifications.forEach((n) => { n.read = true; });
    saveDb();
    return { ok: true } as T;
  }
  if (method === 'PATCH' && seg[0] === 'notifications' && seg[2] === 'read') {
    const ntf = findIn(db, 'notifications', seg[1]);
    if (ntf) ntf.read = true;
    saveDb();
    return { ok: true } as T;
  }
  if (method === 'PUT' && path === 'notifications/preferences') {
    const user = currentUser(db);
    db.notificationPreferences = db.notificationPreferences || [];
    const existing = db.notificationPreferences.find((p) => p.userId === user.id) as AnyRecord | undefined;
    if (existing) Object.assign(existing, body, { updatedAt: new Date().toISOString() });
    else db.notificationPreferences.push({ userId: user.id, ...body, updatedAt: new Date().toISOString() } as never);
    saveDb();
    return { ok: true } as T;
  }

  // --- identity & web config ---
  if (method === 'PATCH' && path === 'identity') {
    Object.assign(db.identity, body);
    saveDb();
    return db.identity as T;
  }
  if (method === 'PATCH' && path === 'web-sections') {
    if (Array.isArray(body.sections)) db.webSections = body.sections;
    else Object.assign(db.webSections, body);
    saveDb();
    return { ok: true } as T;
  }

  // --- LMS nested resources ---
  if (seg[0] === 'lms' && seg[1] === 'courses') {
    const course = findIn(db, 'lmsCourses', seg[2]);
    if (!course) throw new Error('Kursus tidak ditemukan.');
    const sub = seg[3];
    if (method === 'POST' && sub === 'forum') {
      const post = { id: genId('frm'), authorName: currentUser(db).name, authorRole: currentUser(db).role, message: String(body.message || ''), createdAt: new Date().toISOString() };
      course.forumPosts.push(post);
      saveDb();
      return post as T;
    }
    if (method === 'POST' && ['materials', 'assignments'].includes(sub)) {
      const item = { id: genId(sub), createdAt: new Date().toISOString(), ...body };
      course[sub].push(item);
      saveDb();
      return item as T;
    }
    // submit / grade / open / schedule: accept and keep prototype moving
    saveDb();
    return { ok: true, ...body } as T;
  }

  // --- generic collections ---
  const twoSeg = seg.slice(0, 2).join('/');
  const collectionKey = COLLECTIONS[twoSeg] || COLLECTIONS[seg[0]];
  const rest = COLLECTIONS[twoSeg] ? seg.slice(2) : seg.slice(1);
  if (collectionKey) {
    if (method === 'POST' && rest.length === 0) {
      return createIn(db, collectionKey, body) as T;
    }
    const item = rest[0] ? findIn(db, collectionKey, rest[0]) : undefined;
    if (method === 'DELETE' && item) {
      const list = db[collectionKey] as unknown as AnyRecord[];
      list.splice(list.indexOf(item), 1);
      saveDb();
      return { ok: true } as T;
    }
    if (method === 'PATCH' && item) {
      const action = rest[1];
      if (action === 'toggle') item.active = !item.active;
      else if (action === 'verify') { item.verifiedByHomeroom = true; item.published = true; }
      else if (action === 'approve') item.status = body.status || 'DISETUJUI';
      else if (action === 'checkout') item.checkOutTime = new Date().toISOString();
      else if (action === 'disposition') { Object.assign(item, body); item.dispositionStatus = 'TERDISPOSISI'; }
      else Object.assign(item, body);
      saveDb();
      return item as T;
    }
  }

  // --- remaining one-off actions ---
  if (method === 'PATCH' && seg[0] === 'ppdb' && seg[1] === 'applicants') {
    const applicant = findIn(db, 'ppdbApplicants', seg[2]);
    if (applicant) Object.assign(applicant, body);
    saveDb();
    return (applicant || { ok: true }) as T;
  }
  if (method === 'PATCH' && seg[0] === 'alumni') {
    const alumnus = findIn(db, 'alumni', seg[1]);
    if (alumnus) Object.assign(alumnus, body);
    saveDb();
    return (alumnus || { ok: true }) as T;
  }
  if (method === 'POST' && seg[0] === 'cards' && seg[2] === 'reissue') {
    const student = findIn(db, 'students', seg[1]);
    if (student) {
      student.qrToken = genId('qr');
      student.qrIssuedAt = new Date().toISOString();
    }
    saveDb();
    return (student || { ok: true }) as T;
  }
  if (method === 'PATCH' && path === 'grades/weights') {
    return { ok: true } as T;
  }

  // Unknown endpoint in prototype mode: succeed quietly so the UI flow
  // being reviewed is never blocked by a missing mock.
  console.warn(`[static-demo] endpoint belum dimock: ${method} /api/${path}`);
  return { ok: true } as T;
}
