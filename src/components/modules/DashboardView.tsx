import { BellRing, Download, FileText, Printer } from 'lucide-react';
import type { ModuleKey, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import {
  evaluateSppDueReminders,
  evaluateStudentExamTaskReminders,
  formatReminderCountdownLabel,
} from '../../shared/sisitLogic';
import { formatRupiah, ROLE_LABELS } from '../../lib/api';
import type { PrintableDoc } from '../PrintDocumentModal';
import { FxCard, RollingNumber } from '../effects';

interface DashboardViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onNavigate: (mod: ModuleKey) => void;
  onPrint: (doc: PrintableDoc) => void;
}

export function DashboardView({ user, db, activeUnit, onNavigate, onPrint }: DashboardViewProps) {
  const unitFilter = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;

  const activeStudents = db.students.filter((s) => s.status === 'AKTIF' && unitFilter(s.unit));
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAtt = db.attendance.filter((a) => unitFilter(a.unit) && (a.date === todayStr || a.date === '2026-12-06'));
  const presentCount = todayAtt.filter((a) => a.status === 'HADIR').length;

  const filteredInvoices = db.invoices.filter((i) => unitFilter(i.unit));
  const totalBilled = filteredInvoices.reduce((sum, i) => sum + Math.max(0, i.amount - i.discountAmount), 0);
  const totalPaid = filteredInvoices.reduce((sum, i) => sum + i.paidAmount, 0);
  const totalArrears = Math.max(0, totalBilled - totalPaid);

  const pendingWaivers = db.waivers.filter((w) => w.status === 'MENUNGGU_YAYASAN' && unitFilter(w.unit));
  const pendingDispositions = db.letters.filter((l) => l.direction === 'MASUK' && l.dispositionStatus !== 'SELESAI' && unitFilter(l.unit));
  const unfilledJournals = db.schedules.filter(
    (sch) => unitFilter(sch.unit) && !db.journals.some((j) => j.scheduleId === sch.id)
  );
  const sppReminders =
    user.role === 'SISWA' || user.role === 'GURU'
      ? []
      : evaluateSppDueReminders(db, todayStr, 7, activeUnit);
  const studentReminders = evaluateStudentExamTaskReminders(db, todayStr, 7, activeUnit);

  function exportDapodikCsv() {
    const header = 'NIS,NISN,Nama_Siswa,JK,Unit,Rombel,Status,Nama_Orang_Tua,Email_Orang_Tua,Tanggal_Lahir,Alamat';
    const rows = activeStudents.map((s) => {
      const cls = db.classrooms.find((c) => c.id === s.classId)?.name || '-';
      return [s.nis, s.nisn, s.name, s.gender, s.unit, cls, s.status, s.parentName, s.parentEmail, s.birthDate, s.address]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ekspor-dapodik-${activeUnit.toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {ROLE_LABELS[user.role]} · Cakupan Unit: {activeUnit === 'ALL' ? 'TK, SD & SMP' : activeUnit}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">Ringkasan Terpadu {db.identity.schoolName}</h1>
        </div>
        {(user.role === 'YAYASAN' || user.role === 'KEPALA_UNIT' || user.role === 'TU') && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportDapodikCsv}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor Data Dapodik (CSV)
            </button>
          </div>
        )}
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <FxCard index={0} className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Siswa Aktif</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1"><RollingNumber value={activeStudents.length} /></p>
          <p className="text-xs text-slate-500 mt-2">
            TK {db.students.filter((s) => s.unit === 'TK' && s.status === 'AKTIF').length} · SD{' '}
            {db.students.filter((s) => s.unit === 'SD' && s.status === 'AKTIF').length} · SMP{' '}
            {db.students.filter((s) => s.unit === 'SMP' && s.status === 'AKTIF').length}
          </p>
        </FxCard>

        <FxCard index={1} className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Presensi Tercatat</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            <RollingNumber value={presentCount} />/{Math.max(todayAtt.length, activeStudents.length)}
          </p>
          <p className="text-xs text-slate-500 mt-2">Guru aktif: {db.teachers.length} pendidik</p>
        </FxCard>

        <FxCard index={2} className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Pemasukan Tagihan</p>
          <p className="text-base sm:text-2xl font-bold font-mono tabular-nums tracking-tight whitespace-nowrap text-emerald-800 mt-1"><RollingNumber value={totalPaid} format={formatRupiah} /></p>
          <p className="text-xs text-slate-500 mt-2">Sisa tunggakan: {formatRupiah(totalArrears)}</p>
        </FxCard>

        <FxCard index={3} className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Tindak Lanjut Operasional</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            <RollingNumber value={pendingWaivers.length + pendingDispositions.length + unfilledJournals.length} />
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Keringanan {pendingWaivers.length} · Disposisi {pendingDispositions.length} · Jurnal {unfilledJournals.length}
          </p>
        </FxCard>
      </div>

      {/* Yayasan 3-Unit Comparison Table (Modul 9) */}
      {(user.role === 'YAYASAN' || user.role === 'KEPALA_UNIT') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Rekap Gabungan Tiga Unit (Modul 9)</h2>
            <span className="text-xs text-slate-500">Pemisahan data per unit secara otomatis</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-6 py-3 text-left font-semibold">Unit</th>
                  <th className="px-4 py-3 text-right font-semibold">Siswa Aktif</th>
                  <th className="px-4 py-3 text-right font-semibold">Rombel</th>
                  <th className="px-4 py-3 text-right font-semibold">Pendaftar PPDB</th>
                  <th className="px-4 py-3 text-right font-semibold">Realisasi Pembayaran</th>
                  <th className="px-6 py-3 text-right font-semibold">Tunggakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(['TK', 'SD', 'SMP'] as UnitCode[])
                  .filter((u) => unitFilter(u))
                  .map((u) => {
                    const stuCount = db.students.filter((s) => s.unit === u && s.status === 'AKTIF').length;
                    const clsCount = db.classrooms.filter((c) => c.unit === u).length;
                    const ppdbCount = db.ppdbApplicants.filter((p) => p.unit === u).length;
                    const invs = db.invoices.filter((i) => i.unit === u);
                    const paid = invs.reduce((s, i) => s + i.paidAmount, 0);
                    const billed = invs.reduce((s, i) => s + Math.max(0, i.amount - i.discountAmount), 0);
                    return (
                      <tr key={u} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-semibold text-slate-900">Unit {u}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">{stuCount}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">{clsCount}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">{ppdbCount}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-emerald-800 font-semibold">{formatRupiah(paid)}</td>
                        <td className="px-6 py-3.5 text-right font-mono tabular-nums text-amber-700">{formatRupiah(Math.max(0, billed - paid))}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reminder Highlight Strip for SPP Deadlines & Student Exams/Assignments */}
      {(sppReminders.length > 0 || studentReminders.length > 0) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
              <BellRing className="h-4 w-4 text-amber-700" />
              <span>Pengingat Tenggat SPP & Jadwal Ujian/Tugas Terdekat</span>
            </div>
            <div className="flex flex-wrap gap-3 text-xs text-slate-700">
              {sppReminders.length > 0 && (
                <span>
                  <strong className="font-mono text-amber-800">{sppReminders.length}</strong> tagihan SPP orang tua ({formatReminderCountdownLabel(sppReminders[0].daysRemaining)})
                </span>
              )}
              {studentReminders.length > 0 && (
                <span>
                  <strong className="font-mono text-emerald-800">{studentReminders.length}</strong> agenda ujian & tugas siswa ({formatReminderCountdownLabel(studentReminders[0].daysRemaining)})
                </span>
              )}
            </div>
          </div>
          {user.permissions.includes('notifikasi') && (
            <button
              type="button"
              onClick={() => onNavigate('notifikasi')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellRing className="h-3.5 w-3.5" />
              Kelola Push & Email Pengingat
            </button>
          )}
        </div>
      )}

      {/* Actionable Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Pengumuman & Agenda Akademik</h2>
            {user.permissions.includes('portal_ortu') && (
              <button
                type="button"
                onClick={() => onNavigate('portal_ortu')}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Kelola Pengumuman
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {db.announcements.slice(0, 3).map((ann) => (
              <div key={ann.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <p className="text-xs text-slate-500">
                  {ann.category} · {ann.unit === 'ALL' ? 'Semua Unit' : `Unit ${ann.unit}`} · {ann.createdAt.slice(0, 10)}
                </p>
                <p className="text-sm font-semibold text-slate-900">{ann.title}</p>
                <p className="text-xs text-slate-600 line-clamp-2">{ann.content}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Cetak Cepat Surat Keterangan Siswa (Kop Modul 10)</h2>
          <p className="text-xs text-slate-500">
            Cetak Surat Keterangan Siswa Aktif atau Surat Pindah otomatis menggunakan identitas dan tanda tangan digital sekolah.
          </p>
          <div className="divide-y divide-slate-100">
            {activeStudents.slice(0, 4).map((st) => {
              const cls = db.classrooms.find((c) => c.id === st.classId);
              return (
                <div key={st.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{st.name}</p>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {st.unit} · {cls?.name || '-'} · NIS {st.nis}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPrint({ type: 'SURAT_KET_SISWA', student: st, classroom: cls, kind: 'AKTIF' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Printer className="h-3 w-3" />
                      Ket. Aktif
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrint({ type: 'SURAT_KET_SISWA', student: st, classroom: cls, kind: 'PINDAH' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FileText className="h-3 w-3" />
                      Surat Pindah
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
