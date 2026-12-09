import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectScheduleConflict,
  computeFinalGrade,
  canAccessUksRecord,
  canEditGrades,
  canApproveWaiver,
  validateMigrationRows,
  parseCsvLines,
  gradeObjectiveExam,
  verifyStudentQrToken,
  searchWorkspaceRecords,
  formatPpdbRegistrationNumber,
  buildMonthCalendarGrid,
  calculateTeacherWeeklyLoad,
  getDefaultNewModulePermissions,
  buildMonthlyCashflowSeries,
  buildSppTargetVsRealization,
  buildExpenseCategoryBreakdown,
  diffDaysFromRef,
  formatReminderCountdownLabel,
  evaluateSppDueReminders,
  evaluateStudentExamTaskReminders,
} from './sisitLogic';
import { createSeedDatabase } from '../../server/seedData';
import type { ScheduleSlot, Student, UserAccount, LmsCourse } from './types';

test('detectScheduleConflict flags teacher overlap on same day', () => {
  const existing: ScheduleSlot[] = [
    {
      id: 'sch-1',
      unit: 'SD',
      classId: 'cls-sd-5a',
      subjectId: 'sub-tahfidz',
      teacherId: 'tch-1',
      day: 'Senin',
      startTime: '07:30',
      endTime: '09:00',
      room: 'Ruang 5A',
    },
  ];

  const overlap = detectScheduleConflict(
    {
      unit: 'SMP',
      classId: 'cls-smp-7a',
      subjectId: 'sub-tahfidz',
      teacherId: 'tch-1',
      day: 'Senin',
      startTime: '08:30',
      endTime: '10:00',
      room: 'Ruang 7A',
    },
    existing
  );
  assert.equal(overlap.conflict, true);

  const nonOverlap = detectScheduleConflict(
    {
      unit: 'SMP',
      classId: 'cls-smp-7a',
      subjectId: 'sub-tahfidz',
      teacherId: 'tch-1',
      day: 'Senin',
      startTime: '09:00',
      endTime: '10:30',
      room: 'Ruang 7A',
    },
    existing
  );
  assert.equal(nonOverlap.conflict, false);
});

test('computeFinalGrade applies unit weights accurately', () => {
  const score = computeFinalGrade(
    { tugas: 85, ulangan: 80, uts: 90, uas: 88 },
    { unit: 'SD', tugas: 25, ulangan: 25, uts: 25, uas: 25 }
  );
  assert.equal(score, 85.8);
});

test('UKS health record access strictly limited to UKS officer, homeroom teacher, and student parent', () => {
  const student: Student = {
    id: 'stu-1',
    nis: '2026001',
    nisn: '0123456789',
    name: 'Aisyah',
    gender: 'P',
    unit: 'SD',
    classId: 'cls-sd-5a',
    status: 'AKTIF',
    parentName: 'Bapak Ahmad',
    parentPhone: '08123',
    parentEmail: 'ahmad@contoh.id',
    birthDate: '2015-04-12',
    address: 'Jl. Melati',
    bloodType: 'O',
    emergencyContact: '08123',
    qrToken: 'QR-TOKEN-1',
    qrIssuedAt: '2026-07-01',
    classHistory: [],
  };

  const randomGuru: UserAccount = {
    id: 'u-guru',
    name: 'Ustadz Budi',
    email: 'budi@sit.id',
    role: 'GURU',
    units: ['SD'],
    active: true,
    permissions: ['jadwal_absensi', 'nilai_tahfidz'],
    createdAt: '2026-07-01',
  };
  const waliKelas: UserAccount = {
    ...randomGuru,
    id: 'u-wali',
    role: 'WALI_KELAS',
    homeroomClassId: 'cls-sd-5a',
  };
  const parent: UserAccount = {
    id: 'u-ortu',
    name: 'Bapak Ahmad',
    email: 'ahmad@contoh.id',
    role: 'ORANG_TUA',
    units: ['SD'],
    active: true,
    linkedStudentIds: ['stu-1'],
    permissions: ['portal_ortu'],
    createdAt: '2026-07-01',
  };
  const uksOfficer: UserAccount = {
    ...randomGuru,
    id: 'u-uks',
    isUksOfficer: true,
  };

  assert.equal(canAccessUksRecord(randomGuru, student), false);
  assert.equal(canAccessUksRecord(waliKelas, student), true);
  assert.equal(canAccessUksRecord(parent, student), true);
  assert.equal(canAccessUksRecord(uksOfficer, student), true);
});

