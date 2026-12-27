import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Mail,
  MailCheck,
  Send,
  Settings,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { apiRequest, formatRupiah, ROLE_LABELS } from '../../lib/api';
import {
  getBrowserPushPermission,
  requestBrowserPushPermission,
  showBrowserPushNotification,
  type BrowserPushPermission,
} from '../../lib/pushNotifications';
import {
  evaluateSppDueReminders,
  evaluateStudentExamTaskReminders,
  formatReminderCountdownLabel,
  notificationsForUser,
} from '../../shared/sisitLogic';
import type {
  ModuleKey,
  NotificationChannel,
  SisitDatabase,
  UnitCode,
  UserAccount,
} from '../../shared/types';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';

interface NotificationsAndRemindersViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
  onNavigate: (mod: ModuleKey) => void;
}

export function NotificationsAndRemindersView({
  user,
  db,
  activeUnit,
  onRefresh,
  onNavigate,
}: NotificationsAndRemindersViewProps) {
  const isStaff = !['ORANG_TUA', 'SISWA'].includes(user.role);
  const canDispatchSpp = ['YAYASAN', 'KEPALA_UNIT', 'TU'].includes(user.role);

  const [tab, setTab] = useState<'antrean' | 'inbox' | 'email' | 'preferensi'>('antrean');
  const [windowDays, setWindowDays] = useState(7);
  const [refDate, setRefDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sendPushChannel, setSendPushChannel] = useState(true);
  const [sendEmailChannel, setSendEmailChannel] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedEmailId, setExpandedEmailId] = useState<string | null>(null);
  const [browserPerm, setBrowserPerm] = useState<BrowserPushPermission>(() => getBrowserPushPermission());

  const existingPref = (db.notificationPreferences || []).find((p) => p.userId === user.id);
  const [prefPush, setPrefPush] = useState(existingPref?.pushEnabled ?? true);
  const [prefEmail, setPrefEmail] = useState(existingPref?.emailEnabled ?? true);
  const [prefEmailAddress, setPrefEmailAddress] = useState(existingPref?.emailAddress || user.email);
  const [prefSppDays, setPrefSppDays] = useState(existingPref?.sppReminderDaysBefore ?? 3);
  const [prefExamDays, setPrefExamDays] = useState(existingPref?.examTaskReminderDaysBefore ?? 3);

  useEffect(() => {
    if (existingPref) {
      setPrefPush(existingPref.pushEnabled);
      setPrefEmail(existingPref.emailEnabled);
      setPrefEmailAddress(existingPref.emailAddress || user.email);
      setPrefSppDays(existingPref.sppReminderDaysBefore);
      setPrefExamDays(existingPref.examTaskReminderDaysBefore);
    }
  }, [existingPref, user.email]);

  const effectiveUnit: UnitCode | 'ALL' =
    user.role === 'YAYASAN' || user.units.length > 1
      ? activeUnit
      : activeUnit === 'ALL'
        ? user.units[0] || 'ALL'
        : activeUnit;

  const sppCandidates = useMemo(
    () =>
      user.role === 'SISWA' || user.role === 'GURU'
        ? []
        : evaluateSppDueReminders(db, refDate, windowDays, effectiveUnit),
    [db, refDate, windowDays, effectiveUnit, user.role]
  );

  const studentCandidates = useMemo(
    () => evaluateStudentExamTaskReminders(db, refDate, windowDays, effectiveUnit),
    [db, refDate, windowDays, effectiveUnit]
  );

  const scopedNotifications =
    user.role === 'ORANG_TUA' || user.role === 'SISWA'
      ? notificationsForUser(db.notifications, user)
      : db.notifications;
  const unreadNotifications = useMemo(
    () => scopedNotifications.filter((n) => !n.read),
    [scopedNotifications]
  );

  const emailLogs = db.emailLogs || [];
  const [notifSearch, setNotifSearch] = useState('');
  const visibleNotifications = scopedNotifications.filter(
    (n) => !notifSearch.trim() || `${n.title} ${n.message} ${n.category || ''}`.toLowerCase().includes(notifSearch.trim().toLowerCase())
  );
  const notifPg = usePagination(visibleNotifications, notifSearch);
  const visibleEmailLogs = emailLogs.filter(
    (e) => !notifSearch.trim() || `${e.subject} ${e.recipientName} ${e.recipientEmail}`.toLowerCase().includes(notifSearch.trim().toLowerCase())
  );
  const emailPg = usePagination(visibleEmailLogs, notifSearch);

  async function handleEnableBrowserPush() {
    const res = await requestBrowserPushPermission();
    setBrowserPerm(res);
    if (res === 'granted') {
      showBrowserPushNotification(
        `Push Notifikasi ${db.identity.schoolName} Aktif`,
        'Anda akan menerima pengingat jatuh tempo SPP dan jadwal ujian/tugas secara real-time.',
        'sisit-push-optin'
      );
      setFeedbackMsg('Izin Push Notifikasi Browser berhasil diaktifkan.');
    } else if (res === 'denied') {
      setErrorMsg('Izin notifikasi browser ditolak oleh pengaturan browser.');
    }
  }

  function handleTestBrowserPush() {
    if (browserPerm === 'granted') {
      showBrowserPushNotification(
        `Uji Pengingat ${db.identity.schoolName}`,
        'Notifikasi push browser berfungsi untuk pengingat tenggat SPP & jadwal ujian/tugas.',
        `sisit-test-${Date.now()}`
      );
      setFeedbackMsg('Notifikasi uji coba dikirim ke browser.');
    } else {
      setFeedbackMsg('Aktifkan izin notifikasi browser terlebih dahulu pada panel Preferensi.');
    }
  }

  async function handleDispatch(kind: 'ALL' | 'SPP' | 'EXAM_TASK', targetIds?: string[]) {
    const channels: NotificationChannel[] = [];
    if (sendPushChannel) channels.push('PUSH');
    if (sendEmailChannel) channels.push('EMAIL');
    if (channels.length === 0) {
      setErrorMsg('Pilih minimal satu kanal pengiriman (Push atau Email).');
      return;
    }
    setDispatching(true);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await apiRequest<{
        sentPushCount: number;
        sentEmailCount: number;
        skippedEmailCount: number;
      }>('/api/reminders/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          unit: effectiveUnit,
          channels,
          windowDays,
          refDate,
          targetIds,
        }),
      });
      setFeedbackMsg(
        `Pengingat terkirim: ${res.sentPushCount} notifikasi push/in-app dan ${res.sentEmailCount} email` +
          (res.skippedEmailCount > 0 ? ` (${res.skippedEmailCount} dilewati sesuai preferensi penerima)` : '') +
          '.'
      );
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pengingat.');
    } finally {
      setDispatching(false);
    }
  }

  async function handleMarkRead(id: string) {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    onRefresh();
  }

  async function handleMarkAllRead() {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
    onRefresh();
  }

  async function handleSavePreferences(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await apiRequest('/api/notifications/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          pushEnabled: prefPush,
          emailEnabled: prefEmail,
          emailAddress: prefEmailAddress,
          sppReminderDaysBefore: Number(prefSppDays),
          examTaskReminderDaysBefore: Number(prefExamDays),
        }),
      });
      setFeedbackMsg('Preferensi notifikasi Push & Email berhasil disimpan.');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan preferensi.');
    }
  }

  const urgencyBadgeClass = (urgency: 'TERLAMBAT' | 'HARI_INI' | 'MENDATANG') => {
    if (urgency === 'TERLAMBAT') return 'bg-red-50 text-red-800 border-red-200';
    if (urgency === 'HARI_INI') return 'bg-amber-50 text-amber-900 border-amber-200';
    return 'bg-emerald-50 text-emerald-900 border-emerald-200';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Pengingat Otomatis · Tenggat Pembayaran SPP Orang Tua & Jadwal Ujian/Tugas Siswa
          </p>
          <h1 className="text-2xl font-bold text-slate-900">Pusat Notifikasi Push & Email</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {([
            ['antrean', isStaff ? 'Antrean & Kirim Pengingat' : 'Tenggat Aktif Saya'],
            ['inbox', `Kotak Masuk Push (${unreadNotifications.length})`],
            ['email', `Log Email (${emailLogs.length})`],
            ['preferensi', 'Preferensi Push & Email'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {feedbackMsg && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tenggat SPP Orang Tua</span>
            <Wallet className="h-4 w-4 text-amber-700" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {sppCandidates.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Tagihan mendekati / lewat jatuh tempo</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ujian & Tugas Siswa</span>
            <CalendarClock className="h-4 w-4 text-emerald-800" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {studentCandidates.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Jadwal ujian & tugas belum dikumpulkan</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Push Belum Dibaca</span>
            <BellRing className="h-4 w-4 text-emerald-800" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {unreadNotifications.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Total riwayat: {scopedNotifications.length} notifikasi</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Email Terkirim (Outbox)</span>
            <MailCheck className="h-4 w-4 text-emerald-800" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {emailLogs.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Status Web Push: {browserPerm === 'granted' ? 'Aktif' : browserPerm === 'denied' ? 'Diblokir' : 'Belum Diaktifkan'}
          </p>
        </div>
      </div>

      {tab === 'antrean' && (
        <div className="space-y-6 text-xs">
          {/* Controls / Dispatch Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="rem-ref-date">
                  Tanggal Referensi Pemindaian
                </label>
                <input
                  id="rem-ref-date"
                  type="date"
                  value={refDate}
                  onChange={(e) => setRefDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="rem-window">
                  Rentang Tenggat Mendatang
                </label>
                <select
                  id="rem-window"
                  value={windowDays}
                  onChange={(e) => setWindowDays(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value={3}>3 hari ke depan (H-3 & terlambat)</option>
                  <option value={7}>7 hari ke depan (H-7 & terlambat)</option>
                  <option value={14}>14 hari ke depan (H-14 & terlambat)</option>
                </select>
              </div>
              {isStaff ? (
                <div>
                  <span className="block font-medium text-slate-700 mb-1">Kanal Pengiriman</span>
                  <div className="flex flex-wrap items-center gap-4 min-h-[38px]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-slate-800 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={sendPushChannel}
                        onChange={(e) => setSendPushChannel(e.target.checked)}
                      />
                      Push & In-App
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-slate-800 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={sendEmailChannel}
                        onChange={(e) => setSendEmailChannel(e.target.checked)}
                      />
                      Email
                    </label>
                  </div>
                </div>
              ) : (
                <div className="flex items-center md:justify-end">
                  {browserPerm !== 'granted' ? (
                    <button
                      type="button"
                      onClick={handleEnableBrowserPush}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      Aktifkan Push Browser
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleTestBrowserPush}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-800 font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      Uji Notifikasi Push
                    </button>
                  )}
                </div>
              )}
            </div>

            {isStaff && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                {canDispatchSpp && (
                  <button
                    type="button"
                    disabled={dispatching || sppCandidates.length === 0}
                    onClick={() => handleDispatch('SPP')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-amber-300 bg-amber-50 text-amber-900 font-semibold rounded-lg hover:bg-amber-100 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Kirim Pengingat SPP ({sppCandidates.length})
                  </button>
                )}
                <button
                  type="button"
                  disabled={dispatching || studentCandidates.length === 0}
                  onClick={() => handleDispatch('EXAM_TASK')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold rounded-lg hover:bg-emerald-100 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Kirim Pengingat Ujian/Tugas ({studentCandidates.length})
                </button>
                {canDispatchSpp && (
                  <button
                    type="button"
                    disabled={dispatching || sppCandidates.length + studentCandidates.length === 0}
                    onClick={() => handleDispatch('ALL')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {dispatching ? 'Mengirim...' : 'Kirim Semua Pengingat (Push & Email)'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 1. SPP Due Date Reminders for Parents */}
          {user.role !== 'SISWA' && user.role !== 'GURU' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Pengingat Tenggat Pembayaran SPP Orang Tua ({sppCandidates.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Memantau tagihan berstatus BELUM_BAYAR dan CICIL mendekati atau melewati jatuh tempo
                  </p>
                </div>
                {user.role === 'ORANG_TUA' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('portal_ortu')}
                    className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                  >
                    Buka Portal Ortu
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100">
                {sppCandidates.length === 0 ? (
                  <p className="p-6 text-slate-500">Tidak ada tagihan SPP yang mendekati jatuh tempo pada rentang ini.</p>
                ) : (
                  sppCandidates.map((item) => (
                    <div key={item.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${urgencyBadgeClass(item.urgency)}`}>
                            {formatReminderCountdownLabel(item.daysRemaining)}
                          </span>
                          <span className="font-mono text-slate-500">
                            Unit {item.unit} · {item.invoiceNumber} · Jatuh Tempo {item.dueDate}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          {item.studentName} — {item.category} ({item.monthLabel})
                        </p>
                        <p className="text-slate-600">
                          Wali: <strong>{item.recipientName}</strong> ({item.recipientEmail}) · Sisa:{' '}
                          <strong className="font-mono text-amber-800">{formatRupiah(item.remainingAmount)}</strong>
                        </p>
                      </div>
                      {canDispatchSpp && (
                        <button
                          type="button"
                          disabled={dispatching}
                          onClick={() => handleDispatch('SPP', [item.id])}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Kirim Push & Email
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 2. Student Exam & Task Deadline Reminders */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Pengingat Jadwal Ujian & Tenggat Tugas Siswa ({studentCandidates.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Sinkron otomatis dari Tugas LMS belum dikumpulkan, Ujian LMS terjadwal, dan Kalender Ujian Akademik
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('silabus_lms')}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Buka Silabus & LMS
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {studentCandidates.length === 0 ? (
                <p className="p-6 text-slate-500">Tidak ada tugas belum terkumpul atau jadwal ujian pada rentang ini.</p>
              ) : (
                studentCandidates.map((item) => (
                  <div key={item.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${urgencyBadgeClass(item.urgency)}`}>
                          {formatReminderCountdownLabel(item.daysRemaining)}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 text-slate-700 rounded">
                          {item.itemType === 'TUGAS'
                            ? 'Tugas LMS'
                            : item.itemType === 'UJIAN_LMS'
                              ? 'Ujian LMS'
                              : 'Ujian Sekolah'}
                        </span>
                        <span className="font-mono text-slate-500">
                          Unit {item.unit} · {item.className} · Tenggat {item.dueDate}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {item.itemTitle} — {item.subjectName}
                      </p>
                      <p className="text-slate-600">
                        Siswa: <strong>{item.studentName}</strong> · Tujuan {item.recipientRole === 'ORANG_TUA' ? 'Wali TK' : 'Siswa'}:{' '}
                        <span className="font-mono">{item.recipientEmail}</span>
                      </p>
                    </div>
                    {isStaff && (
                      <button
                        type="button"
                        disabled={dispatching}
                        onClick={() => handleDispatch('EXAM_TASK', [item.id])}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Kirim Push & Email
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'inbox' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">
                Riwayat Notifikasi Push & In-App ({scopedNotifications.length})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput value={notifSearch} onChange={setNotifSearch} placeholder="Cari notifikasi..." ariaLabel="Cari notifikasi" />
              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Tandai Semua Dibaca
                </button>
              )}
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {scopedNotifications.length === 0 ? (
              <p className="p-6 text-slate-500">Belum ada notifikasi untuk akun Anda.</p>
            ) : (
              notifPg.pageItems.map((ntf) => (
                <div
                  key={ntf.id}
                  className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    ntf.read ? 'bg-white' : 'bg-amber-50/50'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                          ntf.category === 'SPP_REMINDER'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : ntf.category === 'EXAM_TASK_REMINDER'
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {ntf.category === 'SPP_REMINDER'
                          ? 'Pengingat SPP'
                          : ntf.category === 'EXAM_TASK_REMINDER'
                            ? 'Jadwal Ujian/Tugas'
                            : 'Info Sekolah'}
                      </span>
                      <span className="font-mono text-slate-500">
                        Unit {ntf.unit}
                        {ntf.targetRole ? ` · ${ROLE_LABELS[ntf.targetRole]}` : ''}
                        {ntf.dueDate ? ` · Tenggat ${ntf.dueDate}` : ''}
                      </span>
                      {ntf.channels && (
                        <span className="font-mono text-[10px] text-slate-400">
                          [{ntf.channels.join(', ')}]
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-slate-900">{ntf.title}</p>
                    <p className="text-slate-600">{ntf.message}</p>
                    <p className="text-[11px] font-mono text-slate-400">
                      {ntf.createdAt.replace('T', ' ').slice(0, 19)}
                    </p>
                  </div>
                  {!ntf.read ? (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(ntf.id)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      Tandai Dibaca
                    </button>
                  ) : (
                    <span className="text-slate-400 font-medium shrink-0">Sudah dibaca</span>
                  )}
                </div>
              ))
            )}
          </div>
          <PaginationBar pg={notifPg} label="notifikasi" />
        </div>
      )}

      {tab === 'email' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-emerald-800" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Log Pengiriman Email (Outbox Pengingat)</h2>
                <p className="text-[11px] text-slate-500">
                  Arsip email pengingat SPP orang tua dan jadwal ujian/tugas siswa yang telah dikirimkan
                </p>
              </div>
            </div>
            <SearchInput value={notifSearch} onChange={setNotifSearch} placeholder="Cari subjek atau penerima email..." ariaLabel="Cari log email" />
          </div>
          <div className="divide-y divide-slate-100">
            {visibleEmailLogs.length === 0 ? (
              <p className="p-6 text-slate-500">Belum ada email pengingat yang dikirim.</p>
            ) : (
              emailPg.pageItems.map((eml) => {
                const expanded = expandedEmailId === eml.id;
                return (
                  <div key={eml.id} className="p-5 space-y-2">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 rounded">
                            {eml.status}
                          </span>
                          <span className="font-mono text-slate-500">
                            Kepada: <strong className="text-slate-800">{eml.recipientName}</strong> ({eml.recipientEmail})
                          </span>
                          <span className="font-mono text-slate-400">
                            · {eml.sentAt.replace('T', ' ').slice(0, 19)}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">{eml.subject}</p>
                        <p className="text-slate-500">{eml.deliveryNote} · Oleh: {eml.sentBy}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedEmailId(expanded ? null : eml.id)}
                          className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {expanded ? 'Tutup Isi Email' : 'Lihat Isi Email'}
                        </button>
                      </div>
                    </div>
                    {expanded && (
                      <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                        {eml.body}
                      </pre>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <PaginationBar pg={emailPg} label="log email" />
        </div>
      )}

      {tab === 'preferensi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form
            onSubmit={handleSavePreferences}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">Pengaturan Penerimaan Notifikasi Push & Email</h2>
            </div>

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-3.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={prefPush}
                  onChange={(e) => setPrefPush(e.target.checked)}
                  className="mt-0.5"
                />
                <div>
                  <p className="font-semibold text-slate-900">Terima Notifikasi Push Real-Time & In-App</p>
                  <p className="text-slate-500">Menampilkan pengingat otomatis saat tagihan SPP mendekati jatuh tempo atau jadwal ujian/tugas baru terbit.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={prefEmail}
                  onChange={(e) => setPrefEmail(e.target.checked)}
                  className="mt-0.5"
                />
                <div>
                  <p className="font-semibold text-slate-900">Terima Pengingat via Email</p>
                  <p className="text-slate-500">Mengirimkan ringkasan tagihan SPP atau jadwal ujian/tugas ke alamat email terdaftar.</p>
                </div>
              </label>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1" htmlFor="pref-email-addr">
                Alamat Email Tujuan Pengingat
              </label>
              <input
                id="pref-email-addr"
                type="email"
                required
                value={prefEmailAddress}
                onChange={(e) => setPrefEmailAddress(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="pref-spp-days">
                  Pengingat SPP (Hari Sebelum Jatuh Tempo)
                </label>
                <select
                  id="pref-spp-days"
                  value={prefSppDays}
                  onChange={(e) => setPrefSppDays(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value={1}>H-1 (1 hari sebelum jatuh tempo)</option>
                  <option value={3}>H-3 (3 hari sebelum jatuh tempo)</option>
                  <option value={7}>H-7 (7 hari sebelum jatuh tempo)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="pref-exam-days">
                  Pengingat Ujian/Tugas (Hari Sebelum Tenggat)
                </label>
                <select
                  id="pref-exam-days"
                  value={prefExamDays}
                  onChange={(e) => setPrefExamDays(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value={1}>H-1 (1 hari sebelumnya)</option>
                  <option value={3}>H-3 (3 hari sebelumnya)</option>
                  <option value={5}>H-5 (5 hari sebelumnya)</option>
                  <option value={7}>H-7 (7 hari sebelumnya)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white font-semibold rounded-lg cursor-pointer"
            >
              Simpan Preferensi Notifikasi
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">Push Notifikasi Browser (Web Push)</h2>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Status izin browser saat ini:{' '}
              <strong className="font-mono uppercase text-slate-900">{browserPerm}</strong>.
              Aktifkan izin browser agar notifikasi muncul langsung di desktop atau HP saat sekolah mengirimkan pengingat SPP atau jadwal ujian/tugas.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleEnableBrowserPush}
                className="px-3.5 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
              >
                {browserPerm === 'granted' ? 'Izin Browser Sudah Aktif' : 'Izinkan Push Browser'}
              </button>
              <button
                type="button"
                onClick={handleTestBrowserPush}
                className="px-3.5 py-2 border border-slate-300 text-slate-800 font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Kirim Uji Notifikasi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
