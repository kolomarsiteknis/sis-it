import { useMemo, useState, type FormEvent } from 'react';
import { Clock, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { calculateTeacherWeeklyLoad } from '../../shared/sisitLogic';
import type { ScheduleSlot, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';

interface SubjectCalendarViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

const DAYS: ScheduleSlot['day'][] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function SubjectCalendarView({ user, db, activeUnit, onRefresh }: SubjectCalendarViewProps) {
  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const visibleClasses = db.classrooms.filter((c) => unitMatch(c.unit));
  const visibleTeachers = db.teachers.filter((t) => (t.staffType || 'GURU') === 'GURU' && t.units.some((u) => unitMatch(u)));

  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);

  const canManage = ['YAYASAN', 'KEPALA_UNIT', 'TU'].includes(user.role);
  const canAddOnly = canManage || user.role === 'GURU' || user.role === 'WALI_KELAS';

  const defaultUnit: UnitCode = activeUnit === 'ALL' ? (user.units[0] || 'SD') : activeUnit;
  const [schUnit, setSchUnit] = useState<UnitCode>(defaultUnit);
  const [schClassId, setSchClassId] = useState(
    db.classrooms.find((c) => c.unit === defaultUnit)?.id || db.classrooms[0]?.id || ''
  );
  const [schSubId, setSchSubId] = useState(
    db.subjects.find((s) => s.unit === defaultUnit)?.id || db.subjects[0]?.id || ''
  );
  const [schTeacherId, setSchTeacherId] = useState(visibleTeachers[0]?.id || db.teachers[0]?.id || '');
  const [schDay, setSchDay] = useState<ScheduleSlot['day']>('Selasa');
  const [schStart, setSchStart] = useState('10:00');
  const [schEnd, setSchEnd] = useState('11:30');
  const [schRoom, setSchRoom] = useState('Ruang 5A');
  const [schError, setSchError] = useState('');
  const [notice, setNotice] = useState('');

  const filteredSchedules = useMemo(() => {
    return db.schedules
      .filter((s) => unitMatch(s.unit))
      .filter((s) => selectedClassId === 'ALL' || s.classId === selectedClassId)
      .filter((s) => selectedTeacherId === 'ALL' || s.teacherId === selectedTeacherId)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [db.schedules, activeUnit, selectedClassId, selectedTeacherId]);

  function handleUnitChange(nextUnit: UnitCode) {
    setSchUnit(nextUnit);
    const cls = db.classrooms.find((c) => c.unit === nextUnit);
    const sub = db.subjects.find((s) => s.unit === nextUnit);
    if (cls) setSchClassId(cls.id);
    if (sub) setSchSubId(sub.id);
  }

  async function handleAddSlot(e: FormEvent) {
    e.preventDefault();
    setSchError('');
    setNotice('');
    try {
      await apiRequest('/api/schedules', {
        method: 'POST',
        body: JSON.stringify({
          unit: schUnit,
          classId: schClassId,
          subjectId: schSubId,
          teacherId: schTeacherId,
          day: schDay,
          startTime: schStart,
          endTime: schEnd,
          room: schRoom,
        }),
      });
      setNotice('Slot kalender mata pelajaran berhasil ditambahkan.');
      setShowAddForm(false);
      onRefresh();
    } catch (err) {
      setSchError(err instanceof Error ? err.message : 'Bentrok jadwal terdeteksi.');
    }
  }

  async function handleDeleteSlot(id: string) {
    setSchError('');
    setNotice('');
    try {
      await apiRequest(`/api/schedules/${id}`, { method: 'DELETE' });
      setNotice('Slot jadwal pelajaran dihapus.');
      onRefresh();
    } catch (err) {
      setSchError(err instanceof Error ? err.message : 'Gagal menghapus slot.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Matriks Jadwal Mingguan Per Kelas, Guru & Deteksi Bentrok</p>
          <h1 className="text-2xl font-bold text-slate-900">Kalender Mata Pelajaran</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter kelas"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Kelas / Rombel</option>
            {visibleClasses.map((c) => (
              <option key={c.id} value={c.id}>[{c.unit}] {c.name}</option>
            ))}
          </select>
          <select
            aria-label="Filter guru"
            value={selectedTeacherId}
            onChange={(e) => setSelectedTeacherId(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Guru Pengampu</option>
            {visibleTeachers.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          {canAddOnly && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {showAddForm ? 'Tutup Form' : 'Tambah Jadwal Mapel'}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{notice}</div>
      )}
      {schError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {schError}
        </div>
      )}

      {showAddForm && canAddOnly && (
        <form onSubmit={handleAddSlot} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Susun Jadwal Mata Pelajaran (Cek Bentrok Otomatis)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unit</label>
              <select
                value={schUnit}
                onChange={(e) => handleUnitChange(e.target.value as UnitCode)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {(user.role === 'YAYASAN' ? (['TK', 'SD', 'SMP'] as UnitCode[]) : user.units).map((u) => (
                  <option key={u} value={u}>Unit {u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kelas / Rombel</label>
              <select
                value={schClassId}
                onChange={(e) => setSchClassId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {db.classrooms
                  .filter((c) => c.unit === schUnit)
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Mata Pelajaran</label>
              <select
                value={schSubId}
                onChange={(e) => setSchSubId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {db.subjects
                  .filter((s) => s.unit === schUnit)
                  .map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Guru Pengampu</label>
              <select
                value={schTeacherId}
                onChange={(e) => setSchTeacherId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {db.teachers
                  .filter((t) => (t.staffType || 'GURU') === 'GURU' && t.units.includes(schUnit))
                  .map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Hari</label>
              <select
                value={schDay}
                onChange={(e) => setSchDay(e.target.value as ScheduleSlot['day'])}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jam Mulai</label>
              <input
                type="time"
                value={schStart}
                onChange={(e) => setSchStart(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jam Selesai</label>
              <input
                type="time"
                value={schEnd}
                onChange={(e) => setSchEnd(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Ruangan</label>
              <input
                required
                value={schRoom}
                onChange={(e) => setSchRoom(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              Simpan Slot Mata Pelajaran
            </button>
          </div>
        </form>
      )}

      {/* Weekly 6-day Timetable Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {DAYS.map((day) => {
          const daySlots = filteredSchedules.filter((s) => s.day === day);
          return (
            <div key={day} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">{day}</span>
                <span className="text-[11px] font-mono text-slate-500">{daySlots.length} sesi</span>
              </div>
              <div className="p-3 space-y-2.5 flex-1">
                {daySlots.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic py-4 text-center">Belum ada jadwal</p>
                ) : (
                  daySlots.map((slot) => {
                    const cls = db.classrooms.find((c) => c.id === slot.classId);
                    const sub = db.subjects.find((s) => s.id === slot.subjectId);
                    const tch = db.teachers.find((t) => t.id === slot.teacherId);
                    return (
                      <div key={slot.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-800 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {slot.startTime}-{slot.endTime}
                          </span>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot.id)}
                              aria-label={`Hapus jadwal ${sub?.name || slot.id}`}
                              className="text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <p className="font-bold text-slate-900 leading-snug">{sub?.name || slot.subjectId}</p>
                        <p className="text-slate-600">{cls?.name || '-'} · {slot.room}</p>
                        <p className="text-slate-500 truncate">{tch?.name || '-'}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Beban Jam Mengajar Per Guru (non-student view) */}
      {user.role !== 'SISWA' && user.role !== 'ORANG_TUA' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Rekap Jam Mengajar Mingguan Per Guru</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-6 py-3 text-left font-semibold">Nama Guru</th>
                  <th className="px-4 py-3 text-left font-semibold">Unit</th>
                  <th className="px-4 py-3 text-right font-semibold">Sesi / Minggu</th>
                  <th className="px-4 py-3 text-right font-semibold">Durasi Total</th>
                  <th className="px-6 py-3 text-right font-semibold">Ekuivalen JP (45 mnt)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleTeachers.map((t) => {
                  const load = calculateTeacherWeeklyLoad(t.id, db.schedules);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 font-medium text-slate-900">{t.name}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{t.units.join(', ')}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{load.sessions}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{load.totalMinutes} menit</td>
                      <td className="px-6 py-3 text-right font-mono font-semibold text-emerald-800 tabular-nums">
                        {load.totalJp} JP
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
