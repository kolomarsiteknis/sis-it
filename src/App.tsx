import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MoonStar,
  MessageSquare,
  QrCode,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  apiRequest,
  fetchPublicWeb,
  fetchWorkspace,
  ROLE_LABELS,
  setAuthToken,
  useRealtimeSync,
  type PublicWebPayload,
} from './lib/api';
import { showBrowserPushNotification } from './lib/pushNotifications';
import { canAccessModule, type GlobalSearchResult } from './shared/sisitLogic';
import type { ModuleKey, SisitDatabase, SystemNotification, UnitCode, UserAccount } from './shared/types';
import { GlobalSearchBar } from './components/GlobalSearchBar';
import { PrototypeBanner } from './components/PrototypeBanner';
import { PublicSchoolWeb } from './components/PublicSchoolWeb';
import { PrintDocumentModal, type PrintableDoc } from './components/PrintDocumentModal';
import { DashboardView } from './components/modules/DashboardView';
import { AccountsAndAuditView } from './components/modules/AccountsAndAuditView';
import { MasterDataAndImportView } from './components/modules/MasterDataAndImportView';
import { PpdbView } from './components/modules/PpdbView';
import { ScheduleAttendanceView } from './components/modules/ScheduleAttendanceView';
import { GradesRaporTahfidzView } from './components/modules/GradesRaporTahfidzView';
import { KeislamanView } from './components/modules/KeislamanView';
import { StudentAffairsView } from './components/modules/StudentAffairsView';
import { FinanceView } from './components/modules/FinanceView';
import { ParentPortalView } from './components/modules/ParentPortalView';
import { IdentityAndWebConfigView } from './components/modules/IdentityAndWebConfigView';
import { AdminOpsView } from './components/modules/AdminOpsView';
import { SyllabusAndLmsView } from './components/modules/SyllabusAndLmsView';
import { AcademicCalendarView } from './components/modules/AcademicCalendarView';
import { SubjectCalendarView } from './components/modules/SubjectCalendarView';
import { UserManagementView } from './components/modules/UserManagementView';
import { TeachersAndStaffView } from './components/modules/TeachersAndStaffView';
import { ReportsAndDocsView } from './components/modules/ReportsAndDocsView';
import { NotificationsAndRemindersView } from './components/modules/NotificationsAndRemindersView';

interface NavItemConfig {
  key: ModuleKey;
  label: string;
  icon: typeof LayoutDashboard;
  section: 'utama' | 'operasional' | 'layanan' | 'keuangan' | 'laporan' | 'pengaturan';
}

const NAV_SECTIONS: Array<{ key: NavItemConfig['section']; label: string }> = [
  { key: 'utama', label: 'Utama' },
  { key: 'operasional', label: 'Operasional' },
  { key: 'layanan', label: 'Layanan' },
  { key: 'keuangan', label: 'Keuangan' },
  { key: 'laporan', label: 'Laporan' },
  { key: 'pengaturan', label: 'Pengaturan & Akses' },
];

const NAV_ITEMS: NavItemConfig[] = [
  { key: 'dashboard', label: 'Dasbor & Ringkasan', icon: LayoutDashboard, section: 'utama' },
  { key: 'kalender_akademik', label: 'Kalender Akademik', icon: CalendarDays, section: 'utama' },
  { key: 'kalender_mapel', label: 'Kalender Mata Pelajaran', icon: CalendarRange, section: 'utama' },

  { key: 'master', label: 'Data Master & Impor', icon: FileSpreadsheet, section: 'operasional' },
  { key: 'guru_pegawai', label: 'Guru & Pegawai', icon: Briefcase, section: 'operasional' },
  { key: 'jadwal_absensi', label: 'Jadwal, QR & KBM', icon: CalendarCheck, section: 'operasional' },
  { key: 'nilai_tahfidz', label: 'Nilai, Rapor & Tahfidz', icon: Award, section: 'operasional' },
  { key: 'keislaman', label: "Keislaman: Tahfidz & Mutaba'ah", icon: MoonStar, section: 'operasional' },
  { key: 'silabus_lms', label: 'Silabus & LMS', icon: BookOpen, section: 'operasional' },
  { key: 'kesiswaan', label: 'Kesiswaan & BK', icon: Users, section: 'operasional' },

  { key: 'portal_ortu', label: 'Portal Ortu & Pesan', icon: MessageSquare, section: 'layanan' },
  { key: 'notifikasi', label: 'Notifikasi & Pengingat', icon: BellRing, section: 'layanan' },
  { key: 'ppdb', label: 'PPDB Online & Offline', icon: UserCheck, section: 'layanan' },
  { key: 'kartu_siswa', label: 'Kartu Siswa QR', icon: CreditCard, section: 'layanan' },
  { key: 'uks', label: 'Kesehatan (UKS)', icon: HeartPulse, section: 'layanan' },
  { key: 'surat', label: 'Surat Menyurat', icon: Mail, section: 'layanan' },
  { key: 'buku_tamu', label: 'Buku Tamu Digital', icon: QrCode, section: 'layanan' },
  { key: 'alumni', label: 'Alumni & Tracer', icon: GraduationCap, section: 'layanan' },

  { key: 'keuangan', label: 'Keuangan & SPP', icon: Wallet, section: 'keuangan' },

  { key: 'laporan_dokumen', label: 'Laporan & Dokumen', icon: FileText, section: 'laporan' },

  { key: 'manajemen_pengguna', label: 'Manajemen Pengguna', icon: UserCog, section: 'pengaturan' },
  { key: 'identitas_web', label: 'Identitas & Web', icon: Globe, section: 'pengaturan' },
  { key: 'akun', label: 'Akun & Audit Log', icon: ShieldCheck, section: 'pengaturan' },
];

