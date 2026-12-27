import { Printer, X } from 'lucide-react';
import type {
  Classroom,
  GradeRecord,
  PaymentRecord,
  PpdbWave,
  SchoolIdentity,
  SchoolLetter,
  Student,
  Subject,
  TkDevelopmentalReport,
} from '../shared/types';
import { formatRupiah } from '../lib/api';
import { QrCodeCanvas } from './QrCodeCanvas';

export type PrintableDoc =
  | {
      type: 'RAPOR_SD_SMP';
      student: Student;
      classroom?: Classroom;
      grades: GradeRecord[];
      subjects: Subject[];
      average?: number;
      rank?: number;
      rankTotal?: number;
      keislamanSummary?: string;
    }
  | { type: 'RAPOR_TK'; student: Student; classroom?: Classroom; report?: TkDevelopmentalReport }
  | { type: 'KUITANSI'; payment: PaymentRecord; student?: Student }
  | { type: 'KARTU_SISWA'; students: Student[]; classrooms: Classroom[] }
  | { type: 'SURAT'; letter: SchoolLetter }
  | { type: 'SURAT_KET_SISWA'; student: Student; classroom?: Classroom; kind: 'AKTIF' | 'PINDAH' }
  | { type: 'BROSUR'; waves: PpdbWave[] };

interface PrintDocumentModalProps {
  identity: SchoolIdentity;
  doc: PrintableDoc | null;
  onClose: () => void;
}

function Letterhead({ identity }: { identity: SchoolIdentity }) {
  return (
    <div className="flex items-center gap-4 border-b-2 border-slate-900 pb-4 mb-6">
      <img
        src={identity.logoUrl}
        alt={`Logo ${identity.schoolName}`}
        referrerPolicy="no-referrer"
        className="h-16 w-16 object-contain rounded border border-slate-200 bg-white p-1"
      />
      <div className="flex-1 text-center">
        <p className="text-xs font-semibold tracking-wider text-slate-600 uppercase">{identity.yayasanName}</p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">{identity.schoolName}</h2>
        <p className="text-xs text-slate-700">{identity.letterheadTagline}</p>
        <p className="text-[11px] text-slate-600 mt-0.5">
          {identity.address}, {identity.village}, {identity.district}, {identity.city}, {identity.province} {identity.postalCode} · Telp {identity.phone} · NPSN {identity.npsn}
        </p>
      </div>
    </div>
  );
}

