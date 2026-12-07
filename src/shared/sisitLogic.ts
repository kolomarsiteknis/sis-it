import type {
  GradeRecord,
  ScheduleSlot,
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
