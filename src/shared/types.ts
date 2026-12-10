export type UnitCode = 'TK' | 'SD' | 'SMP';

export type UserRole =
  | 'YAYASAN'
  | 'KEPALA_UNIT'
  | 'TU'
  | 'GURU'
  | 'WALI_KELAS'
  | 'SISWA'
  | 'ORANG_TUA';

export type ModuleKey =
  | 'dashboard'
  | 'kalender_akademik'
  | 'kalender_mapel'
  | 'manajemen_pengguna'
  | 'guru_pegawai'
  | 'laporan_dokumen'
  | 'akun'
  | 'master'
  | 'ppdb'
  | 'jadwal_absensi'
  | 'nilai_tahfidz'
  | 'keislaman'
  | 'kesiswaan'
  | 'keuangan'
  | 'portal_ortu'
  | 'identitas_web'
  | 'alumni'
  | 'surat'
  | 'buku_tamu'
  | 'uks'
  | 'kartu_siswa'
  | 'silabus_lms'
  | 'notifikasi';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  units: UnitCode[];
  active: boolean;
  isUksOfficer?: boolean;
  homeroomClassId?: string;
  linkedStudentIds?: string[]; // for ORANG_TUA or SISWA
  teacherId?: string;
  permissions: ModuleKey[];
  createdAt: string;
}

export interface SchoolIdentity {
  schoolName: string;
  yayasanName: string;
  unitsActive: UnitCode[];
  foundedYear: string;
  vision: string;
  mission: string;
  motto: string;
  primaryColor: string;
  logoUrl: string;
  yayasanLogoUrl: string;
  heroPhotoUrl: string;
  address: string;
  village: string;
  district: string;
  city: string;
  province: string;
  postalCode: string;
  phone: string;
  email: string;
  website: string;
  npsn: string;
  operationalPermit: string;
  accreditation: string;
  accreditationValidUntil: string;
  headmasterName: string;
  yayasanChairName: string;
  letterheadTagline: string;
  digitalStampText: string;
}

export interface WebSectionConfig {
  id: string;
  key: 'tentang' | 'admission' | 'fasilitas' | 'ppdb' | 'artikel' | 'galeri' | 'alumni' | 'brosur';
  title: string;
  order: number;
  visibility: 'PUBLIC' | 'INTERNAL' | 'HIDDEN';
}

export interface AcademicYear {
  id: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  startDate: string;
  endDate: string;
  active: boolean;
}

export interface Classroom {
  id: string;
  unit: UnitCode;
  academicYearId: string;
  name: string;
  gradeLevel: string;
  homeroomTeacherId: string;
  capacity: number;
}

export interface Subject {
  id: string;
  unit: UnitCode;
  code: string;
  name: string;
  category: 'Umum' | 'Keislaman' | 'Muatan Lokal';
  weeklyHours: number;
  kkm?: number; // Kriteria Ketuntasan Minimal (default 75)
}

export interface Teacher {
  id: string;
  name: string;
  nip: string;
  staffType?: 'GURU' | 'PEGAWAI';
  position?: string;
  joinYear?: string;
  units: UnitCode[];
  subjectIds: string[];
  employmentStatus: 'Tetap Yayasan' | 'Kontrak' | 'Honorer';
  phone: string;
  email: string;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  name: string;
  gender: 'L' | 'P';
  unit: UnitCode;
  classId: string;
  status: 'AKTIF' | 'LULUS' | 'PINDAH';
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  birthDate: string;
  address: string;
  bloodType: string;
  emergencyContact: string;
  qrToken: string;
  qrIssuedAt: string;
  photoUrl?: string; // foto siswa (data URL pada mode prototipe)
  classHistory: Array<{ academicYear: string; className: string; unit: UnitCode }>;
  graduationYear?: string;
}

export interface CalendarEvent {
  id: string;
  unit: UnitCode | 'ALL';
  title: string;
  date: string;
  category: 'Libur' | 'Ujian' | 'Kegiatan';
  description: string;
}

export interface PpdbWave {
  id: string;
  unit: UnitCode;
  name: string;
  academicYear: string;
  quota: number;
  startDate: string;
  endDate: string;
  feeInfo: string;
  requirements: string;
  active: boolean;
}

