import { useMemo, useState, type FormEvent } from 'react';
import { BookOpenCheck, MoonStar, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { computeMutabaahStats, mutabaahLast7Days, tahfidzProgressPct } from '../../shared/sisitLogic';
import type { SisitDatabase, Student, TahfidzFluency, UnitCode, UserAccount } from '../../shared/types';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';
import { MorphButton } from '../effects';

interface KeislamanViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

type TabKey = 'setoran' | 'target' | 'tahsin' | 'mutabaah';

const FLUENCIES: TahfidzFluency[] = ['Mumtaz', 'Jayyid Jiddan', 'Jayyid', 'Perlu Bimbingan'];
const TAHSIN_LEVELS = ['Jilid 1', 'Jilid 2', 'Jilid 3', 'Jilid 4', 'Jilid 5', 'Jilid 6', "Al-Qur'an", 'Tajwid Lanjutan'];
const PRAYERS = [
  ['subuh', 'Subuh'],
  ['dzuhur', 'Dzuhur'],
  ['ashar', 'Ashar'],
  ['maghrib', 'Maghrib'],
  ['isya', 'Isya'],
  ['dhuha', 'Dhuha'],
] as const;
type PrayerKey = (typeof PRAYERS)[number][0];

const inputCls = 'w-full px-3 py-2 border border-slate-300 rounded-lg bg-white';
const labelCls = 'block font-medium text-slate-700 mb-1';

function StudentPicker({
  students,
  classrooms,
  value,
  onChange,
  label = 'Siswa',
}: {
  students: Student[];
  classrooms: SisitDatabase['classrooms'];
  value: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const [query, setQuery] = useState('');
  const filtered = students
    .filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 100);
  return (
    <div className="space-y-2">
      <div>
        <label className={labelCls}>Cari {label.toLowerCase()}</label>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ketik nama siswa…"
          aria-label={`Cari ${label.toLowerCase()}`}
          className={inputCls}
        />
      </div>
      <div>
        <label className={labelCls}>{label}</label>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`Pilih ${label.toLowerCase()}`}
          className={`${inputCls} cursor-pointer`}
        >
          {filtered.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.unit}) · {classrooms.find((c) => c.id === s.classId)?.name || '-'}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function KeislamanView({ user, db, activeUnit, onRefresh }: KeislamanViewProps) {
  const [tab, setTab] = useState<TabKey>('setoran');
  const [setoranSaveState, setSetoranSaveState] = useState<'idle' | 'loading' | 'success'>('idle');
  const [msg, setMsg] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  const students = useMemo(
    () => db.students.filter((s) => activeUnit === 'ALL' || s.unit === activeUnit),
    [db.students, activeUnit]
  );
  const sdSmp = students.filter((s) => s.unit !== 'TK');
  const tkSd = students.filter((s) => s.unit !== 'SMP');
  const studentName = (id: string) => db.students.find((s) => s.id === id)?.name || id;
  const className = (id: string) => db.classrooms.find((c) => c.id === id)?.name || '-';
  const inUnit = (unit: UnitCode) => activeUnit === 'ALL' || unit === activeUnit;

  // --- Setoran ---
  const [setStudent, setSetStudent] = useState('');
  const [setType, setSetType] = useState<'ZIYADAH' | 'MURAJAAH'>('ZIYADAH');
  const [setDate, setSetDate] = useState(today);
  const [setSurah, setSetSurah] = useState('An-Naba');
  const [setAyatFrom, setSetAyatFrom] = useState(1);
  const [setAyatTo, setSetAyatTo] = useState(10);
  const [setJuz, setSetJuz] = useState(30);
  const [setFluency, setSetFluency] = useState<TahfidzFluency>('Jayyid Jiddan');
  const [setNotes, setSetNotes] = useState('');
  const [setSearch, setSetSearch] = useState('');
  const [setTypeFilter, setSetTypeFilter] = useState<'ALL' | 'ZIYADAH' | 'MURAJAAH'>('ALL');
  const setoranList = (db.tahfidzSetoran || [])
    .filter((s) => inUnit(s.unit))
    .filter((s) => setTypeFilter === 'ALL' || s.type === setTypeFilter)
    .filter(
      (s) =>
        !setSearch.trim() ||
        `${studentName(s.studentId)} ${s.surah} ${s.fluency}`.toLowerCase().includes(setSearch.trim().toLowerCase())
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const setPg = usePagination(setoranList, `${setSearch}|${setTypeFilter}|${activeUnit}`);

  // --- Target juz ---
  const [tgtStudent, setTgtStudent] = useState('');
  const [tgtJuz, setTgtJuz] = useState(2);
  const [tgtAchieved, setTgtAchieved] = useState(1);
  const [tgtSearch, setTgtSearch] = useState('');
  const targetList = (db.tahfidzTargets || [])
    .filter((t) => inUnit(t.unit))
    .filter((t) => !tgtSearch.trim() || studentName(t.studentId).toLowerCase().includes(tgtSearch.trim().toLowerCase()))
    .sort((a, b) => studentName(a.studentId).localeCompare(studentName(b.studentId)));
  const tgtPg = usePagination(targetList, `${tgtSearch}|${activeUnit}`);

  // --- Tahsin ---
  const [thsStudent, setThsStudent] = useState('');
  const [thsLevel, setThsLevel] = useState('Jilid 3');
  const [thsPage, setThsPage] = useState(1);
  const [thsStatus, setThsStatus] = useState<'BELAJAR' | 'LULUS'>('BELAJAR');
  const [thsNotes, setThsNotes] = useState('');
  const [thsSearch, setThsSearch] = useState('');
  const tahsinList = (db.tahsinRecords || [])
    .filter((t) => inUnit(t.unit))
    .filter(
      (t) =>
        !thsSearch.trim() ||
        `${studentName(t.studentId)} ${t.level} ${t.status}`.toLowerCase().includes(thsSearch.trim().toLowerCase())
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const thsPg = usePagination(tahsinList, `${thsSearch}|${activeUnit}`);

  // --- Mutaba'ah ---
  const [mtbStudent, setMtbStudent] = useState('');
  const [mtbDate, setMtbDate] = useState(today);
  const [mtbLocation, setMtbLocation] = useState<'SEKOLAH' | 'RUMAH'>('SEKOLAH');
  const [mtbPrayers, setMtbPrayers] = useState<Record<PrayerKey, boolean>>({
    subuh: false, dzuhur: false, ashar: false, maghrib: false, isya: false, dhuha: false,
  });
  const [mtbTilawah, setMtbTilawah] = useState(10);
  const [mtbAdab, setMtbAdab] = useState<'BAIK' | 'CUKUP' | 'PERLU_BIMBINGAN'>('BAIK');
  const [mtbNotes, setMtbNotes] = useState('');
  const [mtbSearch, setMtbSearch] = useState('');
  const [mtbLocFilter, setMtbLocFilter] = useState<'ALL' | 'SEKOLAH' | 'RUMAH'>('ALL');
  const mutabaahAll = (db.mutabaah || []).filter((m) => inUnit(m.unit));
  const mutabaahList = mutabaahAll
    .filter((m) => mtbLocFilter === 'ALL' || m.location === mtbLocFilter)
    .filter((m) => !mtbSearch.trim() || studentName(m.studentId).toLowerCase().includes(mtbSearch.trim().toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));
  const mtbPg = usePagination(mutabaahList, `${mtbSearch}|${mtbLocFilter}|${activeUnit}`);
  const weekStats = computeMutabaahStats(mutabaahLast7Days(mutabaahAll));
  const mtbStudentId = mtbStudent || students[0]?.id || '';
  const studentWeekStats = computeMutabaahStats(
    mutabaahLast7Days(mutabaahAll.filter((m) => m.studentId === mtbStudentId))
  );

  async function submitSetoran(e: FormEvent) {
    e.preventDefault();
    const student = db.students.find((s) => s.id === (setStudent || sdSmp[0]?.id));
    if (!student) return;
    setSetoranSaveState('loading');
    await apiRequest('/api/keislaman/setoran', {
      method: 'POST',
      body: JSON.stringify({
        studentId: student.id, unit: student.unit, classId: student.classId, date: setDate,
        type: setType, surah: setSurah, ayatFrom: Number(setAyatFrom), ayatTo: Number(setAyatTo),
        juz: Number(setJuz), fluency: setFluency, notes: setNotes, recordedBy: user.name,
      }),
    });
    setSetNotes('');
    setSetoranSaveState('success');
    window.setTimeout(() => setSetoranSaveState('idle'), 1400);
    setMsg(`Setoran ${setType === 'ZIYADAH' ? 'ziyadah' : 'murajaah'} ${student.name} tercatat.`);
    onRefresh();
  }

  async function submitTarget(e: FormEvent) {
    e.preventDefault();
    const student = db.students.find((s) => s.id === (tgtStudent || sdSmp[0]?.id));
    if (!student) return;
    const existing = (db.tahfidzTargets || []).find(
      (t) => t.studentId === student.id && t.semester === 'Ganjil 2026/2027'
    );
    const body = {
      studentId: student.id, unit: student.unit, classId: student.classId,
      semester: 'Ganjil 2026/2027', targetJuz: Number(tgtJuz), achievedJuz: Number(tgtAchieved),
      updatedAt: today,
    };
    if (existing) {
      await apiRequest(`/api/keislaman/targets/${existing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    } else {
      await apiRequest('/api/keislaman/targets', { method: 'POST', body: JSON.stringify(body) });
    }
    setMsg(`Target juz ${student.name} tersimpan: ${tgtAchieved} dari ${tgtJuz} juz.`);
    onRefresh();
  }

  async function submitTahsin(e: FormEvent) {
    e.preventDefault();
    const student = db.students.find((s) => s.id === (thsStudent || tkSd[0]?.id));
    if (!student) return;
    await apiRequest('/api/keislaman/tahsin', {
      method: 'POST',
      body: JSON.stringify({
        studentId: student.id, unit: student.unit, classId: student.classId, level: thsLevel,
        page: Number(thsPage), status: thsStatus, notes: thsNotes, updatedAt: today,
      }),
    });
    setThsNotes('');
    setMsg(`Catatan tahsin ${student.name} (${thsLevel}) tersimpan.`);
    onRefresh();
  }

  async function submitMutabaah(e: FormEvent) {
    e.preventDefault();
    const student = db.students.find((s) => s.id === mtbStudentId);
    if (!student) return;
    await apiRequest('/api/keislaman/mutabaah', {
      method: 'POST',
      body: JSON.stringify({
        studentId: student.id, unit: student.unit, classId: student.classId, date: mtbDate,
        location: mtbLocation, ...mtbPrayers, tilawahMenit: Number(mtbTilawah), adab: mtbAdab,
        notes: mtbNotes, recordedBy: user.name, recordedByRole: user.role,
      }),
    });
    setMtbNotes('');
    setMsg(`Mutaba'ah ${student.name} (${mtbLocation === 'SEKOLAH' ? 'di sekolah' : 'di rumah'}) tercatat.`);
    onRefresh();
  }

  async function remove(path: string, label: string) {
    if (!window.confirm(`Hapus ${label}?`)) return;
    await apiRequest(path, { method: 'DELETE' });
    setMsg(`${label} dihapus.`);
    onRefresh();
  }

  const tabs: Array<[TabKey, string]> = [
    ['setoran', 'Setoran Hafalan'],
    ['target', 'Target Juz'],
    ['tahsin', 'Tahsin'],
    ['mutabaah', "Mutaba'ah Yaumiyah"],
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Modul Keislaman · Tahfidz, Tahsin & Pembiasaan Ibadah Harian</p>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <MoonStar className="h-6 w-6 text-emerald-800" /> Keislaman: Tahfidz &amp; Mutaba&apos;ah
        </h1>
      </div>

      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium">
          {msg}
        </div>
      )}

      {tab === 'setoran' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={submitSetoran} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-emerald-800" /> Catat Setoran Hafalan
            </h2>
            <StudentPicker students={sdSmp} classrooms={db.classrooms} value={setStudent || sdSmp[0]?.id || ''} onChange={setSetStudent} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Jenis setoran</label>
                <select value={setType} onChange={(e) => setSetType(e.target.value as 'ZIYADAH' | 'MURAJAAH')} className={`${inputCls} cursor-pointer`} aria-label="Jenis setoran">
                  <option value="ZIYADAH">Ziyadah (hafalan baru)</option>
                  <option value="MURAJAAH">Murajaah (mengulang)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Tanggal</label>
                <input type="date" value={setDate} onChange={(e) => setSetDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Surah</label>
                <input required value={setSurah} onChange={(e) => setSetSurah(e.target.value)} placeholder="Contoh: An-Naba" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Juz</label>
                <input type="number" min={1} max={30} value={setJuz} onChange={(e) => setSetJuz(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Ayat dari</label>
                <input type="number" min={1} value={setAyatFrom} onChange={(e) => setSetAyatFrom(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Ayat sampai</label>
                <input type="number" min={1} value={setAyatTo} onChange={(e) => setSetAyatTo(Number(e.target.value))} className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Kelancaran</label>
              <select value={setFluency} onChange={(e) => setSetFluency(e.target.value as TahfidzFluency)} className={`${inputCls} cursor-pointer`} aria-label="Kelancaran">
                {FLUENCIES.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Catatan guru</label>
              <input value={setNotes} onChange={(e) => setSetNotes(e.target.value)} placeholder="Contoh: tajwid konsisten" className={inputCls} />
            </div>
            <MorphButton
              state={setoranSaveState}
              idleLabel="Simpan Setoran"
              loadingLabel="Menyimpan…"
              successLabel="Tersimpan"
              className="w-full px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-semibold rounded-lg cursor-pointer"
            />
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden h-fit">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">Riwayat Setoran ({setoranList.length})</h2>
              <div className="flex flex-wrap items-center gap-2">
                <select value={setTypeFilter} onChange={(e) => setSetTypeFilter(e.target.value as typeof setTypeFilter)} aria-label="Filter jenis setoran" className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white cursor-pointer">
                  <option value="ALL">Semua jenis</option>
                  <option value="ZIYADAH">Ziyadah</option>
                  <option value="MURAJAAH">Murajaah</option>
                </select>
                <SearchInput value={setSearch} onChange={setSetSearch} placeholder="Cari siswa, surah, kelancaran..." ariaLabel="Cari setoran" />
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {setPg.pageItems.map((s) => (
                <div key={s.id} className="px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {studentName(s.studentId)}{' '}
                      <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${s.type === 'ZIYADAH' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                        {s.type === 'ZIYADAH' ? 'ZIYADAH' : 'MURAJAAH'}
                      </span>
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      {s.date} · {className(s.classId)} · {s.surah} ayat {s.ayatFrom}–{s.ayatTo} · Juz {s.juz} · {s.fluency}
                      {s.notes ? ` · ${s.notes}` : ''}
                    </p>
                  </div>
                  <button type="button" aria-label={`Hapus setoran ${studentName(s.studentId)}`} onClick={() => remove(`/api/keislaman/setoran/${s.id}`, 'setoran ini')} className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {setoranList.length === 0 && <p className="px-6 py-8 text-center text-slate-500">Belum ada setoran yang cocok.</p>}
            </div>
            <PaginationBar pg={setPg} label="setoran" />
          </div>
        </div>
      )}

      {tab === 'target' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={submitTarget} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Atur Target Juz Semester Ini</h2>
            <StudentPicker students={sdSmp} classrooms={db.classrooms} value={tgtStudent || sdSmp[0]?.id || ''} onChange={setTgtStudent} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Target (juz)</label>
                <input type="number" min={0.5} max={30} step={0.5} value={tgtJuz} onChange={(e) => setTgtJuz(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Tercapai (juz)</label>
                <input type="number" min={0} max={30} step={0.1} value={tgtAchieved} onChange={(e) => setTgtAchieved(Number(e.target.value))} className={inputCls} />
              </div>
            </div>
            <p className="text-slate-500">Semester Ganjil 2026/2027. Jika siswa sudah punya target, data lama diperbarui.</p>
            <button type="submit" className="w-full px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">Simpan Target Juz</button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden h-fit">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">Progres Target Juz ({targetList.length} siswa)</h2>
              <SearchInput value={tgtSearch} onChange={setTgtSearch} placeholder="Cari siswa..." ariaLabel="Cari target juz" />
            </div>
            <div className="divide-y divide-slate-100">
              {tgtPg.pageItems.map((t) => {
                const pct = tahfidzProgressPct(t.targetJuz, t.achievedJuz);
                return (
                  <div key={t.id} className="px-6 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900">
                        {studentName(t.studentId)} <span className="font-normal text-slate-500">· {className(t.classId)}</span>
                      </p>
                      <p className="font-mono tabular-nums text-slate-700">
                        {t.achievedJuz} / {t.targetJuz} juz · <strong>{pct}%</strong>
                      </p>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-emerald-700 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
              {targetList.length === 0 && <p className="px-6 py-8 text-center text-slate-500">Belum ada target juz yang cocok.</p>}
            </div>
            <PaginationBar pg={tgtPg} label="siswa" />
          </div>
        </div>
      )}

      {tab === 'tahsin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={submitTahsin} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Catat Perkembangan Tahsin</h2>
            <StudentPicker students={tkSd} classrooms={db.classrooms} value={thsStudent || tkSd[0]?.id || ''} onChange={setThsStudent} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Level / jilid</label>
                <select value={thsLevel} onChange={(e) => setThsLevel(e.target.value)} className={`${inputCls} cursor-pointer`} aria-label="Level tahsin">
                  {TAHSIN_LEVELS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Halaman</label>
                <input type="number" min={1} value={thsPage} onChange={(e) => setThsPage(Number(e.target.value))} className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select value={thsStatus} onChange={(e) => setThsStatus(e.target.value as 'BELAJAR' | 'LULUS')} className={`${inputCls} cursor-pointer`} aria-label="Status tahsin">
                <option value="BELAJAR">Sedang belajar</option>
                <option value="LULUS">Lulus level ini</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Catatan</label>
              <input value={thsNotes} onChange={(e) => setThsNotes(e.target.value)} placeholder="Contoh: makhraj semakin tepat" className={inputCls} />
            </div>
            <button type="submit" className="w-full px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">Simpan Catatan Tahsin</button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden h-fit">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">Catatan Tahsin ({tahsinList.length})</h2>
              <SearchInput value={thsSearch} onChange={setThsSearch} placeholder="Cari siswa, level, status..." ariaLabel="Cari tahsin" />
            </div>
            <div className="divide-y divide-slate-100">
              {thsPg.pageItems.map((t) => (
                <div key={t.id} className="px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {studentName(t.studentId)}{' '}
                      <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${t.status === 'LULUS' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'}`}>
                        {t.status === 'LULUS' ? 'LULUS' : 'BELAJAR'}
                      </span>
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      {t.level} · halaman {t.page} · {className(t.classId)} · diperbarui {t.updatedAt}
                      {t.notes ? ` · ${t.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {t.status === 'BELAJAR' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/keislaman/tahsin/${t.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: 'LULUS', updatedAt: today }),
                          });
                          setMsg(`${studentName(t.studentId)} lulus ${t.level}.`);
                          onRefresh();
                        }}
                        className="px-2.5 py-1.5 border border-emerald-700 text-emerald-800 font-semibold rounded-lg cursor-pointer"
                      >
                        Tandai Lulus
                      </button>
                    )}
                    <button type="button" aria-label={`Hapus catatan tahsin ${studentName(t.studentId)}`} onClick={() => remove(`/api/keislaman/tahsin/${t.id}`, 'catatan tahsin ini')} className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {tahsinList.length === 0 && <p className="px-6 py-8 text-center text-slate-500">Belum ada catatan tahsin yang cocok.</p>}
            </div>
            <PaginationBar pg={thsPg} label="catatan" />
          </div>
        </div>
      )}

      {tab === 'mutabaah' && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Catatan 7 hari terakhir', `${weekStats.records}`],
              ['Sholat wajib terlaksana', `${weekStats.sholatPct}%`],
              ['Sholat dhuha', `${weekStats.dhuhaPct}%`],
              ['Total tilawah', `${weekStats.tilawahMenit} menit`],
            ].map(([label, value]) => (
              <div key={label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-slate-500">{label}</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={submitMutabaah} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-slate-900">Isi Mutaba&apos;ah Harian</h2>
              <StudentPicker students={students} classrooms={db.classrooms} value={mtbStudentId} onChange={setMtbStudent} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Tanggal</label>
                  <input type="date" value={mtbDate} onChange={(e) => setMtbDate(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Lokasi</label>
                  <select value={mtbLocation} onChange={(e) => setMtbLocation(e.target.value as 'SEKOLAH' | 'RUMAH')} className={`${inputCls} cursor-pointer`} aria-label="Lokasi mutabaah">
                    <option value="SEKOLAH">Di sekolah</option>
                    <option value="RUMAH">Di rumah</option>
                  </select>
                </div>
              </div>
              <div>
                <p className={labelCls}>Sholat yang terlaksana</p>
                <div className="grid grid-cols-3 gap-2">
                  {PRAYERS.map(([key, label]) => (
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Tilawah (menit)</label>
                  <input type="number" min={0} value={mtbTilawah} onChange={(e) => setMtbTilawah(Number(e.target.value))} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Adab</label>
                  <select value={mtbAdab} onChange={(e) => setMtbAdab(e.target.value as typeof mtbAdab)} className={`${inputCls} cursor-pointer`} aria-label="Penilaian adab">
                    <option value="BAIK">Baik</option>
                    <option value="CUKUP">Cukup</option>
                    <option value="PERLU_BIMBINGAN">Perlu bimbingan</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Catatan</label>
                <input value={mtbNotes} onChange={(e) => setMtbNotes(e.target.value)} placeholder="Contoh: berjamaah di masjid" className={inputCls} />
              </div>
              <button type="submit" className="w-full px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">Simpan Mutaba&apos;ah</button>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-600">
                <p className="font-semibold text-slate-900">Rekap 7 hari — {studentName(mtbStudentId)}</p>
                <p className="mt-1">
                  {studentWeekStats.records} catatan · sholat wajib {studentWeekStats.sholatPct}% · dhuha{' '}
                  {studentWeekStats.dhuhaPct}% · tilawah {studentWeekStats.tilawahMenit} menit
                </p>
              </div>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden h-fit">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-900">Catatan Mutaba&apos;ah ({mutabaahList.length})</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={mtbLocFilter} onChange={(e) => setMtbLocFilter(e.target.value as typeof mtbLocFilter)} aria-label="Filter lokasi mutabaah" className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white cursor-pointer">
                    <option value="ALL">Sekolah & rumah</option>
                    <option value="SEKOLAH">Di sekolah</option>
                    <option value="RUMAH">Di rumah</option>
                  </select>
                  <SearchInput value={mtbSearch} onChange={setMtbSearch} placeholder="Cari siswa..." ariaLabel="Cari mutabaah" />
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {mtbPg.pageItems.map((m) => {
                  const done = PRAYERS.filter(([k]) => m[k]).map(([, l]) => l);
                  return (
                    <div key={m.id} className="px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {studentName(m.studentId)}{' '}
                          <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${m.location === 'SEKOLAH' ? 'bg-emerald-100 text-emerald-900' : 'bg-sky-100 text-sky-900'}`}>
                            {m.location === 'SEKOLAH' ? 'SEKOLAH' : 'RUMAH'}
                          </span>
                        </p>
                        <p className="text-slate-500 mt-0.5">
                          {m.date} · {className(m.classId)} · {done.length ? done.join(', ') : 'belum ada sholat tercatat'} ·
                          tilawah {m.tilawahMenit} menit · adab {m.adab === 'PERLU_BIMBINGAN' ? 'perlu bimbingan' : m.adab.toLowerCase()}
                          {m.notes ? ` · ${m.notes}` : ''}
                        </p>
                      </div>
                      <button type="button" aria-label={`Hapus mutabaah ${studentName(m.studentId)}`} onClick={() => remove(`/api/keislaman/mutabaah/${m.id}`, "catatan mutaba'ah ini")} className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
                {mutabaahList.length === 0 && <p className="px-6 py-8 text-center text-slate-500">Belum ada catatan mutaba&apos;ah yang cocok.</p>}
              </div>
              <PaginationBar pg={mtbPg} label="catatan" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
