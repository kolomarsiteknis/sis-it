import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { SisitStore } from './server/store';
import {
  canAccessUksRecord,
  canApproveWaiver,
  canEditGrades,
  computeFinalGrade,
  detectScheduleConflict,
  evaluateSppDueReminders,
  evaluateStudentExamTaskReminders,
  formatPpdbRegistrationNumber,
  gradeObjectiveExam,
  parseCsvLines,
  validateMigrationRows,
  verifyStudentQrToken,
} from './src/shared/sisitLogic';
import type {
  EmailDispatchLog,
  ExpenseCategory,
  ExpenseRecord,
  GradeRecord,
  ModuleKey,
  NotificationChannel,
  NotificationPreference,
  RealtimeMessage,
  SisitDatabase,
  Student,
  SystemNotification,
  Teacher,
  UnitCode,
  UserAccount,
  UserRole,
} from './src/shared/types';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
// Vercel runs this file as a serverless function: no listen(), no WebSocket.
const isVercel = Boolean(process.env.VERCEL);

const store = new SisitStore();

const app = express();
app.use(express.json({ limit: '4mb' }));

const server = http.createServer(app);
const wss = isVercel ? null : new WebSocketServer({ server, path: '/ws' });

function broadcastRealtime(msg: RealtimeMessage): void {
  if (!wss) return;
  const payload = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

wss?.on('connection', (ws) => {
  ws.send(
    JSON.stringify({
      type: 'STATE_UPDATED',
      payload: { entity: 'connection', action: 'CONNECTED' },
      timestamp: new Date().toISOString(),
    } satisfies RealtimeMessage)
  );
});

interface AuthenticatedRequest extends Request {
  user?: UserAccount;
  token?: string;
}

function extractBearer(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const user = store.getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' });
    return;
  }
  req.user = user;
  req.token = token;
  next();
}

function buildScopedDatabase(user: UserAccount): SisitDatabase {
  const db = store.getDb();
  const isYayasan = user.role === 'YAYASAN';
  const isParent = user.role === 'ORANG_TUA';
  const isStudent = user.role === 'SISWA';

  const allowedUnits = new Set<UnitCode>(user.units);

  const visibleStudents = db.students.filter((st) => {
    if (isYayasan) return true;
    if (isParent || isStudent) return (user.linkedStudentIds || []).includes(st.id);
    return allowedUnits.has(st.unit);
  });
  const visibleStudentIds = new Set(visibleStudents.map((s) => s.id));

  const visibleClasses = db.classrooms.filter((c) => isYayasan || allowedUnits.has(c.unit) || visibleStudents.some((s) => s.classId === c.id));

  const visibleUks = db.uksVisits.filter((visit) => {
    const st = db.students.find((s) => s.id === visit.studentId);
    if (!st) return false;
    return canAccessUksRecord(user, st);
  });

  const visibleBehaviors = db.behaviors.filter((b) => {
    if (isYayasan) return true;
    if (isParent) return visibleStudentIds.has(b.studentId);
    if (isStudent) return false;
    if (user.role === 'TU') return false;
    if (user.role === 'WALI_KELAS') {
      const st = db.students.find((s) => s.id === b.studentId);
      return st ? st.classId === user.homeroomClassId : false;
    }
    return allowedUnits.has(b.unit);
  });

  const visibleStudentClassIds = new Set(visibleStudents.map((s) => s.classId));
  const canManageUsers =
    isYayasan ||
    user.permissions.includes('akun') ||
    user.permissions.includes('manajemen_pengguna');

  const visibleUsers = isYayasan
    ? db.users
    : canManageUsers
      ? db.users.filter(
          (u) => u.role !== 'YAYASAN' && u.units.some((unit) => allowedUnits.has(unit))
        )
      : db.users.filter((u) => u.id === user.id || u.role === 'WALI_KELAS' || u.role === 'GURU');

  return {
    identity: db.identity,
    webSections: db.webSections,
    users: visibleUsers,
    academicYears: db.academicYears,
    classrooms: visibleClasses,
    subjects: db.subjects.filter((s) => isYayasan || allowedUnits.has(s.unit)),
    teachers: db.teachers.filter((t) => isYayasan || t.units.some((u) => allowedUnits.has(u))),
    students: visibleStudents,
    calendarEvents: db.calendarEvents.filter((e) => isYayasan || e.unit === 'ALL' || allowedUnits.has(e.unit)),
    ppdbWaves: db.ppdbWaves.filter((w) => isYayasan || allowedUnits.has(w.unit)),
    ppdbApplicants: isParent || isStudent ? [] : db.ppdbApplicants.filter((a) => isYayasan || allowedUnits.has(a.unit)),
    schedules: db.schedules.filter((s) => {
      if (isYayasan) return true;
      if (isParent || isStudent) return visibleStudentClassIds.has(s.classId);
      return allowedUnits.has(s.unit);
    }),
    attendance: db.attendance.filter((a) => isYayasan || visibleStudentIds.has(a.studentId)),
    teacherAttendance: isParent || isStudent ? [] : db.teacherAttendance.filter((t) => isYayasan || allowedUnits.has(t.unit)),
    journals: isParent || isStudent ? [] : db.journals.filter((j) => isYayasan || allowedUnits.has(j.unit)),
    leaveRequests: db.leaveRequests.filter((l) => isYayasan || visibleStudentIds.has(l.studentId)),
    gradeWeights: db.gradeWeights,
    grades: db.grades.filter((g) => isYayasan || visibleStudentIds.has(g.studentId)),
    tkReports: db.tkReports.filter((r) => isYayasan || visibleStudentIds.has(r.studentId)),
    tahfidz: db.tahfidz.filter((t) => isYayasan || visibleStudentIds.has(t.studentId)),
    tahfidzSetoran: (db.tahfidzSetoran || []).filter((t) => isYayasan || visibleStudentIds.has(t.studentId)),
    tahfidzTargets: (db.tahfidzTargets || []).filter((t) => isYayasan || visibleStudentIds.has(t.studentId)),
    tahsinRecords: (db.tahsinRecords || []).filter((t) => isYayasan || visibleStudentIds.has(t.studentId)),
    mutabaah: (db.mutabaah || []).filter((t) => isYayasan || visibleStudentIds.has(t.studentId)),
    extracurriculars: db.extracurriculars.filter((e) => isYayasan || allowedUnits.has(e.unit)),
    achievements: db.achievements.filter((a) => isYayasan || visibleStudentIds.has(a.studentId)),
    behaviors: visibleBehaviors,
    feeRules: db.feeRules.filter((f) => isYayasan || allowedUnits.has(f.unit)),
    invoices: db.invoices.filter((i) => isYayasan || visibleStudentIds.has(i.studentId)),
    payments: db.payments.filter((p) => isYayasan || visibleStudentIds.has(p.studentId)),
    expenses: isParent || isStudent ? [] : (db.expenses || []).filter((e) => isYayasan || allowedUnits.has(e.unit)),
    waivers: isStudent ? [] : db.waivers.filter((w) => isYayasan || visibleStudentIds.has(w.studentId)),
    announcements: db.announcements.filter((a) => isYayasan || a.unit === 'ALL' || allowedUnits.has(a.unit)),
    messages: db.messages.filter((m) => isYayasan || visibleStudentIds.has(m.studentId)),
    notifications: db.notifications.filter((n) => {
      if (isYayasan) return true;
      if (n.targetUserId && n.targetUserId !== user.id) return false;
      if (n.targetStudentId && !visibleStudentIds.has(n.targetStudentId)) return false;
      if (n.targetRole && n.targetRole !== user.role && n.targetUserId !== user.id) return false;
      return n.unit === 'ALL' || allowedUnits.has(n.unit);
    }),
    emailLogs: (db.emailLogs || []).filter((e) => {
      if (isYayasan) return true;
      if (isParent || isStudent) {
        return (
          e.recipientEmail.toLowerCase() === user.email.toLowerCase() ||
          Boolean(e.studentId && visibleStudentIds.has(e.studentId))
        );
      }
      return e.unit === 'ALL' || allowedUnits.has(e.unit);
    }),
    notificationPreferences: (db.notificationPreferences || []).filter((p) => {
      if (isYayasan) return true;
      if (p.userId === user.id) return true;
      if (user.role === 'KEPALA_UNIT' || user.role === 'TU') {
        return visibleUsers.some((u) => u.id === p.userId);
      }
      return false;
    }),
    alumni: isParent || isStudent ? [] : db.alumni.filter((a) => isYayasan || allowedUnits.has(a.unit)),
    letters: isParent || isStudent ? [] : db.letters.filter((l) => isYayasan || allowedUnits.has(l.unit)),
    guestbook: isParent || isStudent ? [] : db.guestbook.filter((g) => isYayasan || allowedUnits.has(g.unit)),
    uksVisits: visibleUks,
    syllabus: db.syllabus.filter((s) => isYayasan || allowedUnits.has(s.unit)),
    lmsCourses: db.lmsCourses.filter((c) => {
      if (isYayasan) return true;
      if (isStudent) return visibleStudents.some((s) => s.classId === c.classId);
      if (isParent) return visibleStudents.some((s) => s.unit === 'TK' && s.classId === c.classId);
      return allowedUnits.has(c.unit);
    }),
    facilities: db.facilities,
    gallery: db.gallery,
    auditLogs: isYayasan || user.role === 'KEPALA_UNIT' ? db.auditLogs : [],
  };
}

// --- PUBLIC ENDPOINTS ---
app.get('/api/public', (_req, res) => {
  res.json(store.getPublicPayload());
});

app.get('/api/ppdb/status/:regNumber', (req, res) => {
  const reg = req.params.regNumber.trim().toUpperCase();
  const applicant = store.getDb().ppdbApplicants.find((a) => a.registrationNumber.toUpperCase() === reg);
  if (!applicant) {
    res.status(404).json({ error: 'Nomor pendaftaran tidak ditemukan.' });
    return;
  }
  res.json({
    registrationNumber: applicant.registrationNumber,
    studentName: applicant.studentName,
    unit: applicant.unit,
    docsStatus: applicant.docsStatus,
    docsNote: applicant.docsNote,
    selectionDate: applicant.selectionDate,
    selectionResult: applicant.selectionResult,
    decisionStatus: applicant.decisionStatus,
  });
});

app.post('/api/public/ppdb', (req, res) => {
  const { unit, waveId, studentName, gender, birthDate, originSchool, parentName, parentPhone, parentEmail, address, uploadedDocs, uploadedDocFiles } = req.body || {};
  if (!unit || !waveId || !studentName || !parentName || !parentPhone || !parentEmail) {
    res.status(400).json({ error: 'Mohon lengkapi seluruh data wajib pendaftar dan orang tua.' });
    return;
  }
  const db = store.getDb();
  const registrationNumber = formatPpdbRegistrationNumber(unit as UnitCode, 'ONLINE', db.ppdbApplicants.length + 1);
  const created = {
    id: `app-${Date.now()}`,
    registrationNumber,
    registrationChannel: 'ONLINE' as const,
    unit,
    waveId,
    studentName: String(studentName).trim(),
    gender: gender === 'P' ? ('P' as const) : ('L' as const),
    birthDate: birthDate || '2020-01-01',
    originSchool: originSchool || '-',
    parentName: String(parentName).trim(),
    parentPhone: String(parentPhone).trim(),
    parentEmail: String(parentEmail).trim(),
    address: address || '-',
    docsStatus: 'KURANG' as const,
    docsNote: 'Menunggu verifikasi berkas oleh TU unit.',
    uploadedDocs: Array.isArray(uploadedDocs) && uploadedDocs.length > 0 ? uploadedDocs : ['Formulir Online'],
    uploadedDocFiles: Array.isArray(uploadedDocFiles) ? uploadedDocFiles : [],
    selectionResult: 'MENUNGGU' as const,
    decisionStatus: 'PROSES' as const,
    createdAt: new Date().toISOString(),
  };
  db.ppdbApplicants.unshift(created);
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    targetRole: 'TU',
    unit,
    title: `Pendaftar PPDB Baru (${unit})`,
    message: `${created.studentName} mendaftar melalui portal publik (${registrationNumber}).`,
    read: false,
    createdAt: new Date().toISOString(),
  });
  store.persist();
  broadcastRealtime({
    type: 'STATE_UPDATED',
    payload: { entity: 'ppdb', action: 'CREATED', registrationNumber },
    timestamp: new Date().toISOString(),
  });
  res.status(201).json(created);
});