export interface PpdbApplicant {
  id: string;
  registrationNumber: string;
  registrationChannel?: 'ONLINE' | 'OFFLINE';
  unit: UnitCode;
  waveId: string;
  studentName: string;
  gender: 'L' | 'P';
  birthDate: string;
  originSchool: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  address: string;
  docsStatus: 'LENGKAP' | 'KURANG' | 'DITOLAK';
  docsNote: string;
  uploadedDocs: string[];
  uploadedDocFiles?: Array<{ name: string; size?: number; dataUrl: string }>;
  selectionDate?: string;
  selectionResult?: 'MENUNGGU' | 'LULUS_SELEKSI' | 'CADANGAN' | 'TIDAK_LULUS';
  decisionStatus: 'PROSES' | 'DITERIMA' | 'DITOLAK';
  convertedStudentId?: string;
  createdAt: string;
}

export interface ScheduleSlot {
  id: string;
  unit: UnitCode;
  classId: string;
  subjectId: string;
  teacherId: string;
  day: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
  startTime: string;
  endTime: string;
  room: string;
}

export type AttendanceStatus = 'HADIR' | 'SAKIT' | 'IZIN' | 'ALPA';

export interface AttendanceRecord {
  id: string;
  date: string;
  unit: UnitCode;
  classId: string;
  studentId: string;
  scheduleId?: string; // undefined = daily attendance, set = per-meeting KBM
  status: AttendanceStatus;
  method: 'MANUAL' | 'QR_SCAN' | 'IZIN_ORTU';
  note?: string;
  recordedBy: string;
  recordedAt: string;
}

export interface TeacherAttendance {
  id: string;
  date: string;
  unit: UnitCode;
  teacherId: string;
  scheduleId: string;
  status: 'HADIR' | 'IZIN' | 'SAKIT' | 'DIGANTIKAN';
  note?: string;
}

export interface ClassJournal {
  id: string;
  date: string;
  unit: UnitCode;
  classId: string;
  scheduleId: string;
  subjectId: string;
  teacherId: string;
  syllabusItemId?: string;
  topic: string;
  notes: string;
  realizedHours: number;
  filledAt: string;
}

export interface LeaveRequest {
  id: string;
  studentId: string;
  unit: UnitCode;
  date: string;
  type: 'SAKIT' | 'IZIN';
  reason: string;
  submittedBy: string;
  status: 'MENUNGGU' | 'DISETUJUI';
  createdAt: string;
}

export interface UnitGradeWeights {
  unit: UnitCode;
  tugas: number;
  ulangan: number;
  uts: number;
  uas: number;
}

export interface GradeRecord {
  id: string;
  unit: 'SD' | 'SMP';
  studentId: string;
  classId: string;
  subjectId: string;
  semester: string;
  tugas: number;
  ulangan: number;
  uts: number;
  uas: number;
  finalScore: number;
  description: string;
  attitude: 'Sangat Baik' | 'Baik' | 'Cukup';
  homeroomNote: string;
  verifiedByHomeroom: boolean;
  published: boolean;
}

export interface TkDevelopmentalReport {
  id: string;
  studentId: string;
  classId: string;
  semester: string;
  motorik: string;
  bahasa: string;
  sosial: string;
  kemandirian: string;
  keislaman: string;
  homeroomNote: string;
  verifiedByHomeroom: boolean;
  published: boolean;
}

export interface TahfidzRecord {
  id: string;
  studentId: string;
  unit: UnitCode;
  classId: string;
  semester: string;
  targetSurah: string;
  achievedSurah: string;
  achievedAyat: string;
  fluency: 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Perlu Bimbingan';
  notes: string;
  updatedAt: string;
}

export type TahfidzFluency = TahfidzRecord['fluency'];

export interface TahfidzSetoran {
  id: string;
  studentId: string;
  unit: UnitCode;
  classId: string;
  date: string;
  type: 'ZIYADAH' | 'MURAJAAH';
  surah: string;
  ayatFrom: number;
  ayatTo: number;
  juz: number;
  fluency: TahfidzFluency;
  notes: string;
  recordedBy: string;
}

export interface TahfidzTarget {
  id: string;
  studentId: string;
  unit: UnitCode;
  classId: string;
  semester: string;
  targetJuz: number;
  achievedJuz: number;
  updatedAt: string;
}

export interface TahsinRecord {
  id: string;
  studentId: string;
  unit: UnitCode;
  classId: string;
  level: string; // Jilid 1..6, Al-Qur'an, Tajwid Lanjutan
  page: number;
  status: 'BELAJAR' | 'LULUS';
  notes: string;
  updatedAt: string;
}

export interface MutabaahRecord {
  id: string;
  studentId: string;
  unit: UnitCode;
  classId: string;
  date: string;
  location: 'SEKOLAH' | 'RUMAH';
  subuh: boolean;
  dzuhur: boolean;
  ashar: boolean;
  maghrib: boolean;
  isya: boolean;
  dhuha: boolean;
  tilawahMenit: number;
  adab: 'BAIK' | 'CUKUP' | 'PERLU_BIMBINGAN';
  notes: string;
  recordedBy: string;
  recordedByRole: UserRole;
}

