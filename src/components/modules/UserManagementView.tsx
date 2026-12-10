import { useMemo, useState, type FormEvent } from 'react';
import { Check, Edit3, KeyRound, Search, Shield, UserCheck, UserPlus, X } from 'lucide-react';
import { apiRequest, ROLE_LABELS } from '../../lib/api';
import { getDefaultNewModulePermissions } from '../../shared/sisitLogic';
import type { ModuleKey, SisitDatabase, UnitCode, UserAccount, UserRole } from '../../shared/types';

interface UserManagementViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

export const ALL_MENU_PERMISSIONS: Array<{ key: ModuleKey; label: string }> = [
  { key: 'dashboard', label: 'Dasbor & Laporan' },
  { key: 'kalender_akademik', label: 'Kalender Akademik' },
  { key: 'kalender_mapel', label: 'Kalender Mapel' },
  { key: 'manajemen_pengguna', label: 'Manajemen Pengguna' },
  { key: 'guru_pegawai', label: 'Guru & Pegawai' },
  { key: 'laporan_dokumen', label: 'Laporan & Dokumen' },
  { key: 'portal_ortu', label: 'Portal Ortu & Pesan' },
  { key: 'ppdb', label: 'PPDB Online & Offline' },
  { key: 'master', label: 'Data Master & Impor' },
  { key: 'jadwal_absensi', label: 'Jadwal, QR & KBM' },
  { key: 'nilai_tahfidz', label: 'Nilai, Rapor & Tahfidz' },
  { key: 'keislaman', label: "Keislaman: Tahfidz & Mutaba'ah" },
  { key: 'silabus_lms', label: 'Silabus & LMS' },
  { key: 'kesiswaan', label: 'Kesiswaan & BK' },
  { key: 'keuangan', label: 'Keuangan & SPP' },
  { key: 'kartu_siswa', label: 'Kartu Siswa QR' },
  { key: 'uks', label: 'Kesehatan (UKS)' },
  { key: 'surat', label: 'Surat Menyurat' },
  { key: 'buku_tamu', label: 'Buku Tamu Digital' },
  { key: 'alumni', label: 'Alumni & Tracer' },
  { key: 'notifikasi', label: 'Notifikasi & Pengingat' },
  { key: 'identitas_web', label: 'Identitas & Web' },
  { key: 'akun', label: 'Akun & Audit Log' },
];

