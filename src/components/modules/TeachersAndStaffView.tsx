import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Briefcase, Edit3, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { calculateTeacherWeeklyLoad } from '../../shared/sisitLogic';
import type { SisitDatabase, Teacher, UnitCode, UserAccount } from '../../shared/types';

interface TeachersAndStaffViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
  navigationFocus?: { key: number; subTab?: string; query?: string; studentId?: string } | null;
}

export function TeachersAndStaffView({
  user,
  db,
  activeUnit,
  onRefresh,
  navigationFocus,
}: TeachersAndStaffViewProps) {
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'GURU' | 'PEGAWAI'>('ALL');
  const [searchText, setSearchText] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [nip, setNip] = useState('');
  const [staffType, setStaffType] = useState<'GURU' | 'PEGAWAI'>('GURU');
  const [position, setPosition] = useState('');
  const [joinYear, setJoinYear] = useState('2026');
  const [employmentStatus, setEmploymentStatus] = useState<Teacher['employmentStatus']>('Tetap Yayasan');
  const [selectedUnits, setSelectedUnits] = useState<UnitCode[]>(
    activeUnit === 'ALL' ? (user.units[0] ? [user.units[0]] : ['SD']) : [activeUnit]
  );
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (navigationFocus?.query) {
      setSearchText(navigationFocus.query);
    }
  }, [navigationFocus]);

  const canEdit =
    user.role === 'YAYASAN' ||
    user.role === 'KEPALA_UNIT' ||
    user.role === 'TU' ||
    user.permissions.includes('guru_pegawai');

  const unitStaff = useMemo(() => {
    return db.teachers.filter((t) => activeUnit === 'ALL' || t.units.includes(activeUnit));
  }, [db.teachers, activeUnit]);

  const filteredStaff = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return unitStaff.filter((t) => {
      const kind = t.staffType || 'GURU';
      if (typeFilter !== 'ALL' && kind !== typeFilter) return false;
      if (q) {
        const subNames = t.subjectIds
          .map((id) => db.subjects.find((s) => s.id === id)?.name || '')
          .join(' ');
        const hay = `${t.name} ${t.nip} ${t.position || ''} ${t.email} ${subNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unitStaff, typeFilter, searchText, db.subjects]);

  const guruCount = unitStaff.filter((t) => (t.staffType || 'GURU') === 'GURU').length;
  const pegawaiCount = unitStaff.filter((t) => t.staffType === 'PEGAWAI').length;
  const crossUnitCount = unitStaff.filter((t) => t.units.length > 1).length;

  function startCreate() {
    setEditingId(null);
    setName('');
    setNip('');
    setStaffType('GURU');
    setPosition('');
    setJoinYear('2026');
    setEmploymentStatus('Tetap Yayasan');
    setSelectedUnits(activeUnit === 'ALL' ? (user.units[0] ? [user.units[0]] : ['SD']) : [activeUnit]);
    setSelectedSubjectIds([]);
    setPhone('');
    setEmail('');
    setShowForm(true);
  }

  function startEdit(t: Teacher) {
    setEditingId(t.id);
    setName(t.name);
    setNip(t.nip);
    setStaffType(t.staffType || 'GURU');
    setPosition(t.position || '');
    setJoinYear(t.joinYear || '2026');
    setEmploymentStatus(t.employmentStatus);
    setSelectedUnits([...t.units]);
    setSelectedSubjectIds([...t.subjectIds]);
    setPhone(t.phone);
    setEmail(t.email);
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setNotice('');
    setErrorMsg('');
    try {
      const payload = {
        name,
        nip,
        staffType,
        position,
        joinYear,
        employmentStatus,
        units: selectedUnits,
        subjectIds: staffType === 'GURU' ? selectedSubjectIds : [],
        phone,
        email,
      };
      if (editingId) {
        await apiRequest(`/api/staff/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        setNotice(`Data ${name} berhasil diperbarui.`);
      } else {
        await apiRequest('/api/staff', { method: 'POST', body: JSON.stringify(payload) });
        setNotice(`${staffType === 'PEGAWAI' ? 'Pegawai' : 'Guru'} baru (${name}) berhasil ditambahkan.`);
      }
      setShowForm(false);
      setEditingId(null);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data guru/pegawai.');
    }
  }

  async function handleDelete(t: Teacher) {
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/api/staff/${t.id}`, { method: 'DELETE' });
      setNotice(`Data ${t.name} dihapus.`);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data.');
    }
  }

  const allowedUnits: UnitCode[] = user.role === 'YAYASAN' ? ['TK', 'SD', 'SMP'] : user.units;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Direktori Pendidik, Tenaga Kependidikan (TU/UKS/Pustakawan) & Beban Mengajar</p>
          <h1 className="text-2xl font-bold text-slate-900">Guru & Pegawai</h1>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : startCreate())}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {showForm ? 'Tutup Form' : 'Tambah Guru / Pegawai'}
          </button>
        )}
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{notice}</div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total SDM Unit</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{unitStaff.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Guru / Pendidik</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">{guruCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Pegawai / Tendik</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-800 mt-1">{pegawaiCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Bertugas Lintas Unit</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{crossUnitCount}</p>
        </div>
      </div>

      {/* Create / Edit Form */}
      {showForm && canEdit && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {editingId ? 'Ubah Data Guru / Pegawai' : 'Tambah Data Guru / Pegawai Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kategori</label>
              <select
                value={staffType}
                onChange={(e) => setStaffType(e.target.value as 'GURU' | 'PEGAWAI')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="GURU">Guru / Pendidik</option>
                <option value="PEGAWAI">Pegawai / Tendik (Non-Mengajar)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Lengkap & Gelar *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NIP / NIY *</label>
              <input
                required
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                placeholder="cth. YYS-2026-030"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jabatan / Tugas Utama</label>
              <input
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="cth. Guru Tahfidz / Staf Keuangan"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status Kepegawaian</label>
              <select
                value={employmentStatus}
                onChange={(e) => setEmploymentStatus(e.target.value as Teacher['employmentStatus'])}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Tetap Yayasan">Tetap Yayasan</option>
                <option value="Kontrak">Kontrak</option>
                <option value="Honorer">Honorer</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tahun Masuk</label>
              <input
                value={joinYear}
                onChange={(e) => setJoinYear(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">No. HP / WhatsApp</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Email Dinas</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block font-medium text-slate-700">Unit Penugasan</span>
            <div className="flex flex-wrap gap-4">
              {allowedUnits.map((u) => (
                <label key={u} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedUnits.includes(u)}
                    onChange={() =>
                      setSelectedUnits((prev) =>
                        prev.includes(u) ? (prev.length > 1 ? prev.filter((x) => x !== u) : prev) : [...prev, u]
                      )
                    }
                  />
                  Unit {u}
                </label>
              ))}
            </div>
          </div>

          {staffType === 'GURU' && (
            <div className="space-y-2">
              <span className="block font-medium text-slate-700">Mata Pelajaran Diampu</span>
              <div className="flex flex-wrap gap-2">
                {db.subjects
                  .filter((s) => selectedUnits.includes(s.unit))
                  .map((sub) => {
                    const checked = selectedSubjectIds.includes(sub.id);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() =>
                          setSelectedSubjectIds((prev) =>
                            prev.includes(sub.id) ? prev.filter((id) => id !== sub.id) : [...prev, sub.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                          checked ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-white text-slate-600 border-slate-300'
                        }`}
                      >
                        [{sub.unit}] {sub.name}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              {editingId ? 'Simpan Perubahan' : 'Simpan Guru / Pegawai'}
            </button>
          </div>
        </form>
      )}

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {([
              ['ALL', `Semua (${unitStaff.length})`],
              ['GURU', `Guru (${guruCount})`],
              ['PEGAWAI', `Pegawai (${pegawaiCount})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                  typeFilter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 max-w-sm">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari nama, NIP, jabatan, atau mapel..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">Nama & NIP</th>
                <th className="px-4 py-3 text-left font-semibold">Kategori & Jabatan</th>
                <th className="px-4 py-3 text-left font-semibold">Unit & Status</th>
                <th className="px-4 py-3 text-left font-semibold">Mapel / Beban Jadwal</th>
                <th className="px-4 py-3 text-left font-semibold">Kontak</th>
                {canEdit && <th className="px-5 py-3 text-right font-semibold">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStaff.map((t) => {
                const isPegawai = t.staffType === 'PEGAWAI';
                const subjectNames = t.subjectIds
                  .map((id) => db.subjects.find((s) => s.id === id)?.name)
                  .filter(Boolean)
                  .join(', ');
                const load = calculateTeacherWeeklyLoad(t.id, db.schedules);
                return (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-900">{t.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {t.nip} · Masuk {t.joinYear || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                          isPegawai ? 'bg-sky-50 text-sky-800' : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {isPegawai ? <Briefcase className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                        {isPegawai ? 'Pegawai' : 'Guru'}
                      </span>
                      <p className="text-slate-700 mt-1">{t.position || '-'}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono font-semibold text-slate-800">{t.units.join(', ')}</p>
                      <p className="text-slate-500">{t.employmentStatus}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      {isPegawai ? (
                        <span className="text-slate-400">Tenaga Kependidikan</span>
                      ) : (
                        <div>
                          <p className="text-slate-800">{subjectNames || '-'}</p>
                          <p className="text-[11px] font-mono text-emerald-800">
                            {load.sessions} sesi · {load.totalJp} JP/minggu
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <p className="font-mono">{t.phone}</p>
                      <p className="text-[11px] text-slate-500">{t.email}</p>
                    </td>
                    {canEdit && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => startEdit(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(t)}
                          aria-label={`Hapus ${t.name}`}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