export function PrintDocumentModal({ identity, doc, onClose }: PrintDocumentModalProps) {
  if (!doc) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-4xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Pratinjau Dokumen Siap Cetak (PDF)</h3>
            <p className="text-xs text-slate-500">Kop dan identitas otomatis diambil dari identitas sekolah ({identity.schoolName})</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
              style={{ backgroundColor: identity.primaryColor }}
            >
              <Printer className="h-4 w-4" />
              Cetak / Simpan PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau cetak"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg border border-slate-200 bg-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-8 overflow-y-auto bg-white text-slate-900 space-y-6">
          {doc.type !== 'KARTU_SISWA' && <Letterhead identity={identity} />}

          {doc.type === 'RAPOR_SD_SMP' && (
            <div className="space-y-5">
              <div className="text-center">
                <h3 className="text-base font-bold uppercase tracking-wide">Laporan Capaian Hasil Belajar Siswa</h3>
                <p className="text-xs text-slate-600">Unit {doc.student.unit} · Semester Ganjil 2026/2027</p>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 p-4 rounded-lg bg-slate-50/50">
                <div>Nama Siswa: <span className="font-semibold">{doc.student.name}</span></div>
                <div>Kelas / Rombel: <span className="font-semibold">{doc.classroom?.name || '-'}</span></div>
                <div>NIS / NISN: <span className="font-mono tabular-nums">{doc.student.nis} / {doc.student.nisn}</span></div>
                <div>Orang Tua/Wali: <span className="font-semibold">{doc.student.parentName}</span></div>
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border border-slate-300">
                    <th className="p-2 text-left border border-slate-300">Mata Pelajaran</th>
                    <th className="p-2 text-right border border-slate-300">KKM</th>
                    <th className="p-2 text-right border border-slate-300">Nilai Akhir</th>
                    <th className="p-2 text-left border border-slate-300">Sikap</th>
                    <th className="p-2 text-left border border-slate-300">Deskripsi Capaian</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.grades.map((g) => {
                    const subj = doc.subjects.find((s) => s.id === g.subjectId);
                    return (
                      <tr key={g.id} className="border border-slate-300">
                        <td className="p-2 border border-slate-300 font-medium">{subj?.name || g.subjectId}</td>
                        <td className="p-2 border border-slate-300 text-right font-mono tabular-nums">{subj?.kkm ?? 75}</td>
                        <td className="p-2 border border-slate-300 text-right font-mono font-bold tabular-nums">
                          {g.finalScore}
                          {g.finalScore < (subj?.kkm ?? 75) && (
                            <span className="block text-[10px] font-sans font-semibold text-red-700">Di bawah KKM</span>
                          )}
                        </td>
                        <td className="p-2 border border-slate-300">{g.attitude}</td>
                        <td className="p-2 border border-slate-300">{g.description}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {(doc.average !== undefined || doc.rank !== undefined) && (
                <div className="flex flex-wrap gap-6 border border-slate-300 p-3 rounded text-xs bg-slate-50/50">
                  {doc.average !== undefined && (
                    <span>Rata-rata Nilai: <strong className="font-mono tabular-nums">{doc.average.toFixed(1)}</strong></span>
                  )}
                  {doc.rank !== undefined && (
                    <span>
                      Peringkat Kelas: <strong>{doc.rank}</strong>
                      {doc.rankTotal ? ` dari ${doc.rankTotal} siswa` : ''}
                    </span>
                  )}
                </div>
              )}
              {doc.keislamanSummary && (
                <div className="border border-slate-300 p-3 rounded text-xs">
                  <p className="font-semibold mb-1">Perkembangan Keislaman (Tahfidz, Tahsin &amp; Mutaba&apos;ah):</p>
                  <p className="text-slate-700">{doc.keislamanSummary}</p>
                </div>
              )}
              <div className="border border-slate-300 p-3 rounded text-xs">
                <p className="font-semibold mb-1">Catatan Wali Kelas:</p>
                <p className="text-slate-700">{doc.grades[0]?.homeroomNote || 'Terus tingkatkan ketekunan belajar dan hafalan.'}</p>
              </div>
              <div className="grid grid-cols-2 gap-8 pt-6 text-xs text-center">
                <div>
                  <p>Mengetahui,</p>
                  <p className="font-semibold">Kepala Sekolah</p>
                  <div className="h-14 flex items-center justify-center text-[10px] text-emerald-800 font-mono">
                    [{identity.digitalStampText}]
                  </div>
                  <p className="font-bold underline">{identity.headmasterName}</p>
                </div>
                <div>
                  <p>{identity.city}, Desember 2026</p>
                  <p className="font-semibold">Orang Tua / Wali</p>
                  <div className="h-14" />
                  <p className="font-bold underline">{doc.student.parentName}</p>
                </div>
              </div>
            </div>
          )}

          {doc.type === 'RAPOR_TK' && (
            <div className="space-y-5">
              <div className="text-center">
                <h3 className="text-base font-bold uppercase">Laporan Perkembangan Anak Usia Dini (TKIT)</h3>
                <p className="text-xs text-slate-600">Semester Ganjil 2026/2027 · Penilaian Naratif Non-Angka</p>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 p-4 rounded-lg">
                <div>Nama Anak: <span className="font-semibold">{doc.student.name}</span></div>
                <div>Kelompok: <span className="font-semibold">{doc.classroom?.name || '-'}</span></div>
              </div>
              {doc.report ? (
                <div className="space-y-3 text-xs">
                  {[
                    ['Aspek Motorik', doc.report.motorik],
                    ['Aspek Bahasa & Komunikasi', doc.report.bahasa],
                    ['Aspek Sosial Emosional', doc.report.sosial],
                    ['Aspek Kemandirian', doc.report.kemandirian],
                    ['Nilai Keislaman & Adab', doc.report.keislaman],
                    ['Catatan Wali Kelas', doc.report.homeroomNote],
                  ].map(([label, text]) => (
                    <div key={label} className="border border-slate-200 rounded-lg p-3">
                      <p className="font-semibold text-slate-900 mb-1">{label}</p>
                      <p className="text-slate-700 leading-relaxed">{text}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Laporan perkembangan belum diisi.</p>
              )}
            </div>
          )}

          {doc.type === 'KUITANSI' && (
            <div className="space-y-4 border border-slate-300 p-6 rounded-lg">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-base font-bold">KUITANSI PEMBAYARAN RESMI</h3>
                  <p className="text-xs font-mono text-slate-600">No. Bukti: {doc.payment.receiptNumber}</p>
                </div>
                <span className="text-xs font-mono tabular-nums">{doc.payment.date}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs pt-2">
                <div>Telah diterima dari: <span className="font-semibold">{doc.student?.parentName || '-'}</span></div>
                <div>Untuk Siswa: <span className="font-semibold">{doc.student?.name || '-'} ({doc.payment.unit})</span></div>
                <div>Metode Pembayaran: <span className="font-semibold">{doc.payment.method}</span></div>
                <div>Keterangan: <span className="font-semibold">{doc.payment.note || 'Pembayaran Tagihan Sekolah'}</span></div>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-4 rounded flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-600">Jumlah Diterima</span>
                <span className="text-xl font-bold font-mono tabular-nums text-slate-900">{formatRupiah(doc.payment.amount)}</span>
              </div>
              <div className="flex justify-end pt-4 text-xs text-center">
                <div>
                  <p>Petugas Tata Usaha</p>
                  <div className="h-10 flex items-center justify-center text-[10px] font-mono text-emerald-800">[{identity.digitalStampText}]</div>
                  <p className="font-semibold underline">{doc.payment.recordedBy}</p>
                </div>
              </div>
            </div>
          )}

          {doc.type === 'KARTU_SISWA' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Kartu Pelajar Digital & QR Absensi ({doc.students.length} Kartu)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {doc.students.map((st) => {
                  const cls = doc.classrooms.find((c) => c.id === st.classId);
                  return (
                    <div key={st.id} className="border border-slate-300 rounded-xl overflow-hidden bg-white shadow-sm">
                      <div className="px-4 py-3 text-white flex items-center gap-3" style={{ backgroundColor: identity.primaryColor }}>
                        <img src={identity.logoUrl} alt="Logo" referrerPolicy="no-referrer" className="h-8 w-8 rounded bg-white p-0.5 object-contain" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{identity.schoolName}</p>
                          <p className="text-[10px] opacity-90">Kartu Identitas Siswa · Unit {st.unit}</p>
                        </div>
                      </div>
                      <div className="p-4 flex items-center justify-between gap-4">
                        {st.photoUrl && (
                          <img src={st.photoUrl} alt={`Foto ${st.name}`} className="h-20 w-16 rounded object-cover border border-slate-200 shrink-0" />
                        )}
                        <div className="space-y-1 text-xs min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate">{st.name}</p>
                          <p className="font-mono text-slate-600 tabular-nums">NIS: {st.nis}</p>
                          <p className="text-slate-700">Kelas: {cls?.name || '-'}</p>
                          <p className="text-slate-500">Tahun Ajaran 2026/2027</p>
                          <p className="text-[10px] font-mono text-slate-400 truncate">Token: {st.qrToken}</p>
                        </div>
                        <QrCodeCanvas value={st.qrToken} size={88} label={`QR ${st.name}`} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {doc.type === 'SURAT' && (
            <div className="space-y-5 text-xs leading-relaxed">
              <div className="flex justify-between">
                <div>
                  <p>Nomor: <span className="font-mono font-semibold">{doc.letter.letterNumber}</span></p>
                  <p>Perihal: <span className="font-semibold">{doc.letter.subject}</span></p>
                </div>
                <p className="font-mono">{doc.letter.date}</p>
              </div>
              <p>Kepada Yth. <strong>{doc.letter.counterparty}</strong></p>
              <p className="whitespace-pre-line">{doc.letter.fileSummary}</p>
              <div className="pt-8 flex justify-end text-center">
                <div>
                  <p>Kepala {identity.schoolName}</p>
                  <div className="h-14 flex items-center justify-center text-[10px] font-mono text-emerald-800">[{identity.digitalStampText}]</div>
                  <p className="font-bold underline">{doc.letter.signerName || identity.headmasterName}</p>
                </div>
              </div>
            </div>
          )}

          {doc.type === 'SURAT_KET_SISWA' && (
            <div className="space-y-5 text-xs leading-relaxed">
              <div className="text-center">
                <h3 className="text-sm font-bold uppercase underline">
                  {doc.kind === 'AKTIF' ? 'Surat Keterangan Siswa Aktif' : 'Surat Keterangan Pindah Sekolah'}
                </h3>
                <p className="font-mono text-slate-600 mt-1">Nomor: 089/SKET/{doc.student.unit}/XII/2026</p>
              </div>
              <p>Yang bertanda tangan di bawah ini Kepala {identity.schoolName} menerangkan bahwa:</p>
              <div className="grid grid-cols-2 gap-2 border border-slate-200 p-4 rounded-lg">
                <div>Nama Lengkap: <strong>{doc.student.name}</strong></div>
                <div>NIS / NISN: <span className="font-mono">{doc.student.nis} / {doc.student.nisn}</span></div>
                <div>Unit / Kelas: {doc.student.unit} / {doc.classroom?.name || '-'}</div>
                <div>Nama Orang Tua: {doc.student.parentName}</div>
              </div>
              <p>
                {doc.kind === 'AKTIF'
                  ? 'Adalah benar tercatat sebagai peserta didik aktif pada Tahun Ajaran 2026/2027 di lingkungan sekolah kami.'
                  : 'Telah mengajukan pindah sekolah atas permohonan orang tua/wali dan telah menyelesaikan seluruh administrasi unit.'}
              </p>
              <div className="pt-6 flex justify-end text-center">
                <div>
                  <p>{identity.city}, Desember 2026</p>
                  <p>Kepala Sekolah</p>
                  <div className="h-14 flex items-center justify-center text-[10px] font-mono text-emerald-800">[{identity.digitalStampText}]</div>
                  <p className="font-bold underline">{identity.headmasterName}</p>
                </div>
              </div>
            </div>
          )}

          {doc.type === 'BROSUR' && (
            <div className="space-y-5 text-xs">
              <div className="text-center">
                <h3 className="text-lg font-bold text-slate-900">Brosur Informasi & Penerimaan Peserta Didik Baru</h3>
                <p className="text-slate-600">{identity.motto} · Tahun Ajaran 2027/2028</p>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                <p className="font-semibold mb-1">Visi Sekolah</p>
                <p className="text-slate-700">{identity.vision}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {doc.waves.map((w) => (
                  <div key={w.id} className="border border-slate-200 rounded-lg p-4 space-y-2">
                    <p className="font-bold text-sm">Unit {w.unit}</p>
                    <p className="font-semibold text-slate-700">{w.name}</p>
                    <p className="text-slate-600">Kuota: <span className="font-mono font-semibold">{w.quota}</span> kursi</p>
                    <p className="text-slate-600">{w.feeInfo}</p>
                    <p className="text-slate-500">{w.requirements}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
