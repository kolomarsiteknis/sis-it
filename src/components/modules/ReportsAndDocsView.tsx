import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { apiRequest, formatRupiah } from '../../lib/api';
import type { SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';
import { keislamanSummaryText } from '../../shared/sisitLogic';

interface ReportsAndDocsViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onPrint: (doc: PrintableDoc) => void;
}

export function ReportsAndDocsView({ user, db, activeUnit, onPrint }: ReportsAndDocsViewProps) {
  const [tab, setTab] = useState<'rekap' | 'cetak'>('rekap');
  const [selectedStudentId, setSelectedStudentId] = useState(db.students[0]?.id || '');
  const [selectedPaymentId, setSelectedPaymentId] = useState(db.payments[0]?.id || '');
  const [selectedLetterId, setSelectedLetterId] = useState(db.letters[0]?.id || '');
  const [backupNotice, setBackupNotice] = useState('');

  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const visibleStudents = db.students.filter((s) => unitMatch(s.unit));
  const visiblePayments = db.payments.filter((p) => unitMatch(p.unit));
  const visibleLetters = db.letters.filter((l) => unitMatch(l.unit));

  function downloadCsv(filename: string, header: string, rows: string[][]) {
    const csvRows = rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = [header, ...csvRows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportDapodik() {
    downloadCsv(
      `rekap-dapodik-${activeUnit.toLowerCase()}.csv`,
      'NIS,NISN,Nama_Siswa,JK,Unit,Rombel,Status,Nama_Orang_Tua,Email_Ortu,Alamat',
      visibleStudents.map((s) => [
        s.nis,
        s.nisn,
        s.name,
        s.gender,
        s.unit,
        db.classrooms.find((c) => c.id === s.classId)?.name || '-',
        s.status,
        s.parentName,
        s.parentEmail,
        s.address,
      ])
    );
  }

  function exportFinanceCsv() {
    const invs = db.invoices.filter((i) => unitMatch(i.unit));
    downloadCsv(
      `rekap-keuangan-${activeUnit.toLowerCase()}.csv`,
      'Nomor_Tagihan,Unit,Siswa,Kategori,Bulan,Tagihan_Bersih,Terbayar,Sisa,Status',
      invs.map((inv) => {
        const st = db.students.find((s) => s.id === inv.studentId);
        const net = Math.max(0, inv.amount - inv.discountAmount);
        return [
          inv.invoiceNumber,
          inv.unit,
          st?.name || inv.studentId,
          inv.category,
          inv.monthLabel,
          String(net),
          String(inv.paidAmount),
          String(Math.max(0, net - inv.paidAmount)),
          inv.status,
        ];
      })
    );
  }

  function exportAttendanceCsv() {
    const recs = db.attendance.filter((a) => unitMatch(a.unit));
    downloadCsv(
      `rekap-presensi-${activeUnit.toLowerCase()}.csv`,
      'Tanggal,Unit,Kelas,Siswa,Status,Metode,Dicatat_Oleh',
      recs.map((a) => {
        const st = db.students.find((s) => s.id === a.studentId);
        const cls = db.classrooms.find((c) => c.id === a.classId);
        return [a.date, a.unit, cls?.name || '-', st?.name || a.studentId, a.status, a.method, a.recordedBy];
      })
    );
  }

  async function downloadJsonBackup() {
    setBackupNotice('');
    try {
      const res = await apiRequest<{ exportedAt: string; data: SisitDatabase }>('/api/backup');
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cadangan-sisit-${res.exportedAt.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupNotice(`Cadangan JSON berhasil diunduh (${res.exportedAt.slice(0, 19).replace('T', ' ')}).`);
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'Gagal mengunduh cadangan data.');
    }
  }

  const chosenStudent = visibleStudents.find((s) => s.id === selectedStudentId) || visibleStudents[0];
  const chosenPayment = visiblePayments.find((p) => p.id === selectedPaymentId) || visiblePayments[0];
  const chosenLetter = visibleLetters.find((l) => l.id === selectedLetterId) || visibleLetters[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Rekapitulasi Lintas Unit, Ekspor Dapodik/Keuangan & Cetak Dokumen Berkop Modul 10</p>
          <h1 className="text-2xl font-bold text-slate-900">Laporan & Dokumen</h1>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {([
            ['rekap', 'Rekap & Ekspor Data'],
            ['cetak', 'Cetak Dokumen Resmi'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {backupNotice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{backupNotice}</div>
      )}

      {tab === 'rekap' && (
        <div className="space-y-6">
          {/* Quick Export Actions */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-slate-900">Pusat Ekspor Pelaporan</h2>
              <p className="text-xs text-slate-500">Unduh data siap olah format CSV atau cadangan JSON terstruktur.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={exportDapodik}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 font-medium cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-800" />
                Ekspor Dapodik (CSV)
              </button>
              <button
                type="button"
                onClick={exportFinanceCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-emerald-800" />
                Rekap Keuangan (CSV)
              </button>
              <button
                type="button"
                onClick={exportAttendanceCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-emerald-800" />
                Rekap Presensi (CSV)
              </button>
              {['YAYASAN', 'KEPALA_UNIT', 'TU'].includes(user.role) && (
                <button
                  type="button"
                  onClick={downloadJsonBackup}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 font-semibold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Cadangan JSON
                </button>
              )}
            </div>
          </div>

          {/* Comprehensive Unit Recap Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Rekap Terpadu Per Unit (Siswa, SDM, Akademik & Keuangan)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-6 py-3 text-left font-semibold">Unit</th>
                    <th className="px-4 py-3 text-right font-semibold">Siswa Aktif</th>
                    <th className="px-4 py-3 text-right font-semibold">Guru & Pegawai</th>
                    <th className="px-4 py-3 text-right font-semibold">Presensi Hadir</th>
                    <th className="px-4 py-3 text-right font-semibold">Rata-Rata Nilai</th>
                    <th className="px-4 py-3 text-right font-semibold">PPDB (On / Off)</th>
                    <th className="px-4 py-3 text-right font-semibold">Pemasukan</th>
                    <th className="px-6 py-3 text-right font-semibold">Tunggakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(['TK', 'SD', 'SMP'] as UnitCode[])
                    .filter((u) => unitMatch(u))
                    .map((u) => {
                      const stuCount = db.students.filter((s) => s.unit === u && s.status === 'AKTIF').length;
                      const staffCount = db.teachers.filter((t) => t.units.includes(u)).length;
                      const unitAtt = db.attendance.filter((a) => a.unit === u);
                      const hadirCount = unitAtt.filter((a) => a.status === 'HADIR').length;
                      const unitGrades = db.grades.filter((g) => g.unit === u);
                      const avgScore =
                        unitGrades.length > 0
                          ? (unitGrades.reduce((sum, g) => sum + g.finalScore, 0) / unitGrades.length).toFixed(1)
                          : 'Naratif';
                      const unitPpdb = db.ppdbApplicants.filter((p) => p.unit === u);
                      const offPpdb = unitPpdb.filter((p) => p.registrationChannel === 'OFFLINE').length;
                      const invs = db.invoices.filter((i) => i.unit === u);
                      const paid = invs.reduce((s, i) => s + i.paidAmount, 0);
                      const billed = invs.reduce((s, i) => s + Math.max(0, i.amount - i.discountAmount), 0);

                      return (
                        <tr key={u} className="hover:bg-slate-50/70">
                          <td className="px-6 py-3.5 font-bold text-slate-900">Unit {u}</td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums">{stuCount}</td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums">{staffCount}</td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                            {hadirCount}/{unitAtt.length}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums">{avgScore}</td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                            {unitPpdb.length - offPpdb} / {offPpdb}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-semibold text-emerald-800 tabular-nums">
                            {formatRupiah(paid)}
                          </td>
                          <td className="px-6 py-3.5 text-right font-mono text-amber-700 tabular-nums">
                            {formatRupiah(Math.max(0, billed - paid))}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'cetak' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {/* Student Documents */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">Dokumen Akademik & Keterangan Siswa</h2>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pilih Siswa</label>
              <select
                value={chosenStudent?.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {visibleStudents.map((s) => (
                  <option key={s.id} value={s.id}>[{s.unit}] {s.name} (NIS {s.nis})</option>
                ))}
              </select>
            </div>
            {chosenStudent && (
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const cls = db.classrooms.find((c) => c.id === chosenStudent.classId);
                    if (chosenStudent.unit === 'TK') {
                      onPrint({
                        type: 'RAPOR_TK',
                        student: chosenStudent,
                        classroom: cls,
                        report: db.tkReports.find((r) => r.studentId === chosenStudent.id),
                      });
                    } else {
                      onPrint({
                        type: 'RAPOR_SD_SMP',
                        student: chosenStudent,
                        classroom: cls,
                        grades: db.grades.filter((g) => g.studentId === chosenStudent.id),
                        subjects: db.subjects,
                        keislamanSummary: keislamanSummaryText(db, chosenStudent.id),
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak Rapor / Laporan
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPrint({
                      type: 'SURAT_KET_SISWA',
                      student: chosenStudent,
                      classroom: db.classrooms.find((c) => c.id === chosenStudent.classId),
                      kind: 'AKTIF',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Surat Siswa Aktif
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPrint({
                      type: 'SURAT_KET_SISWA',
                      student: chosenStudent,
                      classroom: db.classrooms.find((c) => c.id === chosenStudent.classId),
                      kind: 'PINDAH',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Surat Pindah
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPrint({
                      type: 'KARTU_SISWA',
                      students: [chosenStudent],
                      classrooms: db.classrooms,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Kartu QR Siswa
                </button>
              </div>
            )}
          </div>

          {/* Administrative & Bulk Documents */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Dokumen Keuangan, Surat & Cetak Massal</h2>

            <div className="space-y-2">
              <label className="block font-medium text-slate-700">Cetak Kuitansi Pembayaran</label>
              <div className="flex gap-2">
                <select
                  value={chosenPayment?.id || ''}
                  onChange={(e) => setSelectedPaymentId(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {visiblePayments.map((p) => {
                    const st = db.students.find((s) => s.id === p.studentId);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.receiptNumber} · {st?.name || '-'} ({formatRupiah(p.amount)})
                      </option>
                    );
                  })}
                </select>
                {chosenPayment && (
                  <button
                    type="button"
                    onClick={() =>
                      onPrint({
                        type: 'KUITANSI',
                        payment: chosenPayment,
                        student: db.students.find((s) => s.id === chosenPayment.studentId),
                      })
                    }
                    className="px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    Cetak Kuitansi
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block font-medium text-slate-700">Cetak Arsip Surat Menyurat</label>
              <div className="flex gap-2">
                <select
                  value={chosenLetter?.id || ''}
                  onChange={(e) => setSelectedLetterId(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {visibleLetters.map((l) => (
                    <option key={l.id} value={l.id}>{l.letterNumber} · {l.subject}</option>
                  ))}
                </select>
                {chosenLetter && (
                  <button
                    type="button"
                    onClick={() => onPrint({ type: 'SURAT', letter: chosenLetter })}
                    className="px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    Cetak Surat
                  </button>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onPrint({
                    type: 'KARTU_SISWA',
                    students: visibleStudents.filter((s) => s.status === 'AKTIF'),
                    classrooms: db.classrooms,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Massal Kartu QR ({visibleStudents.filter((s) => s.status === 'AKTIF').length})
              </button>
              <button
                type="button"
                onClick={() => onPrint({ type: 'BROSUR', waves: db.ppdbWaves })}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer"
              >
                Cetak Brosur PPDB
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
