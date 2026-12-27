import { Award, BellRing, BookOpenCheck, MessageSquare, MoonStar, Printer } from 'lucide-react';
import {
  computeMutabaahStats,
  keislamanSummaryText,
  mutabaahLast7Days,
  notificationsForUser,
  tahfidzProgressPct,
} from '../../shared/sisitLogic';
import type { SisitDatabase, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';

export type StudentSection = 'beranda' | 'tugas' | 'nilai' | 'keislaman' | 'pesan';

const SECTION_META: Record<Exclude<StudentSection, 'beranda'>, { title: string; subtitle: string; icon: typeof Award }> = {
  tugas: { title: 'Tugas Saya', subtitle: 'Tugas dan pekerjaan rumah dari guru kelas Anda', icon: BookOpenCheck },
  nilai: { title: 'Nilai & Rapor Saya', subtitle: 'Perkembangan nilai Anda per mata pelajaran', icon: Award },
  keislaman: { title: 'Keislaman Saya', subtitle: 'Hafalan, tahsin, dan mutaba’ah Anda', icon: MoonStar },
  pesan: { title: 'Pesan & Pengingat', subtitle: 'Pesan wali kelas dan pengingat untuk Anda', icon: MessageSquare },
};

interface Props {
  section: Exclude<StudentSection, 'beranda'>;
  user: UserAccount;
  db: SisitDatabase;
  onPrint: (doc: PrintableDoc) => void;
}

/**
 * Tampilan ringkas khusus Siswa untuk bottom nav mobile.
 * Hanya data siswa yang terhubung ke akun ini (linkedStudentIds), baca saja.
 * Modul staf (nilai_tahfidz/keislaman/silabus_lms) tidak dibuka mentah.
 */
export function StudentSectionView({ section, user, db, onPrint }: Props) {
  const me = db.students.find((s) => (user.linkedStudentIds || []).includes(s.id));
  const meta = SECTION_META[section];
  const Icon = meta.icon;

  if (!me) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
        Akun ini belum terhubung ke data siswa. Hubungi TU sekolah untuk menghubungkan akun siswa.
      </div>
    );
  }

  const myClass = db.classrooms.find((c) => c.id === me.classId);
  const myGrades = db.grades.filter((g) => g.studentId === me.id);
  const myCourses = (db.lmsCourses || []).filter((c) => c.classId === me.classId);
  const myAssignments = myCourses
    .flatMap((course) =>
      (course.assignments || []).map((a) => ({
        ...a,
        courseTitle: course.title,
        submission: a.submissions.find((s) => s.studentId === me.id),
      }))
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const myTarget = (db.tahfidzTargets || []).find((t) => t.studentId === me.id);
  const mySetoran = [...(db.tahfidzSetoran || [])]
    .filter((s) => s.studentId === me.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const myTahsin = [...(db.tahsinRecords || [])]
    .filter((t) => t.studentId === me.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const myMutabaahStats = computeMutabaahStats(
    mutabaahLast7Days((db.mutabaah || []).filter((m) => m.studentId === me.id))
  );
  const myMessages = db.messages.filter((m) => m.studentId === me.id);
  const myNotifications = notificationsForUser(db.notifications, user);

  return (
    <div className="space-y-5 text-xs">
      <div>
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 text-emerald-800" /> {meta.subtitle}
        </p>
        <h1 className="text-2xl font-bold text-slate-900">{meta.title}</h1>
      </div>

      <p className="text-slate-500">
        Unit {me.unit} · {myClass?.name || '-'} · NIS {me.nis} ·{' '}
        <span className="font-semibold text-slate-900">{me.name}</span>
      </p>

      {section === 'tugas' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <p className="font-semibold text-slate-900">Tugas dari Guru</p>
          {myAssignments.length === 0 && (
            <p className="text-slate-600">Belum ada tugas untuk kelas Anda. Tetap semangat belajar.</p>
          )}
          {myAssignments.map((a) => (
            <div key={a.id} className="p-3 border border-slate-200 rounded-lg space-y-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold text-slate-900">{a.title}</p>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full font-semibold ${
                    a.submission ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {a.submission
                    ? a.submission.score !== undefined
                      ? `Dinilai ${a.submission.score}`
                      : 'Sudah dikumpulkan'
                    : 'Belum dikumpulkan'}
                </span>
              </div>
              <p className="text-slate-500">{a.courseTitle} · tenggat {a.dueDate}</p>
              <p className="text-slate-600">{a.description}</p>
              {a.submission?.feedback && (
                <p className="text-emerald-800">Catatan guru: {a.submission.feedback}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {section === 'nilai' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">Nilai per Mata Pelajaran</p>
            <button
              type="button"
              onClick={() =>
                onPrint({
                  type: 'RAPOR_SD_SMP',
                  student: me,
                  classroom: myClass,
                  grades: myGrades,
                  subjects: db.subjects,
                  keislamanSummary: keislamanSummaryText(db, me.id),
                })
              }
              className="inline-flex items-center gap-1.5 min-h-11 px-3 border border-slate-300 rounded-lg font-semibold cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Cetak Rapor
            </button>
          </div>
          {myGrades.length === 0 ? (
            <p className="text-slate-600">Nilai semester ini belum diterbitkan guru.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {myGrades.map((g) => {
                const subject = db.subjects.find((s) => s.id === g.subjectId);
                return (
                  <div key={g.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{subject?.name || g.subjectId}</p>
                      <p className="text-slate-500">
                        Tugas {g.tugas} · Ulangan {g.ulangan} · UTS {g.uts} · UAS {g.uas} · Sikap {g.attitude}
                      </p>
                      {g.description && <p className="text-slate-600 mt-0.5">{g.description}</p>}
                    </div>
                    <span className="shrink-0 inline-flex items-center justify-center min-w-11 min-h-11 px-2 rounded-full bg-emerald-950 text-white font-mono font-bold tabular-nums">
                      {g.finalScore}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'keislaman' && (
        <div className="space-y-3">
          <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-5 space-y-3">
            <p className="font-semibold text-slate-900 flex items-center gap-2">
              <MoonStar className="h-4 w-4 text-emerald-800" /> Perkembangan Keislaman
            </p>
            {myTarget ? (
              <div>
                <div className="flex flex-wrap justify-between gap-2">
                  <span>Target hafalan semester ini</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {myTarget.achievedJuz} / {myTarget.targetJuz} juz ·{' '}
                    {tahfidzProgressPct(myTarget.targetJuz, myTarget.achievedJuz)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-emerald-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-700 rounded-full"
                    style={{ width: `${tahfidzProgressPct(myTarget.targetJuz, myTarget.achievedJuz)}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-slate-600">Target juz belum ditetapkan guru tahfidz.</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white border border-emerald-100 rounded-lg p-3">
                <p className="text-slate-500">Tahsin</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {myTahsin ? `${myTahsin.level} · halaman ${myTahsin.page}` : 'Belum ada catatan'}
                </p>
                {myTahsin && (
                  <p className="text-slate-500">{myTahsin.status === 'LULUS' ? 'Lulus level ini' : 'Sedang belajar'}</p>
                )}
              </div>
              <div className="bg-white border border-emerald-100 rounded-lg p-3">
                <p className="text-slate-500">Mutaba’ah 7 hari terakhir</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  Sholat wajib {myMutabaahStats.sholatPct}% · tilawah {myMutabaahStats.tilawahMenit} menit
                </p>
                <p className="text-slate-500">
                  {myMutabaahStats.records} catatan · dhuha {myMutabaahStats.dhuhaPct}%
                </p>
              </div>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <p className="font-semibold text-slate-900">Riwayat Setoran Hafalan</p>
            {mySetoran.length === 0 && <p className="text-slate-600">Belum ada setoran tercatat.</p>}
            {mySetoran.slice(0, 10).map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3 border border-slate-200 rounded-lg">
                <div>
                  <span className="font-medium text-slate-900">
                    {s.type === 'ZIYADAH' ? 'Ziyadah' : 'Murajaah'} {s.surah} {s.ayatFrom}–{s.ayatTo}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {s.date} · Juz {s.juz} · dicatat {s.recordedBy}
                  </span>
                </div>
                <span className="font-semibold text-emerald-800">{s.fluency}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'pesan' && (
        <div className="space-y-3">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <p className="font-semibold text-slate-900 flex items-center gap-2">
              <BellRing className="h-4 w-4 text-emerald-800" /> Pengingat untuk Anda
            </p>
            {myNotifications.length === 0 && <p className="text-slate-600">Belum ada pengingat baru.</p>}
            {myNotifications.slice(0, 10).map((n) => (
              <div key={n.id} className={`p-3 rounded-lg border ${n.read ? 'border-slate-200' : 'border-amber-200 bg-amber-50/60'}`}>
                <p className="font-semibold text-slate-900">{n.title}</p>
                <p className="text-slate-600 mt-0.5">{n.message}</p>
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <p className="font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-emerald-800" /> Pesan Wali Kelas & Orang Tua
            </p>
            {myMessages.length === 0 && <p className="text-slate-600">Belum ada pesan.</p>}
            {myMessages.map((m) => (
              <div key={m.id} className="p-3 rounded-lg border bg-slate-50 border-slate-200">
                <p className="font-semibold text-slate-900">{m.senderName}</p>
                <p className="text-slate-700 mt-0.5">{m.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