export interface Extracurricular {
  id: string;
  unit: UnitCode;
  name: string;
  coachName: string;
  schedule: string;
  memberIds: string[];
}

export interface StudentAchievement {
  id: string;
  studentId: string;
  unit: UnitCode;
  title: string;
  level: 'Sekolah' | 'Kabupaten' | 'Provinsi' | 'Nasional';
  date: string;
  certificateNumber: string;
}

export interface StudentBehavior {
  id: string;
  studentId: string;
  unit: UnitCode;
  date: string;
  type: 'PELANGGARAN' | 'PEMBINAAN_BK';
  description: string;
  points: number;
  followUp: string;
  recordedBy: string;
}

export interface FeeRule {
  id: string;
  unit: UnitCode;
  classNamePattern: string;
  category: 'SPP Bulanan' | 'Uang Kegiatan' | 'Buku' | 'Seragam' | 'Lainnya';
  amount: number;
  isMonthlyAuto: boolean;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  studentId: string;
  unit: UnitCode;
  category: string;
  monthLabel: string;
  amount: number;
  discountAmount: number;
  paidAmount: number;
  status: 'BELUM_BAYAR' | 'CICIL' | 'LUNAS';
  dueDate: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  studentId: string;
  unit: UnitCode;
  amount: number;
  method: 'TUNAI' | 'TRANSFER' | 'QRIS';
  date: string;
  recordedBy: string;
  note?: string;
}

export type ExpenseCategory =
  | 'Gaji & Tunjangan'
  | 'Operasional & Utilitas'
  | 'Sarana & Prasarana'
  | 'Kegiatan & KBM'
  | 'Lainnya';

export interface ExpenseRecord {
  id: string;
  unit: UnitCode;
  category: ExpenseCategory;
  description: string;
  amount: number;
  date: string;
  recordedBy: string;
  createdAt: string;
}

export interface FeeWaiverRequest {
  id: string;
  studentId: string;
  unit: UnitCode;
  reason: string;
  requestedDiscount: number;
  status: 'MENUNGGU_YAYASAN' | 'DISETUJUI' | 'DITOLAK';
  requestedBy: string;
  decidedBy?: string;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  unit: UnitCode | 'ALL';
  classId?: string;
  publishToWeb: boolean;
  category: 'Pengumuman' | 'Artikel' | 'Kegiatan';
  authorName: string;
  createdAt: string;
}