app.post('/api/public/guestbook', (req, res) => {
  const { unit, visitorName, organization, purpose, targetPerson } = req.body || {};
  if (!unit || !visitorName || !purpose || !targetPerson) {
    res.status(400).json({ error: 'Nama tamu, unit, keperluan, dan tujuan wajib diisi.' });
    return;
  }
  const db = store.getDb();
  const entry = {
    id: `gst-${Date.now()}`,
    unit,
    visitorName: String(visitorName).trim(),
    organization: String(organization || 'Umum').trim(),
    purpose: String(purpose).trim(),
    targetPerson: String(targetPerson).trim(),
    checkInTime: new Date().toISOString(),
    receiverName: 'Check-In Mandiri Resepsionis',
    selfCheckIn: true,
  };
  db.guestbook.unshift(entry);
  store.persist();
  broadcastRealtime({
    type: 'STATE_UPDATED',
    payload: { entity: 'guestbook', action: 'CHECK_IN' },
    timestamp: new Date().toISOString(),
  });
  res.status(201).json(entry);
});

// --- AUTH ENDPOINTS ---
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    return;
  }
  const result = store.authenticate(String(email), String(password));
  if (!result) {
    res.status(401).json({ error: 'Email atau kata sandi tidak sesuai, atau akun nonaktif.' });
    return;
  }
  res.json(result);
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.token) store.revokeToken(req.token);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
    return;
  }
  store.setUserPassword(req.user!.id, String(newPassword));
  store.addAuditLog(req.user!, 'UBAH_SANDI', 'Akun', `Pengguna ${req.user!.email} memperbarui kata sandi.`);
  store.persist();
  res.json({ ok: true });
});

app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    user: req.user,
    data: buildScopedDatabase(req.user!),
  });
});

// --- MODUL 1 & MANAJEMEN PENGGUNA ---
function canManageTargetUser(actor: UserAccount, targetRole: UserRole, targetUnits: UnitCode[]): boolean {
  if (actor.role === 'YAYASAN') return true;
  if (actor.role !== 'KEPALA_UNIT' && !actor.permissions.includes('manajemen_pengguna')) return false;
  if (targetRole === 'YAYASAN') return false;
  return targetUnits.length > 0 && targetUnits.every((u) => actor.units.includes(u));
}

app.post('/api/users', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, email, role, units, permissions, password, isUksOfficer, homeroomClassId, linkedStudentIds } = req.body || {};
  if (!name || !email || !role || !Array.isArray(units) || units.length === 0) {
    res.status(400).json({ error: 'Data akun belum lengkap.' });
    return;
  }
  if (!canManageTargetUser(req.user!, role as UserRole, units as UnitCode[])) {
    res.status(403).json({ error: 'Anda tidak memiliki wewenang membuat akun untuk peran atau unit tersebut.' });
    return;
  }
  const db = store.getDb();
  if (db.users.some((u) => u.email.toLowerCase() === String(email).toLowerCase())) {
    res.status(409).json({ error: 'Email sudah terdaftar.' });
    return;
  }
  const created: UserAccount = {
    id: `usr-${Date.now()}`,
    name: String(name).trim(),
    email: String(email).trim().toLowerCase(),
    role,
    units,
    active: true,
    isUksOfficer: Boolean(isUksOfficer),
    homeroomClassId: homeroomClassId || undefined,
    linkedStudentIds: Array.isArray(linkedStudentIds) ? linkedStudentIds : undefined,
    permissions: Array.isArray(permissions) ? permissions : ['dashboard'],
    createdAt: new Date().toISOString(),
  };
  db.users.push(created);
  store.setUserPassword(created.id, password && String(password).length >= 6 ? String(password) : 'amanah123');
  store.addAuditLog(req.user!, 'TAMBAH_AKUN', 'Manajemen Pengguna', `Membuat akun ${created.name} (${created.role}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'users' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.patch('/api/users/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const target = store.getDb().users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  const { name, role, units, permissions, isUksOfficer, active, homeroomClassId, linkedStudentIds, password } = req.body || {};
  const nextRole = (role || target.role) as UserRole;
  const nextUnits = (Array.isArray(units) && units.length > 0 ? units : target.units) as UnitCode[];

  if (
    !canManageTargetUser(req.user!, target.role, target.units) ||
    !canManageTargetUser(req.user!, nextRole, nextUnits)
  ) {
    res.status(403).json({ error: 'Akses edit akun dibatasi sesuai peran dan unit Anda.' });
    return;
  }

  if (name && String(name).trim()) target.name = String(name).trim();
  if (role) target.role = nextRole;
  if (Array.isArray(units) && units.length > 0) target.units = nextUnits;
  if (Array.isArray(permissions)) target.permissions = permissions as ModuleKey[];
  if (typeof isUksOfficer === 'boolean') target.isUksOfficer = isUksOfficer;
  if (typeof active === 'boolean' && target.id !== req.user!.id) target.active = active;
  if (homeroomClassId !== undefined) target.homeroomClassId = homeroomClassId || undefined;
  if (Array.isArray(linkedStudentIds)) target.linkedStudentIds = linkedStudentIds;

  if (password && String(password).trim()) {
    if (String(password).length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    store.setUserPassword(target.id, String(password));
  }

  store.addAuditLog(req.user!, 'UBAH_AKUN', 'Manajemen Pengguna', `Memperbarui profil/akses akun ${target.name} (${target.role}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'users' }, timestamp: new Date().toISOString() });
  res.json(target);
});

app.patch('/api/users/:id/toggle', requireAuth, (req: AuthenticatedRequest, res) => {
  const target = store.getDb().users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  if (!canManageTargetUser(req.user!, target.role, target.units) || target.id === req.user!.id) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  target.active = !target.active;
  store.addAuditLog(req.user!, 'UBAH_STATUS_AKUN', 'Akun', `${target.name} diubah menjadi ${target.active ? 'Aktif' : 'Nonaktif'}.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'users' }, timestamp: new Date().toISOString() });
  res.json(target);
});

app.patch('/api/users/:id/permissions', requireAuth, (req: AuthenticatedRequest, res) => {
  const target = store.getDb().users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  if (!canManageTargetUser(req.user!, target.role, target.units)) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const { permissions, isUksOfficer } = req.body || {};
  if (Array.isArray(permissions)) target.permissions = permissions;
  if (typeof isUksOfficer === 'boolean') target.isUksOfficer = isUksOfficer;
  store.addAuditLog(req.user!, 'UBAH_HAK_AKSES', 'Akun', `Hak akses menu untuk ${target.name} diperbarui.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'users' }, timestamp: new Date().toISOString() });
  res.json(target);
});

// --- MODUL 10 & 15: IDENTITAS SEKOLAH & WEB CONFIG ---
app.patch('/api/identity', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'YAYASAN' && !req.user!.permissions.includes('identitas_web')) {
    res.status(403).json({ error: 'Tidak memiliki izin mengubah identitas sekolah.' });
    return;
  }
  const db = store.getDb();
  db.identity = { ...db.identity, ...req.body };
  store.addAuditLog(req.user!, 'PERBARUI_IDENTITAS', 'Identitas Sekolah', `Profil ${db.identity.schoolName} diperbarui.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'identity' }, timestamp: new Date().toISOString() });
  res.json(db.identity);
});

app.patch('/api/web-sections', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'YAYASAN' && !req.user!.permissions.includes('identitas_web')) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const { sections } = req.body || {};
  if (!Array.isArray(sections)) {
    res.status(400).json({ error: 'Format konfigurasi bagian web tidak valid.' });
    return;
  }
  const db = store.getDb();
  db.webSections = sections;
  store.addAuditLog(req.user!, 'ATUR_WEB_SEKOLAH', 'Web Sekolah', 'Susunan dan status bagian web sekolah diperbarui.');
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'webSections' }, timestamp: new Date().toISOString() });
  res.json(db.webSections);
});

// --- MODUL 2: DATA MASTER & MIGRASI ---
app.post('/api/master/students', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('master') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const { nis, nisn, name, gender, unit, classId, parentName, parentPhone, parentEmail, birthDate, address, bloodType, emergencyContact, photoUrl } = req.body || {};
  if (!nis || !name || !unit || !classId) {
    res.status(400).json({ error: 'NIS, Nama, Unit, dan Kelas wajib diisi.' });
    return;
  }
  const db = store.getDb();
  const created: Student = {
    id: `stu-${Date.now()}`,
    nis: String(nis).trim(),
    nisn: String(nisn || '').trim(),
    name: String(name).trim(),
    gender: gender === 'P' ? 'P' : 'L',
    unit,
    classId,
    status: 'AKTIF',
    parentName: parentName || '-',
    parentPhone: parentPhone || '-',
    parentEmail: parentEmail || '-',
    birthDate: birthDate || '2016-01-01',
    address: address || '-',
    bloodType: bloodType || '-',
    emergencyContact: emergencyContact || parentPhone || '-',
    photoUrl: typeof photoUrl === 'string' && photoUrl ? photoUrl : undefined,
    qrToken: `SISIT-QR-${unit}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    qrIssuedAt: new Date().toISOString(),
    classHistory: [],
  };
  db.students.push(created);
  store.addAuditLog(req.user!, 'TAMBAH_SISWA', 'Data Master', `Menambahkan siswa ${created.name} (${created.unit}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'students' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.patch('/api/master/students/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('master') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const db = store.getDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const { status } = req.body || {};
  if (!['AKTIF', 'LULUS', 'PINDAH'].includes(status)) {
    res.status(400).json({ error: 'Status siswa tidak valid.' });
    return;
  }
  student.status = status;
  if (status === 'LULUS') {
    student.graduationYear = '2026';
    const alreadyAlumni = db.alumni.some((a) => a.studentId === student.id);
    if (!alreadyAlumni) {
      db.alumni.unshift({
        id: `alm-${Date.now()}`,
        studentId: student.id,
        name: student.name,
        unit: student.unit,
        graduationYear: '2026',
        phone: student.parentPhone,
        email: student.parentEmail,
        pathway: 'LANJUT_JENJANG',
        institutionName: 'Belum diperbarui',
      });
    }
  }
  store.addAuditLog(req.user!, 'UBAH_STATUS_SISWA', 'Data Siswa', `Status ${student.name} diubah menjadi ${status}.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'students' }, timestamp: new Date().toISOString() });
  res.json(student);
});

