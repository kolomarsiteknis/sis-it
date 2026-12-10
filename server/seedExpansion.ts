// Deterministic bulk sample data so every module looks alive in the
// prototype: ~240 students across 15 classrooms, plus grades, attendance,
// finance, PPDB, alumni, LMS, and the rest. Generated with a fixed-seed
// PRNG, so the data is identical on every load. All names are fictional.
import type { SisitDatabase, UnitCode } from '../src/shared/types';

let seed = 20261209;
function rnd(): number {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rnd() * arr.length)];
}
function int(min: number, max: number): number {
  return min + Math.floor(rnd() * (max - min + 1));
}

const MALE = ['Ahmad', 'Muhammad', 'Abdullah', 'Yusuf', 'Ibrahim', 'Ismail', 'Hasan', 'Husain', 'Ali', 'Umar', 'Bilal', 'Hamzah', 'Faris', 'Rizki', 'Dimas', 'Galih', 'Bagas', 'Ilham', 'Fikri', 'Hafiz', 'Zaki', 'Rafi', 'Naufal', 'Aqil', 'Dzaki', 'Fathan', 'Khalid', 'Salman', 'Tariq', 'Yahya', 'Ilyas', 'Idris', 'Sulaiman', 'Harun', 'Musa', 'Isa', 'Yunus', 'Zakaria', 'Anas', 'Zaid'];
const FEMALE = ['Aisyah', 'Fatimah', 'Khadijah', 'Maryam', 'Hafshah', 'Zainab', 'Ruqayyah', 'Sumayyah', 'Nadia', 'Salma', 'Zahra', 'Alya', 'Nabila', 'Syifa', 'Hanifah', 'Rania', 'Kayla', 'Nayla', 'Aqila', 'Hana', 'Layla', 'Mira', 'Salsabila', 'Tasya', 'Zalfa', 'Amira', 'Dina', 'Fitri', 'Hilda', 'Intan', 'Jihan', 'Kirana', 'Latifa', 'Mutia', 'Nisa', 'Putri', 'Rahma', 'Sari', 'Tiara', 'Yasmin'];
const LAST = ['Pratama', 'Saputra', 'Hidayat', 'Ramadhan', 'Nugroho', 'Santoso', 'Wijaya', 'Kurniawan', 'Firmansyah', 'Hakim', 'Maulana', 'Fauzi', 'Rahman', 'Syahputra', 'Utama', 'Prabowo', 'Setiawan', 'Anggraini', 'Lestari', 'Pertiwi', 'Maharani', 'Safitri', 'Handayani', 'Puspita', 'Rahmawati', 'Al-Farisi', 'Al-Ghifari', 'An-Nur', 'Az-Zahra', 'Al-Hikmah'];
const FATHERS = ['Bapak Andi', 'Bapak Budi', 'Bapak Dedi', 'Bapak Eko', 'Bapak Fajar', 'Bapak Gunawan', 'Bapak Heru', 'Bapak Iwan', 'Bapak Joko', 'Bapak Lukman', 'Bapak Mahmud', 'Bapak Nanang', 'Bapak Ridwan', 'Bapak Slamet', 'Bapak Taufik', 'Bapak Wahyu', 'Bapak Yusuf', 'Bapak Zainal'];
const AREAS = ['Jl. Kaliurang KM 7', 'Jl. Palagan Tentara Pelajar', 'Perum Griya Asri Blok B', 'Jl. Magelang KM 9', 'Perum Pesona Alam Blok D', 'Jl. Godean KM 5', 'Perum Taman Sari Blok A', 'Jl. Bantul KM 6', 'Perum Candi Gebang Permai', 'Jl. Seturan Raya'];
const CITIES = ['Sleman', 'Mlati', 'Depok, Sleman', 'Ngaglik, Sleman', 'Gamping, Sleman', 'Kalasan, Sleman'];

function personName(gender: 'L' | 'P'): string {
  return `${pick(gender === 'L' ? MALE : FEMALE)} ${pick(LAST)}`;
}
function phone(): string {
  return `0812${String(int(10000000, 99999999))}`;
}