export interface ParentMessage {
  id: string;
  studentId: string;
  unit: UnitCode;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export type NotificationCategory = 'SPP_REMINDER' | 'EXAM_TASK_REMINDER' | 'ACADEMIC' | 'SYSTEM';

export type NotificationChannel = 'IN_APP' | 'PUSH' | 'EMAIL';

export interface SystemNotification {
  id: string;
  targetRole?: UserRole;
  targetUserId?: string;
  targetStudentId?: string;
  unit: UnitCode | 'ALL';
  category?: NotificationCategory;
  channels?: NotificationChannel[];
  dueDate?: string;
  referenceId?: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface EmailDispatchLog {
  id: string;
  recipientEmail: string;
  recipientName: string;
  recipientRole: UserRole;
  unit: UnitCode | 'ALL';
  studentId?: string;
  category: 'SPP_REMINDER' | 'EXAM_TASK_REMINDER' | 'SYSTEM';
  referenceId?: string;
  subject: string;
  body: string;
  status: 'TERKIRIM' | 'TERJADWAL' | 'DILEWATI';
  deliveryNote: string;
  sentBy: string;
  sentAt: string;
}

export interface NotificationPreference {
  userId: string;
  pushEnabled: boolean;
  emailEnabled: boolean;
  emailAddress: string;
  sppReminderDaysBefore: number;
  examTaskReminderDaysBefore: number;
  updatedAt: string;
}

export interface AlumniRecord {
  id: string;
  studentId: string;
  name: string;
  unit: UnitCode;
  graduationYear: string;
  phone: string;
  email: string;
  pathway: 'KULIAH' | 'BEKERJA' | 'MONDOK' | 'LANJUT_JENJANG';
  institutionName: string;
  achievementNote?: string;
}

export interface SchoolLetter {
  id: string;
  direction: 'MASUK' | 'KELUAR';
  unit: UnitCode;
  letterNumber: string;
  date: string;
  counterparty: string;
  subject: string;
  category: string;
  fileSummary: string;
  dispositionTo?: string;
  dispositionInstruction?: string;
  dispositionDeadline?: string;
  dispositionStatus?: 'BELUM_DITINDAKLANJUTI' | 'PROSES' | 'SELESAI';
  signerName?: string;
  attachment?: { name: string; size?: number; dataUrl: string };
}

export interface GuestbookEntry {
  id: string;
  unit: UnitCode;
  visitorName: string;
  organization: string;
  purpose: string;
  targetPerson: string;
  checkInTime: string;
  checkOutTime?: string;
  receiverName: string;
  selfCheckIn: boolean;
}

export interface UksVisit {
  id: string;
  studentId: string;
  unit: UnitCode;
  date: string;
  complaint: string;
  temperature: string;
  bloodPressure: string;
  treatment: string;
  medicine: string;
  referred: boolean;
  referralNote?: string;
  chronicNote?: string;
  allergyNote?: string;
  recordedBy: string;
}

export interface SyllabusItem {
  id: string;
  unit: UnitCode;
  subjectId: string;
  classId: string;
  meetingNumber: number;
  competency: string;
  topic: string;
  durationMinutes: number;
  teachingDocName?: string;
}

export interface LmsCourse {
  id: string;
  unit: UnitCode;
  subjectId: string;
  classId: string;
  teacherId: string;
  title: string;
  description: string;
  liveSessionUrl?: string;
  liveSessionSchedule?: string;
  materials: Array<{
    id: string;
    syllabusItemId?: string;
    title: string;
    type: 'VIDEO' | 'PDF' | 'SLIDE' | 'BERKAS';
    urlOrSummary: string;
    openedByStudentIds: string[];
  }>;
  assignments: Array<{
    id: string;
    title: string;
    syllabusItemId?: string;
    dueDate: string;
    description: string;
    submissions: Array<{
      studentId: string;
      answerText: string;
      submittedAt: string;
      score?: number;
      feedback?: string;
    }>;
  }>;
  exams: Array<{
    id: string;
    title: string;
    scheduledDate?: string;
    durationMinutes: number;
    randomize: boolean;
    questions: Array<{
      id: string;
      type: 'PG' | 'ESAI';
      prompt: string;
      options?: string[];
      correctIndex?: number;
      points: number;
    }>;
    attempts: Array<{
      studentId: string;
      answers: Record<string, string | number>;
      objectiveScore: number;
      essayScore: number;
      totalScore: number;
      submittedAt: string;
    }>;
  }>;
  forumPosts: Array<{
    id: string;
    authorName: string;
    authorRole: UserRole;
    message: string;
    createdAt: string;
  }>;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entity: string;
  detail: string;
  timestamp: string;
}

export interface FacilityItem {
  id: string;
  name: string;
  unit: UnitCode | 'ALL';
  description: string;
  imageUrl: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  unit: UnitCode;
  date: string;
  imageUrl: string;
}

export interface SisitDatabase {
  identity: SchoolIdentity;
  webSections: WebSectionConfig[];
  users: UserAccount[];
  academicYears: AcademicYear[];
  classrooms: Classroom[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  calendarEvents: CalendarEvent[];
  ppdbWaves: PpdbWave[];
  ppdbApplicants: PpdbApplicant[];
  schedules: ScheduleSlot[];
  attendance: AttendanceRecord[];
  teacherAttendance: TeacherAttendance[];
  journals: ClassJournal[];
  leaveRequests: LeaveRequest[];
  gradeWeights: UnitGradeWeights[];
  grades: GradeRecord[];
  tkReports: TkDevelopmentalReport[];
  tahfidz: TahfidzRecord[];
  tahfidzSetoran: TahfidzSetoran[];
  tahfidzTargets: TahfidzTarget[];
  tahsinRecords: TahsinRecord[];
  mutabaah: MutabaahRecord[];
  extracurriculars: Extracurricular[];
  achievements: StudentAchievement[];
  behaviors: StudentBehavior[];
  feeRules: FeeRule[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  waivers: FeeWaiverRequest[];
  announcements: Announcement[];
  messages: ParentMessage[];
  notifications: SystemNotification[];
  emailLogs?: EmailDispatchLog[];
  notificationPreferences?: NotificationPreference[];
  alumni: AlumniRecord[];
  letters: SchoolLetter[];
  guestbook: GuestbookEntry[];
  uksVisits: UksVisit[];
  syllabus: SyllabusItem[];
  lmsCourses: LmsCourse[];
  facilities: FacilityItem[];
  gallery: GalleryItem[];
  auditLogs: AuditLog[];
}

export interface RealtimeMessage {
  type: 'STATE_UPDATED' | 'NOTIFICATION' | 'CHAT_MESSAGE' | 'QR_SCANNED';
  payload: unknown;
  timestamp: string;
}