app.post('/api/master/import', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('master') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const { csvText, commit } = req.body || {};
  const db = store.getDb();
  const rows = parseCsvLines(String(csvText || ''));
  const validClassesByUnit: Record<UnitCode, string[]> = {
    TK: db.classrooms.filter((c) => c.unit === 'TK').map((c) => c.name),
    SD: db.classrooms.filter((c) => c.unit === 'SD').map((c) => c.name),
    SMP: db.classrooms.filter((c) => c.unit === 'SMP').map((c) => c.name),
  };
  const validation = validateMigrationRows(rows, db.students, validClassesByUnit);
  if (commit && validation.validRows.length > 0 && validation.issues.length === 0) {
    for (const row of validation.validRows) {
      const unit = row.unit as UnitCode;
      const cls = db.classrooms.find((c) => c.unit === unit && c.name === row.className) || db.classrooms.find((c) => c.unit === unit);
      db.students.push({
        id: `stu-imp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        nis: row.nis,
        nisn: row.nisn,
        name: row.name,
        gender: 'L',
        unit,
        classId: cls ? cls.id : '',
        status: 'AKTIF',
        parentName: row.parentName,
        parentPhone: '-',
        parentEmail: row.parentEmail,
        birthDate: '2016-01-01',
        address: '-',
        bloodType: '-',
        emergencyContact: '-',
        qrToken: `SISIT-QR-${unit}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        qrIssuedAt: new Date().toISOString(),
        classHistory: [],
      });
    }
    store.addAuditLog(req.user!, 'MIGRASI_EXCEL', 'Data Master', `Berhasil mengimpor ${validation.validRows.length} siswa dari template migrasi.`);
    store.persist();
    broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'students' }, timestamp: new Date().toISOString() });
  }
  res.json(validation);
});

app.post('/api/master/classrooms', requireAuth, (req: AuthenticatedRequest, res) => {
  const { unit, name, gradeLevel, homeroomTeacherId, capacity } = req.body || {};
  if (!unit || !name) {
    res.status(400).json({ error: 'Unit dan nama rombel wajib diisi.' });
    return;
  }
  const db = store.getDb();
  const activeAy = db.academicYears.find((a) => a.active) || db.academicYears[0];
  const created = {
    id: `cls-${Date.now()}`,
    unit,
    academicYearId: activeAy.id,
    name: String(name).trim(),
    gradeLevel: gradeLevel || unit,
    homeroomTeacherId: homeroomTeacherId || '',
    capacity: Number(capacity || 28),
  };
  db.classrooms.push(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'classrooms' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.post('/api/master/subjects', requireAuth, (req: AuthenticatedRequest, res) => {
  const { unit, code, name, category, weeklyHours } = req.body || {};
  if (!unit || !code || !name) {
    res.status(400).json({ error: 'Data mata pelajaran belum lengkap.' });
    return;
  }
  const db = store.getDb();
  const created = {
    id: `sub-${Date.now()}`,
    unit,
    code: String(code).trim().toUpperCase(),
    name: String(name).trim(),
    category: category || 'Umum',
    weeklyHours: Number(weeklyHours || 2),
  };
  db.subjects.push(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'subjects' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.patch('/api/master/students/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('master') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const db = store.getDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  if (typeof req.body?.photoUrl === 'string') student.photoUrl = req.body.photoUrl;
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'students' }, timestamp: new Date().toISOString() });
  res.json(student);
});

app.patch('/api/master/subjects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const subject = db.subjects.find((s) => s.id === req.params.id);
  if (!subject) {
    res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
    return;
  }
  const kkm = Number(req.body?.kkm);
  if (!Number.isFinite(kkm) || kkm < 0 || kkm > 100) {
    res.status(400).json({ error: 'KKM harus antara 0 dan 100.' });
    return;
  }
  subject.kkm = kkm;
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'subjects' }, timestamp: new Date().toISOString() });
  res.json(subject);
});

// --- GURU & PEGAWAI CRUD ---
function canManageStaff(user: UserAccount): boolean {
  return (
    user.role === 'YAYASAN' ||
    user.role === 'KEPALA_UNIT' ||
    user.role === 'TU' ||
    user.permissions.includes('guru_pegawai') ||
    user.permissions.includes('master')
  );
}

app.post('/api/staff', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canManageStaff(req.user!)) {
    res.status(403).json({ error: 'Akses mengelola data guru & pegawai ditolak.' });
    return;
  }
  const { name, nip, staffType, position, joinYear, units, subjectIds, employmentStatus, phone, email } = req.body || {};
  if (!name || !nip || !Array.isArray(units) || units.length === 0) {
    res.status(400).json({ error: 'Nama, NIP, dan minimal satu unit tugas wajib diisi.' });
    return;
  }
  if (req.user!.role !== 'YAYASAN' && !units.every((u: UnitCode) => req.user!.units.includes(u))) {
    res.status(403).json({ error: 'Tidak dapat menambah pegawai di luar unit wewenang Anda.' });
    return;
  }
  const db = store.getDb();
  const created: Teacher = {
    id: `${staffType === 'PEGAWAI' ? 'stf' : 'tch'}-${Date.now()}`,
    name: String(name).trim(),
    nip: String(nip).trim(),
    staffType: staffType === 'PEGAWAI' ? 'PEGAWAI' : 'GURU',
    position: String(position || (staffType === 'PEGAWAI' ? 'Staf Administrasi' : 'Guru Mata Pelajaran')).trim(),
    joinYear: String(joinYear || '2026').trim(),
    units,
    subjectIds: staffType === 'PEGAWAI' ? [] : Array.isArray(subjectIds) ? subjectIds : [],
    employmentStatus: employmentStatus || 'Tetap Yayasan',
    phone: String(phone || '-').trim(),
    email: String(email || '-').trim(),
  };
  db.teachers.unshift(created);
  store.addAuditLog(req.user!, 'TAMBAH_PEGAWAI', 'Guru & Pegawai', `Menambahkan ${created.staffType} ${created.name} (${created.nip}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'teachers' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.patch('/api/staff/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canManageStaff(req.user!)) {
    res.status(403).json({ error: 'Akses mengelola data guru & pegawai ditolak.' });
    return;
  }
  const db = store.getDb();
  const staff = db.teachers.find((t) => t.id === req.params.id);
  if (!staff) {
    res.status(404).json({ error: 'Data guru/pegawai tidak ditemukan.' });
    return;
  }
  if (req.user!.role !== 'YAYASAN' && !staff.units.some((u) => req.user!.units.includes(u))) {
    res.status(403).json({ error: 'Data berada di luar unit wewenang Anda.' });
    return;
  }
  const { name, nip, staffType, position, joinYear, units, subjectIds, employmentStatus, phone, email } = req.body || {};
  if (name) staff.name = String(name).trim();
  if (nip) staff.nip = String(nip).trim();
  if (staffType === 'GURU' || staffType === 'PEGAWAI') staff.staffType = staffType;
  if (position !== undefined) staff.position = String(position).trim();
  if (joinYear !== undefined) staff.joinYear = String(joinYear).trim();
  if (Array.isArray(units) && units.length > 0) staff.units = units;
  if (Array.isArray(subjectIds)) staff.subjectIds = staff.staffType === 'PEGAWAI' ? [] : subjectIds;
  if (employmentStatus) staff.employmentStatus = employmentStatus;
  if (phone !== undefined) staff.phone = String(phone).trim();
  if (email !== undefined) staff.email = String(email).trim();

  store.addAuditLog(req.user!, 'UBAH_PEGAWAI', 'Guru & Pegawai', `Memperbarui data ${staff.name} (${staff.nip}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'teachers' }, timestamp: new Date().toISOString() });
  res.json(staff);
});

app.delete('/api/staff/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canManageStaff(req.user!)) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const db = store.getDb();
  const idx = db.teachers.findIndex((t) => t.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Data guru/pegawai tidak ditemukan.' });
    return;
  }
  const target = db.teachers[idx];
  if (req.user!.role !== 'YAYASAN' && !target.units.some((u) => req.user!.units.includes(u))) {
    res.status(403).json({ error: 'Data berada di luar unit wewenang Anda.' });
    return;
  }
  db.teachers.splice(idx, 1);
  store.addAuditLog(req.user!, 'HAPUS_PEGAWAI', 'Guru & Pegawai', `Menghapus data ${target.name} (${target.nip}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'teachers' }, timestamp: new Date().toISOString() });
  res.json({ ok: true });
});

app.post('/api/master/calendar', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!['YAYASAN', 'KEPALA_UNIT', 'TU'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Hanya Yayasan, Kepala Unit, atau TU yang dapat menambah agenda kalender akademik.' });
    return;
  }
  const { unit, title, date, category, description } = req.body || {};
  if (!title || !date) {
    res.status(400).json({ error: 'Judul dan tanggal kegiatan wajib diisi.' });
    return;
  }
  const targetUnit = (unit || 'ALL') as UnitCode | 'ALL';
  if (req.user!.role !== 'YAYASAN' && targetUnit !== 'ALL' && !req.user!.units.includes(targetUnit)) {
    res.status(403).json({ error: 'Tidak dapat menambah agenda untuk unit lain.' });
    return;
  }
  const db = store.getDb();
  const created = {
    id: `cal-${Date.now()}`,
    unit: targetUnit,
    title: String(title).trim(),
    date,
    category: category || 'Kegiatan',
    description: String(description || '').trim(),
  };
  db.calendarEvents.push(created);
  store.addAuditLog(req.user!, 'TAMBAH_AGENDA_KALENDER', 'Kalender Akademik', `Agenda "${created.title}" (${created.date}, Unit ${created.unit}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'calendar' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.delete('/api/master/calendar/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!['YAYASAN', 'KEPALA_UNIT', 'TU'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const db = store.getDb();
  const idx = db.calendarEvents.findIndex((e) => e.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Agenda kalender tidak ditemukan.' });
    return;
  }
  const ev = db.calendarEvents[idx];
  if (req.user!.role !== 'YAYASAN' && ev.unit !== 'ALL' && !req.user!.units.includes(ev.unit)) {
    res.status(403).json({ error: 'Tidak berhak menghapus agenda unit lain.' });
    return;
  }
  db.calendarEvents.splice(idx, 1);
  store.addAuditLog(req.user!, 'HAPUS_AGENDA_KALENDER', 'Kalender Akademik', `Menghapus agenda "${ev.title}".`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'calendar' }, timestamp: new Date().toISOString() });
  res.json({ ok: true });
});

// --- MODUL 3: PPDB (ONLINE & OFFLINE LOKET TU) ---
app.post('/api/ppdb/offline', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('ppdb') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses pendaftaran PPDB offline ditolak.' });
    return;
  }
  const {
    unit,
    waveId,
    studentName,
    gender,
    birthDate,
    originSchool,
    parentName,
    parentPhone,
    parentEmail,
    address,
    physicalDocs,
    docsComplete,
    selectionDate,
  } = req.body || {};
  if (!unit || !waveId || !studentName || !parentName || !parentPhone) {
    res.status(400).json({ error: 'Unit, gelombang, nama calon siswa, nama orang tua, dan no. HP wajib diisi.' });
    return;
  }
  if (req.user!.role !== 'YAYASAN' && !req.user!.units.includes(unit as UnitCode)) {
    res.status(403).json({ error: 'Tidak dapat mendaftarkan calon siswa PPDB untuk unit lain.' });
    return;
  }
  const db = store.getDb();
  const registrationNumber = formatPpdbRegistrationNumber(unit as UnitCode, 'OFFLINE', db.ppdbApplicants.length + 1);
  const docsList =
    Array.isArray(physicalDocs) && physicalDocs.length > 0
      ? physicalDocs
      : ['Formulir Fisik Loket TU'];
  const created = {
    id: `app-off-${Date.now()}`,
    registrationNumber,
    registrationChannel: 'OFFLINE' as const,
    unit: unit as UnitCode,
    waveId: String(waveId),
    studentName: String(studentName).trim(),
    gender: gender === 'P' ? ('P' as const) : ('L' as const),
    birthDate: birthDate || '2020-01-01',
    originSchool: String(originSchool || '-').trim(),
    parentName: String(parentName).trim(),
    parentPhone: String(parentPhone).trim(),
    parentEmail: String(parentEmail || '-').trim(),
    address: String(address || '-').trim(),
    docsStatus: docsComplete ? ('LENGKAP' as const) : ('KURANG' as const),
    docsNote: docsComplete
      ? `Berkas fisik lengkap diterima langsung di Loket TU oleh ${req.user!.name}.`
      : `Pendaftaran offline dicatat di Loket TU oleh ${req.user!.name}. Berkas fisik menyusul.`,
    uploadedDocs: docsList,
    selectionDate: selectionDate || undefined,
    selectionResult: 'MENUNGGU' as const,
    decisionStatus: 'PROSES' as const,
    createdAt: new Date().toISOString(),
  };
  db.ppdbApplicants.unshift(created);
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    targetRole: 'KEPALA_UNIT',
    unit: unit as UnitCode,
    title: `Pendaftar PPDB Offline (${unit})`,
    message: `${created.studentName} didaftarkan via Loket TU (${registrationNumber}).`,
    read: false,
    createdAt: new Date().toISOString(),
  });
  store.addAuditLog(req.user!, 'DAFTAR_PPDB_OFFLINE', 'PPDB', `Mendaftarkan ${created.studentName} melalui loket offline (${registrationNumber}).`);
  store.persist();
  broadcastRealtime({
    type: 'STATE_UPDATED',
    payload: { entity: 'ppdb', action: 'CREATED_OFFLINE', registrationNumber },
    timestamp: new Date().toISOString(),
  });
  res.status(201).json(created);
});

