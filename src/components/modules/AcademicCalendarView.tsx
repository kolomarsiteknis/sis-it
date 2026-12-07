import { useMemo, useState, type FormEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildMonthCalendarGrid } from '../../shared/sisitLogic';
import type { CalendarEvent, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';

interface AcademicCalendarViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function getCategoryStyle(cat: CalendarEvent['category']): string {
  if (cat === 'Libur') return 'bg-rose-50 text-rose-800 border-rose-200';
  if (cat === 'Ujian') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-emerald-50 text-emerald-800 border-emerald-200';
}

export function AcademicCalendarView({ user, db, activeUnit, onRefresh }: AcademicCalendarViewProps) {
  const [year, setYear] = useState(2026);
  const [monthIndex, setMonthIndex] = useState(11); // December 2026 matching seeded events
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CalendarEvent['category']>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>('2026-12-12');

  const canManage = user.role === 'YAYASAN' || user.role === 'KEPALA_UNIT' || user.role === 'TU';

  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-22');
  const [eventUnit, setEventUnit] = useState<UnitCode | 'ALL'>(
    activeUnit === 'ALL' ? (user.role === 'YAYASAN' ? 'ALL' : user.units[0] || 'ALL') : activeUnit
  );
  const [category, setCategory] = useState<CalendarEvent['category']>('Kegiatan');
  const [description, setDescription] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const visibleEvents = useMemo(() => {
    return [...db.calendarEvents]
      .filter((ev) => activeUnit === 'ALL' || ev.unit === 'ALL' || ev.unit === activeUnit)
      .filter((ev) => categoryFilter === 'ALL' || ev.category === categoryFilter)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [db.calendarEvents, activeUnit, categoryFilter]);

  const gridCells = useMemo(() => buildMonthCalendarGrid(year, monthIndex), [year, monthIndex]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of visibleEvents) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [visibleEvents]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthEvents = visibleEvents.filter((e) => e.date.startsWith(monthPrefix));

  function stepMonth(delta: number) {
    let nextMonth = monthIndex + delta;
    let nextYear = year;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setMonthIndex(nextMonth);
    setYear(nextYear);
  }

  async function handleAddEvent(e: FormEvent) {
    e.preventDefault();
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest('/api/master/calendar', {
        method: 'POST',
        body: JSON.stringify({
          unit: eventUnit,
          title,
          date: eventDate,
          category,
          description,
        }),
      });
      setTitle('');
      setDescription('');
      setSelectedDate(eventDate);
      const [y, m] = eventDate.split('-').map(Number);
      if (y && m) {
        setYear(y);
        setMonthIndex(m - 1);
      }
      setNotice('Agenda kalender akademik berhasil ditambahkan.');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah agenda.');
    }
  }

  async function handleDeleteEvent(id: string) {
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/api/master/calendar/${id}`, { method: 'DELETE' });
      setNotice('Agenda kalender berhasil dihapus.');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus agenda.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Agenda Tahunan, Ujian, Libur & Kegiatan Sekolah (TK · SD · SMP)</p>
          <h1 className="text-2xl font-bold text-slate-900">Kalender Akademik</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {([
            ['ALL', 'Semua Kategori'],
            ['Kegiatan', 'Kegiatan'],
            ['Ujian', 'Ujian'],
            ['Libur', 'Hari Libur'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategoryFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                categoryFilter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{notice}</div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}

      {/* Summary Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Agenda Terlihat</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{visibleEvents.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Agenda Bulan Ini</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">{monthEvents.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Jadwal Ujian / Evaluasi</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {visibleEvents.filter((e) => e.category === 'Ujian').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Hari Libur Resmi</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            {visibleEvents.filter((e) => e.category === 'Libur').length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Monthly Grid */}
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">
                {MONTH_NAMES[monthIndex]} {year}
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Bulan sebelumnya"
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setYear(2026);
                  setMonthIndex(11);
                }}
                className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Des 2026
              </button>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Bulan berikutnya"
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-2 text-center text-[11px] font-semibold text-slate-600">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {gridCells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.dateStr) || [];
              const isSelected = cell.dateStr === selectedDate;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                    setEventDate(cell.dateStr);
                  }}
                  className={`min-h-24 p-2 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                    !cell.inCurrentMonth ? 'bg-slate-50/70 text-slate-400' : 'bg-white text-slate-900 hover:bg-slate-50'
                  } ${isSelected ? 'ring-2 ring-inset ring-emerald-700 bg-emerald-50/30' : ''}`}
                >
                  <span className="text-xs font-mono font-semibold tabular-nums">{cell.dayNumber}</span>
                  <div className="space-y-1 w-full">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`px-1.5 py-0.5 text-[10px] font-medium rounded border truncate ${getCategoryStyle(ev.category)}`}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="text-[10px] text-slate-500 font-medium">+{dayEvents.length - 2} lagi</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Side: Selected Date + Add Form */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Agenda Tanggal <span className="font-mono text-emerald-800">{selectedDate}</span>
            </h2>
            {selectedDayEvents.length === 0 ? (
              <p className="text-xs text-slate-500">Tidak ada agenda tercatat pada tanggal ini.</p>
            ) : (
              <div className="space-y-2.5">
                {selectedDayEvents.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${getCategoryStyle(ev.category)}`}>
                        {ev.category} · {ev.unit === 'ALL' ? 'Semua Unit' : `Unit ${ev.unit}`}
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
                          aria-label={`Hapus ${ev.title}`}
                          className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="font-bold text-slate-900">{ev.title}</p>
                    {ev.description && <p className="text-slate-600">{ev.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {canManage && (
            <form onSubmit={handleAddEvent} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald-800" />
                <h2 className="text-sm font-bold text-slate-900">Tambah Agenda Akademik</h2>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Judul Kegiatan / Agenda</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="cth. Rapat Kerja Semester Genap"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CalendarEvent['category'])}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Kegiatan">Kegiatan</option>
                    <option value="Ujian">Ujian</option>
                    <option value="Libur">Libur</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit Cakupan</label>
                <select
                  value={eventUnit}
                  onChange={(e) => setEventUnit(e.target.value as UnitCode | 'ALL')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {user.role === 'YAYASAN' && <option value="ALL">Semua Unit (Yayasan)</option>}
                  {(user.role === 'YAYASAN' ? (['TK', 'SD', 'SMP'] as UnitCode[]) : user.units).map((u) => (
                    <option key={u} value={u}>Unit {u}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Keterangan (Opsional)</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detail kegiatan atau catatan peserta"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer"
              >
                Simpan ke Kalender Akademik
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Upcoming List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Daftar Agenda Kalender Akademik ({visibleEvents.length})</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {visibleEvents.map((ev) => (
            <div key={ev.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-3">
                <span className="font-mono font-semibold text-slate-700 tabular-nums shrink-0">{ev.date}</span>
                <div>
                  <p className="font-bold text-slate-900">{ev.title}</p>
                  <p className="text-slate-500">{ev.description || '-'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`px-2.5 py-0.5 rounded border text-[11px] font-semibold ${getCategoryStyle(ev.category)}`}>
                  {ev.category} · {ev.unit === 'ALL' ? 'Semua Unit' : ev.unit}
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(ev.id)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    aria-label={`Hapus agenda ${ev.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
