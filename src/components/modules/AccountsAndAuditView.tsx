import { useState, type FormEvent } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { apiRequest, ROLE_LABELS } from '../../lib/api';
import type { ModuleKey, SisitDatabase, UnitCode, UserAccount, UserRole } from '../../shared/types';
import { ALL_MENU_PERMISSIONS } from './UserManagementView';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';

interface AccountsAndAuditViewProps {
  user: UserAccount;
  db: SisitDatabase;
  onRefresh: () => void;
}

const ALL_MODULES = ALL_MENU_PERMISSIONS;

export function AccountsAndAuditView({ user, db, onRefresh }: AccountsAndAuditViewProps) {
  const [tab, setTab] = useState<'akun' | 'audit' | 'sandi'>('akun');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('GURU');
  const [selectedUnits, setSelectedUnits] = useState<UnitCode[]>(['SD']);
  const [isUksOfficer, setIsUksOfficer] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const visibleAuditLogs = db.auditLogs.filter(
    (l) => !auditSearch.trim() || `${l.actorName} ${l.action} ${l.entity} ${l.detail}`.toLowerCase().includes(auditSearch.trim().toLowerCase())
  );
  const auditPg = usePagination(visibleAuditLogs, auditSearch);

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setStatusMsg('');
    await apiRequest('/api/users', {
      method: 'POST',
      body: JSON.stringify({
        name,
        email,
        role,
        units: selectedUnits,
        isUksOfficer,
        permissions: ['dashboard', 'jadwal_absensi', 'nilai_tahfidz', 'silabus_lms'],
      }),
    });
    setName('');
    setEmail('');
    setStatusMsg('Akun baru berhasil dibuat dengan kata sandi amanah123.');
    onRefresh();
  }

  async function toggleUserActive(id: string) {
    await apiRequest(`/api/users/${id}/toggle`, { method: 'PATCH' });
    onRefresh();
  }

  async function togglePermission(target: UserAccount, modKey: ModuleKey) {
    const next = target.permissions.includes(modKey)
      ? target.permissions.filter((k) => k !== modKey)
      : [...target.permissions, modKey];
    await apiRequest(`/api/users/${target.id}/permissions`, {
      method: 'PATCH',
      body: JSON.stringify({ permissions: next }),
    });
    onRefresh();
  }

  async function handleChangeMyPassword(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
    setNewPassword('');
    setStatusMsg('Kata sandi Anda berhasil diperbarui.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 1 · Fondasi Keamanan & Hak Akses</p>
          <h1 className="text-2xl font-bold text-slate-900">Akun, Peran, Hak Akses Menu & Audit Log</h1>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {([
            ['akun', 'Daftar Akun & Hak Menu'],
            ['audit', 'Catatan Aktivitas'],
            ['sandi', 'Ganti Kata Sandi'],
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

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{statusMsg}</div>
      )}

      {tab === 'akun' && (
        <div className="space-y-6">
          {user.role === 'YAYASAN' && (
            <form onSubmit={handleCreateUser} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-emerald-800" />
                <h2 className="text-sm font-bold text-slate-900">Tambah Akun Pengguna Baru</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nama Lengkap</label>
                  <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email Login</label>
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Peran</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="block font-medium text-slate-700 mb-1">Cakupan Unit</span>
                  <div className="flex items-center gap-3 pt-1.5">
                    {(['TK', 'SD', 'SMP'] as UnitCode[]).map((u) => (
                      <label key={u} className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedUnits.includes(u)}
                          onChange={() =>
                            setSelectedUnits((prev) =>
                              prev.includes(u) ? prev.filter((x) => x !== u) : [...prev, u]
                            )
                          }
                        />
                        {u}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={isUksOfficer} onChange={(e) => setIsUksOfficer(e.target.checked)} />
                  Tugaskan juga sebagai Petugas UKS (akses data kesehatan siswa)
                </label>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg cursor-pointer">
                  Simpan Akun Baru
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Matriks Akun & Hak Akses Per Menu</h2>
              <p className="text-xs text-slate-500">Kata sandi disimpan terenkripsi di server autentikasi dan tidak pernah dikirim melalui API profil.</p>
            </div>
            <div className="divide-y divide-slate-200">
              {db.users.map((acc) => (
                <div key={acc.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{acc.name}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {acc.email} · {ROLE_LABELS[acc.role]} · Unit: {acc.units.join(', ')}
                        {acc.isUksOfficer ? ' · Petugas UKS' : ''}
                      </p>
                    </div>
                    {user.role === 'YAYASAN' && acc.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => toggleUserActive(acc.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
                          acc.active
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-red-300 bg-red-50 text-red-700'
                        }`}
                      >
                        {acc.active ? 'Aktif (Klik Nonaktifkan)' : 'Nonaktif (Riwayat Tersimpan)'}
                      </button>
                    )}
                  </div>
                  {user.role === 'YAYASAN' && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {ALL_MODULES.map((m) => {
                        const allowed = acc.permissions.includes(m.key);
                        return (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() => togglePermission(acc, m.key)}
                            className={`px-2.5 py-1 text-[11px] rounded border cursor-pointer ${
                              allowed
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">Catatan Aktivitas Perubahan Data Penting ({visibleAuditLogs.length})</h2>
            </div>
            <SearchInput value={auditSearch} onChange={setAuditSearch} placeholder="Cari pengguna, aksi, rincian..." ariaLabel="Cari catatan aktivitas" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Waktu</th>
                  <th className="px-4 py-3 text-left font-semibold">Pengguna</th>
                  <th className="px-4 py-3 text-left font-semibold">Aksi</th>
                  <th className="px-4 py-3 text-left font-semibold">Entitas</th>
                  <th className="px-5 py-3 text-left font-semibold">Rincian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditPg.pageItems.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-3 font-mono tabular-nums text-slate-500">{log.timestamp.replace('T', ' ').slice(0, 19)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{log.actorName} ({ROLE_LABELS[log.actorRole]})</td>
                    <td className="px-4 py-3 font-mono text-emerald-800">{log.action}</td>
                    <td className="px-4 py-3 text-slate-700">{log.entity}</td>
                    <td className="px-5 py-3 text-slate-600">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar pg={auditPg} label="catatan aktivitas" />
        </div>
      )}

      {tab === 'sandi' && (
        <form onSubmit={handleChangeMyPassword} className="bg-white border border-slate-200 rounded-xl p-6 max-w-md space-y-4 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Perbarui Kata Sandi Akun Saya</h2>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Kata Sandi Baru (min. 6 karakter)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <button type="submit" className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
            Simpan Kata Sandi Baru
          </button>
        </form>
      )}
    </div>
  );
}