app.patch('/api/ppdb/applicants/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('ppdb') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const db = store.getDb();
  const applicant = db.ppdbApplicants.find((a) => a.id === req.params.id);
  if (!applicant) {
    res.status(404).json({ error: 'Pendaftar tidak ditemukan.' });
    return;
  }
  const { docsStatus, docsNote, selectionDate, selectionResult, decisionStatus, targetClassId } = req.body || {};
  if (docsStatus) applicant.docsStatus = docsStatus;
  if (docsNote !== undefined) applicant.docsNote = docsNote;
  if (selectionDate !== undefined) applicant.selectionDate = selectionDate;
  if (selectionResult) applicant.selectionResult = selectionResult;

  if (decisionStatus) {
    applicant.decisionStatus = decisionStatus;
    if (decisionStatus === 'DITERIMA' && !applicant.convertedStudentId) {
      const unitClasses = db.classrooms.filter((c) => c.unit === applicant.unit);
      const chosenClass = unitClasses.find((c) => c.id === targetClassId) || unitClasses[0];
      const newNis = `${applicant.unit === 'TK' ? '2701' : applicant.unit === 'SD' ? '2702' : '2703'}${String(db.students.length + 1).padStart(3, '0')}`;
      const newStudent: Student = {
        id: `stu-${Date.now()}`,
        nis: newNis,
        nisn: `017${Date.now().toString().slice(-7)}`,
        name: applicant.studentName,
        gender: applicant.gender,
        unit: applicant.unit,
        classId: chosenClass ? chosenClass.id : '',
        status: 'AKTIF',
        parentName: applicant.parentName,
        parentPhone: applicant.parentPhone,
        parentEmail: applicant.parentEmail,
        birthDate: applicant.birthDate,
        address: applicant.address,
        bloodType: '-',
        emergencyContact: `${applicant.parentPhone} (${applicant.parentName})`,
        qrToken: `SISIT-QR-${applicant.unit}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        qrIssuedAt: new Date().toISOString(),
        classHistory: [],
      };
      db.students.push(newStudent);
      applicant.convertedStudentId = newStudent.id;
      store.addAuditLog(
        req.user!,
        'TERIMA_PPDB',
        'PPDB & Data Siswa',
        `Calon ${applicant.studentName} (${applicant.registrationChannel || 'ONLINE'}) diterima dan otomatis menjadi siswa aktif (NIS ${newNis}).`
      );
    }
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'ppdb' }, timestamp: new Date().toISOString() });
  res.json(applicant);
});

// --- MODUL 4, 16, 17 & KALENDER MAPEL ---
app.post('/api/schedules', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!['YAYASAN', 'KEPALA_UNIT', 'TU', 'GURU', 'WALI_KELAS'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Siswa dan Orang Tua hanya dapat melihat jadwal pelajaran.' });
    return;
  }
  const db = store.getDb();
  const { unit, classId, subjectId, teacherId, day, startTime, endTime, room } = req.body || {};
  if (!unit || !classId || !subjectId || !teacherId || !day || !startTime || !endTime || !room) {
    res.status(400).json({ error: 'Seluruh field jadwal wajib diisi.' });
    return;
  }
  if (req.user!.role !== 'YAYASAN' && !req.user!.units.includes(unit as UnitCode)) {
    res.status(403).json({ error: 'Tidak dapat menyusun jadwal untuk unit di luar wewenang Anda.' });
    return;
  }
  const check = detectScheduleConflict({ unit, classId, subjectId, teacherId, day, startTime, endTime, room }, db.schedules);
  if (check.conflict) {
    res.status(409).json({ error: check.reason });
    return;
  }
  const created = {
    id: `sch-${Date.now()}`,
    unit,
    classId,
    subjectId,
    teacherId,
    day,
    startTime,
    endTime,
    room: String(room).trim(),
  };
  db.schedules.push(created);
  store.addAuditLog(req.user!, 'TAMBAH_JADWAL', 'Kalender Mata Pelajaran', `Slot jadwal ${day} ${startTime}-${endTime} (${room}) ditambahkan.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'schedules' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.delete('/api/schedules/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!['YAYASAN', 'KEPALA_UNIT', 'TU'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Hanya Yayasan, Kepala Unit, atau TU yang dapat menghapus slot jadwal.' });
    return;
  }
  const db = store.getDb();
  const idx = db.schedules.findIndex((s) => s.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Slot jadwal tidak ditemukan.' });
    return;
  }
  const slot = db.schedules[idx];
  if (req.user!.role !== 'YAYASAN' && !req.user!.units.includes(slot.unit)) {
    res.status(403).json({ error: 'Tidak berhak menghapus jadwal unit lain.' });
    return;
  }
  db.schedules.splice(idx, 1);
  store.addAuditLog(req.user!, 'HAPUS_JADWAL', 'Kalender Mata Pelajaran', `Menghapus slot jadwal ${slot.day} ${slot.startTime}-${slot.endTime}.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'schedules' }, timestamp: new Date().toISOString() });
  res.json({ ok: true });
});

app.post('/api/attendance/record', requireAuth, (req: AuthenticatedRequest, res) => {
  const { date, classId, studentId, status, scheduleId, method, note } = req.body || {};
  const db = store.getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const targetDate = date || new Date().toISOString().slice(0, 10);
  const existing = db.attendance.find(
    (a) => a.studentId === studentId && a.date === targetDate && (a.scheduleId || '') === (scheduleId || '')
  );
  if (existing) {
    existing.status = status;
    existing.method = method || 'MANUAL';
    existing.note = note;
    existing.recordedBy = req.user!.name;
    existing.recordedAt = new Date().toISOString();
  } else {
    db.attendance.unshift({
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: targetDate,
      unit: student.unit,
      classId: classId || student.classId,
      studentId,
      scheduleId,
      status,
      method: method || 'MANUAL',
      note,
      recordedBy: req.user!.name,
      recordedAt: new Date().toISOString(),
    });
  }
  if (status === 'ALPA') {
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      targetRole: 'ORANG_TUA',
      targetStudentId: student.id,
      unit: student.unit,
      title: `Notifikasi Kehadiran: ${student.name}`,
      message: `${student.name} tercatat ALPA pada tanggal ${targetDate}.`,
      read: false,
      createdAt: new Date().toISOString(),
    });
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'attendance' }, timestamp: new Date().toISOString() });
  res.json({ ok: true });
});

app.post('/api/attendance/qr-confirm', requireAuth, (req: AuthenticatedRequest, res) => {
  const { qrToken, scheduleId, date, confirm } = req.body || {};
  const db = store.getDb();
  const verification = verifyStudentQrToken(String(qrToken || ''), db.students);
  if (!verification.valid || !verification.student) {
    res.status(400).json({ error: verification.reason || 'QR tidak valid.' });
    return;
  }
  const student = verification.student;
  const classroom = db.classrooms.find((c) => c.id === student.classId);

  if (!confirm) {
    res.json({ verified: true, student, classroomName: classroom?.name || '-' });
    return;
  }

  const targetDate = date || new Date().toISOString().slice(0, 10);
  const existing = db.attendance.find(
    (a) => a.studentId === student.id && a.date === targetDate && (a.scheduleId || '') === (scheduleId || '')
  );
  if (existing) {
    existing.status = 'HADIR';
    existing.method = 'QR_SCAN';
    existing.recordedBy = req.user!.name;
    existing.recordedAt = new Date().toISOString();
  } else {
    db.attendance.unshift({
      id: `att-qr-${Date.now()}`,
      date: targetDate,
      unit: student.unit,
      classId: student.classId,
      studentId: student.id,
      scheduleId: scheduleId || undefined,
      status: 'HADIR',
      method: 'QR_SCAN',
      recordedBy: req.user!.name,
      recordedAt: new Date().toISOString(),
    });
  }
  store.persist();
  broadcastRealtime({
    type: 'QR_SCANNED',
    payload: { studentName: student.name, unit: student.unit, scheduleId },
    timestamp: new Date().toISOString(),
  });
  res.json({ verified: true, confirmed: true, student, classroomName: classroom?.name || '-' });
});

app.post('/api/journals', requireAuth, (req: AuthenticatedRequest, res) => {
  const { date, unit, classId, scheduleId, subjectId, syllabusItemId, topic, notes, realizedHours } = req.body || {};
  if (!classId || !scheduleId || !subjectId || !topic) {
    res.status(400).json({ error: 'Materi dan jadwal kelas wajib diisi.' });
    return;
  }
  const db = store.getDb();
  const created = {
    id: `jrn-${Date.now()}`,
    date: date || new Date().toISOString().slice(0, 10),
    unit,
    classId,
    scheduleId,
    subjectId,
    teacherId: req.user!.teacherId || 'tch-1',
    syllabusItemId,
    topic: String(topic).trim(),
    notes: String(notes || '').trim(),
    realizedHours: Number(realizedHours || 2),
    filledAt: new Date().toISOString(),
  };
  db.journals.unshift(created);
  db.teacherAttendance.unshift({
    id: `tatt-${Date.now()}`,
    date: created.date,
    unit,
    teacherId: created.teacherId,
    scheduleId,
    status: 'HADIR',
  });
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'journals' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.post('/api/leave-requests', requireAuth, (req: AuthenticatedRequest, res) => {
  const { studentId, date, type, reason } = req.body || {};
  const db = store.getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  if (req.user!.role === 'ORANG_TUA' && !(req.user!.linkedStudentIds || []).includes(studentId)) {
    res.status(403).json({ error: 'Akses izin hanya untuk anak sendiri.' });
    return;
  }
  const created = {
    id: `lv-${Date.now()}`,
    studentId,
    unit: student.unit,
    date: date || new Date().toISOString().slice(0, 10),
    type: type === 'SAKIT' ? ('SAKIT' as const) : ('IZIN' as const),
    reason: String(reason || '').trim(),
    submittedBy: req.user!.name,
    status: 'MENUNGGU' as const,
    createdAt: new Date().toISOString(),
  };
  db.leaveRequests.unshift(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'leaveRequests' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.patch('/api/leave-requests/:id/approve', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const lr = db.leaveRequests.find((l) => l.id === req.params.id);
  if (!lr) {
    res.status(404).json({ error: 'Permohonan izin tidak ditemukan.' });
    return;
  }
  lr.status = 'DISETUJUI';
  const student = db.students.find((s) => s.id === lr.studentId);
  if (student) {
    db.attendance.unshift({
      id: `att-lv-${Date.now()}`,
      date: lr.date,
      unit: student.unit,
      classId: student.classId,
      studentId: student.id,
      status: lr.type,
      method: 'IZIN_ORTU',
      note: lr.reason,
      recordedBy: req.user!.name,
      recordedAt: new Date().toISOString(),
    });
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'leaveRequests' }, timestamp: new Date().toISOString() });
  res.json(lr);
});

// --- MODUL 5: NILAI, RAPOR & TAHFIDZ ---
app.patch('/api/grades/weights', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canEditGrades(req.user!) && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Hanya guru/kepala unit/yayasan yang dapat mengatur bobot nilai.' });
    return;
  }
  const { unit, tugas, ulangan, uts, uas } = req.body || {};
  const db = store.getDb();
  const target = db.gradeWeights.find((w) => w.unit === unit);
  if (!target) {
    res.status(404).json({ error: 'Unit tidak ditemukan.' });
    return;
  }
  target.tugas = Number(tugas);
  target.ulangan = Number(ulangan);
  target.uts = Number(uts);
  target.uas = Number(uas);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'grades' }, timestamp: new Date().toISOString() });
  res.json(target);
});

app.post('/api/grades', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canEditGrades(req.user!) && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'TU/Akun ini tidak berhak mengubah nilai siswa.' });
    return;
  }
  const { unit, studentId, classId, subjectId, tugas, ulangan, uts, uas, description, attitude, homeroomNote } = req.body || {};
  if (unit !== 'SD' && unit !== 'SMP') {
    res.status(400).json({ error: 'Unit TK menggunakan laporan perkembangan naratif, bukan nilai angka.' });
    return;
  }
  const db = store.getDb();
  const weights = db.gradeWeights.find((w) => w.unit === unit) || { unit, tugas: 25, ulangan: 25, uts: 25, uas: 25 };
  const finalScore = computeFinalGrade(
    { tugas: Number(tugas), ulangan: Number(ulangan), uts: Number(uts), uas: Number(uas) },
    weights
  );
  const existing = db.grades.find((g) => g.studentId === studentId && g.subjectId === subjectId);
  if (existing) {
    existing.tugas = Number(tugas);
    existing.ulangan = Number(ulangan);
    existing.uts = Number(uts);
    existing.uas = Number(uas);
    existing.finalScore = finalScore;
    existing.description = description || existing.description;
    existing.attitude = attitude || existing.attitude;
    if (homeroomNote) existing.homeroomNote = homeroomNote;
    existing.verifiedByHomeroom = false;
  } else {
    const newGrade: GradeRecord = {
      id: `grd-${Date.now()}`,
      unit,
      studentId,
      classId,
      subjectId,
      semester: 'Ganjil 2026/2027',
      tugas: Number(tugas),
      ulangan: Number(ulangan),
      uts: Number(uts),
      uas: Number(uas),
      finalScore,
      description: description || 'Mengikuti pembelajaran dengan baik.',
      attitude: attitude || 'Baik',
      homeroomNote: homeroomNote || 'Terus tingkatkan ketekunan belajar.',
      verifiedByHomeroom: false,
      published: false,
    };
    db.grades.push(newGrade);
  }
  store.addAuditLog(req.user!, 'INPUT_NILAI', 'Nilai & Rapor', `Input nilai ${unit} untuk siswa ID ${studentId} (Nilai Akhir ${finalScore}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'grades' }, timestamp: new Date().toISOString() });
  res.json({ ok: true, finalScore });
});