export default function App() {
  const [publicData, setPublicData] = useState<PublicWebPayload | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [workspaceDb, setWorkspaceDb] = useState<SisitDatabase | null>(null);
  const [viewMode, setViewMode] = useState<'PUBLIC' | 'WORKSPACE'>('PUBLIC');
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [activeUnit, setActiveUnit] = useState<UnitCode | 'ALL'>('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintableDoc | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [navigationFocus, setNavigationFocus] = useState<{
    key: number;
    subTab?: string;
    query?: string;
    studentId?: string;
  } | null>(null);

  const loadPublic = useCallback(async () => {
    try {
      const pub = await fetchPublicWeb();
      setPublicData(pub);
    } catch {
      // ignore transient public fetch failure
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      const res = await fetchWorkspace();
      if (res?.user?.role && res?.data) {
        setUser(res.user);
        setWorkspaceDb(res.data);
      }
    } catch {
      // session expired or not logged in
    }
  }, []);

  useEffect(() => {
    loadPublic();
  }, [loadPublic]);

  const { connected: wsConnected } = useRealtimeSync((evt) => {
    loadPublic();
    if (user) {
      loadWorkspace();
      if (evt.type === 'NOTIFICATION' || evt.type === 'CHAT_MESSAGE' || evt.type === 'QR_SCANNED') {
        const payload = evt.payload as { items?: SystemNotification[]; title?: string; message?: string } | undefined;
        const firstItem = Array.isArray(payload?.items)
          ? payload.items.find(
              (n) =>
                user.role === 'YAYASAN' ||
                n.targetUserId === user.id ||
                (!n.targetUserId && (!n.targetRole || n.targetRole === user.role))
            )
          : undefined;
        const userPref = (workspaceDb?.notificationPreferences || []).find((p) => p.userId === user.id);
        const pushAllowed = userPref ? userPref.pushEnabled : true;
        if (evt.type === 'NOTIFICATION' && pushAllowed) {
          const pushTitle = firstItem?.title || payload?.title || 'Pengingat Baru SISIT';
          const pushBody = firstItem?.message || payload?.message || 'Ada pembaruan notifikasi baru.';
          showBrowserPushNotification(pushTitle, pushBody, firstItem?.id);
          setLiveNotice(`Notifikasi Push: ${pushTitle}`);
        } else {
          setLiveNotice(`Pembaruan real-time: ${evt.type.replace('_', ' ')}`);
        }
        setTimeout(() => setLiveNotice(null), 4500);
      }
    }
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [viewMode, activeModule]);

  async function handleAuthenticated(loggedInUser?: UserAccount | null) {
    if (!loggedInUser || !loggedInUser.role) {
      setAuthToken(null);
      setUser(null);
      setWorkspaceDb(null);
      setViewMode('PUBLIC');
      throw new Error('Data pengguna tidak valid. Silakan masuk kembali.');
    }
    const units = Array.isArray(loggedInUser.units) ? loggedInUser.units : [];
    const defaultUnit: UnitCode | 'ALL' =
      loggedInUser.role === 'YAYASAN' || units.length > 1 ? 'ALL' : units[0] || 'ALL';
    setUser(loggedInUser);
    setActiveUnit(defaultUnit);
    setActiveModule(loggedInUser.role === 'ORANG_TUA' ? 'portal_ortu' : 'dashboard');
    setNavigationFocus(null);
    const res = await fetchWorkspace();
    if (!res?.user?.role || !res?.data) {
      setAuthToken(null);
      setUser(null);
      setWorkspaceDb(null);
      setViewMode('PUBLIC');
      throw new Error('Gagal memuat ruang kerja sekolah. Silakan coba lagi.');
    }
    setUser(res.user);
    setWorkspaceDb(res.data);
    setViewMode('WORKSPACE');
  }

  function handleSearchSelect(result: GlobalSearchResult) {
    setActiveModule(result.targetModule);
    setNavigationFocus({
      key: Date.now(),
      subTab: result.targetSubTab,
      query: result.searchQuery,
      studentId: result.studentId,
    });
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setWorkspaceDb(null);
    setViewMode('PUBLIC');
    loadPublic();
  }

  if (!publicData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Memuat Sistem Informasi Sekolah Islam Terpadu...
      </div>
    );
  }

  if (viewMode === 'PUBLIC' || !user || !workspaceDb) {
    return (
      <PublicSchoolWeb
        data={publicData}
        onAuthenticated={handleAuthenticated}
        onRefreshPublic={loadPublic}
      />
    );
  }

  const allowedNav = NAV_ITEMS.filter((item) => canAccessModule(user, item.key));
  const unreadNotifs = workspaceDb.notifications.filter((n) => !n.read);
  const groupedNav = NAV_SECTIONS.map((sec) => ({
    ...sec,
    items: allowedNav.filter((item) => item.section === sec.key),
  })).filter((sec) => sec.items.length > 0);
  const unitOptions: Array<UnitCode | 'ALL'> =
    user.role === 'YAYASAN' || user.units.length > 1 ? ['ALL', ...user.units] : user.units;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-3">
          <img
            src={workspaceDb.identity.logoUrl}
            alt="Logo"
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded border border-slate-200 object-contain bg-white p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{workspaceDb.identity.schoolName}</p>
            <p className="text-[11px] text-slate-500 truncate">{ROLE_LABELS[user.role]}</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-3" aria-label="Navigasi Modul SISIT">
          {groupedNav.map((group, idx) => (
            <div key={group.key} className={idx > 0 ? 'pt-2 border-t border-slate-100' : ''}>
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActiveModule(item.key)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-950 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('PUBLIC')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            Lihat Web Sekolah Publik
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-red-700 hover:bg-red-50 rounded-lg font-medium cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Keluar ({user.role === 'YAYASAN' ? 'Yayasan' : user.name.split(' ')[0]})</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-full bg-white h-full flex flex-col z-50 border-r border-slate-200">
            <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900">{workspaceDb.identity.schoolName}</span>
              <button type="button" aria-label="Tutup menu" onClick={() => setMobileMenuOpen(false)} className="p-1.5 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-3" aria-label="Navigasi Mobile">
              {groupedNav.map((group, idx) => (
                <div key={group.key} className={idx > 0 ? 'pt-2 border-t border-slate-100' : ''}>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            setActiveModule(item.key);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium cursor-pointer ${
                            activeModule === item.key ? 'bg-emerald-950 text-white' : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <div className="p-3 border-t border-slate-200 space-y-2 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('PUBLIC')}
                className="w-full py-2 border border-slate-300 rounded-lg font-medium cursor-pointer"
              >
                Lihat Web Publik
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2 text-red-700 font-medium cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <PrototypeBanner compact />
        <header className="sticky top-0 z-10 min-h-16 py-2.5 md:py-0 md:h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex flex-wrap md:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span>{workspaceDb.identity.schoolName}</span>
              <span className="mx-1.5" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">
                {allowedNav.find((n) => n.key === activeModule)?.label || 'Ruang Kerja'}
              </span>
            </div>
          </div>

          <div className="order-last basis-full w-full md:order-none md:basis-auto md:w-auto md:flex-1 flex md:justify-center">
            <GlobalSearchBar
              db={workspaceDb}
              user={user}
              activeUnit={activeUnit}
              onSelectResult={handleSearchSelect}
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0 relative">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {unitOptions.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setActiveUnit(u)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                    activeUnit === u ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {u === 'ALL' ? 'Semua Unit' : u}
                </button>
              ))}
            </div>

            <div className="relative">
              <button
                type="button"
                aria-label={`Notifikasi (${unreadNotifs.length} belum dibaca)`}
                onClick={() => setNotifPopoverOpen((prev) => !prev)}
                className="relative p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold font-mono flex items-center justify-center">
                    {unreadNotifs.length > 9 ? '9+' : unreadNotifs.length}
                  </span>
                )}
              </button>

              {notifPopoverOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-30 overflow-hidden text-xs">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-slate-900">Notifikasi Push & Pengingat</span>
                    <span className="font-mono text-[11px] text-amber-800 font-semibold">
                      {unreadNotifs.length} belum dibaca
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {workspaceDb.notifications.length === 0 ? (
                      <p className="p-4 text-slate-500">Belum ada notifikasi baru.</p>
                    ) : (
                      workspaceDb.notifications.slice(0, 5).map((ntf) => (
                        <div
                          key={ntf.id}
                          className={`p-3.5 space-y-1 ${ntf.read ? 'bg-white' : 'bg-amber-50/50'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 line-clamp-1">{ntf.title}</span>
                            {!ntf.read && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/notifications/${ntf.id}/read`, { method: 'PATCH' });
                                  loadWorkspace();
                                }}
                                className="text-[11px] text-emerald-800 font-semibold hover:underline shrink-0 cursor-pointer"
                              >
                                Dibaca
                              </button>
                            )}
                          </div>
                          <p className="text-slate-600 line-clamp-2">{ntf.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifPopoverOpen(false);
                        setActiveModule('notifikasi');
                      }}
                      className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                    >
                      Buka Pusat Notifikasi & Email →
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifPopoverOpen(false)}
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}
            </div>

            <span className="hidden xl:inline text-xs text-slate-500 whitespace-nowrap">
              {wsConnected ? 'Sinkronisasi Aktif' : 'Menyambung...'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {liveNotice && (
            <div className="mb-4 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
              {liveNotice}
            </div>
          )}

          {activeModule === 'dashboard' && (
            <DashboardView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onNavigate={setActiveModule}
              onPrint={setPrintDoc}
            />
          )}
          {activeModule === 'kalender_akademik' && (
            <AcademicCalendarView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
            />
          )}
          {activeModule === 'kalender_mapel' && (
            <SubjectCalendarView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
            />
          )}
          {activeModule === 'manajemen_pengguna' && (
            <UserManagementView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
            />
          )}
          {activeModule === 'guru_pegawai' && (
            <TeachersAndStaffView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
              navigationFocus={navigationFocus}
            />
          )}
          {activeModule === 'laporan_dokumen' && (
            <ReportsAndDocsView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onPrint={setPrintDoc}
            />
          )}
          {activeModule === 'akun' && (
            <AccountsAndAuditView user={user} db={workspaceDb} onRefresh={loadWorkspace} />
          )}
          {activeModule === 'master' && (
            <MasterDataAndImportView
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
              navigationFocus={navigationFocus}
            />
          )}
          {activeModule === 'ppdb' && (
            <PpdbView user={user} db={workspaceDb} activeUnit={activeUnit} onRefresh={loadWorkspace} />
          )}
          {activeModule === 'jadwal_absensi' && (
            <ScheduleAttendanceView user={user} db={workspaceDb} activeUnit={activeUnit} onRefresh={loadWorkspace} />
          )}
          {activeModule === 'nilai_tahfidz' && (
            <GradesRaporTahfidzView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
              onPrint={setPrintDoc}
            />
          )}
          {activeModule === 'keislaman' && (
            <KeislamanView user={user} db={workspaceDb} activeUnit={activeUnit} onRefresh={loadWorkspace} />
          )}
          {activeModule === 'kesiswaan' && (
            <StudentAffairsView user={user} db={workspaceDb} activeUnit={activeUnit} onRefresh={loadWorkspace} />
          )}
          {activeModule === 'keuangan' && (
            <FinanceView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
              onPrint={setPrintDoc}
              navigationFocus={navigationFocus}
            />
          )}
          {activeModule === 'portal_ortu' && (
            <ParentPortalView
              user={user}
              db={workspaceDb}
              onRefresh={loadWorkspace}
              onPrint={setPrintDoc}
              navigationFocus={navigationFocus}
              onNavigate={setActiveModule}
            />
          )}
          {activeModule === 'notifikasi' && (
            <NotificationsAndRemindersView
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
              onNavigate={setActiveModule}
            />
          )}
          {activeModule === 'identitas_web' && (
            <IdentityAndWebConfigView db={workspaceDb} onRefresh={loadWorkspace} />
          )}
          {(activeModule === 'alumni' ||
            activeModule === 'surat' ||
            activeModule === 'buku_tamu' ||
            activeModule === 'uks' ||
            activeModule === 'kartu_siswa') && (
            <AdminOpsView
              section={activeModule}
              user={user}
              db={workspaceDb}
              activeUnit={activeUnit}
              onRefresh={loadWorkspace}
              onPrint={setPrintDoc}
            />
          )}
          {activeModule === 'silabus_lms' && (
            <SyllabusAndLmsView user={user} db={workspaceDb} activeUnit={activeUnit} onRefresh={loadWorkspace} />
          )}
        </main>
      </div>

      <PrintDocumentModal identity={workspaceDb.identity} doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
}
