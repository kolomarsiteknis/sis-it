import { useEffect, useState, type FormEvent } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { MigrationValidationResult } from '../../shared/sisitLogic';
import type { SisitDatabase, UnitCode } from '../../shared/types';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';
import { UploadField, type UploadedFile } from '../UploadField';

interface MasterDataAndImportViewProps {
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
  navigationFocus?: { key: number; subTab?: string; query?: string } | null;
}

const SAMPLE_CSV = `NIS,NISN,Nama,Unit,Kelas,NamaOrtu,EmailOrtu
2602088,0159988771,Bilal Al-Ghifari,SD,5A - Abu Bakar,Bapak Hasanudin,hasanudin@contoh.id
2602089,0159988772,Khadijah Azzahra,SD,5A - Abu Bakar,Ibu Maryam,maryam@contoh.id`;

export function MasterDataAndImportView({ db, activeUnit, onRefresh, navigationFocus }: MasterDataAndImportViewProps) {
  const [tab, setTab] = useState<'siswa' | 'guru' | 'rombel' | 'mapel' | 'kalender' | 'migrasi'>('siswa');
  const [search, setSearch] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');

  useEffect(() => {
    if (!navigationFocus) return;
    if (navigationFocus.subTab === 'guru') {
      setTab('guru');
      if (navigationFocus.query !== undefined) setTeacherSearch(navigationFocus.query);
    } else if (navigationFocus.subTab === 'siswa') {
      setTab('siswa');
      if (navigationFocus.query !== undefined) setSearch(navigationFocus.query);
    }
  }, [navigationFocus]);

  // Add student state
  const [stUnit, setStUnit] = useState<UnitCode>(activeUnit === 'ALL' ? 'SD' : activeUnit);
  const [stNis, setStNis] = useState('');
  const [stNisn, setStNisn] = useState('');
  const [stName, setStName] = useState('');
  const [stClassId, setStClassId] = useState(db.classrooms[1]?.id || db.classrooms[0]?.id || '');
  const [stParentName, setStParentName] = useState('');
  const [stParentPhone, setStParentPhone] = useState('');
  const [stParentEmail, setStParentEmail] = useState('');
  const [stPhoto, setStPhoto] = useState<UploadedFile | null>(null);

  // Migration CSV state
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [validation, setValidation] = useState<MigrationValidationResult | null>(null);
  const [importMsg, setImportMsg] = useState('');

  // Add subject / calendar
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subUnit, setSubUnit] = useState<UnitCode>('SD');
  const [subCategory, setSubCategory] = useState<'Umum' | 'Keislaman' | 'Muatan Lokal'>('Keislaman');
  const [calTitle, setCalTitle] = useState('');
  const [calDate, setCalDate] = useState('2026-12-22');

  const unitMatch = (u: UnitCode | 'ALL') => activeUnit === 'ALL' || u === 'ALL' || u === activeUnit;

  const filteredStudents = db.students.filter(
    (s) =>
      unitMatch(s.unit) &&
      (s.name.toLowerCase().includes(search.toLowerCase()) || s.nis.includes(search) || s.nisn.includes(search))
  );
  const studentPg = usePagination(filteredStudents, `${search}|${activeUnit}`);
  const filteredTeachers = db.teachers.filter(
    (t) =>
      (activeUnit === 'ALL' || t.units.includes(activeUnit)) &&
      `${t.name} ${t.nip} ${t.email}`.toLowerCase().includes(teacherSearch.toLowerCase())
  );
  const teacherPg = usePagination(filteredTeachers, `${teacherSearch}|${activeUnit}`);

  async function handleAddStudent(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/master/students', {
      method: 'POST',
      body: JSON.stringify({
        unit: stUnit,
        nis: stNis,
        nisn: stNisn,
        name: stName,
        classId: stClassId,
        parentName: stParentName,
        parentPhone: stParentPhone,
        parentEmail: stParentEmail,
        photoUrl: stPhoto?.dataUrl || undefined,
      }),
    });
    setStNis('');
    setStNisn('');
    setStName('');
    setStParentName('');
    setStPhoto(null);
    onRefresh();
  }

  async function handleStatusChange(studentId: string, status: 'AKTIF' | 'LULUS' | 'PINDAH') {
    await apiRequest(`/api/master/students/${studentId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    onRefresh();
  }

  async function handleCheckImport(commit: boolean) {
    setImportMsg('');
    const res = await apiRequest<MigrationValidationResult>('/api/master/import', {
      method: 'POST',
      body: JSON.stringify({ csvText, commit }),
    });
    setValidation(res);
    if (commit && res.issues.length === 0) {
      setImportMsg(`Berhasil mengimpor ${res.validRows.length} siswa bersih tanpa data ganda.`);
      onRefresh();
    }
  }

  function downloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-migrasi-siswa-sisit.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleAddSubject(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/master/subjects', {
      method: 'POST',
      body: JSON.stringify({ unit: subUnit, code: subCode, name: subName, category: subCategory, weeklyHours: 3 }),
    });
    setSubName('');
    setSubCode('');
    onRefresh();
  }

  async function handleAddCalendar(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/master/calendar', {
      method: 'POST',
      body: JSON.stringify({ unit: activeUnit, title: calTitle, date: calDate, category: 'Kegiatan' }),
    });
    setCalTitle('');
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 2 · Data Inti Sekolah Terpadu</p>
          <h1 className="text-2xl font-bold text-slate-900">Data Master & Migrasi Excel/CSV</h1>
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            ['siswa', 'Siswa'],
            ['guru', 'Guru & PTK'],
            ['rombel', 'Tahun Ajaran & Rombel'],
            ['mapel', 'Mata Pelajaran'],
            ['kalender', 'Kalender Akademik'],
            ['migrasi', 'Migrasi Data Excel'],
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

      {tab === 'siswa' && (
        <div className="space-y-6">
          <form onSubmit={handleAddStudent} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Tambah Siswa Baru</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit</label>
                <select value={stUnit} onChange={(e) => setStUnit(e.target.value as UnitCode)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="TK">TK</option>
                  <option value="SD">SD</option>
                  <option value="SMP">SMP</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIS</label>
                <input required value={stNis} onChange={(e) => setStNis(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NISN</label>
                <input value={stNisn} onChange={(e) => setStNisn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Siswa</label>
                <input required value={stName} onChange={(e) => setStName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Rombel / Kelas</label>
                <select value={stClassId} onChange={(e) => setStClassId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.classrooms.filter((c) => c.unit === stUnit).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Orang Tua</label>
                <input value={stParentName} onChange={(e) => setStParentName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">No. HP Orang Tua</label>
                <input value={stParentPhone} onChange={(e) => setStParentPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Email Orang Tua</label>
                <input type="email" value={stParentEmail} onChange={(e) => setStParentEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <UploadField
              label="Foto Siswa (opsional)"
              accept="image/*"
              hint="JPG/PNG maks. 1,5 MB. Pada mode prototipe foto tersimpan di browser ini."
              previewUrl={stPhoto?.dataUrl}
              fileName={stPhoto?.name}
              onSelect={setStPhoto}
              onClear={() => setStPhoto(null)}
            />
            <button type="submit" className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Simpan Data Siswa
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">Daftar Siswa ({filteredStudents.length})</h2>
              <SearchInput value={search} onChange={setSearch} placeholder="Cari nama, NIS, atau NISN..." ariaLabel="Cari nama atau NIS siswa" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-5 py-3 text-left font-semibold">NIS / NISN</th>
                    <th className="px-4 py-3 text-left font-semibold">Nama Siswa</th>
                    <th className="px-4 py-3 text-left font-semibold">Unit & Kelas</th>
                    <th className="px-4 py-3 text-left font-semibold">Orang Tua & Darurat</th>
                    <th className="px-5 py-3 text-left font-semibold">Status (Lulus → Auto Alumni)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentPg.pageItems.map((st) => {
                    const cls = db.classrooms.find((c) => c.id === st.classId);
                    return (
                      <tr key={st.id}>
                        <td className="px-5 py-3 font-mono tabular-nums text-slate-600">{st.nis}<br />{st.nisn}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {st.photoUrl ? (
                              <img src={st.photoUrl} alt={`Foto ${st.name}`} className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0" />
                            ) : (
                              <span className="h-9 w-9 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0">
                                {st.name.charAt(0)}
                              </span>
                            )}
                            <div>
                              <p className="font-semibold text-slate-900">{st.name}</p>
                              <p className="text-[11px] text-slate-500">Gol. Darah: {st.bloodType}</p>
                              <label className="text-[11px] text-emerald-800 font-medium underline cursor-pointer">
                                {st.photoUrl ? 'Ganti foto' : 'Unggah foto'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  aria-label={`Unggah foto ${st.name}`}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!file) return;
                                    if (file.size > 1.5 * 1024 * 1024) {
                                      window.alert('Foto melebihi batas 1,5 MB. Perkecil foto lalu coba lagi.');
                                      return;
                                    }
                                    const reader = new FileReader();
                                    reader.onload = async () => {
                                      await apiRequest(`/api/master/students/${st.id}`, {
                                        method: 'PATCH',
                                        body: JSON.stringify({ photoUrl: String(reader.result || '') }),
                                      });
                                      onRefresh();
                                    };
                                    reader.readAsDataURL(file);
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{st.unit} · {cls?.name || '-'}</td>
                        <td className="px-4 py-3 text-slate-600">{st.parentName}<br />{st.emergencyContact}</td>
                        <td className="px-5 py-3">
                          <select
                            aria-label={`Ubah status ${st.name}`}
                            value={st.status}
                            onChange={(e) => handleStatusChange(st.id, e.target.value as 'AKTIF' | 'LULUS' | 'PINDAH')}
                            className="px-2.5 py-1 border border-slate-300 rounded bg-white font-mono text-[11px]"
                          >
                            <option value="AKTIF">AKTIF</option>
                            <option value="LULUS">LULUS (Auto Alumni)</option>
                            <option value="PINDAH">PINDAH</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar pg={studentPg} label="siswa" />
          </div>
        </div>
      )}

      {tab === 'guru' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">Data Guru & Tenaga Kependidikan</h2>
            <SearchInput value={teacherSearch} onChange={setTeacherSearch} placeholder="Cari nama, NIP, atau email..." ariaLabel="Cari nama atau NIP guru" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">NIP</th>
                  <th className="px-4 py-3 text-left font-semibold">Nama Pendidik</th>
                  <th className="px-4 py-3 text-left font-semibold">Unit Tugas</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-5 py-3 text-left font-semibold">Kontak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teacherPg.pageItems.map((t) => (
                    <tr key={t.id}>
                      <td className="px-5 py-3 font-mono text-slate-500">{t.nip}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{t.name}</td>
                      <td className="px-4 py-3">{t.units.join(', ')}</td>
                      <td className="px-4 py-3">{t.employmentStatus}</td>
                      <td className="px-5 py-3 font-mono text-slate-600">{t.phone} · {t.email}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <PaginationBar pg={teacherPg} label="guru & PTK" />
        </div>
      )}

      {tab === 'rombel' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Tahun Ajaran & Semester</h2>
            {db.academicYears.map((ay) => (
              <div key={ay.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900">{ay.name} — Semester {ay.semester}</p>
                  <p className="text-slate-500 font-mono">{ay.startDate} s.d. {ay.endDate}</p>
                </div>
                <span className={`font-semibold ${ay.active ? 'text-emerald-800' : 'text-slate-400'}`}>
                  {ay.active ? 'Aktif' : 'Arsip'}
                </span>
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Daftar Kelas / Rombel</h2>
            {db.classrooms.filter((c) => unitMatch(c.unit)).map((c) => {
              const wali = db.teachers.find((t) => t.id === c.homeroomTeacherId);
              const count = db.students.filter((s) => s.classId === c.id && s.status === 'AKTIF').length;
              return (
                <div key={c.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900">[{c.unit}] {c.name}</p>
                    <p className="text-slate-500">Wali Kelas: {wali?.name || '-'}</p>
                  </div>
                  <span className="font-mono tabular-nums text-slate-700">{count}/{c.capacity} siswa</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'mapel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleAddSubject} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs h-fit">
            <h2 className="text-sm font-bold text-slate-900">Tambah Mata Pelajaran</h2>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unit</label>
              <select value={subUnit} onChange={(e) => setSubUnit(e.target.value as UnitCode)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="TK">TK</option>
                <option value="SD">SD</option>
                <option value="SMP">SMP</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kode Mapel</label>
              <input required value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="SD-THS" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Mata Pelajaran</label>
              <input required value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Tahsin Metode Ummi" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kategori</label>
              <select value={subCategory} onChange={(e) => setSubCategory(e.target.value as typeof subCategory)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="Keislaman">Keislaman (Tahfidz/Tahsin/Arab)</option>
                <option value="Umum">Umum</option>
                <option value="Muatan Lokal">Muatan Lokal</option>
              </select>
            </div>
            <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Tambah Mapel
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Kode</th>
                  <th className="px-4 py-3 text-left font-semibold">Mata Pelajaran</th>
                  <th className="px-4 py-3 text-left font-semibold">Unit</th>
                  <th className="px-5 py-3 text-left font-semibold">Kelompok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.subjects.filter((s) => unitMatch(s.unit)).map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-3 font-mono text-slate-500">{s.code}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{s.name}</td>
                    <td className="px-4 py-3">{s.unit}</td>
                    <td className="px-5 py-3 text-slate-600">{s.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'kalender' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleAddCalendar} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs h-fit">
            <h2 className="text-sm font-bold text-slate-900">Tambah Agenda Kalender Akademik</h2>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Judul Agenda</label>
              <input required value={calTitle} onChange={(e) => setCalTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tanggal</label>
              <input type="date" required value={calDate} onChange={(e) => setCalDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Simpan Agenda
            </button>
          </form>
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            {db.calendarEvents.map((ev) => (
              <div key={ev.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900">{ev.title}</p>
                  <p className="text-slate-600">{ev.description}</p>
                </div>
                <span className="font-mono text-slate-500 shrink-0">{ev.date} · {ev.unit}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'migrasi' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-800" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Migrasi Data Manual (Template Excel/CSV)</h2>
                <p className="text-slate-500">Sistem memeriksa NIS/NISN ganda, nama ganda, siswa tanpa kelas, dan orang tua tanpa tautan sebelum diimpor.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Template CSV
            </button>
          </div>

          <textarea
            aria-label="Data CSV Migrasi Siswa"
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg bg-slate-50"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleCheckImport(false)}
              className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
            >
              Periksa Data Ganda
            </button>
            <button
              type="button"
              onClick={() => handleCheckImport(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Impor Data Bersih ke Database
            </button>
          </div>

          {importMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-medium">{importMsg}</div>
          )}

          {validation && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <p className="font-semibold text-slate-900">
                Hasil Pemeriksaan: {validation.validRows.length} baris valid · {validation.issues.length} temuan masalah
              </p>
              {validation.issues.length > 0 && (
                <ul className="space-y-1 text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg">
                  {validation.issues.map((iss, i) => (
                    <li key={i}>Baris {iss.rowNumber} ({iss.field}): {iss.message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