test('TU cannot edit grades and only Yayasan can approve fee waivers', () => {
  const tu: UserAccount = {
    id: 'u-tu',
    name: 'Admin TU',
    email: 'tu@sit.id',
    role: 'TU',
    units: ['SD'],
    active: true,
    permissions: ['master', 'keuangan'],
    createdAt: '2026-07-01',
  };
  const yayasan: UserAccount = {
    ...tu,
    id: 'u-yys',
    role: 'YAYASAN',
    units: ['TK', 'SD', 'SMP'],
  };

  assert.equal(canEditGrades(tu), false);
  assert.equal(canApproveWaiver(tu), false);
  assert.equal(canApproveWaiver(yayasan), true);
});

test('validateMigrationRows detects duplicate NIS/NISN, missing class, and missing parent link', () => {
  const existing: Student[] = [
    {
      id: 's1',
      nis: '1001',
      nisn: '9001',
      name: 'Zaid',
      gender: 'L',
      unit: 'SD',
      classId: 'c1',
      status: 'AKTIF',
      parentName: 'Ibu Fatimah',
      parentPhone: '0811',
      parentEmail: 'fatimah@sit.id',
      birthDate: '2015-01-01',
      address: 'Alamat',
      bloodType: 'A',
      emergencyContact: '0811',
      qrToken: 'T1',
      qrIssuedAt: '2026-07-01',
      classHistory: [],
    },
  ];
  const csv = [
    'NIS,NISN,Nama,Unit,Kelas,NamaOrtu,EmailOrtu',
    '1001,9002,Umar,SD,5A,Bapak Hasan,hasan@sit.id',
    '1002,9003,Bilal,SD,,Bapak Ali,',
    '1003,9004,Hafshah,SD,5A,Ibu Khadijah,khadijah@sit.id',
  ].join('\n');

  const parsed = parseCsvLines(csv);
  const res = validateMigrationRows(parsed, existing, {
    TK: ['TK A'],
    SD: ['5A'],
    SMP: ['7A'],
  });

  assert.equal(res.validRows.length, 1);
  assert.equal(res.validRows[0].name, 'Hafshah');
  assert.ok(res.issues.some((i) => i.field === 'nis'));
  assert.ok(res.issues.some((i) => i.field === 'className'));
  assert.ok(res.issues.some((i) => i.field === 'parent'));
});

test('gradeObjectiveExam and verifyStudentQrToken work deterministically', () => {
  const exam: LmsCourse['exams'][number] = {
    id: 'ex-1',
    title: 'Ujian Fiqih',
    durationMinutes: 30,
    randomize: false,
    questions: [
      { id: 'q1', type: 'PG', prompt: 'Rukun Islam ada?', options: ['3', '5', '6'], correctIndex: 1, points: 50 },
      { id: 'q2', type: 'ESAI', prompt: 'Jelaskan niat wudhu', points: 50 },
    ],
    attempts: [],
  };

  const graded = gradeObjectiveExam(exam, { q1: 1, q2: 'Membaca basmalah...' });
  assert.equal(graded.objectiveScore, 50);
  assert.equal(graded.maxObjectivePoints, 50);

  const students: Student[] = [
    {
      id: 's1',
      nis: '1001',
      nisn: '9001',
      name: 'Zaid',
      gender: 'L',
      unit: 'SD',
      classId: 'c1',
      status: 'AKTIF',
      parentName: 'Ibu Fatimah',
      parentPhone: '0811',
      parentEmail: 'fatimah@sit.id',
      birthDate: '2015-01-01',
      address: 'Alamat',
      bloodType: 'A',
      emergencyContact: '0811',
      qrToken: 'SISIT-QR-ACTIVE-1',
      qrIssuedAt: '2026-07-01',
      classHistory: [],
    },
  ];
  assert.equal(verifyStudentQrToken('SISIT-QR-ACTIVE-1', students).valid, true);
  assert.equal(verifyStudentQrToken('SISIT-QR-OLD-REVOKED', students).valid, false);
});

