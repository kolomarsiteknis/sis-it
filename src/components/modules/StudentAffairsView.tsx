import { useState, type FormEvent } from 'react';
import { Award, ShieldAlert, Users } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { SisitDatabase, UnitCode, UserAccount } from '../../shared/types';

interface StudentAffairsViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

export function StudentAffairsView({ user, db, activeUnit, onRefresh }: StudentAffairsViewProps) {
  const [tab, setTab] = useState<'ekskul' | 'prestasi' | 'pembinaan'>('ekskul');
  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;

  const [achStudentId, setAchStudentId] = useState(db.students[0]?.id || '');
  const [achTitle, setAchTitle] = useState('');
  const [achLevel, setAchLevel] = useState<'Sekolah' | 'Kabupaten' | 'Provinsi' | 'Nasional'>('Kabupaten');

  const [behStudentId, setBehStudentId] = useState(db.students[0]?.id || '');
  const [behType, setBehType] = useState<'PELANGGARAN' | 'PEMBINAAN_BK'>('PEMBINAAN_BK');
  const [behDesc, setBehDesc] = useState('');
  const [behPoints, setBehPoints] = useState('0');
  const [behFollowUp, setBehFollowUp] = useState('');

  async function handleAddAchievement(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/kesiswaan/achievement', {
      method: 'POST',
      body: JSON.stringify({
        studentId: achStudentId,
        title: achTitle,
        level: achLevel,
        date: new Date().toISOString().slice(0, 10),
        certificateNumber: `PIAGAM/${Date.now().toString().slice(-4)}`,
      }),
    });
    setAchTitle('');
    onRefresh();
  }

  async function handleAddBehavior(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/kesiswaan/behavior', {
      method: 'POST',
      body: JSON.stringify({
        studentId: behStudentId,
        type: behType,
        description: behDesc,
        points: Number(behPoints),
        followUp: behFollowUp,
      }),
    });
    setBehDesc('');
    setBehFollowUp('');
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 6 · Pengembangan Bakat, Prestasi & Catatan Pembinaan Terbatas</p>
          <h1 className="text-2xl font-bold text-slate-900">Kesiswaan & Pembinaan</h1>
        </div>
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {([
            ['ekskul', 'Ekstrakurikuler'],
            ['prestasi', 'Prestasi & Piagam'],
            ['pembinaan', 'Pelanggaran & Catatan BK'],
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

      {tab === 'ekskul' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {db.extracurriculars.filter((e) => unitMatch(e.unit)).map((ek) => (
            <div key={ek.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span>Unit {ek.unit}</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Users className="h-3.5 w-3.5" />
                  {ek.memberIds.length} anggota
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900">{ek.name}</h2>
              <p className="text-slate-600">Pembina: {ek.coachName} · Jadwal: {ek.schedule}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'prestasi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={handleAddAchievement} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">Catat Prestasi Siswa</h2>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Siswa</label>
              <select value={achStudentId} onChange={(e) => setAchStudentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {db.students.filter((s) => unitMatch(s.unit)).map((s) => (
                  <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Lomba / Prestasi</label>
              <input required value={achTitle} onChange={(e) => setAchTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tingkat</label>
              <select value={achLevel} onChange={(e) => setAchLevel(e.target.value as typeof achLevel)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="Sekolah">Sekolah</option>
                <option value="Kabupaten">Kabupaten</option>
                <option value="Provinsi">Provinsi</option>
                <option value="Nasional">Nasional</option>
              </select>
            </div>
            <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Simpan Prestasi
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {db.achievements.filter((a) => unitMatch(a.unit)).map((ach) => {
              const st = db.students.find((s) => s.id === ach.studentId);
              return (
                <div key={ach.id} className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-slate-500 font-mono">{ach.date} · Tingkat {ach.level} · Piagam {ach.certificateNumber}</p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">{ach.title}</p>
                    <p className="text-slate-600">{st?.name || ach.studentId} (Unit {ach.unit})</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'pembinaan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {user.role !== 'ORANG_TUA' && user.role !== 'SISWA' && (
            <form onSubmit={handleAddBehavior} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-700" />
                <h2 className="text-sm font-bold text-slate-900">Catatan Pembinaan / Pelanggaran</h2>
              </div>
              <p className="text-slate-500">Hanya terlihat oleh guru terkait, wali kelas, dan orang tua siswa bersangkutan.</p>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Siswa</label>
                <select value={behStudentId} onChange={(e) => setBehStudentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.students.filter((s) => unitMatch(s.unit)).map((s) => (
                    <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jenis Catatan</label>
                <select value={behType} onChange={(e) => setBehType(e.target.value as typeof behType)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="PEMBINAAN_BK">Pembinaan BK / Wali Kelas</option>
                  <option value="PELANGGARAN">Pelanggaran Tata Tertib</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Keterangan</label>
                <textarea required rows={2} value={behDesc} onChange={(e) => setBehDesc(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Poin (0 untuk pembinaan positif/BK)</label>
                <input type="number" min={0} value={behPoints} onChange={(e) => setBehPoints(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tindak Lanjut</label>
                <input required value={behFollowUp} onChange={(e) => setBehFollowUp(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <button type="submit" className="w-full py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer">
                Simpan Catatan Terbatas
              </button>
            </form>
          )}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {db.behaviors.map((b) => {
              const st = db.students.find((s) => s.id === b.studentId);
              return (
                <div key={b.id} className="p-5 space-y-1">
                  <p className="font-mono text-slate-500">{b.date} · {b.type} · Poin {b.points}</p>
                  <p className="text-sm font-bold text-slate-900">{st?.name || b.studentId}</p>
                  <p className="text-slate-700">{b.description}</p>
                  <p className="text-emerald-800">Tindak lanjut: {b.followUp} (Oleh {b.recordedBy})</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