app.patch('/api/grades/:id/verify', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!['WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Hanya Wali Kelas atau Kepala Unit yang memverifikasi rapor.' });
    return;
  }
  const db = store.getDb();
  const grade = db.grades.find((g) => g.id === req.params.id);
  if (!grade) {
    res.status(404).json({ error: 'Nilai tidak ditemukan.' });
    return;
  }
  grade.verifiedByHomeroom = true;
  grade.published = true;
  if (req.body?.homeroomNote) grade.homeroomNote = req.body.homeroomNote;
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    targetRole: 'ORANG_TUA',
    targetStudentId: grade.studentId,
    unit: grade.unit,
    title: 'Rapor & Nilai Terverifikasi',
    message: 'Nilai mata pelajaran telah diverifikasi wali kelas dan siap dilihat di portal.',
    read: false,
    createdAt: new Date().toISOString(),
  });
  store.addAuditLog(req.user!, 'VERIFIKASI_RAPOR', 'Nilai & Rapor', `Memverifikasi dan menerbitkan nilai ${grade.id}.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'grades' }, timestamp: new Date().toISOString() });
  res.json(grade);
});

app.post('/api/tk-reports', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canEditGrades(req.user!) && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const { studentId, classId, motorik, bahasa, sosial, kemandirian, keislaman, homeroomNote, publish } = req.body || {};
  const db = store.getDb();
  const existing = db.tkReports.find((r) => r.studentId === studentId);
  if (existing) {
    Object.assign(existing, { motorik, bahasa, sosial, kemandirian, keislaman, homeroomNote });
    if (publish) {
      existing.verifiedByHomeroom = true;
      existing.published = true;
    }
  } else {
    db.tkReports.push({
      id: `tkr-${Date.now()}`,
      studentId,
      classId,
      semester: 'Ganjil 2026/2027',
      motorik: motorik || '-',
      bahasa: bahasa || '-',
      sosial: sosial || '-',
      kemandirian: kemandirian || '-',
      keislaman: keislaman || '-',
      homeroomNote: homeroomNote || '-',
      verifiedByHomeroom: Boolean(publish),
      published: Boolean(publish),
    });
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'tkReports' }, timestamp: new Date().toISOString() });
  res.json({ ok: true });
});

app.post('/api/tahfidz', requireAuth, (req: AuthenticatedRequest, res) => {
  const { studentId, targetSurah, achievedSurah, achievedAyat, fluency, notes } = req.body || {};
  const db = store.getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const created = {
    id: `thf-${Date.now()}`,
    studentId,
    unit: student.unit,
    classId: student.classId,
    semester: 'Ganjil 2026/2027',
    targetSurah: targetSurah || 'Juz 30',
    achievedSurah: achievedSurah || '-',
    achievedAyat: achievedAyat || '-',
    fluency: fluency || 'Jayyid',
    notes: notes || '-',
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  db.tahfidz.unshift(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'tahfidz' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});


// --- MODUL KEISLAMAN: TAHFIDZ SETORAN, TARGET JUZ, TAHSIN, MUTABA'AH ---
type KeislamanKey = 'tahfidzSetoran' | 'tahfidzTargets' | 'tahsinRecords' | 'mutabaah';
function keislamanCreate(key: KeislamanKey, prefix: string) {
  return (req: AuthenticatedRequest, res: Response) => {
    const db = store.getDb();
    const student = db.students.find((s) => s.id === req.body?.studentId);
    if (!student) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }
    if (req.user?.role === 'ORANG_TUA' && !(req.user.linkedStudentIds || []).includes(student.id)) {
      res.status(403).json({ error: 'Orang tua hanya dapat mencatat untuk anaknya sendiri.' });
      return;
    }
    const created = {
      id: `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      ...req.body,
      studentId: student.id,
      unit: student.unit,
      classId: student.classId,
    };
    (db[key] as unknown[]).unshift(created);
    store.persist();
    broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: key }, timestamp: new Date().toISOString() });
    res.status(201).json(created);
  };
}
function keislamanPatch(key: KeislamanKey) {
  return (req: AuthenticatedRequest, res: Response) => {
    const db = store.getDb();
    const item = (db[key] as unknown as Array<Record<string, unknown>>).find((x) => x.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Data tidak ditemukan.' });
      return;
    }
    Object.assign(item, req.body, { id: item.id });
    store.persist();
    broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: key }, timestamp: new Date().toISOString() });
    res.json(item);
  };
}
function keislamanDelete(key: KeislamanKey) {
  return (req: AuthenticatedRequest, res: Response) => {
    const db = store.getDb();
    const list = db[key] as Array<{ id: string }>;
    const idx = list.findIndex((x) => x.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Data tidak ditemukan.' });
      return;
    }
    list.splice(idx, 1);
    store.persist();
    broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: key }, timestamp: new Date().toISOString() });
    res.json({ ok: true });
  };
}
app.post('/api/keislaman/setoran', requireAuth, keislamanCreate('tahfidzSetoran', 'stx'));
app.delete('/api/keislaman/setoran/:id', requireAuth, keislamanDelete('tahfidzSetoran'));
app.post('/api/keislaman/targets', requireAuth, keislamanCreate('tahfidzTargets', 'tgt'));
app.patch('/api/keislaman/targets/:id', requireAuth, keislamanPatch('tahfidzTargets'));
app.post('/api/keislaman/tahsin', requireAuth, keislamanCreate('tahsinRecords', 'ths'));
app.patch('/api/keislaman/tahsin/:id', requireAuth, keislamanPatch('tahsinRecords'));
app.delete('/api/keislaman/tahsin/:id', requireAuth, keislamanDelete('tahsinRecords'));
app.post('/api/keislaman/mutabaah', requireAuth, keislamanCreate('mutabaah', 'mtb'));
app.delete('/api/keislaman/mutabaah/:id', requireAuth, keislamanDelete('mutabaah'));

