import { useEffect, useState, type FormEvent } from 'react';
import { Bell, MessageSquare, MoonStar, Printer, Send } from 'lucide-react';
import { apiRequest, formatRupiah } from '../../lib/api';
import { computeMutabaahStats, notificationsForUser, diffDaysFromRef, formatReminderCountdownLabel, keislamanSummaryText, mutabaahLast7Days, tahfidzProgressPct } from '../../shared/sisitLogic';
import type { ModuleKey, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';

interface ParentPortalViewProps {
  user: UserAccount;
  db: SisitDatabase;
  onRefresh: () => void;
  onPrint: (doc: PrintableDoc) => void;
  navigationFocus?: { key: number; studentId?: string } | null;
  onNavigate?: (mod: ModuleKey) => void;
}

export function ParentPortalView({ user, db, onRefresh, onPrint, navigationFocus, onNavigate }: ParentPortalViewProps) {
  const children = user.role === 'ORANG_TUA'
    ? db.students.filter((s) => (user.linkedStudentIds || []).includes(s.id))
    : db.students;
  const [selectedChildId, setSelectedChildId] = useState(children[0]?.id || '');
  const [childSearch, setChildSearch] = useState('');

  useEffect(() => {
    if (navigationFocus?.studentId && children.some((c) => c.id === navigationFocus.studentId)) {
      setSelectedChildId(navigationFocus.studentId);
    }
  }, [navigationFocus, children]);

  const activeChild = children.find((c) => c.id === selectedChildId) || children[0];
  const childClass = db.classrooms.find((c) => c.id === activeChild?.classId);

  // Leave request form
  const [leaveType, setLeaveType] = useState<'SAKIT' | 'IZIN'>('IZIN');
  const [leaveDate, setLeaveDate] = useState('2026-12-09');
  const [leaveReason, setLeaveReason] = useState('');

  // Chat message
  const [chatText, setChatText] = useState('');

  // Announcement composer (for staff)
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annUnit, setAnnUnit] = useState<UnitCode | 'ALL'>('ALL');
  const [annWeb, setAnnWeb] = useState(true);

  // Mutaba'ah di rumah (diisi orang tua)
  const [mtbDate, setMtbDate] = useState(new Date().toISOString().slice(0, 10));
  const [mtbPrayers, setMtbPrayers] = useState({ subuh: false, dzuhur: false, ashar: false, maghrib: false, isya: false, dhuha: false });
  const [mtbTilawah, setMtbTilawah] = useState(10);
  const [mtbAdab, setMtbAdab] = useState<'BAIK' | 'CUKUP' | 'PERLU_BIMBINGAN'>('BAIK');
  const [mtbMsg, setMtbMsg] = useState('');

  async function handleSendLeave(e: FormEvent) {
    e.preventDefault();
    if (!activeChild) return;
    await apiRequest('/api/leave-requests', {
      method: 'POST',
      body: JSON.stringify({
        studentId: activeChild.id,
        date: leaveDate,
        type: leaveType,
        reason: leaveReason,
      }),
    });
    setLeaveReason('');
    onRefresh();
  }

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (!activeChild || !chatText.trim()) return;
    await apiRequest('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ studentId: activeChild.id, body: chatText }),
    });
    setChatText('');
    onRefresh();
  }

  async function handlePublishAnnouncement(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/announcements', {
      method: 'POST',
      body: JSON.stringify({
        title: annTitle,
        content: annContent,
        unit: annUnit,
        publishToWeb: annWeb,
        category: annWeb ? 'Artikel' : 'Pengumuman',
      }),
    });
    setAnnTitle('');
    setAnnContent('');
    onRefresh();
  }

  const childGrades = db.grades.filter((g) => g.studentId === activeChild?.id);
  const childTkReport = db.tkReports.find((r) => r.studentId === activeChild?.id);
  const childInvoices = db.invoices.filter((i) => i.studentId === activeChild?.id);
  const childAttendance = db.attendance.filter((a) => a.studentId === activeChild?.id);
  const childMessages = db.messages.filter((m) => m.studentId === activeChild?.id);
  const childTarget = (db.tahfidzTargets || []).find((t) => t.studentId === activeChild?.id);
  const childSetoran = [...(db.tahfidzSetoran || [])]
    .filter((s) => s.studentId === activeChild?.id)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const childTahsin = [...(db.tahsinRecords || [])]
    .filter((t) => t.studentId === activeChild?.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const childMutabaahStats = computeMutabaahStats(
    mutabaahLast7Days((db.mutabaah || []).filter((m) => m.studentId === activeChild?.id))
  );

  async function handleSubmitMutabaahRumah(e: FormEvent) {
    e.preventDefault();
    if (!activeChild) return;
    await apiRequest('/api/keislaman/mutabaah', {
      method: 'POST',
      body: JSON.stringify({
        studentId: activeChild.id, unit: activeChild.unit, classId: activeChild.classId,
        date: mtbDate, location: 'RUMAH', ...mtbPrayers, tilawahMenit: Number(mtbTilawah),
        adab: mtbAdab, notes: '', recordedBy: user.name, recordedByRole: user.role,
      }),
    });
    setMtbMsg(`Mutaba'ah di rumah untuk ${activeChild.name} tercatat. Jazakumullah khairan.`);
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Satu Akun Pantau Anak Lintas Unit & Komunikasi Real-Time</p>
          <h1 className="text-2xl font-bold text-slate-900">Portal Orang Tua & Pengumuman</h1>
        </div>
        {children.length > 6 ? (
          <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
            <input
              type="search"
              value={childSearch}
              onChange={(e) => setChildSearch(e.target.value)}
              placeholder="Cari nama siswa…"
              aria-label="Cari nama siswa"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white w-full sm:w-48"
            />
            <select
              value={activeChild?.id || ''}
              onChange={(e) => setSelectedChildId(e.target.value)}
              aria-label="Pilih siswa"
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white w-full sm:w-64 cursor-pointer"
            >
              {children
                .filter((ch) => ch.name.toLowerCase().includes(childSearch.trim().toLowerCase()))
                .slice(0, 100)
                .map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name} ({ch.unit}) · {db.classrooms.find((c) => c.id === ch.classId)?.name || '-'}
                  </option>
                ))}
            </select>
          </div>
        ) : children.length > 0 && (
          <div className="flex gap-1.5 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto snap-x" aria-label="Pilih anak">
            {children.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChildId(ch.id)}
                className={`min-h-11 inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 snap-start cursor-pointer ${
                  activeChild?.id === ch.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ch.name} ({ch.unit})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Notifications Banner */}
      {notificationsForUser(db.notifications, user).filter((n) => !n.read).length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-900">
            <Bell className="h-4 w-4" />
            Notifikasi Penting Terbaru
          </div>
          {notificationsForUser(db.notifications, user).filter((n) => !n.read).slice(0, 3).map((ntf) => (
            <div key={ntf.id} className="flex items-center justify-between gap-3 text-amber-950">
              <span><strong>{ntf.title}:</strong> {ntf.message}</span>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/notifications/${ntf.id}/read`, { method: 'PATCH' });
                  onRefresh();
                }}
                className="underline font-semibold shrink-0 cursor-pointer"
              >
                Tandai Dibaca
              </button>
            </div>
          ))}
        </div>
      )}

      {activeChild && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Child Summary */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 font-mono">Unit {activeChild.unit} · {childClass?.name || '-'} · NIS {activeChild.nis}</p>
                  <h2 className="text-lg font-bold text-slate-900">{activeChild.name}</h2>
                </div>
                {activeChild.unit === 'TK' ? (
                  <button
                    type="button"
                    onClick={() => onPrint({ type: 'RAPOR_TK', student: activeChild, classroom: childClass, report: childTkReport })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak Laporan TK
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPrint({ type: 'RAPOR_SD_SMP', student: activeChild, classroom: childClass, grades: childGrades, subjects: db.subjects, keislamanSummary: keislamanSummaryText(db, activeChild.id) })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak Rapor
                  </button>
                )}
              </div>

              {/* Attendance + Billing summary */}
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-slate-500">Riwayat Absensi Tercatat</p>
                  <p className="text-base font-bold font-mono tabular-nums mt-0.5">{childAttendance.length} hari tercatat</p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-slate-500">Status Tagihan SPP</p>
                  <p className="text-base font-bold font-mono tabular-nums mt-0.5">
                    {childInvoices.some((i) => i.status !== 'LUNAS') ? 'Ada Tagihan Aktif' : 'Semua Lunas'}
                  </p>
                </div>
              </div>


              {/* Keislaman: tahfidz, tahsin, mutaba'ah */}
              <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-4 space-y-3">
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white border border-emerald-100 rounded-lg p-3">
                    <p className="text-slate-500">Setoran terakhir</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {childSetoran
                        ? `${childSetoran.type === 'ZIYADAH' ? 'Ziyadah' : 'Murajaah'} ${childSetoran.surah} ${childSetoran.ayatFrom}–${childSetoran.ayatTo}`
                        : 'Belum ada setoran'}
                    </p>
                    {childSetoran && <p className="text-slate-500">{childSetoran.date} · Juz {childSetoran.juz} · {childSetoran.fluency}</p>}
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-3">
                    <p className="text-slate-500">Tahsin</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {childTahsin ? `${childTahsin.level} · halaman ${childTahsin.page}` : 'Belum ada catatan'}
                    </p>
                    {childTahsin && <p className="text-slate-500">{childTahsin.status === 'LULUS' ? 'Lulus level ini' : 'Sedang belajar'}</p>}
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-3">
                    <p className="text-slate-500">Mutaba&apos;ah 7 hari terakhir</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      Sholat wajib {childMutabaahStats.sholatPct}% · tilawah {childMutabaahStats.tilawahMenit} menit
                    </p>
                    <p className="text-slate-500">{childMutabaahStats.records} catatan · dhuha {childMutabaahStats.dhuhaPct}%</p>
                  </div>
                </div>
              </div>

              {/* Bills */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-900">Tagihan & Status Bayar</p>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('notifikasi')}
                      className="text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
                    >
                      Atur Pengingat Push & Email SPP →
                    </button>
                  )}
                </div>
                {childInvoices.map((inv) => {
                  const todayStr = new Date().toISOString().slice(0, 10);
                  const daysLeft = diffDaysFromRef(inv.dueDate, todayStr);
                  return (
                    <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-slate-200 rounded-lg">
                      <div>
                        <span className="font-medium text-slate-900">{inv.category} ({inv.monthLabel})</span>
                        <span className="block text-[11px] font-mono text-slate-500">
                          Jatuh tempo: {inv.dueDate}
                          {inv.status !== 'LUNAS' ? ` · ${formatReminderCountdownLabel(daysLeft)}` : ''}
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatRupiah(Math.max(0, inv.amount - inv.discountAmount))} · {inv.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>


            {/* Mutaba'ah di rumah oleh orang tua */}
            {user.role === 'ORANG_TUA' && (
              <form onSubmit={handleSubmitMutabaahRumah} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <MoonStar className="h-4 w-4 text-emerald-800" /> Isi Mutaba&apos;ah di Rumah — {activeChild.name}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Tanggal</label>
                    <input type="date" value={mtbDate} onChange={(e) => setMtbDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Tilawah (menit)</label>
                    <input type="number" min={0} value={mtbTilawah} onChange={(e) => setMtbTilawah(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <p className="font-medium text-slate-700 mb-1">Sholat yang terlaksana di rumah</p>
                  <div className="grid grid-cols-3 gap-2">
                    {([['subuh', 'Subuh'], ['dzuhur', 'Dzuhur'], ['ashar', 'Ashar'], ['maghrib', 'Maghrib'], ['isya', 'Isya'], ['dhuha', 'Dhuha']] as const).map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-1.5 px-2 py-1.5 border border-slate-200 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={mtbPrayers[key]}
                          onChange={(e) => setMtbPrayers({ ...mtbPrayers, [key]: e.target.checked })}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Adab di rumah</label>
                  <select value={mtbAdab} onChange={(e) => setMtbAdab(e.target.value as typeof mtbAdab)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white cursor-pointer" aria-label="Adab di rumah">
                    <option value="BAIK">Baik</option>
                    <option value="CUKUP">Cukup</option>
                    <option value="PERLU_BIMBINGAN">Perlu bimbingan</option>
                  </select>
                </div>
                {mtbMsg && <p className="text-emerald-800 font-medium">{mtbMsg}</p>}
                <button type="submit" className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                  Simpan Mutaba&apos;ah Rumah
                </button>
              </form>
            )}

            {/* Leave Form */}
            {user.role === 'ORANG_TUA' && (
              <form onSubmit={handleSendLeave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Kirim Izin / Keterangan Sakit ke Wali Kelas</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Jenis</label>
                    <select value={leaveType} onChange={(e) => setLeaveType(e.target.value as 'SAKIT' | 'IZIN')} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="IZIN">Izin</option>
                      <option value="SAKIT">Sakit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Tanggal</label>
                    <input type="date" value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Alasan / Keterangan</label>
                  <input required value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="Contoh: Demam dan istirahat di rumah" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <button type="submit" className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                  Kirim Permohonan Izin
                </button>
              </form>
            )}
          </div>

          {/* Real-time Messaging + Announcements */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-800" />
                <h3 className="text-sm font-bold text-slate-900">Pesan Langsung Orang Tua ↔ Wali Kelas</h3>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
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
                  placeholder="Tulis pesan real-time..."
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                />
                <button type="submit" aria-label="Kirim pesan" className="px-3.5 py-2 bg-emerald-800 text-white rounded-lg cursor-pointer">
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>

            {user.role !== 'ORANG_TUA' && (
              <form onSubmit={handlePublishAnnouncement} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Buat Pengumuman (Sekali Tulis → Portal & Web)</h3>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Judul</label>
                  <input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sasaran Unit</label>
                  <select value={annUnit} onChange={(e) => setAnnUnit(e.target.value as UnitCode | 'ALL')} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="ALL">Semua Unit (TK, SD, SMP)</option>
                    <option value="TK">TK</option>
                    <option value="SD">SD</option>
                    <option value="SMP">SMP</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Isi Pengumuman</label>
                  <textarea required rows={3} value={annContent} onChange={(e) => setAnnContent(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={annWeb} onChange={(e) => setAnnWeb(e.target.checked)} />
                  Tampilkan juga sebagai Artikel di Web Sekolah Publik
                </label>
                <button type="submit" className="w-full py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer">
                  Terbitkan Pengumuman
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
