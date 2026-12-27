import { useState, type FormEvent } from 'react';
import { Award, MessageSquare, MoonStar, Printer, Receipt, Send } from 'lucide-react';
import { apiRequest, formatRupiah } from '../../lib/api';
import {
  computeMutabaahStats,
  diffDaysFromRef,
  formatReminderCountdownLabel,
  keislamanSummaryText,
  mutabaahLast7Days,
  tahfidzProgressPct,
} from '../../shared/sisitLogic';
import type { SisitDatabase, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';

export type ParentSection = 'beranda' | 'nilai' | 'tagihan' | 'keislaman' | 'pesan';

const SECTION_META: Record<Exclude<ParentSection, 'beranda'>, { title: string; subtitle: string; icon: typeof Award }> = {
  nilai: { title: 'Nilai & Rapor Anak', subtitle: 'Perkembangan nilai anak Anda per mata pelajaran', icon: Award },
  tagihan: { title: 'Tagihan SPP Anak', subtitle: 'Tagihan dan status pembayaran anak Anda', icon: Receipt },
  keislaman: { title: 'Keislaman Anak', subtitle: 'Hafalan, tahsin, dan mutaba’ah anak Anda', icon: MoonStar },
  pesan: { title: 'Pesan ke Wali Kelas', subtitle: 'Pesan langsung orang tua dan wali kelas', icon: MessageSquare },
};

interface Props {
  section: Exclude<ParentSection, 'beranda'>;
  user: UserAccount;
  db: SisitDatabase;
  onRefresh: () => void;
  onPrint: (doc: PrintableDoc) => void;
}

/**
 * Tampilan ringkas khusus Orang Tua untuk bottom nav mobile.
 * Hanya data anak yang terhubung ke akun ini (linkedStudentIds), baca saja
 * kecuali kirim pesan. Modul staf (nilai_tahfidz/keuangan/keislaman) tidak dibuka.
 */
export function ParentSectionView({ section, user, db, onRefresh, onPrint }: Props) {
  const children = db.students.filter((s) => (user.linkedStudentIds || []).includes(s.id));
  const [selectedChildId, setSelectedChildId] = useState(children[0]?.id || '');
  const [chatText, setChatText] = useState('');
  const activeChild = children.find((c) => c.id === selectedChildId) || children[0];
  const meta = SECTION_META[section];
  const Icon = meta.icon;

  if (!activeChild) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
        Akun ini belum terhubung ke data anak. Hubungi TU sekolah untuk menghubungkan akun orang tua.
      </div>
    );
  }

  const childClass = db.classrooms.find((c) => c.id === activeChild.classId);
  const childGrades = db.grades.filter((g) => g.studentId === activeChild.id);
  const childTkReport = db.tkReports.find((r) => r.studentId === activeChild.id);
  const childInvoices = [...db.invoices.filter((i) => i.studentId === activeChild.id)]
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const unpaidTotal = childInvoices
    .filter((i) => i.status !== 'LUNAS')
    .reduce((sum, i) => sum + Math.max(0, i.amount - i.discountAmount - i.paidAmount), 0);
  const childTarget = (db.tahfidzTargets || []).find((t) => t.studentId === activeChild.id);
  const childSetoran = [...(db.tahfidzSetoran || [])]
    .filter((s) => s.studentId === activeChild.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const childTahsin = [...(db.tahsinRecords || [])]
    .filter((t) => t.studentId === activeChild.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const childMutabaahStats = computeMutabaahStats(
    mutabaahLast7Days((db.mutabaah || []).filter((m) => m.studentId === activeChild.id))
  );
  const childMessages = db.messages.filter((m) => m.studentId === activeChild.id);
  const todayStr = new Date().toISOString().slice(0, 10);

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    await apiRequest('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ studentId: activeChild.id, body: chatText }),
    });
    setChatText('');
    onRefresh();
  }

  return (
    <div className="space-y-5 text-xs">
      <div>
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 text-emerald-800" /> {meta.subtitle}
        </p>
        <h1 className="text-2xl font-bold text-slate-900">{meta.title}</h1>
      </div>

      {children.length > 1 && (
        <div className="flex gap-1.5 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto snap-x" aria-label="Pilih anak">
          {children.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setSelectedChildId(ch.id)}
              className={`min-h-11 shrink-0 snap-start px-3 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                activeChild.id === ch.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {ch.name} ({ch.unit})
            </button>
          ))}
        </div>
      )}

      <p className="text-slate-500">
        Unit {activeChild.unit} · {childClass?.name || '-'} · NIS {activeChild.nis} ·{' '}
        <span className="font-semibold text-slate-900">{activeChild.name}</span>
      </p>

      {section === 'nilai' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">Nilai per Mata Pelajaran</p>
            {activeChild.unit === 'TK' ? (
              <button
                type="button"
                onClick={() => onPrint({ type: 'RAPOR_TK', student: activeChild, classroom: childClass, report: childTkReport })}
                className="inline-flex items-center gap-1.5 min-h-11 px-3 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Cetak Laporan TK
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onPrint({ type: 'RAPOR_SD_SMP', student: activeChild, classroom: childClass, grades: childGrades, subjects: db.subjects, keislamanSummary: keislamanSummaryText(db, activeChild.id) })}
                className="inline-flex items-center gap-1.5 min-h-11 px-3 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Cetak Rapor
              </button>
            )}
          </div>
          {childGrades.length === 0 ? (
            <p className="text-slate-600">
              {activeChild.unit === 'TK'
                ? 'Jenjang TK memakai laporan perkembangan, bukan nilai angka. Gunakan tombol Cetak Laporan TK di atas.'
                : 'Nilai semester ini belum diterbitkan guru.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {childGrades.map((g) => {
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

      {section === 'tagihan' && (
        <div className="space-y-3">
          <div className="bg-emerald-950 text-white rounded-xl p-5">
            <p className="text-emerald-200">Total belum lunas</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatRupiah(unpaidTotal)}</p>
            <p className="text-emerald-200 mt-1">
              {unpaidTotal > 0 ? 'Silakan bayar melalui TU sekolah sesuai petunjuk pada tagihan.' : 'Semua tagihan anak Anda sudah lunas. Jazakumullah khairan.'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <p className="font-semibold text-slate-900">Rincian Tagihan</p>
            {childInvoices.length === 0 && <p className="text-slate-600">Belum ada tagihan tercatat.</p>}
            {childInvoices.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-3 border border-slate-200 rounded-lg">
                <div>
                  <span className="font-medium text-slate-900">{inv.category} ({inv.monthLabel})</span>
                  <span className="block text-[11px] font-mono text-slate-500">
                    {inv.invoiceNumber} · Jatuh tempo {inv.dueDate}
                    {inv.status !== 'LUNAS' ? ` · ${formatReminderCountdownLabel(diffDaysFromRef(inv.dueDate, todayStr))}` : ''}
                  </span>
                </div>
                <span className="font-mono font-semibold tabular-nums">
                  {formatRupiah(Math.max(0, inv.amount - inv.discountAmount))} · {inv.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'keislaman' && (
        <div className="space-y-3">
          <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-5 space-y-3">
            <p className="font-semibold text-slate-900 flex items-center gap-2">
              <MoonStar className="h-4 w-4 text-emerald-800" /> Perkembangan Keislaman
            </p>
            {childTarget ? (
              <div>
                <div className="flex flex-wrap justify-between gap-2">
                  <span>Target hafalan semester ini</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {childTarget.achievedJuz} / {childTarget.targetJuz} juz · {tahfidzProgressPct(childTarget.targetJuz, childTarget.achievedJuz)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-emerald-100 overflow-hidden">
                  <div className="h-full bg-emerald-700 rounded-full" style={{ width: `${tahfidzProgressPct(childTarget.targetJuz, childTarget.achievedJuz)}%` }} />
                </div>
              </div>
            ) : (
              <p className="text-slate-600">Target juz belum ditetapkan guru tahfidz.</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white border border-emerald-100 rounded-lg p-3">
                <p className="text-slate-500">Tahsin</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {childTahsin ? `${childTahsin.level} · halaman ${childTahsin.page}` : 'Belum ada catatan'}
                </p>
                {childTahsin && <p className="text-slate-500">{childTahsin.status === 'LULUS' ? 'Lulus level ini' : 'Sedang belajar'}</p>}
              </div>
              <div className="bg-white border border-emerald-100 rounded-lg p-3">
                <p className="text-slate-500">Mutaba’ah 7 hari terakhir</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  Sholat wajib {childMutabaahStats.sholatPct}% · tilawah {childMutabaahStats.tilawahMenit} menit
                </p>
                <p className="text-slate-500">{childMutabaahStats.records} catatan · dhuha {childMutabaahStats.dhuhaPct}%</p>
              </div>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <p className="font-semibold text-slate-900">Riwayat Setoran Hafalan</p>
            {childSetoran.length === 0 && <p className="text-slate-600">Belum ada setoran tercatat.</p>}
            {childSetoran.slice(0, 10).map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3 border border-slate-200 rounded-lg">
                <div>
                  <span className="font-medium text-slate-900">
                    {s.type === 'ZIYADAH' ? 'Ziyadah' : 'Murajaah'} {s.surah} {s.ayatFrom}–{s.ayatTo}
                  </span>
                  <span className="block text-[11px] text-slate-500">{s.date} · Juz {s.juz} · dicatat {s.recordedBy}</span>
                </div>
                <span className="font-semibold text-emerald-800">{s.fluency}</span>
              </div>
            ))}
            <p className="text-slate-500 pt-1">Isi mutaba’ah di rumah dari menu Beranda portal orang tua.</p>
          </div>
        </div>
      )}

      {section === 'pesan' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-emerald-800" />
            <h2 className="text-sm font-bold text-slate-900">Pesan Langsung Orang Tua ↔ Wali Kelas</h2>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {childMessages.length === 0 && <p className="text-slate-600">Belum ada pesan. Tulis pesan pertama ke wali kelas di bawah.</p>}
            {childMessages.map((m) => (
              <div
                key={m.id}
                className={`p-3 rounded-lg border ${
                  m.senderId === user.id ? 'bg-emerald-50 border-emerald-200 ml-6' : 'bg-slate-50 border-slate-200 mr-6'
                }`}
              >
                <p className="font-semibold text-slate-900">{m.senderName}</p>
                <p className="text-slate-700 mt-0.5">{m.body}</p>
              </div>
            ))}
          </div>
          <form onSubmit={handleSendMessage} className="flex gap-2">
            <input
              aria-label="Tulis pesan ke wali kelas"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Tulis pesan ke wali kelas..."
              className="flex-1 min-w-0 min-h-11 px-3 border border-slate-300 rounded-lg"
            />
            <button type="submit" aria-label="Kirim pesan" className="min-w-11 min-h-11 inline-flex items-center justify-center bg-emerald-800 text-white rounded-lg cursor-pointer">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
