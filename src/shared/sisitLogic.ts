import type {
  ExpenseCategory,
  ExpenseRecord,
  GradeRecord,
  Invoice,
  PaymentRecord,
  ScheduleSlot,
  SisitDatabase,
  Student,
  UnitCode,
  UnitGradeWeights,
  UserAccount,
  ModuleKey,
  LmsCourse,
  SystemNotification,
} from './types';

/**
 * Notifikasi yang memang ditujukan ke pengguna ini: penerima langsung,
 * siaran peran, atau tanpa target. Untuk Orang Tua/Siswa, notifikasi yang
 * menyebut siswa tertentu hanya tampil bila siswa itu terhubung ke akunnya.
 * Duplikat persis (judul + isi + siswa sama) ditampilkan sekali.
 */
export function notificationsForUser(
  notifications: SystemNotification[],
  user: UserAccount
): SystemNotification[] {
  const linked = user.linkedStudentIds || [];
  const seen = new Set<string>();
  return notifications.filter((n) => {
    const addressed =
      n.targetUserId === user.id ||
      (!n.targetUserId && (!n.targetRole || n.targetRole === user.role));
    if (!addressed) return false;
    if (
      (user.role === 'ORANG_TUA' || user.role === 'SISWA') &&
      n.targetStudentId &&
      !linked.includes(n.targetStudentId)
    ) {
      return false;
    }
    const key = `${n.title}|${n.message}|${n.targetStudentId || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((part) => Number(part));
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function detectScheduleConflict(
  candidate: Omit<ScheduleSlot, 'id'> & { id?: string },
  existing: ScheduleSlot[]
): { conflict: boolean; reason?: string; conflictingSlot?: ScheduleSlot } {
  const candStart = timeToMinutes(candidate.startTime);
  const candEnd = timeToMinutes(candidate.endTime);
  if (candStart < 0 || candEnd <= candStart) {
    return { conflict: true, reason: 'Jam selesai harus lebih besar dari jam mulai.' };
  }

  for (const slot of existing) {
    if (candidate.id && slot.id === candidate.id) continue;
    if (slot.day !== candidate.day) continue;

    const slotStart = timeToMinutes(slot.startTime);
    const slotEnd = timeToMinutes(slot.endTime);
    const overlaps = candStart < slotEnd && candEnd > slotStart;
    if (!overlaps) continue;

    if (slot.teacherId === candidate.teacherId) {
      return {
        conflict: true,
        reason: `Bentrok jadwal guru pada hari ${slot.day} (${slot.startTime}-${slot.endTime}).`,
        conflictingSlot: slot,
      };
    }
    if (slot.unit === candidate.unit && slot.classId === candidate.classId) {
      return {
        conflict: true,
        reason: `Bentrok jadwal kelas pada hari ${slot.day} (${slot.startTime}-${slot.endTime}).`,
        conflictingSlot: slot,
      };
    }
    if (slot.unit === candidate.unit && slot.room.trim().toLowerCase() === candidate.room.trim().toLowerCase()) {
      return {
        conflict: true,
        reason: `Ruangan ${slot.room} sudah terpakai pada hari ${slot.day} (${slot.startTime}-${slot.endTime}).`,
        conflictingSlot: slot,
      };
    }
  }

  return { conflict: false };
}

export function computeFinalGrade(
  scores: Pick<GradeRecord, 'tugas' | 'ulangan' | 'uts' | 'uas'>,
  weights: UnitGradeWeights
): number {
  const totalWeight = weights.tugas + weights.ulangan + weights.uts + weights.uas;
  if (totalWeight <= 0) return 0;
  const weighted =
    scores.tugas * weights.tugas +
    scores.ulangan * weights.ulangan +
    scores.uts * weights.uts +
    scores.uas * weights.uas;
  return Math.round((weighted / totalWeight) * 10) / 10;
}

export function canAccessModule(user: UserAccount, moduleKey: ModuleKey): boolean {
  if (!user.active) return false;
  if (user.role === 'YAYASAN') return true;
  if (moduleKey === 'uks' && user.isUksOfficer) return true;
  return user.permissions.includes(moduleKey);
}

export function filterByUnitScope<T extends { unit: UnitCode | 'ALL' }>(
  items: T[],
  user: UserAccount
): T[] {
  if (user.role === 'YAYASAN') return items;
  return items.filter((item) => item.unit === 'ALL' || user.units.includes(item.unit));
}

export function canAccessUksRecord(
  user: UserAccount,
  student: Student
): boolean {
  if (!user.active) return false;
  if (user.isUksOfficer) return true;
  if (user.role === 'WALI_KELAS' && user.homeroomClassId === student.classId) return true;
  if (user.role === 'ORANG_TUA' && (user.linkedStudentIds || []).includes(student.id)) return true;
  return false;
}

export function canEditGrades(user: UserAccount): boolean {
  return user.active && (user.role === 'GURU' || user.role === 'WALI_KELAS' || user.role === 'KEPALA_UNIT');
}

export function canApproveWaiver(user: UserAccount): boolean {
  return user.active && user.role === 'YAYASAN';
}

export interface MigrationRowInput {
  nis: string;
  nisn: string;
  name: string;
  unit: string;
  className: string;
  parentName: string;
  parentEmail: string;
}

export interface MigrationValidationResult {
  validRows: MigrationRowInput[];
  issues: Array<{ rowNumber: number; field: string; message: string }>;
}

export function parseCsvLines(csvText: string): MigrationRowInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIndex = lines[0].toLowerCase().includes('nis') ? 1 : 0;
  return lines.slice(startIndex).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    return {
      nis: cols[0] || '',
      nisn: cols[1] || '',
      name: cols[2] || '',
      unit: (cols[3] || '').toUpperCase(),
      className: cols[4] || '',
      parentName: cols[5] || '',
      parentEmail: cols[6] || '',
    };
  });
}

export function validateMigrationRows(
  rows: MigrationRowInput[],
  existingStudents: Student[],
  validClassNamesByUnit: Record<UnitCode, string[]>
): MigrationValidationResult {
  const issues: Array<{ rowNumber: number; field: string; message: string }> = [];
  const validRows: MigrationRowInput[] = [];

  const seenNis = new Set(existingStudents.map((s) => s.nis.trim()).filter(Boolean));
  const seenNisn = new Set(existingStudents.map((s) => s.nisn.trim()).filter(Boolean));
  const seenNameUnit = new Set(
    existingStudents.map((s) => `${s.name.trim().toLowerCase()}::${s.unit}`)
  );

  rows.forEach((row, idx) => {
    const rowNumber = idx + 1;
    let hasError = false;

    if (!row.name) {
      issues.push({ rowNumber, field: 'name', message: 'Nama siswa kosong.' });
      hasError = true;
    }
    if (row.unit !== 'TK' && row.unit !== 'SD' && row.unit !== 'SMP') {
      issues.push({ rowNumber, field: 'unit', message: `Unit "${row.unit}" tidak valid (harus TK/SD/SMP).` });
      hasError = true;
    } else {
      const allowedClasses = validClassNamesByUnit[row.unit as UnitCode] || [];
      if (!row.className) {
        issues.push({ rowNumber, field: 'className', message: 'Siswa belum memiliki kelas/rombel.' });
        hasError = true;
      } else if (allowedClasses.length > 0 && !allowedClasses.includes(row.className)) {
        issues.push({
          rowNumber,
          field: 'className',
          message: `Kelas "${row.className}" tidak terdaftar di unit ${row.unit}.`,
        });
        hasError = true;
      }
    }

    if (!row.nis) {
      issues.push({ rowNumber, field: 'nis', message: 'NIS wajib diisi.' });
      hasError = true;
    } else if (seenNis.has(row.nis)) {
      issues.push({ rowNumber, field: 'nis', message: `NIS ganda terdeteksi: ${row.nis}.` });
      hasError = true;
    }

    if (row.nisn && seenNisn.has(row.nisn)) {
      issues.push({ rowNumber, field: 'nisn', message: `NISN ganda terdeteksi: ${row.nisn}.` });
      hasError = true;
    }

    const nameKey = `${row.name.trim().toLowerCase()}::${row.unit}`;
    if (row.name && seenNameUnit.has(nameKey)) {
      issues.push({
        rowNumber,
        field: 'name',
        message: `Kemungkinan nama siswa ganda di unit ${row.unit}: ${row.name}.`,
      });
      hasError = true;
    }

    if (!row.parentName || !row.parentEmail) {
      issues.push({
        rowNumber,
        field: 'parent',
        message: 'Data orang tua/wali belum lengkap (nama dan email wajib tertaut).',
      });
      hasError = true;
    }

    if (!hasError) {
      seenNis.add(row.nis);
      if (row.nisn) seenNisn.add(row.nisn);
      seenNameUnit.add(nameKey);
      validRows.push(row);
    }
  });

  return { validRows, issues };
}

export function gradeObjectiveExam(
  exam: LmsCourse['exams'][number],
  answers: Record<string, string | number>
): { objectiveScore: number; maxObjectivePoints: number } {
  let objectiveScore = 0;
  let maxObjectivePoints = 0;

  for (const q of exam.questions) {
    if (q.type === 'PG') {
      maxObjectivePoints += q.points;
      const chosen = answers[q.id];
      if (typeof chosen === 'number' && chosen === q.correctIndex) {
        objectiveScore += q.points;
      }
    }
  }

  return { objectiveScore, maxObjectivePoints };
}

export function verifyStudentQrToken(
  token: string,
  students: Student[]
): { valid: boolean; student?: Student; reason?: string } {
  const trimmed = token.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Kode QR kosong.' };
  }
  const found = students.find((s) => s.qrToken === trimmed);
  if (!found) {
    return {
      valid: false,
      reason: 'Token QR tidak dikenali atau sudah dinonaktifkan karena cetak ulang kartu.',
    };
  }
  if (found.status !== 'AKTIF') {
    return { valid: false, reason: `Status siswa ${found.name} tidak aktif (${found.status}).` };
  }
  return { valid: true, student: found };
}

export type GlobalSearchCategory = 'STUDENT' | 'TEACHER' | 'FINANCE';

export interface GlobalSearchResult {
  id: string;
  category: GlobalSearchCategory;
  title: string;
  subtitle: string;
  unitLabel: string;
  targetModule: ModuleKey;
  targetSubTab?: string;
  searchQuery?: string;
  studentId?: string;
}

function formatRupiahPure(amount: number): string {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(amount);
}

export function searchWorkspaceRecords(
  db: SisitDatabase,
  user: UserAccount,
  activeUnit: UnitCode | 'ALL',
  rawQuery: string,
  maxTotal = 12
): GlobalSearchResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query || !user.active) return [];

  const unitMatch = (unit: UnitCode) => activeUnit === 'ALL' || unit === activeUnit;
  const results: GlobalSearchResult[] = [];

  const canSeeStudents =
    canAccessModule(user, 'master') ||
    canAccessModule(user, 'nilai_tahfidz') ||
    canAccessModule(user, 'jadwal_absensi') ||
    canAccessModule(user, 'portal_ortu') ||
    canAccessModule(user, 'keuangan') ||
    canAccessModule(user, 'kartu_siswa') ||
    canAccessModule(user, 'uks') ||
    canAccessModule(user, 'kesiswaan');

  if (canSeeStudents) {
    const studentTargetModule: ModuleKey =
      user.role === 'ORANG_TUA'
        ? 'portal_ortu'
        : canAccessModule(user, 'master')
          ? 'master'
          : canAccessModule(user, 'nilai_tahfidz')
            ? 'nilai_tahfidz'
            : canAccessModule(user, 'jadwal_absensi')
              ? 'jadwal_absensi'
              : canAccessModule(user, 'kartu_siswa')
                ? 'kartu_siswa'
                : canAccessModule(user, 'kesiswaan')
                  ? 'kesiswaan'
                  : 'dashboard';

    const studentMatches: GlobalSearchResult[] = [];
    for (const st of db.students) {
      if (!unitMatch(st.unit)) continue;
      if ((user.role === 'ORANG_TUA' || user.role === 'SISWA') && !(user.linkedStudentIds || []).includes(st.id)) {
        continue;
      }
      if (user.role !== 'YAYASAN' && !user.units.includes(st.unit) && !(user.linkedStudentIds || []).includes(st.id)) {
        continue;
      }
      const cls = db.classrooms.find((c) => c.id === st.classId);
      const haystack = `${st.name} ${st.nis} ${st.nisn} ${st.parentName} ${cls?.name || ''}`.toLowerCase();
      if (haystack.includes(query)) {
        studentMatches.push({
          id: `student-${st.id}`,
          category: 'STUDENT',
          title: st.name,
          subtitle: `NIS ${st.nis} · ${cls?.name || '-'} · ${st.status}`,
          unitLabel: st.unit,
          targetModule: studentTargetModule,
          targetSubTab: studentTargetModule === 'master' ? 'siswa' : undefined,
          searchQuery: st.name,
          studentId: st.id,
        });
      }
    }
    results.push(...studentMatches.slice(0, 5));
  }

  const canSeeTeachers =
    canAccessModule(user, 'guru_pegawai') ||
    canAccessModule(user, 'master') ||
    canAccessModule(user, 'kalender_mapel') ||
    canAccessModule(user, 'jadwal_absensi') ||
    canAccessModule(user, 'silabus_lms') ||
    canAccessModule(user, 'dashboard');

  if (canSeeTeachers) {
    const teacherTargetModule: ModuleKey = canAccessModule(user, 'guru_pegawai')
      ? 'guru_pegawai'
      : canAccessModule(user, 'master')
        ? 'master'
        : canAccessModule(user, 'kalender_mapel')
          ? 'kalender_mapel'
          : canAccessModule(user, 'jadwal_absensi')
            ? 'jadwal_absensi'
            : canAccessModule(user, 'silabus_lms')
              ? 'silabus_lms'
              : 'dashboard';

    const teacherMatches: GlobalSearchResult[] = [];
    for (const t of db.teachers) {
      if (activeUnit !== 'ALL' && !t.units.includes(activeUnit)) continue;
      if (user.role !== 'YAYASAN' && !t.units.some((u) => user.units.includes(u))) continue;

      const subjectNames = t.subjectIds
        .map((id) => db.subjects.find((s) => s.id === id)?.name || '')
        .filter(Boolean)
        .join(', ');
      const haystack = `${t.name} ${t.nip} ${t.email} ${t.position || ''} ${t.staffType || ''} ${t.employmentStatus} ${subjectNames}`.toLowerCase();
      if (haystack.includes(query)) {
        teacherMatches.push({
          id: `teacher-${t.id}`,
          category: 'TEACHER',
          title: t.name,
          subtitle: `NIP ${t.nip} · ${t.position || subjectNames || t.employmentStatus}`,
          unitLabel: t.units.join('/'),
          targetModule: teacherTargetModule,
          targetSubTab: teacherTargetModule === 'master' ? 'guru' : undefined,
          searchQuery: t.name,
        });
      }
    }
    results.push(...teacherMatches.slice(0, 4));
  }

  const canSeeFinance = canAccessModule(user, 'keuangan') || user.role === 'ORANG_TUA';
  if (canSeeFinance) {
    const financeTargetModule: ModuleKey = user.role === 'ORANG_TUA' ? 'portal_ortu' : 'keuangan';
    const financeMatches: GlobalSearchResult[] = [];

    for (const inv of db.invoices) {
      if (!unitMatch(inv.unit)) continue;
      if (user.role === 'ORANG_TUA' && !(user.linkedStudentIds || []).includes(inv.studentId)) continue;
      if (user.role !== 'YAYASAN' && user.role !== 'ORANG_TUA' && !user.units.includes(inv.unit)) continue;

      const st = db.students.find((s) => s.id === inv.studentId);
      const net = Math.max(0, inv.amount - inv.discountAmount);
      const haystack = `${inv.invoiceNumber} ${inv.category} ${inv.monthLabel} ${inv.status} ${st?.name || ''} ${st?.nis || ''}`.toLowerCase();
      if (haystack.includes(query)) {
        financeMatches.push({
          id: `invoice-${inv.id}`,
          category: 'FINANCE',
          title: `${inv.invoiceNumber} · ${st?.name || inv.studentId}`,
          subtitle: `${inv.category} (${inv.monthLabel}) · ${formatRupiahPure(net)} · ${inv.status}`,
          unitLabel: inv.unit,
          targetModule: financeTargetModule,
          targetSubTab: financeTargetModule === 'keuangan' ? 'tagihan' : undefined,
          searchQuery: inv.invoiceNumber,
          studentId: inv.studentId,
        });
      }
    }

    for (const pay of db.payments) {
      if (!unitMatch(pay.unit)) continue;
      if (user.role === 'ORANG_TUA' && !(user.linkedStudentIds || []).includes(pay.studentId)) continue;
      if (user.role !== 'YAYASAN' && user.role !== 'ORANG_TUA' && !user.units.includes(pay.unit)) continue;

      const st = db.students.find((s) => s.id === pay.studentId);
      const haystack = `${pay.receiptNumber} ${pay.method} ${pay.date} ${pay.note || ''} ${st?.name || ''} ${st?.nis || ''}`.toLowerCase();
      if (haystack.includes(query)) {
        financeMatches.push({
          id: `payment-${pay.id}`,
          category: 'FINANCE',
          title: `${pay.receiptNumber} · ${st?.name || pay.studentId}`,
          subtitle: `Kuitansi ${pay.method} (${pay.date}) · ${formatRupiahPure(pay.amount)}`,
          unitLabel: pay.unit,
          targetModule: financeTargetModule,
          targetSubTab: financeTargetModule === 'keuangan' ? 'pembayaran' : undefined,
          searchQuery: pay.receiptNumber,
          studentId: pay.studentId,
        });
      }
    }

    results.push(...financeMatches.slice(0, 5));
  }

  return results.slice(0, maxTotal);
}

const NEW_MODULE_ROLE_DEFAULTS: Record<string, ModuleKey[]> = {
  YAYASAN: ['kalender_akademik', 'kalender_mapel', 'manajemen_pengguna', 'guru_pegawai', 'laporan_dokumen', 'notifikasi', 'keislaman'],
  KEPALA_UNIT: ['kalender_akademik', 'kalender_mapel', 'manajemen_pengguna', 'guru_pegawai', 'laporan_dokumen', 'notifikasi', 'keislaman'],
  TU: ['kalender_akademik', 'kalender_mapel', 'guru_pegawai', 'laporan_dokumen', 'notifikasi'],
  GURU: ['kalender_akademik', 'kalender_mapel', 'notifikasi', 'keislaman'],
  WALI_KELAS: ['kalender_akademik', 'kalender_mapel', 'laporan_dokumen', 'notifikasi', 'keislaman'],
  SISWA: ['kalender_akademik', 'kalender_mapel', 'notifikasi', 'keislaman'],
  ORANG_TUA: ['kalender_akademik', 'kalender_mapel', 'notifikasi'],
};

export function getDefaultNewModulePermissions(role: UserAccount['role']): ModuleKey[] {
  return NEW_MODULE_ROLE_DEFAULTS[role] || ['kalender_akademik', 'notifikasi'];
}

export function formatPpdbRegistrationNumber(
  unit: UnitCode,
  channel: 'ONLINE' | 'OFFLINE',
  sequence: number
): string {
  const seq = String(Math.max(1, sequence)).padStart(3, '0');
  return channel === 'OFFLINE' ? `PPDB-${unit}-OFF-2027-${seq}` : `PPDB-${unit}-2027-${seq}`;
}

export interface CalendarGridCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function buildMonthCalendarGrid(year: number, monthIndex0: number): CalendarGridCell[] {
  const firstDay = new Date(Date.UTC(year, monthIndex0, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - startOffset + 1;
    const d = new Date(Date.UTC(year, monthIndex0, dayOffset));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    cells.push({
      dateStr: `${y}-${m}-${day}`,
      dayNumber: d.getUTCDate(),
      inCurrentMonth: dayOffset >= 1 && dayOffset <= daysInMonth,
    });
  }
  return cells;
}

export function calculateTeacherWeeklyLoad(
  teacherId: string,
  schedules: ScheduleSlot[]
): { sessions: number; totalMinutes: number; totalJp: number } {
  const slots = schedules.filter((s) => s.teacherId === teacherId);
  let totalMinutes = 0;
  for (const s of slots) {
    const start = timeToMinutes(s.startTime);
    const end = timeToMinutes(s.endTime);
    if (start >= 0 && end > start) {
      totalMinutes += end - start;
    }
  }
  const totalJp = Math.round((totalMinutes / 45) * 10) / 10;
  return {
    sessions: slots.length,
    totalMinutes,
    totalJp,
  };
}

const ID_MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatYearMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!yStr || Number.isNaN(m) || m < 1 || m > 12) return ym;
  return `${ID_MONTH_SHORT[m - 1]} ${yStr}`;
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  monthLabel: string;
  masuk: number;
  keluar: number;
  saldo: number;
}

export function buildMonthlyCashflowSeries(
  payments: PaymentRecord[],
  expenses: ExpenseRecord[],
  activeUnit: UnitCode | 'ALL'
): MonthlyCashflowPoint[] {
  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const buckets = new Map<string, { masuk: number; keluar: number }>();

  for (const p of payments) {
    if (!unitMatch(p.unit)) continue;
    const key = (p.date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const current = buckets.get(key) || { masuk: 0, keluar: 0 };
    current.masuk += p.amount;
    buckets.set(key, current);
  }

  for (const e of expenses) {
    if (!unitMatch(e.unit)) continue;
    const key = (e.date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const current = buckets.get(key) || { masuk: 0, keluar: 0 };
    current.keluar += e.amount;
    buckets.set(key, current);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => ({
      monthKey,
      monthLabel: formatYearMonthLabel(monthKey),
      masuk: val.masuk,
      keluar: val.keluar,
      saldo: val.masuk - val.keluar,
    }));
}

export interface SppTargetRealizationPoint {
  unit: UnitCode;
  label: string;
  target: number;
  realisasi: number;
  sisa: number;
  persentase: number;
}

export function buildSppTargetVsRealization(
  invoices: Invoice[],
  activeUnit: UnitCode | 'ALL'
): SppTargetRealizationPoint[] {
  const units: UnitCode[] = activeUnit === 'ALL' ? ['TK', 'SD', 'SMP'] : [activeUnit];
  return units.map((unit) => {
    const unitInvoices = invoices.filter((inv) => inv.unit === unit && inv.category.toLowerCase().includes('spp'));
    const target = unitInvoices.reduce((sum, inv) => sum + Math.max(0, inv.amount - inv.discountAmount), 0);
    const realisasi = unitInvoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
    const sisa = Math.max(0, target - realisasi);
    const persentase = target > 0 ? Math.min(100, Math.round((realisasi / target) * 1000) / 10) : 0;
    return {
      unit,
      label: `Unit ${unit}`,
      target,
      realisasi,
      sisa,
      persentase,
    };
  });
}

export interface ExpenseCategoryPoint {
  category: ExpenseCategory;
  amount: number;
  count: number;
  percentage: number;
}

export function buildExpenseCategoryBreakdown(
  expenses: ExpenseRecord[],
  activeUnit: UnitCode | 'ALL'
): ExpenseCategoryPoint[] {
  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const filtered = expenses.filter((e) => unitMatch(e.unit));
  const total = filtered.reduce((sum, e) => sum + e.amount, 0);

  const grouped = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const exp of filtered) {
    const cur = grouped.get(exp.category) || { amount: 0, count: 0 };
    cur.amount += exp.amount;
    cur.count += 1;
    grouped.set(exp.category, cur);
  }

  return Array.from(grouped.entries())
    .map(([category, val]) => ({
      category,
      amount: val.amount,
      count: val.count,
      percentage: total > 0 ? Math.round((val.amount / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export type ReminderUrgency = 'TERLAMBAT' | 'HARI_INI' | 'MENDATANG';

export interface SppReminderCandidate {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  unit: UnitCode;
  category: string;
  monthLabel: string;
  dueDate: string;
  daysRemaining: number;
  urgency: ReminderUrgency;
  remainingAmount: number;
  recipientUserId?: string;
  recipientName: string;
  recipientEmail: string;
  title: string;
  message: string;
  emailSubject: string;
  emailBody: string;
}

export interface StudentExamTaskReminderCandidate {
  id: string;
  referenceId: string;
  itemType: 'TUGAS' | 'UJIAN_LMS' | 'JADWAL_UJIAN';
  studentId: string;
  studentName: string;
  unit: UnitCode;
  className: string;
  subjectName: string;
  itemTitle: string;
  dueDate: string;
  daysRemaining: number;
  urgency: ReminderUrgency;
  recipientUserId?: string;
  recipientRole: 'SISWA' | 'ORANG_TUA';
  recipientName: string;
  recipientEmail: string;
  title: string;
  message: string;
  emailSubject: string;
  emailBody: string;
}

export function diffDaysFromRef(targetDateStr: string, refDateStr: string): number {
  const parseUtc = (s: string) => {
    const clean = (s || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return NaN;
    const [y, m, d] = clean.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const targetMs = parseUtc(targetDateStr);
  const refMs = parseUtc(refDateStr);
  if (Number.isNaN(targetMs) || Number.isNaN(refMs)) return 9999;
  return Math.round((targetMs - refMs) / 86_400_000);
}

export function formatReminderCountdownLabel(daysRemaining: number): string {
  if (daysRemaining < 0) return `Terlambat ${Math.abs(daysRemaining)} hari`;
  if (daysRemaining === 0) return 'Jatuh Tempo Hari Ini';
  if (daysRemaining === 1) return 'Besok (H-1)';
  return `H-${daysRemaining}`;
}

function classifyUrgency(daysRemaining: number): ReminderUrgency {
  if (daysRemaining < 0) return 'TERLAMBAT';
  if (daysRemaining === 0) return 'HARI_INI';
  return 'MENDATANG';
}

export function evaluateSppDueReminders(
  db: SisitDatabase,
  refDateStr: string,
  windowDays = 7,
  unitFilter: UnitCode | 'ALL' = 'ALL'
): SppReminderCandidate[] {
  const candidates: SppReminderCandidate[] = [];

  for (const inv of db.invoices) {
    if (inv.status === 'LUNAS') continue;
    if (unitFilter !== 'ALL' && inv.unit !== unitFilter) continue;

    const student = db.students.find((s) => s.id === inv.studentId);
    if (!student || student.status !== 'AKTIF') continue;

    const remainingAmount = Math.max(0, inv.amount - inv.discountAmount - inv.paidAmount);
    if (remainingAmount <= 0) continue;

    const daysRemaining = diffDaysFromRef(inv.dueDate, refDateStr);
    if (daysRemaining > windowDays) continue;

    const parentUser = db.users.find(
      (u) =>
        u.role === 'ORANG_TUA' &&
        u.active &&
        ((u.linkedStudentIds || []).includes(student.id) ||
          u.email.toLowerCase() === student.parentEmail.toLowerCase())
    );
    const pref = parentUser
      ? (db.notificationPreferences || []).find((p) => p.userId === parentUser.id)
      : undefined;
    const recipientEmail = pref?.emailAddress || parentUser?.email || student.parentEmail;
    const recipientName = parentUser?.name || student.parentName;
    const countdown = formatReminderCountdownLabel(daysRemaining);
    const urgency = classifyUrgency(daysRemaining);

    const title =
      urgency === 'TERLAMBAT'
        ? `Tunggakan ${inv.category} Lewat Jatuh Tempo (${student.name})`
        : `Pengingat ${inv.category} (${countdown}) — ${student.name}`;
    const message = `${inv.invoiceNumber} (${inv.monthLabel}) sisa ${formatRupiahPure(remainingAmount)} jatuh tempo ${inv.dueDate}.`;
    const emailSubject = `[${db.identity.schoolName}] ${title}`;
    const emailBody = [
      `Assalamualaikum Wr. Wb. ${recipientName},`,
      '',
      `Kami mengingatkan tenggat pembayaran ${inv.category} (${inv.monthLabel}) untuk ananda ${student.name} (Unit ${student.unit}, NIS ${student.nis}):`,
      `- Nomor Tagihan: ${inv.invoiceNumber}`,
      `- Sisa Tagihan: ${formatRupiahPure(remainingAmount)}`,
      `- Tanggal Jatuh Tempo: ${inv.dueDate} (${countdown})`,
      '',
      `Mohon dapat menyelesaikan pembayaran melalui rekening sekolah atau loket Tata Usaha Unit ${student.unit}.`,
      `Terima kasih atas perhatian Bapak/Ibu.`,
      '',
      `Wassalamualaikum Wr. Wb.`,
      db.identity.schoolName,
    ].join('\n');

    candidates.push({
      id: `rem-spp-${inv.id}`,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      studentId: student.id,
      studentName: student.name,
      unit: student.unit,
      category: inv.category,
      monthLabel: inv.monthLabel,
      dueDate: inv.dueDate,
      daysRemaining,
      urgency,
      remainingAmount,
      recipientUserId: parentUser?.id,
      recipientName,
      recipientEmail,
      title,
      message,
      emailSubject,
      emailBody,
    });
  }

  return candidates.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function evaluateStudentExamTaskReminders(
  db: SisitDatabase,
  refDateStr: string,
  windowDays = 7,
  unitFilter: UnitCode | 'ALL' = 'ALL'
): StudentExamTaskReminderCandidate[] {
  const candidates: StudentExamTaskReminderCandidate[] = [];

  const resolveRecipient = (student: Student) => {
    const studentUser = db.users.find(
      (u) => u.role === 'SISWA' && u.active && (u.linkedStudentIds || []).includes(student.id)
    );
    if (studentUser) {
      const pref = (db.notificationPreferences || []).find((p) => p.userId === studentUser.id);
      return {
        recipientUserId: studentUser.id,
        recipientRole: 'SISWA' as const,
        recipientName: studentUser.name,
        recipientEmail: pref?.emailAddress || studentUser.email,
      };
    }
    const parentUser = db.users.find(
      (u) =>
        u.role === 'ORANG_TUA' &&
        u.active &&
        ((u.linkedStudentIds || []).includes(student.id) ||
          u.email.toLowerCase() === student.parentEmail.toLowerCase())
    );
    const pref = parentUser
      ? (db.notificationPreferences || []).find((p) => p.userId === parentUser.id)
      : undefined;
    const fallbackEmail = `${student.nis}@siswa.sisit.sch.id`;
    return {
      recipientUserId: parentUser?.id,
      recipientRole: student.unit === 'TK' ? ('ORANG_TUA' as const) : ('SISWA' as const),
      recipientName: student.unit === 'TK' ? parentUser?.name || student.parentName : student.name,
      recipientEmail:
        student.unit === 'TK'
          ? pref?.emailAddress || parentUser?.email || student.parentEmail
          : student.parentEmail || fallbackEmail,
    };
  };

  for (const course of db.lmsCourses) {
    if (unitFilter !== 'ALL' && course.unit !== unitFilter) continue;
    const cls = db.classrooms.find((c) => c.id === course.classId);
    const subject = db.subjects.find((s) => s.id === course.subjectId);
    const classStudents = db.students.filter((st) => st.status === 'AKTIF' && st.classId === course.classId);

    for (const asg of course.assignments) {
      const daysRemaining = diffDaysFromRef(asg.dueDate, refDateStr);
      if (daysRemaining > windowDays || daysRemaining < -1) continue;
      const countdown = formatReminderCountdownLabel(daysRemaining);
      const urgency = classifyUrgency(daysRemaining);

      for (const st of classStudents) {
        if (asg.submissions.some((sub) => sub.studentId === st.id)) continue;
        const rec = resolveRecipient(st);
        const title = `Pengingat Tugas (${countdown}): ${asg.title}`;
        const message = `${subject?.name || course.title} · Tenggat pengumpulan ${asg.dueDate} (${countdown}).`;
        const emailSubject = `[${db.identity.schoolName}] ${title}`;
        const emailBody = [
          `Assalamualaikum ${rec.recipientName},`,
          '',
          `Pengingat batas waktu pengumpulan tugas untuk ${st.name} (${cls?.name || '-'}):`,
          `- Mata Pelajaran: ${subject?.name || course.title}`,
          `- Tugas: ${asg.title}`,
          `- Tenggat Pengumpulan: ${asg.dueDate} (${countdown})`,
          `- Catatan: ${asg.description}`,
          '',
          `Segera buka menu Silabus & LMS di portal SISIT untuk mengumpulkan jawaban sebelum tenggat berakhir.`,
          '',
          db.identity.schoolName,
        ].join('\n');

        candidates.push({
          id: `rem-asg-${asg.id}-${st.id}`,
          referenceId: asg.id,
          itemType: 'TUGAS',
          studentId: st.id,
          studentName: st.name,
          unit: st.unit,
          className: cls?.name || '-',
          subjectName: subject?.name || course.title,
          itemTitle: asg.title,
          dueDate: asg.dueDate,
          daysRemaining,
          urgency,
          ...rec,
          title,
          message,
          emailSubject,
          emailBody,
        });
      }
    }

    for (const exam of course.exams) {
      if (!exam.scheduledDate) continue;
      const daysRemaining = diffDaysFromRef(exam.scheduledDate, refDateStr);
      if (daysRemaining > windowDays || daysRemaining < 0) continue;
      const countdown = formatReminderCountdownLabel(daysRemaining);
      const urgency = classifyUrgency(daysRemaining);

      for (const st of classStudents) {
        if (exam.attempts.some((att) => att.studentId === st.id)) continue;
        const rec = resolveRecipient(st);
        const title = `Jadwal Ujian LMS (${countdown}): ${exam.title}`;
        const message = `${subject?.name || course.title} · Dijadwalkan ${exam.scheduledDate} (${exam.durationMinutes} menit).`;
        const emailSubject = `[${db.identity.schoolName}] ${title}`;
        const emailBody = [
          `Assalamualaikum ${rec.recipientName},`,
          '',
          `Pengingat jadwal ujian online LMS untuk ${st.name} (${cls?.name || '-'}):`,
          `- Mata Pelajaran: ${subject?.name || course.title}`,
          `- Ujian: ${exam.title}`,
          `- Tanggal Pelaksanaan: ${exam.scheduledDate} (${countdown})`,
          `- Durasi: ${exam.durationMinutes} menit (${exam.questions.length} soal)`,
          '',
          `Harap bersiap dan kerjakan ujian melalui menu Silabus & LMS di portal SISIT.`,
          '',
          db.identity.schoolName,
        ].join('\n');

        candidates.push({
          id: `rem-exm-${exam.id}-${st.id}`,
          referenceId: exam.id,
          itemType: 'UJIAN_LMS',
          studentId: st.id,
          studentName: st.name,
          unit: st.unit,
          className: cls?.name || '-',
          subjectName: subject?.name || course.title,
          itemTitle: exam.title,
          dueDate: exam.scheduledDate,
          daysRemaining,
          urgency,
          ...rec,
          title,
          message,
          emailSubject,
          emailBody,
        });
      }
    }
  }

  for (const ev of db.calendarEvents) {
    if (ev.category !== 'Ujian') continue;
    const daysRemaining = diffDaysFromRef(ev.date, refDateStr);
    if (daysRemaining > windowDays || daysRemaining < 0) continue;
    const countdown = formatReminderCountdownLabel(daysRemaining);
    const urgency = classifyUrgency(daysRemaining);

    for (const st of db.students) {
      if (st.status !== 'AKTIF') continue;
      if (unitFilter !== 'ALL' && st.unit !== unitFilter) continue;
      if (ev.unit !== 'ALL' && ev.unit !== st.unit) continue;
      const cls = db.classrooms.find((c) => c.id === st.classId);
      const rec = resolveRecipient(st);
      const title = `Jadwal Ujian Sekolah (${countdown}): ${ev.title}`;
      const message = `Unit ${st.unit} · Tanggal ${ev.date} (${countdown}) — ${ev.description}`;
      const emailSubject = `[${db.identity.schoolName}] ${title}`;
      const emailBody = [
        `Assalamualaikum ${rec.recipientName},`,
        '',
        `Pengingat agenda ujian akademik untuk ${st.name} (Unit ${st.unit}, ${cls?.name || '-'}):`,
        `- Agenda Ujian: ${ev.title}`,
        `- Tanggal: ${ev.date} (${countdown})`,
        `- Keterangan: ${ev.description}`,
        '',
        `Semoga ananda diberikan kelancaran dan keberhasilan.`,
        '',
        db.identity.schoolName,
      ].join('\n');

      candidates.push({
        id: `rem-cal-${ev.id}-${st.id}`,
        referenceId: ev.id,
        itemType: 'JADWAL_UJIAN',
        studentId: st.id,
        studentName: st.name,
        unit: st.unit,
        className: cls?.name || '-',
        subjectName: 'Kalender Akademik',
        itemTitle: ev.title,
        dueDate: ev.date,
        daysRemaining,
        urgency,
        ...rec,
        title,
        message,
        emailSubject,
        emailBody,
      });
    }
  }

  return candidates.sort((a, b) => a.daysRemaining - b.daysRemaining);
}




// ---------- Keislaman: Tahfidz, Tahsin, Mutaba'ah ----------
export interface MutabaahStats {
  records: number;
  sholatPct: number; // % sholat wajib (5 waktu) terlaksana
  dhuhaPct: number;
  tilawahMenit: number;
}

export function computeMutabaahStats(
  records: Array<Pick<import('./types').MutabaahRecord, 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya' | 'dhuha' | 'tilawahMenit'>>
): MutabaahStats {
  if (records.length === 0) return { records: 0, sholatPct: 0, dhuhaPct: 0, tilawahMenit: 0 };
  const wajib = records.reduce(
    (sum, r) => sum + [r.subuh, r.dzuhur, r.ashar, r.maghrib, r.isya].filter(Boolean).length,
    0
  );
  return {
    records: records.length,
    sholatPct: Math.round((wajib / (records.length * 5)) * 100),
    dhuhaPct: Math.round((records.filter((r) => r.dhuha).length / records.length) * 100),
    tilawahMenit: records.reduce((sum, r) => sum + (r.tilawahMenit || 0), 0),
  };
}

/** Catatan mutaba'ah dalam 7 hari terakhir, dihitung dari tanggal catatan terbaru. */
export function mutabaahLast7Days<T extends { date: string }>(records: T[]): T[] {
  if (records.length === 0) return [];
  const latest = records.map((r) => r.date).sort().at(-1) || '';
  const start = new Date(`${latest}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 6);
  const startStr = start.toISOString().slice(0, 10);
  return records.filter((r) => r.date >= startStr && r.date <= latest);
}

export function tahfidzProgressPct(targetJuz: number, achievedJuz: number): number {
  if (!targetJuz || targetJuz <= 0) return 0;
  return Math.min(100, Math.round((achievedJuz / targetJuz) * 100));
}

/** Ringkasan keislaman satu siswa untuk portal orang tua & cetak rapor. */
export function keislamanSummaryText(db: SisitDatabase, studentId: string): string {
  const target = (db.tahfidzTargets || []).find((t) => t.studentId === studentId);
  const setoran = [...(db.tahfidzSetoran || [])]
    .filter((s) => s.studentId === studentId)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const tahsin = [...(db.tahsinRecords || [])]
    .filter((t) => t.studentId === studentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const stats = computeMutabaahStats(
    mutabaahLast7Days((db.mutabaah || []).filter((m) => m.studentId === studentId))
  );
  const parts: string[] = [];
  if (target) {
    parts.push(
      `Target hafalan ${target.targetJuz} juz, tercapai ${target.achievedJuz} juz (${tahfidzProgressPct(target.targetJuz, target.achievedJuz)}%).`
    );
  }
  if (setoran) {
    parts.push(
      `Setoran terakhir ${setoran.date}: ${setoran.type === 'ZIYADAH' ? 'ziyadah' : 'murajaah'} ${setoran.surah} ayat ${setoran.ayatFrom}–${setoran.ayatTo} (Juz ${setoran.juz}, ${setoran.fluency}).`
    );
  }
  if (tahsin) parts.push(`Tahsin ${tahsin.level} halaman ${tahsin.page} (${tahsin.status === 'LULUS' ? 'lulus' : 'sedang belajar'}).`);
  if (stats.records > 0) {
    parts.push(
      `Mutaba'ah 7 hari terakhir: sholat wajib ${stats.sholatPct}%, dhuha ${stats.dhuhaPct}%, tilawah ${stats.tilawahMenit} menit.`
    );
  }
  return parts.join(' ') || 'Belum ada catatan keislaman.';
}