test('searchWorkspaceRecords filters students, teachers, and finance records by unit and role', () => {
  const db = createSeedDatabase();
  const yayasan = db.users.find((u) => u.role === 'YAYASAN')!;
  const guru = db.users.find((u) => u.role === 'GURU')!;
  const ortu = db.users.find((u) => u.role === 'ORANG_TUA')!;

  // Yayasan searching "Zaidan" finds student and Zaidan's invoice in SD
  const zaidanAll = searchWorkspaceRecords(db, yayasan, 'ALL', 'Zaidan');
  assert.ok(zaidanAll.some((r) => r.category === 'STUDENT' && r.title.includes('Zaidan')));
  assert.ok(zaidanAll.some((r) => r.category === 'FINANCE' && r.unitLabel === 'SD'));

  // Filtering by TK hides SD results
  const zaidanTk = searchWorkspaceRecords(db, yayasan, 'TK', 'Zaidan');
  assert.equal(zaidanTk.length, 0);

  // Searching teachers by name or NIP works across permitted units
  const ridwanMatches = searchWorkspaceRecords(db, guru, 'ALL', 'Ridwan');
  assert.ok(ridwanMatches.some((r) => r.category === 'TEACHER' && r.title.includes('Ridwan')));

  // Guru without finance permission must NOT receive finance records in search
  const guruFinanceSearch = searchWorkspaceRecords(db, guru, 'ALL', 'INV-');
  assert.equal(guruFinanceSearch.length, 0);

  // Parent only sees linked children (Nadia TK & Zaidan SD) and their finance records, never unrelated students (Rafi SMP)
  const ortuUnrelated = searchWorkspaceRecords(db, ortu, 'ALL', 'Rafi');
  assert.equal(ortuUnrelated.some((r) => r.category === 'STUDENT'), false);
  const ortuLinkedFinance = searchWorkspaceRecords(db, ortu, 'ALL', 'Nadia');
  assert.ok(ortuLinkedFinance.some((r) => r.category === 'STUDENT' && r.targetModule === 'portal_ortu'));
  assert.ok(ortuLinkedFinance.some((r) => r.category === 'FINANCE' && r.targetModule === 'portal_ortu'));

  // Staff with guru_pegawai permission routes teacher/staff search to guru_pegawai
  const yayasanTeacher = searchWorkspaceRecords(db, yayasan, 'ALL', 'Hendra');
  assert.ok(yayasanTeacher.some((r) => r.category === 'TEACHER' && r.targetModule === 'guru_pegawai'));
});

test('PPDB offline registration formatting, monthly calendar grid, teacher load, and role permission defaults work deterministically', () => {
  assert.equal(formatPpdbRegistrationNumber('SD', 'ONLINE', 4), 'PPDB-SD-2027-004');
  assert.equal(formatPpdbRegistrationNumber('SMP', 'OFFLINE', 12), 'PPDB-SMP-OFF-2027-012');

  const dec2026 = buildMonthCalendarGrid(2026, 11);
  assert.equal(dec2026.length % 7, 0);
  const inMonthDays = dec2026.filter((c) => c.inCurrentMonth);
  assert.equal(inMonthDays.length, 31);
  assert.equal(inMonthDays[0].dateStr, '2026-12-01');
  assert.equal(inMonthDays[30].dateStr, '2026-12-31');

  const db = createSeedDatabase();
  const ridwanLoad = calculateTeacherWeeklyLoad('tch-1', db.schedules);
  assert.ok(ridwanLoad.sessions >= 4);
  assert.ok(ridwanLoad.totalMinutes >= 360);
  assert.ok(ridwanLoad.totalJp >= 8);

  const tuNewPerms = getDefaultNewModulePermissions('TU');
  assert.ok(tuNewPerms.includes('kalender_akademik'));
  assert.ok(tuNewPerms.includes('guru_pegawai'));
  assert.equal(tuNewPerms.includes('manajemen_pengguna'), false);
});

