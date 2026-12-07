import type {
  GradeRecord,
  ScheduleSlot,
  SisitDatabase,
  Student,
  UnitCode,
  UnitGradeWeights,
  UserAccount,
  ModuleKey,
  LmsCourse,
} from './types';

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
  YAYASAN: ['kalender_akademik', 'kalender_mapel', 'manajemen_pengguna', 'guru_pegawai', 'laporan_dokumen'],
  KEPALA_UNIT: ['kalender_akademik', 'kalender_mapel', 'manajemen_pengguna', 'guru_pegawai', 'laporan_dokumen'],
  TU: ['kalender_akademik', 'kalender_mapel', 'guru_pegawai', 'laporan_dokumen'],
  GURU: ['kalender_akademik', 'kalender_mapel'],
  WALI_KELAS: ['kalender_akademik', 'kalender_mapel', 'laporan_dokumen'],
  SISWA: ['kalender_akademik', 'kalender_mapel'],
  ORANG_TUA: ['kalender_akademik', 'kalender_mapel'],
};

export function getDefaultNewModulePermissions(role: UserAccount['role']): ModuleKey[] {
  return NEW_MODULE_ROLE_DEFAULTS[role] || ['kalender_akademik'];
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


