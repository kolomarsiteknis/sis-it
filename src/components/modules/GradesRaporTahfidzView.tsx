import { useState, type FormEvent } from 'react';
import { CheckCircle2, Printer } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';
import { keislamanSummaryText } from '../../shared/sisitLogic';

interface GradesRaporTahfidzViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
  onPrint: (doc: PrintableDoc) => void;
}

export function GradesRaporTahfidzView({
  user,
  db,
  activeUnit,
  onRefresh,
  onPrint,
}: GradesRaporTahfidzViewProps) {
  const [tab, setTab] = useState<'sd_smp' | 'tk' | 'tahfidz' | 'bobot'>('sd_smp');

  // Input grade state
  const sdSmpStudents = db.students.filter(
    (s) => s.status === 'AKTIF' && (s.unit === 'SD' || s.unit === 'SMP') && (activeUnit === 'ALL' || s.unit === activeUnit)
  );
  const [gStudentId, setGStudentId] = useState(sdSmpStudents[0]?.id || '');
  const [gSubjectId, setGSubjectId] = useState(db.subjects.find((s) => s.unit !== 'TK')?.id || '');
  const [tugas, setTugas] = useState('88');
  const [ulangan, setUlangan] = useState('85');
  const [uts, setUts] = useState('86');
  const [uas, setUas] = useState('90');
  const [gDesc, setGDesc] = useState('Menguasai kompetensi dengan sangat baik dan aktif dalam diskusi.');

  // TK developmental narrative
  const tkStudents = db.students.filter((s) => s.unit === 'TK' && s.status === 'AKTIF');
  const [tkStudentId, setTkStudentId] = useState(tkStudents[0]?.id || '');
  const [motorik, setMotorik] = useState('Ananda mampu menjaga keseimbangan motorik kasar dan halus.');
  const [bahasa, setBahasa] = useState('Ananda lancar berkomunikasi dengan kalimat sopan.');
  const [sosial, setSosial] = useState('Ananda terbiasa berbagi dan antre bersama teman.');
  const [kemandirian, setKemandirian] = useState('Ananda merapikan perlengkapan belajar secara mandiri.');
  const [keislaman, setKeislaman] = useState('Ananda hafal doa harian dan surat pendek dengan antusias.');

  // Tahfidz form
  const [tStudentId, setTStudentId] = useState(db.students[0]?.id || '');
  const [tTarget, setTTarget] = useState('Juz 30');
  const [tSurah, setTSurah] = useState('An-Naba - Al-Infitar');
  const [tAyat, setTAyat] = useState('120 Ayat');
  const [tFluency, setTFluency] = useState<'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Perlu Bimbingan'>('Mumtaz');

  const [gradeSearch, setGradeSearch] = useState('');
  const [tahfidzSearch, setTahfidzSearch] = useState('');
  const visibleGrades = db.grades.filter((g) => {
    if (activeUnit !== 'ALL' && g.unit !== activeUnit) return false;
    if (!gradeSearch.trim()) return true;
    const st = db.students.find((s) => s.id === g.studentId);
    const subj = db.subjects.find((sb) => sb.id === g.subjectId);
    return `${st?.name || ''} ${st?.nis || ''} ${subj?.name || ''}`.toLowerCase().includes(gradeSearch.trim().toLowerCase());
  });
  const gradePg = usePagination(visibleGrades, `${gradeSearch}|${activeUnit}`);
  const visibleTahfidz = db.tahfidz.filter((t) => {
    if (activeUnit !== 'ALL' && t.unit !== activeUnit) return false;
    if (!tahfidzSearch.trim()) return true;
    const st = db.students.find((s) => s.id === t.studentId);
    return `${st?.name || ''} ${t.targetSurah} ${t.achievedSurah} ${t.fluency}`.toLowerCase().includes(tahfidzSearch.trim().toLowerCase());
  });
  const tahfidzPg = usePagination(visibleTahfidz, `${tahfidzSearch}|${activeUnit}`);

  // KKM per mata pelajaran (default 75) + rata-rata & peringkat kelas
  const kkmOf = (subjectId: string) => db.subjects.find((s) => s.id === subjectId)?.kkm ?? 75;
  const [kkmDraft, setKkmDraft] = useState<Record<string, string>>({});
  const [kkmMsg, setKkmMsg] = useState('');
  async function saveKkm(subjectId: string) {
    const value = Number(kkmDraft[subjectId] ?? kkmOf(subjectId));
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      setKkmMsg('KKM harus antara 0 dan 100.');
      return;
    }
    await apiRequest(`/api/master/subjects/${subjectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ kkm: value }),
    });
    setKkmMsg('KKM tersimpan dan langsung dipakai pada daftar nilai & rapor.');
    onRefresh();
  }
  function studentAverage(studentId: string): number | undefined {
    const rows = db.grades.filter((g) => g.studentId === studentId);
    if (rows.length === 0) return undefined;
    return rows.reduce((sum, g) => sum + g.finalScore, 0) / rows.length;
  }
  function classRank(studentId: string, classId: string): { rank: number; total: number } | undefined {
    const classmates = db.students.filter((s) => s.classId === classId && s.status === 'AKTIF');
    const averages = classmates
      .map((s) => ({ id: s.id, avg: studentAverage(s.id) }))
      .filter((x): x is { id: string; avg: number } => x.avg !== undefined)
      .sort((a, b) => b.avg - a.avg);
    const idx = averages.findIndex((x) => x.id === studentId);
    if (idx < 0) return undefined;
    return { rank: idx + 1, total: averages.length };
  }

  const canEdit = ['GURU', 'WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(user.role);
  const canVerify = ['WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(user.role);

  async function handleSaveGrade(e: FormEvent) {
    e.preventDefault();
    const st = db.students.find((s) => s.id === gStudentId);
    if (!st || st.unit === 'TK') return;
    await apiRequest('/api/grades', {
      method: 'POST',
      body: JSON.stringify({
        unit: st.unit,
        studentId: st.id,
        classId: st.classId,
        subjectId: gSubjectId,
        tugas: Number(tugas),
        ulangan: Number(ulangan),
        uts: Number(uts),
        uas: Number(uas),
        description: gDesc,
      }),
    });
    onRefresh();
  }

  async function verifyGrade(gradeId: string) {
    await apiRequest(`/api/grades/${gradeId}/verify`, { method: 'PATCH', body: JSON.stringify({}) });
    onRefresh();
  }

  async function handleSaveTkReport(e: FormEvent) {
    e.preventDefault();
    const st = db.students.find((s) => s.id === tkStudentId);
    if (!st) return;
    await apiRequest('/api/tk-reports', {
      method: 'POST',
      body: JSON.stringify({
        studentId: st.id,
        classId: st.classId,
        motorik,
        bahasa,
        sosial,
        kemandirian,
        keislaman,
        homeroomNote: 'Perkembangan anak sangat baik.',
        publish: true,
      }),
    });
    onRefresh();
  }

  async function handleSaveTahfidz(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/tahfidz', {
      method: 'POST',
      body: JSON.stringify({
        studentId: tStudentId,
        targetSurah: tTarget,
        achievedSurah: tSurah,
        achievedAyat: tAyat,
        fluency: tFluency,
        notes: 'Setoran murajaah terpantau rutin.',
      }),
    });
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 5 · Penilaian Terintegrasi LMS & Rapor PDF</p>
          <h1 className="text-2xl font-bold text-slate-900">Nilai, Rapor SD/SMP, Perkembangan TK & Tahfidz</h1>
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            ['sd_smp', 'Nilai & Rapor SD/SMP'],
            ['tk', 'Laporan TK (Non-Angka)'],
            ['tahfidz', 'Capaian Tahfidz'],
            ['bobot', 'Bobot Penilaian Unit'],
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

      {tab === 'sd_smp' && (
        <div className="space-y-6">
          {canEdit && sdSmpStudents.length > 0 && (
            <form onSubmit={handleSaveGrade} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
              <h2 className="text-sm font-bold text-slate-900">Input Nilai SD / SMP (Otomatis Terhitung Sesuai Bobot Unit)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Siswa</label>
                  <select value={gStudentId} onChange={(e) => setGStudentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {sdSmpStudents.map((s) => (
                      <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Mata Pelajaran</label>
                  <select value={gSubjectId} onChange={(e) => setGSubjectId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {db.subjects.filter((s) => s.unit !== 'TK').map((s) => (
                      <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tugas</label>
                  <input type="number" min={0} max={100} value={tugas} onChange={(e) => setTugas(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Ulangan</label>
                  <input type="number" min={0} max={100} value={ulangan} onChange={(e) => setUlangan(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">UTS</label>
                  <input type="number" min={0} max={100} value={uts} onChange={(e) => setUts(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">UAS</label>
                  <input type="number" min={0} max={100} value={uas} onChange={(e) => setUas(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-medium text-slate-700 mb-1">Deskripsi Capaian Rapor</label>
                  <input value={gDesc} onChange={(e) => setGDesc(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>
              <button type="submit" className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                Simpan Nilai
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">Daftar Nilai & Verifikasi Wali Kelas ({visibleGrades.length})</h2>
              <SearchInput value={gradeSearch} onChange={setGradeSearch} placeholder="Cari siswa atau mata pelajaran..." ariaLabel="Cari nilai siswa" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-5 py-3 text-left font-semibold">Siswa</th>
                    <th className="px-4 py-3 text-left font-semibold">Mapel</th>
                    <th className="px-4 py-3 text-right font-semibold">Tugas / UH / UTS / UAS</th>
                    <th className="px-4 py-3 text-right font-semibold">Nilai Akhir (KKM)</th>
                    <th className="px-4 py-3 text-right font-semibold">Rata-rata & Peringkat Kelas</th>
                    <th className="px-5 py-3 text-right font-semibold">Verifikasi & Cetak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gradePg.pageItems.map((g) => {
                    const st = db.students.find((s) => s.id === g.studentId);
                    const subj = db.subjects.find((sb) => sb.id === g.subjectId);
                    const cls = db.classrooms.find((c) => c.id === g.classId);
                    return (
                      <tr key={g.id}>
                        <td className="px-5 py-3 font-semibold text-slate-900">[{g.unit}] {st?.name || g.studentId}</td>
                        <td className="px-4 py-3">{subj?.name || g.subjectId}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                          {g.tugas} / {g.ulangan} / {g.uts} / {g.uas}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-mono font-bold tabular-nums text-slate-900">{g.finalScore}</span>
                          <span className="block text-[11px] text-slate-500">KKM {kkmOf(g.subjectId)}</span>
                          {g.finalScore < kkmOf(g.subjectId) && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[10px] font-semibold">
                              Di bawah KKM
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700">
                          {(() => {
                            const avg = studentAverage(g.studentId);
                            const rk = classRank(g.studentId, g.classId);
                            return (
                              <>
                                <span className="font-mono tabular-nums">{avg !== undefined ? avg.toFixed(1) : '-'}</span>
                                {rk && <span className="block text-[11px] text-slate-500">Peringkat {rk.rank} dari {rk.total}</span>}
                              </>
                            );
                          })()}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {g.verifiedByHomeroom ? (
                              <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Terverifikasi
                              </span>
                            ) : canVerify ? (
                              <button
                                type="button"
                                onClick={() => verifyGrade(g.id)}
                                className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Verifikasi Wali
                              </button>
                            ) : (
                              <span className="text-amber-700">Menunggu Wali Kelas</span>
                            )}
                            {st && (
                              <button
                                type="button"
                                onClick={() =>
                                  onPrint({
                                    type: 'RAPOR_SD_SMP',
                                    student: st,
                                    classroom: cls,
                                    grades: db.grades.filter((gr) => gr.studentId === st.id),
                                    subjects: db.subjects,
                                    average: studentAverage(st.id),
                                    rank: classRank(st.id, st.classId)?.rank,
                                    rankTotal: classRank(st.id, st.classId)?.total,
                                    keislamanSummary: keislamanSummaryText(db, st.id),
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                              >
                                <Printer className="h-3 w-3" />
                                Rapor PDF
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar pg={gradePg} label="nilai" />
          </div>
        </div>
      )}

      {tab === 'tk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {canEdit && tkStudents.length > 0 && (
            <form onSubmit={handleSaveTkReport} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-slate-900">Laporan Perkembangan Anak TK (Naratif 5 Aspek)</h2>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Anak TK</label>
                <select value={tkStudentId} onChange={(e) => setTkStudentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {tkStudents.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              {[
                ['Motorik', motorik, setMotorik],
                ['Bahasa', bahasa, setBahasa],
                ['Sosial', sosial, setSosial],
                ['Kemandirian', kemandirian, setKemandirian],
                ['Nilai Keislaman', keislaman, setKeislaman],
              ].map(([lbl, val, setter]) => (
                <div key={lbl as string}>
                  <label className="block font-medium text-slate-700 mb-1">{lbl as string}</label>
                  <textarea rows={2} value={val as string} onChange={(e) => (setter as (v: string) => void)(e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg" />
                </div>
              ))}
              <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                Simpan & Terbitkan Laporan TK
              </button>
            </form>
          )}
          <div className="lg:col-span-7 space-y-4">
            {db.tkReports.map((rep) => {
              const st = db.students.find((s) => s.id === rep.studentId);
              const cls = db.classrooms.find((c) => c.id === rep.classId);
              return (
                <div key={rep.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{st?.name || rep.studentId}</p>
                      <p className="text-slate-500">{cls?.name} · {rep.semester}</p>
                    </div>
                    {st && (
                      <button
                        type="button"
                        onClick={() => onPrint({ type: 'RAPOR_TK', student: st, classroom: cls, report: rep })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Cetak Laporan TK
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 text-slate-700">
                    <p><strong>Motorik:</strong> {rep.motorik}</p>
                    <p><strong>Bahasa:</strong> {rep.bahasa}</p>
                    <p><strong>Sosial:</strong> {rep.sosial}</p>
                    <p><strong>Kemandirian:</strong> {rep.kemandirian}</p>
                    <p><strong>Keislaman:</strong> {rep.keislaman}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'tahfidz' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {canEdit && (
            <form onSubmit={handleSaveTahfidz} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-slate-900">Catat Capaian Tahfidz Siswa</h2>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Siswa</label>
                <select value={tStudentId} onChange={(e) => setTStudentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.students.map((s) => (
                    <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Hafalan Kelas</label>
                <input value={tTarget} onChange={(e) => setTTarget(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Capaian Surah</label>
                <input value={tSurah} onChange={(e) => setTSurah(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Capaian Ayat</label>
                <input value={tAyat} onChange={(e) => setTAyat(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kelancaran</label>
                <select value={tFluency} onChange={(e) => setTFluency(e.target.value as typeof tFluency)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Mumtaz">Mumtaz</option>
                  <option value="Jayyid Jiddan">Jayyid Jiddan</option>
                  <option value="Jayyid">Jayyid</option>
                  <option value="Perlu Bimbingan">Perlu Bimbingan</option>
                </select>
              </div>
              <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                Simpan Capaian Tahfidz
              </button>
            </form>
          )}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Capaian Tahfidz ({visibleTahfidz.length})</h2>
              <SearchInput value={tahfidzSearch} onChange={setTahfidzSearch} placeholder="Cari siswa, surah, kelancaran..." ariaLabel="Cari capaian tahfidz" />
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Siswa</th>
                  <th className="px-4 py-3 text-left font-semibold">Target</th>
                  <th className="px-4 py-3 text-left font-semibold">Capaian Surah & Ayat</th>
                  <th className="px-5 py-3 text-left font-semibold">Kelancaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tahfidzPg.pageItems.map((t) => {
                  const st = db.students.find((s) => s.id === t.studentId);
                  return (
                    <tr key={t.id}>
                      <td className="px-5 py-3 font-semibold text-slate-900">[{t.unit}] {st?.name || t.studentId}</td>
                      <td className="px-4 py-3 text-slate-600">{t.targetSurah}</td>
                      <td className="px-4 py-3">{t.achievedSurah} ({t.achievedAyat})</td>
                      <td className="px-5 py-3 font-semibold text-emerald-800">{t.fluency}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <PaginationBar pg={tahfidzPg} label="capaian tahfidz" />
          </div>
        </div>
      )}

      {tab === 'bobot' && (
        <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {db.gradeWeights
            .filter((w) => w.unit !== 'TK')
            .map((w) => (
              <div key={w.unit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                <h3 className="text-sm font-bold text-slate-900">Bobot Penilaian Unit {w.unit}</h3>
                <p className="font-mono tabular-nums text-slate-700">
                  Tugas {w.tugas}% · Ulangan {w.ulangan}% · UTS {w.uts}% · UAS {w.uas}%
                </p>
              </div>
            ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">KKM per Mata Pelajaran & Unit</h2>
            <p className="text-slate-500 mt-0.5">
              Nilai akhir di bawah KKM ditandai merah pada daftar nilai dan rapor. KKM bawaan 75 bila belum diatur.
            </p>
            {kkmMsg && <p className="mt-2 text-emerald-800 font-medium">{kkmMsg}</p>}
          </div>
          <div className="divide-y divide-slate-100">
            {db.subjects
              .filter((s) => s.unit !== 'TK' && (activeUnit === 'ALL' || s.unit === activeUnit))
              .map((s) => (
                <div key={s.id} className="px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-medium text-slate-900">[{s.unit}] {s.name}</span>
                  <span className="flex items-center gap-2">
                    <label className="text-slate-500" htmlFor={`kkm-${s.id}`}>KKM</label>
                    <input
                      id={`kkm-${s.id}`}
                      type="number"
                      min={0}
                      max={100}
                      value={kkmDraft[s.id] ?? String(s.kkm ?? 75)}
                      onChange={(e) => setKkmDraft({ ...kkmDraft, [s.id]: e.target.value })}
                      className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => saveKkm(s.id)}
                      className="px-3 py-1.5 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
                    >
                      Simpan KKM
                    </button>
                  </span>
                </div>
              ))}
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