export function expandSampleData(db: SisitDatabase): void {
  // ---------- classrooms ----------
  const newClasses: Array<[string, UnitCode, string, string, number]> = [
    ['cls-tk-a1', 'TK', 'TK A1 - Al-Falaq', 'TK A', 20],
    ['cls-tk-a2', 'TK', 'TK A2 - An-Nasr', 'TK A', 20],
    ['cls-tk-b2', 'TK', 'TK B2 - Al-Kautsar', 'TK B', 20],
    ['cls-sd-1a', 'SD', '1A - Abu Ubaidah', 'Kelas 1', 28],
    ['cls-sd-2a', 'SD', '2A - Saad bin Abi Waqqas', 'Kelas 2', 28],
    ['cls-sd-3a', 'SD', '3A - Utsman bin Affan', 'Kelas 3', 28],
    ['cls-sd-4a', 'SD', '4A - Ali bin Abi Thalib', 'Kelas 4', 28],
    ['cls-sd-5b', 'SD', '5B - Khalid bin Walid', 'Kelas 5', 28],
    ['cls-sd-6b', 'SD', '6B - Amr bin Ash', 'Kelas 6', 28],
    ['cls-smp-7b', 'SMP', '7B - Tariq bin Ziyad', 'Kelas 7', 30],
    ['cls-smp-8a', 'SMP', '8A - Ibnu Sina', 'Kelas 8', 30],
    ['cls-smp-9a', 'SMP', '9A - Al-Khawarizmi', 'Kelas 9', 30],
  ];

  // ---------- subjects ----------
  const newSubjects: Array<[string, UnitCode, string, string, 'Umum' | 'Keislaman' | 'Muatan Lokal', number]> = [
    ['sub-tk-motorik', 'TK', 'TK-MTR', 'Motorik & Kemandirian', 'Umum', 5],
    ['sub-tk-bahasa', 'TK', 'TK-BHS', 'Bahasa & Keaksaraan Awal', 'Umum', 5],
    ['sub-sd-indo', 'SD', 'SD-IND', 'Bahasa Indonesia', 'Umum', 6],
    ['sub-sd-inggris', 'SD', 'SD-ENG', 'Bahasa Inggris', 'Umum', 3],
    ['sub-sd-ips', 'SD', 'SD-IPS', 'Ilmu Pengetahuan Sosial', 'Umum', 3],
    ['sub-sd-pjok', 'SD', 'SD-PJK', 'PJOK', 'Umum', 2],
    ['sub-sd-seni', 'SD', 'SD-SEN', 'Seni & Prakarya', 'Muatan Lokal', 2],
    ['sub-sd-tik', 'SD', 'SD-TIK', 'Teknologi Informasi & Robotik Dasar', 'Muatan Lokal', 2],
    ['sub-smp-mtk', 'SMP', 'SMP-MTK', 'Matematika', 'Umum', 5],
    ['sub-smp-indo', 'SMP', 'SMP-IND', 'Bahasa Indonesia', 'Umum', 5],
    ['sub-smp-inggris', 'SMP', 'SMP-ENG', 'Bahasa Inggris', 'Umum', 4],
    ['sub-smp-ips', 'SMP', 'SMP-IPS', 'Ilmu Pengetahuan Sosial', 'Umum', 3],
    ['sub-smp-pjok', 'SMP', 'SMP-PJK', 'PJOK', 'Umum', 2],
    ['sub-smp-tik', 'SMP', 'SMP-TIK', 'Informatika & Pemrograman', 'Muatan Lokal', 3],
  ];
  for (const [id, unit, code, name, category, weeklyHours] of newSubjects) {
    db.subjects.push({ id, unit, code, name, category, weeklyHours });
  }

  // ---------- teachers & staff ----------
  const teacherDefs: Array<[string, UnitCode[], string[]]> = [
    ['Ustadzah Dewi Anggraini, S.Pd.AUD', ['TK'], ['sub-tk-motorik']],
    ['Ustadzah Sari Wulandari, S.Pd.', ['TK'], ['sub-tk-bahasa']],
    ['Ustadz Ahmad Fauzan, S.Pd.', ['SD'], ['sub-sd-mtk']],
    ['Ustadzah Fitri Rahmawati, S.Pd.', ['SD'], ['sub-sd-indo']],
    ['Ustadzah Maya Kusuma, S.Pd.', ['SD'], ['sub-sd-inggris']],
    ['Ustadz Dedi Supriadi, S.Pd.', ['SD'], ['sub-sd-ips']],
    ['Ustadz Yoga Prasetyo, S.Pd.', ['SD', 'SMP'], ['sub-sd-pjok', 'sub-smp-pjok']],
    ['Ustadzah Rina Amelia, S.Sn.', ['SD'], ['sub-sd-seni']],
    ['Ustadz Bagus Hartono, S.Kom.', ['SD', 'SMP'], ['sub-sd-tik', 'sub-smp-tik']],
    ['Ustadzah Laila Nurhasanah, S.Pd.', ['SD'], ['sub-sd-tahfidz']],
    ['Ustadz Syamsul Arifin, Lc.', ['SMP'], ['sub-smp-tahfidz', 'sub-smp-arab']],
    ['Ustadzah Intan Permata, M.Pd.', ['SMP'], ['sub-smp-mtk']],
    ['Ustadzah Ratna Sari, S.Pd.', ['SMP'], ['sub-smp-indo']],
    ['Ustadz Kevin Ramadhan, S.Pd.', ['SMP'], ['sub-smp-inggris']],
    ['Ustadzah Diah Ayu Lestari, S.Pd.', ['SMP'], ['sub-smp-ips']],
    ['Ustadzah Nur Aini, S.Pd.', ['SD'], ['sub-sd-ipa']],
  ];
  const newTeacherIds: string[] = [];
  teacherDefs.forEach(([name, units, subjectIds], i) => {
    const id = `tch-x${i + 1}`;
    newTeacherIds.push(id);
    db.teachers.push({
      id, name, nip: `YYS-${2015 + (i % 10)}-${String(101 + i)}`, staffType: 'GURU',
      position: 'Guru Mata Pelajaran', joinYear: String(2015 + (i % 10)), units, subjectIds,
      employmentStatus: i % 4 === 3 ? 'Kontrak' : 'Tetap Yayasan',
      phone: phone(), email: `guru${i + 1}@sitalhikmah.sch.id`,
    });
  });
  const staffDefs: Array<[string, string]> = [
    ['Ibu Ratna Dewi, S.E.', 'Bendahara Yayasan'],
    ['Bapak Agus Salim', 'Petugas Keamanan & Kebersihan'],
    ['Ibu Sinta Maharani, S.Psi.', 'Guru BK / Psikolog Sekolah'],
    ['Bapak Rudi Hartono', 'Operator Dapodik & IT'],
  ];
  staffDefs.forEach(([name, position], i) => {
    db.teachers.push({
      id: `stf-x${i + 1}`, name, nip: `YYS-2018-${String(201 + i)}`, staffType: 'PEGAWAI',
      position, joinYear: '2018', units: ['TK', 'SD', 'SMP'], subjectIds: [],
      employmentStatus: 'Tetap Yayasan', phone: phone(), email: `staf${i + 1}@sitalhikmah.sch.id`,
    });
  });

  newClasses.forEach(([id, unit, name, gradeLevel, capacity], i) => {
    db.classrooms.push({
      id, unit, academicYearId: 'ay-2026', name, gradeLevel, capacity,
      homeroomTeacherId: newTeacherIds[i % newTeacherIds.length],
    });
  });

  // ---------- students: fill every classroom ----------
  const birthYear: Record<UnitCode, [number, number]> = { TK: [2019, 2021], SD: [2014, 2019], SMP: [2011, 2013] };
  let nisSeq = 1000;
  const generatedStudents: typeof db.students = [];
  for (const cls of db.classrooms) {
    const existing = db.students.filter((s) => s.classId === cls.id).length;
    const target = cls.unit === 'TK' ? int(14, 18) : int(18, 24);
    for (let i = existing; i < target; i++) {
      const gender = rnd() < 0.5 ? 'L' : 'P';
      const name = personName(gender);
      const father = `${pick(FATHERS)} ${pick(LAST)}`;
      nisSeq += 1;
      const nis = `26${nisSeq}`;
      const [yMin, yMax] = birthYear[cls.unit];
      const student = {
        id: `stu-x${nisSeq}`,
        nis,
        nisn: `32${nisSeq}${int(10, 99)}`,
        name,
        gender: gender as 'L' | 'P',
        unit: cls.unit,
        classId: cls.id,
        status: 'AKTIF' as const,
        parentName: father,
        parentPhone: phone(),
        parentEmail: `${name.split(' ')[0].toLowerCase()}.ortu@contoh.id`,
        birthDate: `${int(yMin, yMax)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
        address: `${pick(AREAS)} No. ${int(1, 99)}, ${pick(CITIES)}`,
        bloodType: pick(['A', 'B', 'AB', 'O']),
        emergencyContact: `${phone()} (${father})`,
        qrToken: `SISIT-QR-${cls.unit}-${nis}`,
        qrIssuedAt: '2026-07-13T07:00:00Z',
        classHistory: [{ academicYear: '2025/2026', className: cls.name, unit: cls.unit }],
      };
      db.students.push(student);
      generatedStudents.push(student);
    }
  }
  const allStudents = db.students;
  const byUnit = (u: UnitCode) => allStudents.filter((s) => s.unit === u);

  // ---------- schedules ----------
  const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
  const slots: Array<[string, string]> = [['07:30', '08:15'], ['08:15', '09:00'], ['09:30', '10:15'], ['10:15', '11:00'], ['11:00', '11:45'], ['13:00', '13:45']];
  let schSeq = 100;
  for (const cls of db.classrooms) {
    const subjects = db.subjects.filter((s) => s.unit === cls.unit);
    for (let d = 0; d < 5; d++) {
      for (let s = 0; s < 3; s++) {
        const subject = subjects[(d * 3 + s) % subjects.length];
        const teacher = db.teachers.find((t) => t.subjectIds.includes(subject.id)) || db.teachers[0];
        schSeq += 1;
        db.schedules.push({
          id: `sch-x${schSeq}`, unit: cls.unit, classId: cls.id, subjectId: subject.id,
          teacherId: teacher.id, day: days[d], startTime: slots[s][0], endTime: slots[s][1],
          room: `Ruang ${cls.name.split(' - ')[0]}`,
        });
      }
    }
  }

  // ---------- attendance (2 recent days, everyone) ----------
  let attSeq = 100;
  for (const date of ['2026-12-07', '2026-12-08']) {
    for (const st of allStudents) {
      const roll = rnd();
      attSeq += 1;
      db.attendance.push({
        id: `att-x${attSeq}`, date, unit: st.unit, classId: st.classId, studentId: st.id,
        status: roll < 0.93 ? 'HADIR' : roll < 0.96 ? 'SAKIT' : roll < 0.99 ? 'IZIN' : 'ALPA',
        method: rnd() < 0.8 ? 'QR_SCAN' : 'MANUAL',
        recordedBy: 'Wali Kelas', recordedAt: `${date}T07:${String(int(5, 29)).padStart(2, '0')}:00Z`,
      });
    }
  }
  for (const t of db.teachers.filter((x) => x.staffType === 'GURU')) {
    db.teacherAttendance.push({
      id: `tatt-x${t.id}`, date: '2026-12-08', unit: t.units[0], teacherId: t.id,
      scheduleId: db.schedules.find((s) => s.teacherId === t.id)?.id || 'sch-1',
      status: rnd() < 0.95 ? 'HADIR' : 'IZIN',
    });
  }

  // ---------- grades (SD/SMP, 3 subjects each) + tahfidz + TK reports ----------
  const weights = { tugas: 0.2, ulangan: 0.25, uts: 0.25, uas: 0.3 };
  let grdSeq = 100;
  for (const st of allStudents.filter((s) => s.unit !== 'TK')) {
    const subjects = db.subjects.filter((s) => s.unit === st.unit).slice(0, 3);
    for (const subject of subjects) {
      const tugas = int(70, 100), ulangan = int(65, 100), uts = int(65, 100), uas = int(65, 100);
      grdSeq += 1;
      db.grades.push({
        id: `grd-x${grdSeq}`, unit: st.unit as 'SD' | 'SMP', studentId: st.id, classId: st.classId,
        subjectId: subject.id, semester: 'Ganjil 2026/2027', tugas, ulangan, uts, uas,
        finalScore: Math.round((tugas * weights.tugas + ulangan * weights.ulangan + uts * weights.uts + uas * weights.uas) * 10) / 10,
        description: pick(['Menguasai materi dengan sangat baik.', 'Pemahaman konsep sudah baik, perlu latihan soal variasi.', 'Menunjukkan kemajuan konsisten sepanjang semester.', 'Aktif bertanya dan membantu teman sebangku.']),
        attitude: pick(['Sangat Baik', 'Baik', 'Baik', 'Cukup'] as const),
        homeroomNote: pick(['Pertahankan semangat belajarnya.', 'Tingkatkan ketelitian saat mengerjakan soal.', 'Sudah mandiri mengatur jadwal murajaah.']),
        verifiedByHomeroom: rnd() < 0.85, published: rnd() < 0.8,
      });
    }
  }
  const surahs = ['An-Naba', 'An-Naziat', 'Abasa', 'At-Takwir', 'Al-Infithar', 'Al-Muthaffifin', 'Al-Insyiqaq', 'Al-Buruj', 'Ath-Thariq', 'Al-Ala', 'Al-Ghasyiyah', 'Al-Fajr', 'Al-Balad', 'Asy-Syams', 'Al-Lail'];
  for (const st of allStudents.filter((s) => s.unit !== 'TK')) {
    const idx = int(0, surahs.length - 1);
    db.tahfidz.push({
      id: `thf-x${st.id}`, studentId: st.id, unit: st.unit, classId: st.classId,
      semester: 'Ganjil 2026/2027',
      targetSurah: st.unit === 'SD' ? 'Juz 30 Tuntas' : 'Juz 30 + Juz 29',
      achievedSurah: `${surahs[0]} - ${surahs[idx]}`,
      achievedAyat: `${idx + 1} surah Juz 30`,
      fluency: pick(['Mumtaz', 'Jayyid Jiddan', 'Jayyid Jiddan', 'Jayyid', 'Perlu Bimbingan'] as const),
      notes: pick(['Tajwid konsisten, makhraj jelas.', 'Perlu murajaah rutin di rumah.', 'Hafalan lancar, mulai tahsin lanjutan.']),
      updatedAt: '2026-12-05',
    });
  }
  for (const st of byUnit('TK')) {
    db.tkReports.push({
      id: `tkr-x${st.id}`, studentId: st.id, classId: st.classId, semester: 'Ganjil 2026/2027',
      motorik: 'Ananda aktif bergerak, mampu melompat dan menjaga keseimbangan dengan baik.',
      bahasa: 'Ananda mampu bercerita kembali dengan kalimat sederhana dan kosakata yang bertambah.',
      sosial: 'Ananda senang bermain bersama dan mulai belajar antre serta berbagi.',
      kemandirian: 'Ananda terbiasa merapikan sepatu dan tas sendiri sebelum pulang.',
      keislaman: 'Ananda hafal doa harian dan mengikuti pembiasaan ibadah dengan antusias.',
      homeroomNote: 'Perkembangan ananda menggembirakan, lanjutkan stimulasi di rumah.',
      verifiedByHomeroom: true, published: rnd() < 0.85,
    });
  }

  // ---------- finance: SPP Nov + Dec for everyone ----------
  const spp: Record<UnitCode, number> = { TK: 550000, SD: 750000, SMP: 950000 };
  let invSeq = 1000;
  let paySeq = 1000;
  for (const [monthLabel, ym, due] of [['November 2026', '202611', '2026-11-10'], ['Desember 2026', '202612', '2026-12-10']] as const) {
    for (const st of allStudents) {
      invSeq += 1;
      const amount = spp[st.unit];
      const roll = rnd();
      const status = ym === '202611' ? (roll < 0.94 ? 'LUNAS' : 'CICIL') : roll < 0.72 ? 'LUNAS' : roll < 0.85 ? 'CICIL' : 'BELUM_BAYAR';
      const paidAmount = status === 'LUNAS' ? amount : status === 'CICIL' ? Math.floor(amount / 2) : 0;
      const invoiceId = `inv-x${invSeq}`;
      db.invoices.push({
        id: invoiceId, invoiceNumber: `INV/${st.unit}/${ym}/${invSeq}`, studentId: st.id, unit: st.unit,
        category: 'SPP Bulanan', monthLabel, amount, discountAmount: 0, paidAmount, status,
        dueDate: due, createdAt: `${ym.slice(0, 4)}-${ym.slice(4)}-01T06:00:00Z`,
      });
      if (paidAmount > 0) {
        paySeq += 1;
        db.payments.push({
          id: `pay-x${paySeq}`, receiptNumber: `KW/${st.unit}/${ym}/${paySeq}`, invoiceId,
          studentId: st.id, unit: st.unit, amount: paidAmount,
          method: rnd() < 0.8 ? 'TRANSFER' : 'TUNAI',
          date: `${ym.slice(0, 4)}-${ym.slice(4)}-${String(int(2, 9)).padStart(2, '0')}`,
          recordedBy: 'Bapak Hendra Wijaya', note: 'SPP ' + monthLabel,
        });
      }
    }
  }
  const expenseDefs: Array<[UnitCode, string, string, number]> = [
    ['SD', 'Gaji & Tunjangan', 'Tunjangan pendidik & wali kelas', 18500000],
    ['SMP', 'Gaji & Tunjangan', 'Tunjangan pendidik SMP', 14200000],
    ['TK', 'Gaji & Tunjangan', 'Tunjangan pendidik TK', 6800000],
    ['SD', 'Operasional & Utilitas', 'Listrik, air, dan internet sekolah', 3400000],
    ['SD', 'Sarana & Prasarana', 'Perawatan AC dan perbaikan kelas', 2750000],
    ['SMP', 'Kegiatan & KBM', 'Bahan praktikum IPA & robotika', 4100000],
    ['TK', 'Kegiatan & KBM', 'Alat permainan edukatif & ATK kelas', 1650000],
    ['SD', 'Kegiatan & KBM', 'Konsumsi kegiatan munaqosyah', 2200000],
  ];
  let expSeq = 100;
  for (const ym of ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12']) {
    for (const [unit, category, description, base] of expenseDefs) {
      expSeq += 1;
      db.expenses.push({
        id: `exp-x${expSeq}`, unit, category: category as never, description,
        amount: Math.round(base * (0.9 + rnd() * 0.25)),
        date: `${ym}-${String(int(5, 27)).padStart(2, '0')}`,
        recordedBy: 'Ibu Ratna Dewi, S.E.', createdAt: `${ym}-28T10:00:00Z`,
      });
    }
  }
  for (let i = 0; i < 10; i++) {
    const st = pick(allStudents);
    db.waivers.push({
      id: `wai-x${i + 1}`, studentId: st.id, unit: st.unit,
      reason: pick(['Program keringanan bersaudara kandung.', 'Orang tua terdampak PHK, mohon keringanan sementara.', 'Anak yatim, diajukan beasiswa yayasan.', 'Keringanan prestasi tahfidz.']),
      requestedDiscount: pick([100000, 150000, 200000, 250000]),
      status: pick(['MENUNGGU_YAYASAN', 'DISETUJUI', 'DISETUJUI', 'DITOLAK'] as const),
      requestedBy: 'Bapak Hendra Wijaya', createdAt: `2026-11-${String(int(3, 27)).padStart(2, '0')}T10:00:00Z`,
    });
  }

  // ---------- PPDB applicants ----------
  const waves = db.ppdbWaves;
  for (let i = 0; i < 45; i++) {
    const wave = waves[i % waves.length];
    const gender = rnd() < 0.5 ? 'L' : 'P';
    const name = personName(gender);
    const father = `${pick(FATHERS)} ${pick(LAST)}`;
    const channel = rnd() < 0.7 ? 'ONLINE' : 'OFFLINE';
    db.ppdbApplicants.push({
      id: `app-x${i + 1}`,
      registrationNumber: `PPDB-${wave.unit}-${channel === 'ONLINE' ? 'ONL' : 'OFF'}-2027-${String(101 + i)}`,
      registrationChannel: channel, unit: wave.unit, waveId: wave.id, studentName: name,
      gender: gender as 'L' | 'P',
      birthDate: `${wave.unit === 'TK' ? int(2021, 2022) : wave.unit === 'SD' ? int(2019, 2020) : int(2013, 2014)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
      originSchool: wave.unit === 'TK' ? '-' : pick(['TKIT Al-Falaq', 'SDIT Bina Insan', 'SD Negeri 1 Mlati', 'TKIT Nurul Ilmi', 'SDIT Luqman Al-Hakim']),
      parentName: father, parentPhone: phone(),
      parentEmail: `${name.split(' ')[0].toLowerCase()}.ppdb@contoh.id`,
      address: `${pick(AREAS)}, ${pick(CITIES)}`,
      docsStatus: pick(['LENGKAP', 'LENGKAP', 'LENGKAP', 'KURANG'] as const),
      docsNote: 'Berkas diverifikasi TU.',
      uploadedDocs: ['Formulir Pendaftaran', 'Fotokopi KK', 'Fotokopi Akta Kelahiran'],
      selectionDate: '2027-01-18',
      selectionResult: pick(['MENUNGGU', 'MENUNGGU', 'LULUS_SELEKSI', 'CADANGAN'] as const),
      decisionStatus: pick(['PROSES', 'PROSES', 'DITERIMA'] as const),
      createdAt: `2026-11-${String(int(2, 28)).padStart(2, '0')}T08:00:00Z`,
    });
  }

  // ---------- calendar, announcements, messages, notifications ----------
  const events: Array<[UnitCode | 'ALL', string, string, 'Libur' | 'Ujian' | 'Kegiatan']> = [
    ['ALL', 'Penilaian Akhir Semester Ganjil', '2026-12-14', 'Ujian'],
    ['ALL', 'Pembagian Rapor Semester Ganjil', '2026-12-20', 'Kegiatan'],
    ['ALL', 'Libur Semester Ganjil', '2026-12-21', 'Libur'],
    ['ALL', 'Hari Pertama Semester Genap', '2027-01-04', 'Kegiatan'],
    ['SD', 'Lomba Tahfidz Antar Kelas SD', '2026-12-11', 'Kegiatan'],
    ['SMP', 'Try Out Asesmen Madrasah Kelas 9', '2027-01-11', 'Ujian'],
    ['TK', 'Pentas Seni & Wisuda Tahfidz TK', '2026-12-19', 'Kegiatan'],
    ['ALL', 'Isra Miraj Nabi Muhammad SAW', '2027-01-15', 'Libur'],
    ['SD', 'Outing Class Museum Gunung Merapi', '2027-01-21', 'Kegiatan'],
    ['SMP', 'Kemah Pramuka & Leadership Camp', '2027-01-29', 'Kegiatan'],
    ['ALL', 'Peringatan Hari Guru Nasional', '2026-11-25', 'Kegiatan'],
    ['ALL', 'Maulid Nabi Muhammad SAW', '2026-09-25', 'Libur'],
  ];
  events.forEach(([unit, title, date, category], i) => {
    db.calendarEvents.push({ id: `cal-x${i + 1}`, unit, title, date, category, description: `${title} — agenda resmi SISIT International School.` });
  });
  const announcementDefs: Array<[string, UnitCode | 'ALL', 'Pengumuman' | 'Artikel' | 'Kegiatan', boolean]> = [
    ['Jadwal Penilaian Akhir Semester Ganjil 2026/2027', 'ALL', 'Pengumuman', true],
    ['Siswa SMPIT Juara 1 Olimpiade Sains Kabupaten', 'SMP', 'Artikel', true],
    ['Program Tahfidz Pagi: Target Juz 30 untuk Kelas 5-6', 'SD', 'Artikel', true],
    ['Pentas Seni TKIT: Tampil Percaya Diri Sejak Dini', 'TK', 'Kegiatan', true],
    ['Pengingat Pembayaran SPP Desember', 'ALL', 'Pengumuman', false],
    ['Pembukaan Ekstrakurikuler Robotika Semester Genap', 'SD', 'Kegiatan', true],
    ['Kajian Parenting: Mendampingi Anak di Era Digital', 'ALL', 'Kegiatan', true],
    ['Hasil Munaqosyah Tahfidz Semester Ganjil', 'ALL', 'Artikel', true],
  ];
  announcementDefs.forEach(([title, unit, category, publishToWeb], i) => {
    db.announcements.push({
      id: `ann-x${i + 1}`, title, unit, category, publishToWeb,
      content: `${title}. Informasi lengkap dapat ditanyakan melalui TU unit masing-masing atau portal orang tua SISIT.`,
      authorName: 'Tim Humas & PPDB Yayasan',
      createdAt: `2026-${String(int(9, 12)).padStart(2, '0')}-${String(int(2, 27)).padStart(2, '0')}T08:00:00Z`,
    });
  });
  for (let i = 0; i < 24; i++) {
    const st = pick(allStudents);
    db.messages.push({
      id: `msg-x${i + 1}`, studentId: st.id, unit: st.unit,
      senderId: 'usr-ortu', senderName: st.parentName, senderRole: 'ORANG_TUA',
      body: pick([
        'Assalamualaikum Ustadzah, mohon info jadwal murajaah pekan ini.',
        'Assalamualaikum, ananda izin tidak masuk besok karena keperluan keluarga.',
        'Terima kasih atas bimbingannya, ananda semangat sekali menghafal di rumah.',
        'Mohon info pengumpulan tugas pekan ini, Ustadz.',
      ]),
      createdAt: `2026-12-0${int(1, 8)}T0${int(7, 9)}:15:00Z`,
    });
  }
  for (let i = 0; i < 40; i++) {
    const st = pick(allStudents);
    db.notifications.push({
      id: `ntf-x${i + 1}`, targetRole: 'ORANG_TUA', targetStudentId: st.id, unit: st.unit,
      category: pick(['SPP_REMINDER', 'EXAM_TASK_REMINDER', 'ACADEMIC'] as const),
      channels: ['IN_APP', 'PUSH'], dueDate: '2026-12-14', referenceId: 'cal-x1',
      title: pick(['Pengingat SPP Desember', 'Jadwal Ujian Semester Ganjil', 'Setoran Tahfidz Pekan Ini']),
      message: `Unit ${st.unit} · Informasi untuk wali ${st.name}.`,
      read: rnd() < 0.5, createdAt: '2026-12-07T08:00:00Z',
    });
  }

  // ---------- kesiswaan, UKS, izin, surat, buku tamu ----------
  const ekskulDefs: Array<[UnitCode, string, string, string]> = [
    ['SD', 'Robotika & Coding Anak', 'Ustadz Bagus Hartono, S.Kom.', 'Rabu 15:30 - 17:00'],
    ['SD', 'Pramuka Siaga & Penggalang', 'Kak Dimas', 'Jumat 15:30 - 17:00'],
    ['SD', 'Futsal & Bela Diri', 'Coach Yoga', 'Sabtu 07:00 - 08:30'],
    ['SMP', 'Klub Sains & Olimpiade', 'Ustadz Fajar Nugroho, M.Si.', 'Selasa 15:30 - 17:00'],
    ['SMP', 'Jurnalistik & Media Sekolah', 'Ustadzah Ratna Sari, S.Pd.', 'Kamis 15:30 - 17:00'],
    ['SMP', 'Panahan & Berkuda', 'Coach Dimas', 'Sabtu 08:00 - 10:00'],
    ['TK', 'Tari & Gerak Lagu Islami', 'Ustadzah Sari Wulandari, S.Pd.', 'Rabu 10:00 - 11:00'],
    ['TK', 'Melukis & Mewarnai', 'Ustadzah Dewi Anggraini, S.Pd.AUD', 'Kamis 10:00 - 11:00'],
  ];
  ekskulDefs.forEach(([unit, name, coachName, schedule], i) => {
    const members = byUnit(unit).slice(i * 3, i * 3 + int(10, 16)).map((s) => s.id);
    db.extracurriculars.push({ id: `eks-x${i + 1}`, unit, name, coachName, schedule, memberIds: members });
  });
  for (let i = 0; i < 30; i++) {
    const st = pick(allStudents.filter((s) => s.unit !== 'TK'));
    db.achievements.push({
      id: `ach-x${i + 1}`, studentId: st.id, unit: st.unit,
      title: pick(['Juara 1 Musabaqah Hifdzil Quran', 'Medali Emas Olimpiade Matematika', 'Juara 2 Lomba Pidato Bahasa Arab', 'Juara 1 Lomba Robotika', 'Juara Harapan Lomba Kaligrafi', 'Best Speaker English Speech Contest']),
      level: pick(['Sekolah', 'Kabupaten', 'Kabupaten', 'Provinsi', 'Nasional'] as const),
      date: `2026-${String(int(8, 11)).padStart(2, '0')}-${String(int(3, 27)).padStart(2, '0')}`,
      certificateNumber: `PIAGAM/2026/${100 + i}`,
    });
  }
  for (let i = 0; i < 14; i++) {
    const st = pick(allStudents.filter((s) => s.unit !== 'TK'));
    db.behaviors.push({
      id: `beh-x${i + 1}`, studentId: st.id, unit: st.unit,
      date: `2026-11-${String(int(3, 27)).padStart(2, '0')}`,
      type: rnd() < 0.7 ? 'PEMBINAAN_BK' : 'PELANGGARAN',
      description: pick(['Pendampingan manajemen waktu belajar dan murajaah.', 'Terlambat masuk kelas tiga kali dalam sepekan.', 'Konseling motivasi belajar bersama guru BK.']),
      points: int(0, 10), followUp: 'Orang tua diajak berdiskusi dan menyepakati pendampingan di rumah.',
      recordedBy: 'Ibu Sinta Maharani, S.Psi.',
    });
  }
  for (let i = 0; i < 18; i++) {
    const st = pick(allStudents);
    db.leaveRequests.push({
      id: `lv-x${i + 1}`, studentId: st.id, unit: st.unit,
      date: `2026-12-${String(int(9, 18)).padStart(2, '0')}`,
      type: rnd() < 0.5 ? 'SAKIT' : 'IZIN',
      reason: pick(['Demam dan perlu istirahat di rumah.', 'Keperluan keluarga ke luar kota.', 'Kontrol ke dokter gigi.']),
      submittedBy: st.parentName,
      status: rnd() < 0.6 ? 'DISETUJUI' : 'MENUNGGU',
      createdAt: '2026-12-08T06:00:00Z',
    });
  }
  for (let i = 0; i < 18; i++) {
    const st = pick(allStudents);
    db.uksVisits.push({
      id: `uks-x${i + 1}`, studentId: st.id, unit: st.unit,
      date: `2026-12-0${int(1, 8)}`,
      complaint: pick(['Pusing ringan setelah olahraga', 'Mual dan lemas', 'Luka lecet di lutut', 'Batuk dan pilek', 'Sakit perut ringan']),
      temperature: `${(36 + rnd()).toFixed(1)} °C`, bloodPressure: '100/70 mmHg',
      treatment: 'Istirahat di ruang UKS dan observasi 30 menit.',
      medicine: 'Tanpa obat kimia (observasi istirahat)', referred: false,
      allergyNote: pick(['Tidak ada alergi tercatat', 'Alergi debu', 'Alergi dingin berlebih']),
      recordedBy: 'Ibu Anisa Puspita, A.Md.Kep.',
    });
  }
  for (let i = 0; i < 16; i++) {
    const masuk = i % 2 === 0;
    db.letters.push({
      id: `let-x${i + 1}`, direction: masuk ? 'MASUK' : 'KELUAR',
      unit: pick(['TK', 'SD', 'SMP'] as const),
      letterNumber: `${int(100, 499)}/SISIT/${pick(['XI', 'XII'])}/2026`,
      date: `2026-${pick(['11', '12'])}-${String(int(2, 27)).padStart(2, '0')}`,
      counterparty: pick(['Dinas Pendidikan Kabupaten Sleman', 'Kemenag Kabupaten Sleman', 'JSIT Indonesia Wilayah DIY', 'Puskesmas Mlati', 'Komite Sekolah']),
      subject: pick(['Undangan rapat koordinasi', 'Permohonan data peserta didik', 'Kerja sama program kesehatan sekolah', 'Pemberitahuan jadwal akreditasi', 'Undangan pelatihan guru']),
      category: pick(['Dinas', 'Yayasan', 'Kerja Sama']),
      fileSummary: `Surat_${i + 1}_2026.pdf`,
      dispositionTo: masuk ? 'Kepala Unit & TU' : undefined,
      dispositionInstruction: masuk ? 'Mohon ditindaklanjuti dan dilaporkan.' : undefined,
      dispositionDeadline: masuk ? '2026-12-15' : undefined,
      dispositionStatus: masuk ? pick(['BELUM_DITINDAKLANJUTI', 'PROSES', 'SELESAI'] as const) : undefined,
      signerName: masuk ? undefined : 'Dr. H. Ahmad Zaki',
    });
  }
  for (let i = 0; i < 16; i++) {
    db.guestbook.push({
      id: `gst-x${i + 1}`, unit: pick(['TK', 'SD', 'SMP'] as const),
      visitorName: `${pick(FATHERS)} ${pick(LAST)}`,
      organization: pick(['Calon Wali Murid PPDB', 'Dinas Pendidikan', 'Vendor Sarana Sekolah', 'Alumni']),
      purpose: pick(['Konsultasi PPDB', 'Survei lokasi kegiatan', 'Pengiriman barang', 'Silaturahmi']),
      targetPerson: 'TU Unit',
      checkInTime: `2026-12-0${int(1, 8)}T0${int(8, 9)}:10:00Z`,
      checkOutTime: `2026-12-0${int(1, 8)}T10:00:00Z`,
      receiverName: 'Bapak Hendra Wijaya', selfCheckIn: rnd() < 0.4,
    });
  }

  // ---------- alumni, silabus, LMS, jurnal ----------
  const institutions = ['Universitas Gadjah Mada', 'Universitas Islam Indonesia', 'Pondok Pesantren Modern Darussalam', 'SMAIT Abu Bakar Yogyakarta', 'MAN 1 Yogyakarta', 'Universitas Negeri Yogyakarta', 'Pondok Pesantren Al-Irsyad', 'SMK Negeri 2 Depok'];
  for (let i = 0; i < 36; i++) {
    const gender = rnd() < 0.5 ? 'L' : 'P';
    const name = personName(gender);
    db.alumni.push({
      id: `alm-x${i + 1}`, studentId: `stu-old-x${i + 1}`, name,
      unit: pick(['SD', 'SMP', 'SMP'] as const),
      graduationYear: String(int(2022, 2025)),
      phone: phone(), email: `${name.split(' ')[0].toLowerCase()}.alumni@contoh.id`,
      pathway: pick(['KULIAH', 'MONDOK', 'LANJUT_JENJANG', 'BEKERJA'] as const),
      institutionName: pick(institutions),
      achievementNote: pick(['Hafidz 10 Juz saat lulus.', 'Diterima jalur prestasi.', 'Aktif di organisasi alumni.', '']),
    });
  }
  let sylSeq = 100;
  for (const cls of db.classrooms.filter((c) => c.unit !== 'TK')) {
    const subject = db.subjects.find((s) => s.unit === cls.unit);
    if (!subject) continue;
    for (let m = 1; m <= 4; m++) {
      sylSeq += 1;
      db.syllabus.push({
        id: `syl-x${sylSeq}`, unit: cls.unit, subjectId: subject.id, classId: cls.id,
        meetingNumber: m, competency: `KD 3.${m} Memahami konsep dasar ${subject.name}`,
        topic: `Pertemuan ${m}: pengantar dan latihan terbimbing ${subject.name}`,
        durationMinutes: 90, teachingDocName: `RPP_${subject.code}_P${m}.pdf`,
      });
    }
  }
  let jrnSeq = 100;
  for (const sch of db.schedules.slice(0, 40)) {
    jrnSeq += 1;
    db.journals.push({
      id: `jrn-x${jrnSeq}`, date: '2026-12-07', unit: sch.unit, classId: sch.classId,
      scheduleId: sch.id, subjectId: sch.subjectId, teacherId: sch.teacherId,
      topic: 'Pembelajaran sesuai RPP dan penguatan karakter.',
      notes: 'Siswa mengikuti pembelajaran dengan aktif; tugas rumah diberikan.',
      realizedHours: 2, filledAt: '2026-12-07T11:00:00Z',
    });
  }
  const courseClasses = db.classrooms.filter((c) => c.unit !== 'TK').slice(0, 8);
  courseClasses.forEach((cls, i) => {
    const subject = db.subjects.filter((s) => s.unit === cls.unit)[i % 3];
    const teacher = db.teachers.find((t) => t.subjectIds.includes(subject.id)) || db.teachers[0];
    const classStudents = allStudents.filter((s) => s.classId === cls.id);
    db.lmsCourses.push({
      id: `lms-x${i + 1}`, unit: cls.unit, subjectId: subject.id, classId: cls.id, teacherId: teacher.id,
      title: `${subject.name} — ${cls.name.split(' - ')[0]}`,
      description: `Kursus LMS ${subject.name} untuk kelas ${cls.name}, terhubung silabus semester ganjil.`,
      liveSessionUrl: `https://meet.jit.si/sisit-${cls.id}`,
      liveSessionSchedule: 'Kamis, 13:00 - 14:00 WIB',
      materials: [1, 2, 3].map((m) => ({
        id: `mat-x${i}-${m}`, title: `Materi ${m}: ${subject.name}`,
        type: pick(['VIDEO', 'PDF', 'SLIDE'] as const),
        urlOrSummary: `Ringkasan materi pertemuan ${m} beserta latihan mandiri.`,
        openedByStudentIds: classStudents.slice(0, int(5, 12)).map((s) => s.id),
      })),
      assignments: [{
        id: `asg-x${i}`, title: `Tugas ${subject.name} Pekan Ini`, dueDate: '2026-12-13',
        description: 'Kerjakan latihan pada modul dan unggah jawabanmu di sini.',
        submissions: classStudents.slice(0, int(4, 10)).map((s) => ({
          studentId: s.id, answerText: 'Jawaban terlampir sesuai instruksi guru.',
          submittedAt: '2026-12-08T10:00:00Z', score: int(75, 100), feedback: 'Bagus, pertahankan.',
        })),
      }],
      exams: [{
        id: `exm-x${i}`, title: `Kuis ${subject.name}`, scheduledDate: '2026-12-12',
        durationMinutes: 45, randomize: true,
        questions: [1, 2, 3].map((q) => ({
          id: `q-x${i}-${q}`, type: 'PG' as const,
          prompt: `Soal ${q} ${subject.name}: pilih jawaban yang paling tepat.`,
          options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'], correctIndex: q % 4, points: 10,
        })),
        attempts: classStudents.slice(0, int(3, 8)).map((s) => ({
          studentId: s.id, answers: {}, objectiveScore: int(20, 30), essayScore: 0,
          totalScore: int(70, 100), submittedAt: '2026-12-08T11:00:00Z',
        })),
      }],
      forumPosts: [{
        id: `frm-x${i}`, authorName: teacher.name, authorRole: 'GURU' as const,
        message: 'Assalamualaikum, materi pekan ini sudah tersedia. Silakan dipelajari sebelum kelas.',
        createdAt: '2026-12-07T08:00:00Z',
      }],
    });
  });

  // ---------- facilities & gallery (reuse existing photos) ----------
  const photos = [
    '/src/assets/images/facility_tahfidz_hall_1796619755672.jpg',
    '/src/assets/images/facility_science_lab_1796619756398.jpg',
    '/src/assets/images/gallery_activity_archery_1796619755896.jpg',
    '/src/assets/images/hero_islamic_school_1796619755829.jpg',
  ];
  const facilityDefs: Array<[string, UnitCode | 'ALL', string]> = [
    ['Laboratorium Komputer & Robotika', 'SMP', 'Ruang praktik informatika dengan perangkat robotika edukasi.'],
    ['Perpustakaan & Pojok Baca', 'ALL', 'Koleksi buku anak, kitab, dan referensi guru.'],
    ['Lapangan Olahraga & Panahan', 'ALL', 'Area olahraga, upacara, dan ekstrakurikuler panahan.'],
    ['Ruang UKS & Konseling', 'ALL', 'Layanan kesehatan dan pendampingan psikologi sekolah.'],
    ['Masjid & Aula Serbaguna', 'ALL', 'Pusat ibadah, kajian, dan kegiatan bersama yayasan.'],
    ['Kantin Sehat & Dapur Gizi', 'ALL', 'Makanan bergizi dengan menu yang diawasi ahli gizi.'],
  ];
  facilityDefs.forEach(([name, unit, description], i) => {
    db.facilities.push({ id: `fac-x${i + 1}`, name, unit, description, imageUrl: photos[i % photos.length] });
  });
  const galleryDefs: Array<[string, UnitCode]> = [
    ['Munaqosyah Tahfidz Semester Ganjil', 'SD'],
    ['Praktikum Robotika Kelas 7', 'SMP'],
    ['Bermain Sambil Belajar di Sentra TK', 'TK'],
    ['Lomba Panahan Antar Kelas', 'SD'],
    ['Kajian Parenting Bulanan', 'SMP'],
    ['Wisuda Tahfidz Juz 30', 'SD'],
  ];
  galleryDefs.forEach(([title, unit], i) => {
    db.gallery.push({ id: `gal-x${i + 1}`, title, unit, date: `2026-11-${String(int(5, 27)).padStart(2, '0')}`, imageUrl: photos[i % photos.length] });
  });

  // ---------- audit & email logs ----------
  for (let i = 0; i < 16; i++) {
    db.auditLogs.push({
      id: `aud-x${i + 1}`,
      actorName: pick(['Dr. H. Ahmad Zaki', 'Bapak Hendra Wijaya', 'Ustadzah Siti Aminah, M.Pd.']),
      actorRole: pick(['YAYASAN', 'TU', 'KEPALA_UNIT'] as const),
      action: pick(['TAMBAH_DATA', 'UBAH_DATA', 'VERIFIKASI', 'EKSPOR_LAPORAN']),
      entity: pick(['Data Siswa', 'Keuangan', 'Nilai & Rapor', 'PPDB', 'Jadwal Pelajaran']),
      detail: 'Perubahan data tercatat otomatis oleh sistem.',
      timestamp: `2026-12-0${int(1, 8)}T0${int(8, 9)}:30:00Z`,
    });
  }
  db.emailLogs = db.emailLogs || [];
  for (let i = 0; i < 24; i++) {
    const st = pick(allStudents);
    db.emailLogs.push({
      id: `eml-x${i + 1}`, recipientEmail: st.parentEmail, recipientName: st.parentName,
      recipientRole: 'ORANG_TUA', unit: st.unit, studentId: st.id,
      category: pick(['SPP_REMINDER', 'EXAM_TASK_REMINDER', 'SYSTEM'] as const),
      referenceId: 'cal-x1',
      subject: '[SISIT International School] Informasi Sekolah',
      body: `Assalamualaikum ${st.parentName},\n\nBerikut informasi terbaru dari SISIT International School untuk ananda ${st.name}.`,
      status: 'TERKIRIM', deliveryNote: 'Terkirim melalui SISIT Mailer (mode prototipe).',
      sentBy: 'Dr. H. Ahmad Zaki', sentAt: '2026-12-07T08:00:00Z',
    });
  }

  // ---------- keislaman: setoran tahfidz, target juz, tahsin, mutaba'ah ----------
  const sdSmp = allStudents.filter((s) => s.unit !== 'TK');
  const juz30Surahs: Array<[string, number]> = [
    ['An-Naba', 40], ['An-Naziat', 46], ['Abasa', 42], ['At-Takwir', 29], ['Al-Infithar', 19],
    ['Al-Muthaffifin', 36], ['Al-Insyiqaq', 25], ['Al-Buruj', 22], ['Ath-Thariq', 17], ['Al-Ala', 19],
    ['Al-Ghasyiyah', 26], ['Al-Fajr', 30], ['Al-Balad', 20], ['Asy-Syams', 15], ['Al-Lail', 21],
    ['Ad-Dhuha', 11], ['Asy-Syarh', 8], ['At-Tin', 8], ['Al-Alaq', 19], ['Al-Qadr', 5],
  ];
  const juz29Surahs: Array<[string, number]> = [
    ['Al-Mulk', 30], ['Al-Qalam', 52], ['Al-Haqqah', 52], ['Al-Maarij', 44], ['Nuh', 28],
    ['Al-Jinn', 28], ['Al-Muzzammil', 20], ['Al-Muddatsir', 56], ['Al-Qiyamah', 40], ['Al-Insan', 31],
  ];
  const juz28Surahs: Array<[string, number]> = [
    ['Al-Mujadilah', 22], ['Al-Hasyr', 24], ['Al-Mumtahanah', 13], ['As-Saff', 14], ['Al-Jumuah', 11],
    ['Al-Munafiqun', 11], ['At-Taghabun', 18], ['Ath-Thalaq', 12], ['At-Tahrim', 12],
  ];
  const juz1Surahs: Array<[string, number]> = [['Al-Baqarah', 141]];
  const juz2Surahs: Array<[string, number]> = [['Al-Baqarah', 252]];
  const surahPool: Array<[number, Array<[string, number]>]> = [
    [30, juz30Surahs], [30, juz30Surahs], [29, juz29Surahs], [28, juz28Surahs], [1, juz1Surahs], [2, juz2Surahs],
  ];
  const fluencies = ['Mumtaz', 'Jayyid Jiddan', 'Jayyid Jiddan', 'Jayyid', 'Perlu Bimbingan'] as const;
  const setoranNotes = [
    'Tajwid konsisten, makhraj jelas.', 'Perlu murajaah rutin di rumah.', 'Hafalan lancar, lanjut ayat berikutnya.',
    'Panjang pendek mad perlu diperhatikan.', 'Waqaf dan ibtida semakin baik.', 'Setoran tuntas tanpa melihat mushaf.',
  ];
  for (let i = 0; i < 400; i++) {
    const st = pick(sdSmp);
    const [juz, surahs] = pick(surahPool);
    const [surah, maxAyat] = pick(surahs);
    const ayatFrom = int(1, Math.max(1, maxAyat - 9));
    const ayatTo = Math.min(maxAyat, ayatFrom + int(4, 14));
    const day = int(24, 30) + int(0, 9); // 24 Nov - 9 Des 2026 tersebar
    const date = day <= 30 ? `2026-11-${String(day).padStart(2, '0')}` : `2026-12-${String(day - 30).padStart(2, '0')}`;
    db.tahfidzSetoran.push({
      id: `stx-${i + 1}`, studentId: st.id, unit: st.unit, classId: st.classId, date,
      type: rnd() < 0.55 ? 'ZIYADAH' : 'MURAJAAH', surah, ayatFrom, ayatTo, juz,
      fluency: pick(fluencies), notes: pick(setoranNotes),
      recordedBy: pick(['Ustadzah Laila Nurhasanah, S.Pd.', 'Ustadz Syamsul Arifin, Lc.', 'Ustadz Muhammad Ridwan, Lc.']),
    });
  }
  db.tahfidzSetoran.sort((a, b) => b.date.localeCompare(a.date));

  const targetStudents = [...sdSmp].sort(() => rnd() - 0.5).slice(0, 120);
  for (const st of targetStudents) {
    const targetJuz = st.unit === 'SD' ? pick([1, 1.5, 2, 2, 3]) : pick([2, 3, 3, 4, 5]);
    const achievedJuz = Math.round(targetJuz * (0.3 + rnd() * 0.65) * 10) / 10;
    db.tahfidzTargets.push({
      id: `tgt-${st.id}`, studentId: st.id, unit: st.unit, classId: st.classId,
      semester: 'Ganjil 2026/2027', targetJuz, achievedJuz, updatedAt: '2026-12-08',
    });
  }

  const tahsinLevels = ['Jilid 1', 'Jilid 2', 'Jilid 3', 'Jilid 4', 'Jilid 5', 'Jilid 6', "Al-Qur'an", 'Tajwid Lanjutan'];
  const tahsinStudents = [...allStudents.filter((s) => s.unit !== 'SMP')].sort(() => rnd() - 0.5).slice(0, 150);
  for (const st of tahsinStudents) {
    const levelIdx = st.unit === 'TK' ? int(0, 2) : int(1, tahsinLevels.length - 1);
    db.tahsinRecords.push({
      id: `ths-${st.id}`, studentId: st.id, unit: st.unit, classId: st.classId,
      level: tahsinLevels[levelIdx], page: int(1, 44),
      status: rnd() < 0.18 ? 'LULUS' : 'BELAJAR',
      notes: pick(['Makhraj huruf hijaiyah semakin tepat.', 'Perlu latihan huruf berharakat tanwin.', 'Bacaan tartil, lanjut halaman berikutnya.', 'Fokus pada hukum nun sukun dan mad.']),
      updatedAt: `2026-12-0${int(1, 9)}`,
    });
  }

  const mutabaahDates: string[] = [];
  for (let d = 26; d <= 30; d++) mutabaahDates.push(`2026-11-${d}`);
  for (let d = 1; d <= 9; d++) mutabaahDates.push(`2026-12-0${d}`);
  for (let i = 0; i < 600; i++) {
    const st = pick(allStudents);
    const location = rnd() < 0.5 ? 'SEKOLAH' : 'RUMAH';
    const p = 0.72 + rnd() * 0.26;
    db.mutabaah.push({
      id: `mtb-${i + 1}`, studentId: st.id, unit: st.unit, classId: st.classId,
      date: pick(mutabaahDates), location,
      subuh: rnd() < p - 0.12, dzuhur: rnd() < p + 0.05, ashar: rnd() < p,
      maghrib: rnd() < p + 0.03, isya: rnd() < p - 0.05, dhuha: rnd() < p - 0.08,
      tilawahMenit: pick([0, 5, 10, 10, 15, 15, 20, 30]),
      adab: pick(['BAIK', 'BAIK', 'BAIK', 'CUKUP', 'CUKUP', 'PERLU_BIMBINGAN'] as const),
      notes: pick(['', '', 'Sholat berjamaah di masjid.', 'Tilawah ba-da Maghrib bersama orang tua.', 'Perlu diingatkan sholat Subuh tepat waktu.', 'Adab makan dan doa harian sudah mandiri.']),
      recordedBy: location === 'SEKOLAH' ? 'Wali Kelas' : st.parentName,
      recordedByRole: location === 'SEKOLAH' ? 'WALI_KELAS' : 'ORANG_TUA',
    });
  }
  db.mutabaah.sort((a, b) => b.date.localeCompare(a.date));
}