test('Finance Recharts aggregators compute chronological cashflow, SPP target vs realization, and expense breakdown accurately', () => {
  const db = createSeedDatabase();

  const cashflowAll = buildMonthlyCashflowSeries(db.payments, db.expenses, 'ALL');
  const monthKeys = cashflowAll.map((c) => c.monthKey);
  assert.deepEqual(monthKeys, [...monthKeys].sort());
  assert.ok(monthKeys.includes('2026-12'));
  for (const row of cashflowAll) {
    assert.equal(row.saldo, row.masuk - row.keluar);
    assert.ok(row.masuk >= 0 && row.keluar >= 0);
  }

  const cashflowSd = buildMonthlyCashflowSeries(db.payments, db.expenses, 'SD');
  assert.ok(cashflowSd.length > 0);
  assert.ok(cashflowSd.every((c) => c.saldo === c.masuk - c.keluar));

  const sppAll = buildSppTargetVsRealization(db.invoices, 'ALL');
  assert.equal(sppAll.length, 3);
  const sdRow = sppAll.find((r) => r.unit === 'SD')!;
  assert.ok(sdRow.target > 0);
  assert.ok(sdRow.realisasi > 0 && sdRow.realisasi <= sdRow.target);
  assert.equal(sdRow.sisa, sdRow.target - sdRow.realisasi);
  assert.ok(sdRow.persentase > 0 && sdRow.persentase <= 100);

  const sppSmp = buildSppTargetVsRealization(db.invoices, 'SMP');
  assert.equal(sppSmp.length, 1);
  assert.ok(sppSmp[0].persentase > 0 && sppSmp[0].persentase <= 100);

  const expBreakdownAll = buildExpenseCategoryBreakdown(db.expenses, 'ALL');
  assert.equal(expBreakdownAll[0].category, 'Gaji & Tunjangan');
  const pctSum = expBreakdownAll.reduce((sum, item) => sum + item.percentage, 0);
  assert.ok(pctSum >= 99.5 && pctSum <= 100.5);
});

test('SPP due-date and student exam/assignment reminder evaluators compute accurate targets and countdowns', () => {
  const db = createSeedDatabase();
  const refDate = '2026-12-07';

  assert.equal(diffDaysFromRef('2026-12-10', refDate), 3);
  assert.equal(diffDaysFromRef('2026-12-07', refDate), 0);
  assert.equal(diffDaysFromRef('2026-12-05', refDate), -2);
  assert.equal(formatReminderCountdownLabel(3), 'H-3');
  assert.equal(formatReminderCountdownLabel(1), 'Besok (H-1)');
  assert.equal(formatReminderCountdownLabel(0), 'Jatuh Tempo Hari Ini');
  assert.equal(formatReminderCountdownLabel(-2), 'Terlambat 2 hari');

  // SPP reminders on 2026-12-07 should include inv-2 (Zaidan, 750k, H-3) and inv-4 (Rafi, 450k, H-3), excluding LUNAS inv-1 and inv-3
  const sppAll = evaluateSppDueReminders(db, refDate, 7, 'ALL');
  assert.ok(sppAll.length > 2);
  const zaidanRem = sppAll.find((r) => r.studentId === 'stu-sd-1')!;
  assert.equal(zaidanRem.remainingAmount, 750000);
  assert.equal(zaidanRem.daysRemaining, 3);
  assert.equal(zaidanRem.recipientEmail, 'ortu@sitalhikmah.sch.id');
  assert.equal(sppAll.some((r) => r.invoiceId === 'inv-1'), false);

  // Overdue invoice on 2026-12-12 gets classified as TERLAMBAT
  const sppOverdue = evaluateSppDueReminders(db, '2026-12-12', 7, 'SD');
  assert.equal(sppOverdue[0].urgency, 'TERLAMBAT');
  assert.ok(sppOverdue[0].daysRemaining < 0);

  // Exam & assignment reminders on 2026-12-07 should flag unsubmitted assignments & scheduled exams & Ujian calendar events,
  // but NOT flag Rafi for asg-1 which he already submitted!
  const studentReminders = evaluateStudentExamTaskReminders(db, refDate, 7, 'ALL');
  assert.ok(studentReminders.some((r) => r.referenceId === 'asg-smp-2' && r.studentId === 'stu-smp-1'));
  assert.ok(studentReminders.some((r) => r.referenceId === 'exm-1' && r.studentId === 'stu-smp-1'));
  assert.ok(studentReminders.some((r) => r.referenceId === 'cal-5' && r.studentId === 'stu-smp-1'));
  // Rafi submitted asg-1 already, so Rafi must not appear for asg-1 (only Salma stu-smp-2 should)
  assert.equal(studentReminders.some((r) => r.referenceId === 'asg-1' && r.studentId === 'stu-smp-1'), false);
  assert.ok(studentReminders.some((r) => r.referenceId === 'asg-1' && r.studentId === 'stu-smp-2'));

  // Default new module permissions include notifikasi for all roles
  assert.ok(getDefaultNewModulePermissions('ORANG_TUA').includes('notifikasi'));
  assert.ok(getDefaultNewModulePermissions('SISWA').includes('notifikasi'));
});