// --- MODUL 6: KESISWAAN ---
app.post('/api/kesiswaan/ekskul', requireAuth, (req: AuthenticatedRequest, res) => {
  const { unit, name, coachName, schedule } = req.body || {};
  const db = store.getDb();
  const created = { id: `eks-${Date.now()}`, unit, name, coachName, schedule, memberIds: [] };
  db.extracurriculars.push(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'kesiswaan' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.post('/api/kesiswaan/achievement', requireAuth, (req: AuthenticatedRequest, res) => {
  const { studentId, title, level, date, certificateNumber } = req.body || {};
  const db = store.getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const created = { id: `ach-${Date.now()}`, studentId, unit: student.unit, title, level, date, certificateNumber };
  db.achievements.unshift(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'kesiswaan' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.post('/api/kesiswaan/behavior', requireAuth, (req: AuthenticatedRequest, res) => {
  const { studentId, type, description, points, followUp } = req.body || {};
  const db = store.getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const created = {
    id: `beh-${Date.now()}`,
    studentId,
    unit: student.unit,
    date: new Date().toISOString().slice(0, 10),
    type,
    description,
    points: Number(points || 0),
    followUp,
    recordedBy: req.user!.name,
  };
  db.behaviors.unshift(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'kesiswaan' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

// --- MODUL 7: KEUANGAN ---
app.post('/api/finance/generate-monthly', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('keuangan') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const { monthLabel, unit } = req.body || {};
  const label = monthLabel || 'Januari 2027';
  const db = store.getDb();
  let createdCount = 0;

  for (const student of db.students) {
    if (student.status !== 'AKTIF') continue;
    if (unit && unit !== 'ALL' && student.unit !== unit) continue;
    const exists = db.invoices.some((i) => i.studentId === student.id && i.monthLabel === label && i.category === 'SPP Bulanan');
    if (exists) continue;
    const rule = db.feeRules.find((r) => r.unit === student.unit && r.isMonthlyAuto);
    const amount = rule ? rule.amount : 750000;
    const invId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const invNum = `INV/${student.unit}/${Date.now().toString().slice(-6)}/${createdCount + 1}`;
    const dueDate = '2027-01-10';
    db.invoices.unshift({
      id: invId,
      invoiceNumber: invNum,
      studentId: student.id,
      unit: student.unit,
      category: 'SPP Bulanan',
      monthLabel: label,
      amount,
      discountAmount: 0,
      paidAmount: 0,
      status: 'BELUM_BAYAR',
      dueDate,
      createdAt: new Date().toISOString(),
    });
    const parentUser = db.users.find(
      (u) => u.role === 'ORANG_TUA' && (u.linkedStudentIds || []).includes(student.id)
    );
    db.notifications.unshift({
      id: `ntf-spp-${Date.now()}-${createdCount + 1}`,
      targetRole: 'ORANG_TUA',
      targetUserId: parentUser?.id,
      targetStudentId: student.id,
      unit: student.unit,
      category: 'SPP_REMINDER',
      channels: ['IN_APP', 'PUSH'],
      dueDate,
      referenceId: invId,
      title: `Tagihan SPP ${label} Terbit (${student.name})`,
      message: `${invNum} sebesar Rp ${amount.toLocaleString('id-ID')} jatuh tempo ${dueDate}.`,
      read: false,
      createdAt: new Date().toISOString(),
    });
    createdCount += 1;
  }
  store.addAuditLog(req.user!, 'GENERATE_TAGIHAN', 'Keuangan', `Menerbitkan ${createdCount} tagihan SPP otomatis (${label}).`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'finance' }, timestamp: new Date().toISOString() });
  res.json({ createdCount });
});

app.post('/api/finance/payments', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('keuangan') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses pencatatan pembayaran hanya untuk TU/Yayasan.' });
    return;
  }
  const { invoiceId, amount, method, note } = req.body || {};
  const db = store.getDb();
  const inv = db.invoices.find((i) => i.id === invoiceId);
  if (!inv) {
    res.status(404).json({ error: 'Tagihan tidak ditemukan.' });
    return;
  }
  const payAmt = Number(amount);
  if (!payAmt || payAmt <= 0) {
    res.status(400).json({ error: 'Nominal pembayaran harus lebih dari 0.' });
    return;
  }
  inv.paidAmount += payAmt;
  const netDue = Math.max(0, inv.amount - inv.discountAmount);
  inv.status = inv.paidAmount >= netDue ? 'LUNAS' : 'CICIL';

  const receipt = {
    id: `pay-${Date.now()}`,
    receiptNumber: `KW/${inv.unit}/${Date.now().toString().slice(-6)}`,
    invoiceId: inv.id,
    studentId: inv.studentId,
    unit: inv.unit,
    amount: payAmt,
    method: method === 'QRIS' ? ('QRIS' as const) : method === 'TRANSFER' ? ('TRANSFER' as const) : ('TUNAI' as const),
    date: new Date().toISOString().slice(0, 10),
    recordedBy: req.user!.name,
    note,
  };
  db.payments.unshift(receipt);
  store.addAuditLog(req.user!, 'CATAT_PEMBAYARAN', 'Keuangan', `Pembayaran ${receipt.receiptNumber} sebesar Rp ${payAmt.toLocaleString('id-ID')}.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'finance' }, timestamp: new Date().toISOString() });
  res.status(201).json(receipt);
});

const VALID_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Gaji & Tunjangan',
  'Operasional & Utilitas',
  'Sarana & Prasarana',
  'Kegiatan & KBM',
  'Lainnya',
];

app.post('/api/finance/expenses', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('keuangan') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses pencatatan pengeluaran hanya untuk TU/Kepala Unit/Yayasan.' });
    return;
  }
  const { unit, category, description, amount, date } = req.body || {};
  const targetUnit = (unit === 'TK' || unit === 'SD' || unit === 'SMP' ? unit : req.user!.units[0]) as UnitCode;
  if (req.user!.role !== 'YAYASAN' && !req.user!.units.includes(targetUnit)) {
    res.status(403).json({ error: 'Tidak dapat mencatat pengeluaran untuk unit lain.' });
    return;
  }
  const numAmount = Number(amount);
  if (!numAmount || numAmount <= 0 || !description || !String(description).trim()) {
    res.status(400).json({ error: 'Deskripsi pengeluaran dan nominal (> 0) wajib diisi.' });
    return;
  }
  const validCategory: ExpenseCategory = VALID_EXPENSE_CATEGORIES.includes(category as ExpenseCategory)
    ? (category as ExpenseCategory)
    : 'Operasional & Utilitas';
  const db = store.getDb();
  if (!Array.isArray(db.expenses)) db.expenses = [];
  const created: ExpenseRecord = {
    id: `exp-${Date.now()}`,
    unit: targetUnit,
    category: validCategory,
    description: String(description).trim(),
    amount: numAmount,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(String(date)) ? String(date) : new Date().toISOString().slice(0, 10),
    recordedBy: req.user!.name,
    createdAt: new Date().toISOString(),
  };
  db.expenses.unshift(created);
  store.addAuditLog(
    req.user!,
    'CATAT_PENGELUARAN',
    'Keuangan',
    `Pengeluaran [${created.unit}] ${created.category}: ${created.description} sebesar Rp ${created.amount.toLocaleString('id-ID')}.`
  );
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'finance', action: 'EXPENSE_ADDED' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.delete('/api/finance/expenses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.permissions.includes('keuangan') && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }
  const db = store.getDb();
  if (!Array.isArray(db.expenses)) {
    res.status(404).json({ error: 'Pengeluaran tidak ditemukan.' });
    return;
  }
  const idx = db.expenses.findIndex((e) => e.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Pengeluaran tidak ditemukan.' });
    return;
  }
  const target = db.expenses[idx];
  if (req.user!.role !== 'YAYASAN' && !req.user!.units.includes(target.unit)) {
    res.status(403).json({ error: 'Tidak berhak menghapus pengeluaran unit lain.' });
    return;
  }
  db.expenses.splice(idx, 1);
  store.addAuditLog(req.user!, 'HAPUS_PENGELUARAN', 'Keuangan', `Menghapus catatan pengeluaran ${target.description}.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'finance', action: 'EXPENSE_DELETED' }, timestamp: new Date().toISOString() });
  res.json({ ok: true });
});

app.post('/api/finance/waivers', requireAuth, (req: AuthenticatedRequest, res) => {
  const { studentId, reason, requestedDiscount } = req.body || {};
  const db = store.getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const created = {
    id: `wai-${Date.now()}`,
    studentId,
    unit: student.unit,
    reason: String(reason || '').trim(),
    requestedDiscount: Number(requestedDiscount || 0),
    status: 'MENUNGGU_YAYASAN' as const,
    requestedBy: req.user!.name,
    createdAt: new Date().toISOString(),
  };
  db.waivers.unshift(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'finance' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.patch('/api/finance/waivers/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canApproveWaiver(req.user!)) {
    res.status(403).json({ error: 'Persetujuan keringanan biaya hanya dapat dilakukan oleh Yayasan.' });
    return;
  }
  const db = store.getDb();
  const waiver = db.waivers.find((w) => w.id === req.params.id);
  if (!waiver) {
    res.status(404).json({ error: 'Pengajuan keringanan tidak ditemukan.' });
    return;
  }
  const { status } = req.body || {};
  waiver.status = status === 'DISETUJUI' ? 'DISETUJUI' : 'DITOLAK';
  waiver.decidedBy = req.user!.name;

  if (waiver.status === 'DISETUJUI') {
    const unpaidInv = db.invoices.find((i) => i.studentId === waiver.studentId && i.status !== 'LUNAS');
    if (unpaidInv) {
      unpaidInv.discountAmount += waiver.requestedDiscount;
      const netDue = Math.max(0, unpaidInv.amount - unpaidInv.discountAmount);
      if (unpaidInv.paidAmount >= netDue) unpaidInv.status = 'LUNAS';
    }
  }
  store.addAuditLog(req.user!, 'PUTUSAN_KERINGANAN', 'Keuangan Yayasan', `Keringanan ${waiver.id} berstatus ${waiver.status}.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'finance' }, timestamp: new Date().toISOString() });
  res.json(waiver);
});

// --- MODUL 8: PENGUMUMAN & PESAN REAL-TIME ---
app.post('/api/announcements', requireAuth, (req: AuthenticatedRequest, res) => {
  const { title, content, unit, classId, publishToWeb, category } = req.body || {};
  if (!title || !content) {
    res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
    return;
  }
  const db = store.getDb();
  const created = {
    id: `ann-${Date.now()}`,
    title: String(title).trim(),
    content: String(content).trim(),
    unit: unit || 'ALL',
    classId: classId || undefined,
    publishToWeb: Boolean(publishToWeb),
    category: category || 'Pengumuman',
    authorName: req.user!.name,
    createdAt: new Date().toISOString(),
  };
  db.announcements.unshift(created);
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    targetRole: 'ORANG_TUA',
    unit: created.unit,
    title: created.title,
    message: created.content.slice(0, 110),
    read: false,
    createdAt: new Date().toISOString(),
  });
  store.persist();
  broadcastRealtime({ type: 'NOTIFICATION', payload: created, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.post('/api/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const { studentId, body } = req.body || {};
  if (!studentId || !body) {
    res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    return;
  }
  const db = store.getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const msg = {
    id: `msg-${Date.now()}`,
    studentId,
    unit: student.unit,
    senderId: req.user!.id,
    senderName: req.user!.name,
    senderRole: req.user!.role,
    body: String(body).trim(),
    createdAt: new Date().toISOString(),
  };
  db.messages.push(msg);
  store.persist();
  broadcastRealtime({ type: 'CHAT_MESSAGE', payload: msg, timestamp: new Date().toISOString() });
  res.status(201).json(msg);
});

app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
  const db = store.getDb();
  const ntf = db.notifications.find((n) => n.id === req.params.id);
  if (ntf) {
    ntf.read = true;
    store.persist();
  }
  res.json({ ok: true });
});

app.patch('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const scoped = buildScopedDatabase(req.user!);
  const visibleIds = new Set(scoped.notifications.map((n) => n.id));
  let updated = 0;
  for (const ntf of db.notifications) {
    if (visibleIds.has(ntf.id) && !ntf.read) {
      ntf.read = true;
      updated += 1;
    }
  }
  if (updated > 0) {
    store.persist();
    broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'notifications' }, timestamp: new Date().toISOString() });
  }
  res.json({ ok: true, updated });
});

app.put('/api/notifications/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  if (!Array.isArray(db.notificationPreferences)) {
    db.notificationPreferences = [];
  }
  const { pushEnabled, emailEnabled, emailAddress, sppReminderDaysBefore, examTaskReminderDaysBefore } = req.body || {};
  const existing = db.notificationPreferences.find((p) => p.userId === req.user!.id);
  const nextPref: NotificationPreference = {
    userId: req.user!.id,
    pushEnabled: pushEnabled !== undefined ? Boolean(pushEnabled) : existing?.pushEnabled ?? true,
    emailEnabled: emailEnabled !== undefined ? Boolean(emailEnabled) : existing?.emailEnabled ?? true,
    emailAddress: String(emailAddress || existing?.emailAddress || req.user!.email).trim(),
    sppReminderDaysBefore: Math.min(30, Math.max(1, Number(sppReminderDaysBefore ?? existing?.sppReminderDaysBefore ?? 3))),
    examTaskReminderDaysBefore: Math.min(30, Math.max(1, Number(examTaskReminderDaysBefore ?? existing?.examTaskReminderDaysBefore ?? 3))),
    updatedAt: new Date().toISOString(),
  };
  if (existing) {
    Object.assign(existing, nextPref);
  } else {
    db.notificationPreferences.push(nextPref);
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'notification_preferences' }, timestamp: new Date().toISOString() });
  res.json(nextPref);
});

app.get('/api/reminders/preview', requireAuth, (req: AuthenticatedRequest, res) => {
  const scoped = buildScopedDatabase(req.user!);
  const refDate =
    typeof req.query.refDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.refDate)
      ? req.query.refDate
      : new Date().toISOString().slice(0, 10);
  const windowDays = Math.min(30, Math.max(1, Number(req.query.windowDays || 7)));
  const unitParam = typeof req.query.unit === 'string' && ['TK', 'SD', 'SMP'].includes(req.query.unit)
    ? (req.query.unit as UnitCode)
    : 'ALL';

  const sppReminders =
    req.user!.role === 'SISWA' || req.user!.role === 'GURU'
      ? []
      : evaluateSppDueReminders(scoped, refDate, windowDays, unitParam);
  const studentReminders = evaluateStudentExamTaskReminders(scoped, refDate, windowDays, unitParam);

  res.json({ refDate, windowDays, sppReminders, studentReminders });
});

app.post('/api/reminders/dispatch', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'ORANG_TUA' || req.user!.role === 'SISWA') {
    res.status(403).json({ error: 'Pengiriman pengingat massal hanya untuk Yayasan, Kepala Unit, TU, Guru, atau Wali Kelas.' });
    return;
  }

  const {
    kind = 'ALL',
    unit = 'ALL',
    channels = ['PUSH', 'EMAIL'],
    windowDays = 7,
    refDate,
    targetIds,
  } = req.body || {};

  const isTeacherOnly = req.user!.role === 'GURU' || req.user!.role === 'WALI_KELAS';
  const effectiveKind: 'ALL' | 'SPP' | 'EXAM_TASK' = isTeacherOnly
    ? 'EXAM_TASK'
    : kind === 'SPP' || kind === 'EXAM_TASK'
      ? kind
      : 'ALL';

  const db = store.getDb();
  const effectiveRefDate =
    typeof refDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(refDate)
      ? refDate
      : new Date().toISOString().slice(0, 10);
  const effectiveWindow = Math.min(30, Math.max(1, Number(windowDays || 7)));
  const unitFilter: UnitCode | 'ALL' =
    unit === 'TK' || unit === 'SD' || unit === 'SMP' ? unit : 'ALL';
  const allowedUnits = new Set<UnitCode>(req.user!.units);

  const selectedChannels: NotificationChannel[] = Array.isArray(channels) && channels.length > 0
    ? channels.filter((c): c is NotificationChannel => c === 'IN_APP' || c === 'PUSH' || c === 'EMAIL')
    : ['PUSH', 'EMAIL'];

  const targetFilter = Array.isArray(targetIds) && targetIds.length > 0 ? new Set<string>(targetIds.map(String)) : null;

  const sppList =
    effectiveKind === 'ALL' || effectiveKind === 'SPP'
      ? evaluateSppDueReminders(db, effectiveRefDate, effectiveWindow, unitFilter).filter(
          (item) => (req.user!.role === 'YAYASAN' || allowedUnits.has(item.unit)) && (!targetFilter || targetFilter.has(item.id))
        )
      : [];

  const studentList =
    effectiveKind === 'ALL' || effectiveKind === 'EXAM_TASK'
      ? evaluateStudentExamTaskReminders(db, effectiveRefDate, effectiveWindow, unitFilter).filter(
          (item) => (req.user!.role === 'YAYASAN' || allowedUnits.has(item.unit)) && (!targetFilter || targetFilter.has(item.id))
        )
      : [];

  if (!Array.isArray(db.emailLogs)) db.emailLogs = [];
  if (!Array.isArray(db.notificationPreferences)) db.notificationPreferences = [];

  const createdNotifications: SystemNotification[] = [];
  const createdEmails: EmailDispatchLog[] = [];
  let skippedEmailCount = 0;

  const getPref = (userId?: string) =>
    userId ? db.notificationPreferences!.find((p) => p.userId === userId) : undefined;

  for (const item of sppList) {
    const pref = getPref(item.recipientUserId);
    const wantsPush = pref ? pref.pushEnabled : true;
    const wantsEmail = pref ? pref.emailEnabled : true;

    if ((selectedChannels.includes('PUSH') || selectedChannels.includes('IN_APP')) && wantsPush) {
      const ntf: SystemNotification = {
        id: `ntf-spp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetRole: 'ORANG_TUA',
        targetUserId: item.recipientUserId,
        targetStudentId: item.studentId,
        unit: item.unit,
        category: 'SPP_REMINDER',
        channels: selectedChannels.includes('PUSH') ? ['IN_APP', 'PUSH'] : ['IN_APP'],
        dueDate: item.dueDate,
        referenceId: item.invoiceId,
        title: item.title,
        message: item.message,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.unshift(ntf);
      createdNotifications.push(ntf);
    }

    if (selectedChannels.includes('EMAIL')) {
      if (!wantsEmail) {
        skippedEmailCount += 1;
      } else {
        const emailEntry: EmailDispatchLog = {
          id: `eml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          recipientEmail: item.recipientEmail,
          recipientName: item.recipientName,
          recipientRole: 'ORANG_TUA',
          unit: item.unit,
          studentId: item.studentId,
          category: 'SPP_REMINDER',
          referenceId: item.invoiceId,
          subject: item.emailSubject,
          body: item.emailBody,
          status: 'TERKIRIM',
          deliveryNote: process.env.SMTP_WEBHOOK_URL
            ? 'Dikirim ke relay email eksternal & dicatat pada outbox'
            : `Terkirim melalui SISIT Mailer (${item.dueDate})`,
          sentBy: req.user!.name,
          sentAt: new Date().toISOString(),
        };
        db.emailLogs.unshift(emailEntry);
        createdEmails.push(emailEntry);
      }
    }
  }

  for (const item of studentList) {
    const pref = getPref(item.recipientUserId);
    const wantsPush = pref ? pref.pushEnabled : true;
    const wantsEmail = pref ? pref.emailEnabled : true;

    if ((selectedChannels.includes('PUSH') || selectedChannels.includes('IN_APP')) && wantsPush) {
      const ntf: SystemNotification = {
        id: `ntf-exm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetRole: item.recipientRole,
        targetUserId: item.recipientUserId,
        targetStudentId: item.studentId,
        unit: item.unit,
        category: 'EXAM_TASK_REMINDER',
        channels: selectedChannels.includes('PUSH') ? ['IN_APP', 'PUSH'] : ['IN_APP'],
        dueDate: item.dueDate,
        referenceId: item.referenceId,
        title: item.title,
        message: item.message,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.unshift(ntf);
      createdNotifications.push(ntf);
    }

    if (selectedChannels.includes('EMAIL')) {
      if (!wantsEmail) {
        skippedEmailCount += 1;
      } else {
        const emailEntry: EmailDispatchLog = {
          id: `eml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          recipientEmail: item.recipientEmail,
          recipientName: item.recipientName,
          recipientRole: item.recipientRole,
          unit: item.unit,
          studentId: item.studentId,
          category: 'EXAM_TASK_REMINDER',
          referenceId: item.referenceId,
          subject: item.emailSubject,
          body: item.emailBody,
          status: 'TERKIRIM',
          deliveryNote: process.env.SMTP_WEBHOOK_URL
            ? 'Dikirim ke relay email eksternal & dicatat pada outbox'
            : `Terkirim melalui SISIT Mailer (${item.dueDate})`,
          sentBy: req.user!.name,
          sentAt: new Date().toISOString(),
        };
        db.emailLogs.unshift(emailEntry);
        createdEmails.push(emailEntry);
      }
    }
  }

  if (process.env.SMTP_WEBHOOK_URL && createdEmails.length > 0) {
    try {
      await fetch(process.env.SMTP_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emails: createdEmails }),
      });
    } catch {
      // Keep outbox entry logged even if external relay is unreachable
    }
  }

  store.addAuditLog(
    req.user!,
    'KIRIM_PENGINGAT',
    'Notifikasi & Email',
    `Mengirim ${createdNotifications.length} notifikasi push/in-app dan ${createdEmails.length} email pengingat (${effectiveKind}).`
  );
  store.persist();
  broadcastRealtime({
    type: 'NOTIFICATION',
    payload: {
      kind: effectiveKind,
      count: createdNotifications.length,
      items: createdNotifications,
    },
    timestamp: new Date().toISOString(),
  });

  res.status(201).json({
    sentPushCount: createdNotifications.length,
    sentEmailCount: createdEmails.length,
    skippedEmailCount,
    createdNotifications,
    createdEmails,
  });
});

// --- MODUL 11, 12, 13, 14, 16: ALUMNI, SURAT, BUKU TAMU, UKS, KARTU ---
app.patch('/api/alumni/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const alm = db.alumni.find((a) => a.id === req.params.id);
  if (!alm) {
    res.status(404).json({ error: 'Data alumni tidak ditemukan.' });
    return;
  }
  Object.assign(alm, req.body);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'alumni' }, timestamp: new Date().toISOString() });
  res.json(alm);
});

app.post('/api/letters', requireAuth, (req: AuthenticatedRequest, res) => {
  const { direction, unit, counterparty, subject, category, fileSummary, dispositionTo, dispositionInstruction, dispositionDeadline, attachment } = req.body || {};
  const db = store.getDb();
  const count = db.letters.filter((l) => l.direction === direction && l.unit === unit).length + 1;
  const letterNumber =
    direction === 'KELUAR'
      ? `${String(count).padStart(3, '0')}/${String(category || 'SK').slice(0, 4).toUpperCase()}/${unit}-AH/XII/2026`
      : req.body.letterNumber || `SM-${unit}-${count}`;
  const created = {
    id: `let-${Date.now()}`,
    direction,
    unit,
    letterNumber,
    date: new Date().toISOString().slice(0, 10),
    counterparty,
    subject,
    category: category || 'Umum',
    fileSummary: fileSummary || '-',
    dispositionTo,
    dispositionInstruction,
    dispositionDeadline,
    dispositionStatus: direction === 'MASUK' ? ('BELUM_DITINDAKLANJUTI' as const) : undefined,
    signerName: direction === 'KELUAR' ? db.identity.headmasterName : undefined,
    attachment: attachment && typeof attachment.dataUrl === 'string' ? attachment : undefined,
  };
  db.letters.unshift(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'letters' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.patch('/api/letters/:id/disposition', requireAuth, (req, res) => {
  const db = store.getDb();
  const letter = db.letters.find((l) => l.id === req.params.id);
  if (!letter) {
    res.status(404).json({ error: 'Surat tidak ditemukan.' });
    return;
  }
  letter.dispositionStatus = req.body.dispositionStatus || 'SELESAI';
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'letters' }, timestamp: new Date().toISOString() });
  res.json(letter);
});

app.post('/api/guestbook', requireAuth, (req: AuthenticatedRequest, res) => {
  const { unit, visitorName, organization, purpose, targetPerson } = req.body || {};
  const db = store.getDb();
  const entry = {
    id: `gst-${Date.now()}`,
    unit,
    visitorName,
    organization: organization || 'Umum',
    purpose,
    targetPerson,
    checkInTime: new Date().toISOString(),
    receiverName: req.user!.name,
    selfCheckIn: false,
  };
  db.guestbook.unshift(entry);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'guestbook' }, timestamp: new Date().toISOString() });
  res.status(201).json(entry);
});

app.patch('/api/guestbook/:id/checkout', requireAuth, (req, res) => {
  const db = store.getDb();
  const entry = db.guestbook.find((g) => g.id === req.params.id);
  if (entry) {
    entry.checkOutTime = new Date().toISOString();
    store.persist();
    broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'guestbook' }, timestamp: new Date().toISOString() });
  }
  res.json(entry);
});

app.post('/api/uks', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const { studentId, complaint, temperature, bloodPressure, treatment, medicine, referred, referralNote, allergyNote } = req.body || {};
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  if (!req.user!.isUksOfficer && req.user!.role !== 'YAYASAN' && !(req.user!.role === 'WALI_KELAS' && req.user!.homeroomClassId === student.classId)) {
    res.status(403).json({ error: 'Akses pencatatan kesehatan UKS dibatasi hanya untuk Petugas UKS dan Wali Kelas terkait.' });
    return;
  }
  const visit = {
    id: `uks-${Date.now()}`,
    studentId,
    unit: student.unit,
    date: new Date().toISOString().slice(0, 10),
    complaint,
    temperature,
    bloodPressure,
    treatment,
    medicine,
    referred: Boolean(referred),
    referralNote,
    allergyNote,
    recordedBy: req.user!.name,
  };
  db.uksVisits.unshift(visit);
  if (visit.referred) {
    db.notifications.unshift({
      id: `ntf-uks-${Date.now()}`,
      targetRole: 'ORANG_TUA',
      targetStudentId: student.id,
      unit: student.unit,
      title: `Pemberitahuan UKS: ${student.name}`,
      message: `Ananda dirujuk oleh UKS: ${referralNote || complaint}. Mohon konfirmasi penjemputan/penanganan.`,
      read: false,
      createdAt: new Date().toISOString(),
    });
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'uks' }, timestamp: new Date().toISOString() });
  res.status(201).json(visit);
});

app.post('/api/cards/:studentId/reissue', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const student = db.students.find((s) => s.id === req.params.studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const oldToken = student.qrToken;
  student.qrToken = `SISIT-QR-${student.unit}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  student.qrIssuedAt = new Date().toISOString();
  store.addAuditLog(req.user!, 'TERBIT_ULANG_KARTU', 'Kartu Siswa', `Kartu ${student.name} diterbitkan ulang. Token lama (${oldToken}) dinonaktifkan.`);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'students' }, timestamp: new Date().toISOString() });
  res.json(student);
});

// --- MODUL 18 & 19: SILABUS & LMS ---
app.post('/api/syllabus', requireAuth, (req: AuthenticatedRequest, res) => {
  const { unit, subjectId, classId, meetingNumber, competency, topic, durationMinutes, teachingDocName } = req.body || {};
  const db = store.getDb();
  const created = {
    id: `syl-${Date.now()}`,
    unit,
    subjectId,
    classId,
    meetingNumber: Number(meetingNumber || 1),
    competency,
    topic,
    durationMinutes: Number(durationMinutes || 90),
    teachingDocName,
  };
  db.syllabus.push(created);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'syllabus' }, timestamp: new Date().toISOString() });
  res.status(201).json(created);
});

app.post('/api/lms/courses/:id/materials', requireAuth, (req, res) => {
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Kursus tidak ditemukan.' });
    return;
  }
  const { title, type, urlOrSummary, syllabusItemId } = req.body || {};
  const material = {
    id: `mat-${Date.now()}`,
    syllabusItemId,
    title,
    type: type || 'PDF',
    urlOrSummary,
    openedByStudentIds: [],
  };
  course.materials.push(material);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'lms' }, timestamp: new Date().toISOString() });
  res.status(201).json(material);
});