export function UserManagementView({ user, db, activeUnit, onRefresh }: UserManagementViewProps) {
  const [searchText, setSearchText] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('GURU');
  const [selectedUnits, setSelectedUnits] = useState<UnitCode[]>(
    activeUnit === 'ALL' ? (user.units[0] ? [user.units[0]] : ['SD']) : [activeUnit]
  );
  const [password, setPassword] = useState('amanah123');
  const [isUksOfficer, setIsUksOfficer] = useState(false);

  // Edit user modal/drawer state
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('GURU');
  const [editUnits, setEditUnits] = useState<UnitCode[]>([]);
  const [editUks, setEditUks] = useState(false);
  const [editPassword, setEditPassword] = useState('');
  const [editPermissions, setEditPermissions] = useState<ModuleKey[]>([]);

  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const manageableRoles: UserRole[] =
    user.role === 'YAYASAN'
      ? (Object.keys(ROLE_LABELS) as UserRole[])
      : (['KEPALA_UNIT', 'TU', 'GURU', 'WALI_KELAS', 'SISWA', 'ORANG_TUA'] as UserRole[]);

  const allowedUnitsForActor: UnitCode[] =
    user.role === 'YAYASAN' ? ['TK', 'SD', 'SMP'] : user.units;

  const filteredUsers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return db.users.filter((u) => {
      if (activeUnit !== 'ALL' && !u.units.includes(activeUnit)) return false;
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !u.active) return false;
      if (statusFilter === 'INACTIVE' && u.active) return false;
      if (q && !`${u.name} ${u.email} ${ROLE_LABELS[u.role]}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.users, activeUnit, roleFilter, statusFilter, searchText]);

  function openEdit(target: UserAccount) {
    setEditingUser(target);
    setEditName(target.name);
    setEditRole(target.role);
    setEditUnits([...target.units]);
    setEditUks(Boolean(target.isUksOfficer));
    setEditPassword('');
    setEditPermissions([...target.permissions]);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setNotice('');
    setErrorMsg('');
    try {
      const defaultPerms = Array.from(
        new Set<ModuleKey>(['dashboard', ...getDefaultNewModulePermissions(role)])
      );
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          role,
          units: selectedUnits,
          password,
          isUksOfficer,
          permissions: defaultPerms,
        }),
      });
      setName('');
      setEmail('');
      setPassword('amanah123');
      setShowCreateForm(false);
      setNotice('Akun pengguna baru berhasil dibuat.');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat akun pengguna.');
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/api/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          role: editRole,
          units: editUnits,
          isUksOfficer: editUks,
          permissions: editPermissions,
          password: editPassword.trim() ? editPassword : undefined,
        }),
      });
      setNotice(`Akun ${editName} berhasil diperbarui.`);
      setEditingUser(null);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui pengguna.');
    }
  }

  async function toggleActive(target: UserAccount) {
    setErrorMsg('');
    try {
      await apiRequest(`/api/users/${target.id}/toggle`, { method: 'PATCH' });
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status akun.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Direktori Akun, Pengaturan Peran, Cakupan Unit & Hak Akses Per Menu</p>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Pengguna</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {showCreateForm ? 'Tutup Form' : 'Tambah Pengguna Baru'}
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{notice}</div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Pengguna</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{db.users.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Akun Aktif</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">
            {db.users.filter((u) => u.active).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Akun Nonaktif</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            {db.users.filter((u) => !u.active).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Petugas UKS</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {db.users.filter((u) => u.isUksOfficer).length}
          </p>
        </div>
      </div>

      {/* Create User Form */}
      {showCreateForm && (
        <form onSubmit={handleCreateUser} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Buat Akun Pengguna Baru</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Lengkap *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Email Login *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Peran</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {manageableRoles.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kata Sandi Awal</label>
              <input
                type="text"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <span className="block font-medium text-slate-700 mb-1">Unit Cakupan</span>
              <div className="flex items-center gap-3 pt-2">
                {allowedUnitsForActor.map((u) => (
                  <label key={u} className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedUnits.includes(u)}
                      onChange={() =>
                        setSelectedUnits((prev) =>
                          prev.includes(u) ? (prev.length > 1 ? prev.filter((x) => x !== u) : prev) : [...prev, u]
                        )
                      }
                    />
                    {u}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isUksOfficer}
                onChange={(e) => setIsUksOfficer(e.target.checked)}
              />
              Beri wewenang Petugas UKS (akses rekam kesehatan siswa)
            </label>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              Simpan Akun Baru
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari nama, email, atau peran pengguna..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter peran pengguna"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Peran</option>
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
            <select
              aria-label="Filter status akun"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="INACTIVE">Nonaktif</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">Nama & Email</th>
                <th className="px-4 py-3 text-left font-semibold">Peran</th>
                <th className="px-4 py-3 text-left font-semibold">Unit</th>
                <th className="px-4 py-3 text-left font-semibold">Hak Akses Menu</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-5 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((acc) => {
                const canModify =
                  user.role === 'YAYASAN' ||
                  (acc.role !== 'YAYASAN' && acc.units.every((u) => user.units.includes(u)));
                return (
                  <tr key={acc.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-900">{acc.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{acc.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-medium">
                        <Shield className="h-3 w-3 text-emerald-800" />
                        {ROLE_LABELS[acc.role]}
                      </span>
                      {acc.isUksOfficer && (
                        <span className="ml-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                          UKS
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-700">{acc.units.join(', ')}</td>
                    <td className="px-4 py-3.5 text-slate-600 font-mono">
                      {acc.role === 'YAYASAN' ? 'Semua Menu (Penuh)' : `${acc.permissions.length} menu`}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                          acc.active
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {acc.active ? <UserCheck className="h-3 w-3" /> : null}
                        {acc.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                      {canModify && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(acc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 font-medium cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            Ubah & Hak Menu
                          </button>
                          {acc.id !== user.id && (
                            <button
                              type="button"
                              onClick={() => toggleActive(acc)}
                              className="px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 font-medium cursor-pointer"
                            >
                              {acc.active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-xl p-6 space-y-4 text-xs my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Edit Pengguna & Matriks Hak Akses</h3>
                <p className="text-slate-500 font-mono">{editingUser.email}</p>
              </div>
              <button
                type="button"
                aria-label="Tutup editor pengguna"
                onClick={() => setEditingUser(null)}
                className="p-1.5 border border-slate-200 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Peran</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  disabled={editingUser.role === 'YAYASAN'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                >
                  {manageableRoles.map((r) => (
                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                  ))}
                </select>
              </div>
              <div>
                <span className="block font-medium text-slate-700 mb-1">Unit Akses</span>
                <div className="flex items-center gap-3 pt-1.5">
                  {allowedUnitsForActor.map((u) => (
                    <label key={u} className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editUnits.includes(u)}
                        onChange={() =>
                          setEditUnits((prev) =>
                            prev.includes(u) ? (prev.length > 1 ? prev.filter((x) => x !== u) : prev) : [...prev, u]
                          )
                        }
                      />
                      {u}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <KeyRound className="h-3 w-3" /> Reset Kata Sandi (Opsional)
                  </span>
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Kosongkan jika tidak diubah"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editUks}
                onChange={(e) => setEditUks(e.target.checked)}
              />
              Aktifkan sebagai Petugas UKS
            </label>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="block font-semibold text-slate-800">Hak Akses Menu ({editPermissions.length} dipilih)</span>
              <div className="flex flex-wrap gap-1.5">
                {ALL_MENU_PERMISSIONS.map((m) => {
                  const active = editPermissions.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() =>
                        setEditPermissions((prev) =>
                          prev.includes(m.key) ? prev.filter((x) => x !== m.key) : [...prev, m.key]
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-medium cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