app.post('/api/lms/courses/:id/materials/:matId/open', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  const mat = course?.materials.find((m) => m.id === req.params.matId);
  const studentId = req.user!.linkedStudentIds?.[0];
  if (mat && studentId && !mat.openedByStudentIds.includes(studentId)) {
    mat.openedByStudentIds.push(studentId);
    store.persist();
    broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'lms' }, timestamp: new Date().toISOString() });
  }
  res.json({ ok: true });
});

app.post('/api/lms/courses/:id/assignments', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canEditGrades(req.user!) && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Hanya guru atau pengelola akademik yang dapat membuat tugas LMS.' });
    return;
  }
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Kursus tidak ditemukan.' });
    return;
  }
  const { title, dueDate, description, notifyStudents = true } = req.body || {};
  if (!title || !dueDate) {
    res.status(400).json({ error: 'Judul tugas dan tanggal tenggat wajib diisi.' });
    return;
  }
  const created = {
    id: `asg-${Date.now()}`,
    title: String(title).trim(),
    dueDate: String(dueDate).slice(0, 10),
    description: String(description || 'Kerjakan dan kumpulkan melalui menu LMS.').trim(),
    submissions: [],
  };
  course.assignments.push(created);

  const notified: SystemNotification[] = [];
  if (notifyStudents) {
    const classStudents = db.students.filter((st) => st.status === 'AKTIF' && st.classId === course.classId);
    for (const st of classStudents) {
      const studentUser = db.users.find(
        (u) => u.role === 'SISWA' && (u.linkedStudentIds || []).includes(st.id)
      );
      const ntf: SystemNotification = {
        id: `ntf-asg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        targetRole: st.unit === 'TK' ? 'ORANG_TUA' : 'SISWA',
        targetUserId: studentUser?.id,
        targetStudentId: st.id,
        unit: course.unit,
        category: 'EXAM_TASK_REMINDER',
        channels: ['IN_APP', 'PUSH'],
        dueDate: created.dueDate,
        referenceId: created.id,
        title: `Tugas Baru (${course.title}): ${created.title}`,
        message: `Tenggat pengumpulan ${created.dueDate}. Segera cek modul Silabus & LMS.`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.unshift(ntf);
      notified.push(ntf);
    }
  }

  store.persist();
  broadcastRealtime({
    type: notified.length > 0 ? 'NOTIFICATION' : 'STATE_UPDATED',
    payload: notified.length > 0 ? { kind: 'EXAM_TASK', items: notified } : { entity: 'lms' },
    timestamp: new Date().toISOString(),
  });
  res.status(201).json(created);
});

app.patch('/api/lms/courses/:id/exams/:exmId/schedule', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canEditGrades(req.user!) && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Hanya guru atau pengelola akademik yang dapat menjadwalkan ujian.' });
    return;
  }
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  const exam = course?.exams.find((e) => e.id === req.params.exmId);
  if (!course || !exam) {
    res.status(404).json({ error: 'Ujian LMS tidak ditemukan.' });
    return;
  }
  const { scheduledDate } = req.body || {};
  if (!scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate))) {
    res.status(400).json({ error: 'Tanggal jadwal ujian wajib berformat YYYY-MM-DD.' });
    return;
  }
  exam.scheduledDate = String(scheduledDate);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'lms' }, timestamp: new Date().toISOString() });
  res.json(exam);
});

app.post('/api/lms/courses/:id/assignments/:asgId/submit', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  const asg = course?.assignments.find((a) => a.id === req.params.asgId);
  const studentId = req.user!.linkedStudentIds?.[0];
  if (!course || !asg || !studentId) {
    res.status(400).json({ error: 'Data pengumpulan tugas tidak valid.' });
    return;
  }
  const existing = asg.submissions.find((s) => s.studentId === studentId);
  if (existing) {
    existing.answerText = String(req.body.answerText || '');
    existing.submittedAt = new Date().toISOString();
  } else {
    asg.submissions.push({
      studentId,
      answerText: String(req.body.answerText || ''),
      submittedAt: new Date().toISOString(),
    });
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'lms' }, timestamp: new Date().toISOString() });
  res.json({ ok: true });
});

app.patch('/api/lms/courses/:id/assignments/:asgId/grade', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!canEditGrades(req.user!) && req.user!.role !== 'YAYASAN') {
    res.status(403).json({ error: 'Hanya guru yang berhak menilai tugas.' });
    return;
  }
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  const asg = course?.assignments.find((a) => a.id === req.params.asgId);
  const { studentId, score, feedback } = req.body || {};
  const sub = asg?.submissions.find((s) => s.studentId === studentId);
  if (!course || !sub) {
    res.status(404).json({ error: 'Pengumpulan siswa tidak ditemukan.' });
    return;
  }
  sub.score = Number(score);
  sub.feedback = feedback;

  // Auto-flow score into Modul 5 GradeRecord
  if (course.unit === 'SD' || course.unit === 'SMP') {
    const existingGrade = db.grades.find((g) => g.studentId === studentId && g.subjectId === course.subjectId);
    const weights = db.gradeWeights.find((w) => w.unit === course.unit) || { unit: course.unit, tugas: 25, ulangan: 25, uts: 25, uas: 25 };
    if (existingGrade) {
      existingGrade.tugas = Number(score);
      existingGrade.finalScore = computeFinalGrade(existingGrade, weights);
    }
  }
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'lms' }, timestamp: new Date().toISOString() });
  res.json(sub);
});

app.post('/api/lms/courses/:id/exams/:exmId/submit', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  const exam = course?.exams.find((e) => e.id === req.params.exmId);
  const studentId = req.user!.linkedStudentIds?.[0];
  if (!course || !exam || !studentId) {
    res.status(400).json({ error: 'Data ujian tidak valid.' });
    return;
  }
  const answers = req.body?.answers || {};
  const { objectiveScore } = gradeObjectiveExam(exam, answers);
  const attempt = {
    studentId,
    answers,
    objectiveScore,
    essayScore: 0,
    totalScore: objectiveScore,
    submittedAt: new Date().toISOString(),
  };
  const existingIdx = exam.attempts.findIndex((a) => a.studentId === studentId);
  if (existingIdx >= 0) exam.attempts[existingIdx] = attempt;
  else exam.attempts.push(attempt);

  // Auto-flow exam score into Modul 5 Ulangan column
  if (course.unit === 'SD' || course.unit === 'SMP') {
    const weights = db.gradeWeights.find((w) => w.unit === course.unit) || { unit: course.unit, tugas: 25, ulangan: 25, uts: 25, uas: 25 };
    const existingGrade = db.grades.find((g) => g.studentId === studentId && g.subjectId === course.subjectId);
    if (existingGrade) {
      existingGrade.ulangan = attempt.totalScore;
      existingGrade.finalScore = computeFinalGrade(existingGrade, weights);
    } else {
      db.grades.push({
        id: `grd-lms-${Date.now()}`,
        unit: course.unit,
        studentId,
        classId: course.classId,
        subjectId: course.subjectId,
        semester: 'Ganjil 2026/2027',
        tugas: 85,
        ulangan: attempt.totalScore,
        uts: 85,
        uas: 85,
        finalScore: computeFinalGrade({ tugas: 85, ulangan: attempt.totalScore, uts: 85, uas: 85 }, weights),
        description: 'Nilai terhubung otomatis dari ujian LMS.',
        attitude: 'Baik',
        homeroomNote: 'Terus pertahankan capaian belajar.',
        verifiedByHomeroom: false,
        published: false,
      });
    }
  }

  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'lms' }, timestamp: new Date().toISOString() });
  res.json(attempt);
});

app.post('/api/lms/courses/:id/forum', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = store.getDb();
  const course = db.lmsCourses.find((c) => c.id === req.params.id);
  if (!course || !req.body?.message) {
    res.status(400).json({ error: 'Pesan forum tidak valid.' });
    return;
  }
  const post = {
    id: `frm-${Date.now()}`,
    authorName: req.user!.name,
    authorRole: req.user!.role,
    message: String(req.body.message).trim(),
    createdAt: new Date().toISOString(),
  };
  course.forumPosts.push(post);
  store.persist();
  broadcastRealtime({ type: 'STATE_UPDATED', payload: { entity: 'lms' }, timestamp: new Date().toISOString() });
  res.status(201).json(post);
});

app.get('/api/backup', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!['YAYASAN', 'KEPALA_UNIT', 'TU'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Ekspor cadangan data hanya untuk Yayasan, Kepala Unit, atau TU.' });
    return;
  }
  const scoped = req.user!.role === 'YAYASAN' ? store.getDb() : buildScopedDatabase(req.user!);
  res.json({ exportedAt: new Date().toISOString(), data: scoped });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build belum tersedia.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SISIT server listening on http://localhost:${PORT}`);
  });
}

export { app };
export default app;

if (!isVercel) {
  startServer();
}
