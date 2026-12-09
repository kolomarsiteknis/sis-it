import { useState, type FormEvent } from 'react';
import { QrCode, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { QrCameraScanner } from '../QrCameraScanner';
import type { AttendanceStatus, SisitDatabase, Student, UnitCode, UserAccount } from '../../shared/types';

interface ScheduleAttendanceViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

export function ScheduleAttendanceView({ user, db, activeUnit, onRefresh }: ScheduleAttendanceViewProps) {
  const [tab, setTab] = useState<'absensi' | 'qr' | 'jadwal' | 'jurnal' | 'izin'>('absensi');

  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const visibleClasses = db.classrooms.filter((c) => unitMatch(c.unit));
  const [selectedClassId, setSelectedClassId] = useState(visibleClasses[0]?.id || db.classrooms[0]?.id || '');
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [attDate, setAttDate] = useState('2026-12-06');

  // QR Scanner Confirmation state
  const [qrInput, setQrInput] = useState(db.students[1]?.qrToken || '');
  const [qrPreview, setQrPreview] = useState<{ student: Student; classroomName: string } | null>(null);
  const [qrMessage, setQrMessage] = useState('');
  const [qrError, setQrError] = useState('');

  // Schedule builder state
  const [schUnit, setSchUnit] = useState<UnitCode>('SD');
  const [schClassId, setSchClassId] = useState(db.classrooms[1]?.id || db.classrooms[0]?.id || '');
  const [schSubId, setSchSubId] = useState(db.subjects[1]?.id || db.subjects[0]?.id || '');
  const [schTeacherId, setSchTeacherId] = useState(db.teachers[0]?.id || '');
  const [schDay, setSchDay] = useState<'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu'>('Senin');
  const [schStart, setSchStart] = useState('07:30');
  const [schEnd, setSchEnd] = useState('09:00');
  const [schRoom, setSchRoom] = useState('Ruang 5A');
  const [schError, setSchError] = useState('');

  // Class journal state
  const [jrnScheduleId, setJrnScheduleId] = useState(db.schedules[0]?.id || '');
  const [jrnTopic, setJrnTopic] = useState('');
  const [jrnNotes, setJrnNotes] = useState('');

  const classStudents = db.students.filter((s) => s.classId === selectedClassId && s.status === 'AKTIF');

  async function markAttendance(studentId: string, status: AttendanceStatus) {
    await apiRequest('/api/attendance/record', {
      method: 'POST',
      body: JSON.stringify({
        date: attDate,
        classId: selectedClassId,
        studentId,
        scheduleId: selectedScheduleId || undefined,
        status,
        method: 'MANUAL',
      }),
    });
    onRefresh();
  }

  async function verifyQr(confirm: boolean, tokenOverride?: string) {
    setQrError('');
    setQrMessage('');
    try {
      const res = await apiRequest<{ verified: boolean; confirmed?: boolean; student: Student; classroomName: string }>(
        '/api/attendance/qr-confirm',
        {
          method: 'POST',
          body: JSON.stringify({
            qrToken: tokenOverride ?? qrInput,
            scheduleId: selectedScheduleId || undefined,
            date: attDate,
            confirm,
          }),
        }
      );
      setQrPreview({ student: res.student, classroomName: res.classroomName });
      if (res.confirmed) {
        setQrMessage(`Kehadiran ${res.student.name} berhasil dikonfirmasi pada sesi aktif.`);
        onRefresh();
      }
    } catch (err) {
      setQrPreview(null);
      setQrError(err instanceof Error ? err.message : 'Kode QR tidak valid.');
    }
  }

  async function handleAddSchedule(e: FormEvent) {
    e.preventDefault();
    setSchError('');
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
      onRefresh();
    } catch (err) {
      setSchError(err instanceof Error ? err.message : 'Bentrok jadwal terdeteksi.');
    }
  }

  async function handleSaveJournal(e: FormEvent) {
    e.preventDefault();
    const sch = db.schedules.find((s) => s.id === jrnScheduleId);
    if (!sch) return;
    await apiRequest('/api/journals', {
      method: 'POST',
      body: JSON.stringify({
        date: attDate,
        unit: sch.unit,
        classId: sch.classId,
        scheduleId: sch.id,
        subjectId: sch.subjectId,
        topic: jrnTopic,
        notes: jrnNotes,
        realizedHours: 2,
      }),
    });
    setJrnTopic('');
    setJrnNotes('');
    onRefresh();
  }

  async function approveLeave(id: string) {
    await apiRequest(`/api/leave-requests/${id}/approve`, { method: 'PATCH' });
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 4 & 17 · Jadwal, Presensi KBM & Pindai QR</p>
          <h1 className="text-2xl font-bold text-slate-900">Jadwal, Absensi & Jurnal Kelas</h1>
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            ['absensi', 'Absensi Harian / KBM'],
            ['qr', 'Pindai QR Kartu'],
            ['jadwal', 'Jadwal & Bentrok'],
            ['jurnal', 'Jurnal Kelas'],
            ['izin', 'Izin Orang Tua'],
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

      {tab === 'absensi' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tanggal</label>
              <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pilih Kelas / Rombel</label>
              <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {visibleClasses.map((c) => (
                  <option key={c.id} value={c.id}>[{c.unit}] {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Mode Presensi (Harian / Per Mapel)</label>
              <select value={selectedScheduleId} onChange={(e) => setSelectedScheduleId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="">Absensi Harian Kelas</option>
                {db.schedules
                  .filter((s) => s.classId === selectedClassId)
                  .map((s) => {
                    const subj = db.subjects.find((sb) => sb.id === s.subjectId);
                    return (
                      <option key={s.id} value={s.id}>
                        KBM: {subj?.name} ({s.day} {s.startTime})
                      </option>
                    );
                  })}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {classStudents.map((st) => {
              const rec = db.attendance.find(
                (a) => a.studentId === st.id && a.date === attDate && (a.scheduleId || '') === selectedScheduleId
              );
              return (
                <div key={st.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">{st.name}</p>
                    <p className="font-mono text-slate-500">
                      NIS {st.nis} · Status saat ini: {rec ? `${rec.status} (${rec.method})` : 'Belum dicatat'}
                    </p>
                  </div>
                  {user.role !== 'SISWA' && user.role !== 'ORANG_TUA' && (
                    <div className="flex flex-wrap gap-1.5">
                      {(['HADIR', 'SAKIT', 'IZIN', 'ALPA'] as AttendanceStatus[]).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => markAttendance(st.id, status)}
                          className={`px-3 py-1.5 rounded-md border font-semibold cursor-pointer ${
                            rec?.status === status
                              ? 'bg-emerald-800 text-white border-emerald-800'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'qr' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs max-w-2xl">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-emerald-800" />
            <h2 className="text-sm font-bold text-slate-900">Halaman Konfirmasi Absensi Pindai QR Kartu Siswa</h2>
          </div>
          <p className="text-slate-600">
            Saat guru memindai kode QR pada kartu siswa menggunakan kamera HP, token unik siswa diverifikasi untuk sesi aktif sebelum dicatat.
          </p>
          <QrCameraScanner
            onDetected={(token) => {
              setQrInput(token);
              verifyQr(false, token);
            }}
          />
          <p className="text-slate-500">Atau masukkan token secara manual:</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              aria-label="Token QR Kartu Siswa"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="SISIT-QR-SD-2202014"
              className="flex-1 px-3 py-2 font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() => verifyQr(false)}
              className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              Periksa Token QR
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="text-slate-500">Pilih cepat token demo:</span>
            {db.students.slice(0, 3).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setQrInput(s.qrToken)}
                className="font-mono underline text-emerald-800 cursor-pointer"
              >
                {s.name.split(' ')[0]} ({s.qrToken})
              </button>
            ))}
          </div>

          {qrError && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700">{qrError}</div>}
          {qrMessage && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">{qrMessage}</div>}

          {qrPreview && (
            <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900">{qrPreview.student.name}</p>
                <p className="text-slate-600">Unit {qrPreview.student.unit} · {qrPreview.classroomName} · NIS {qrPreview.student.nis}</p>
              </div>
              <button
                type="button"
                onClick={() => verifyQr(true)}
                className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                Konfirmasi Hadir
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'jadwal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {user.role !== 'SISWA' && user.role !== 'ORANG_TUA' && (
            <form onSubmit={handleAddSchedule} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-slate-900">Susun Jadwal (Deteksi Bentrok Otomatis)</h2>
              {schError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{schError}</span>
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit</label>
                <select value={schUnit} onChange={(e) => setSchUnit(e.target.value as UnitCode)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="TK">TK</option>
                  <option value="SD">SD</option>
                  <option value="SMP">SMP</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kelas</label>
                <select value={schClassId} onChange={(e) => setSchClassId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.classrooms.map((c) => (
                    <option key={c.id} value={c.id}>[{c.unit}] {c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mata Pelajaran</label>
                <select value={schSubId} onChange={(e) => setSchSubId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.subjects.map((s) => (
                    <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Guru Pengajar</label>
                <select value={schTeacherId} onChange={(e) => setSchTeacherId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Hari</label>
                  <select value={schDay} onChange={(e) => setSchDay(e.target.value as typeof schDay)} className="w-full px-2 py-2 border border-slate-300 rounded-lg bg-white">
                    {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mulai</label>
                  <input value={schStart} onChange={(e) => setSchStart(e.target.value)} className="w-full px-2 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Selesai</label>
                  <input value={schEnd} onChange={(e) => setSchEnd(e.target.value)} className="w-full px-2 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ruangan</label>
                <input value={schRoom} onChange={(e) => setSchRoom(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                Simpan Jadwal
              </button>
            </form>
          )}

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Hari & Jam</th>
                  <th className="px-4 py-3 text-left font-semibold">Kelas</th>
                  <th className="px-4 py-3 text-left font-semibold">Mata Pelajaran</th>
                  <th className="px-4 py-3 text-left font-semibold">Guru</th>
                  <th className="px-5 py-3 text-left font-semibold">Ruang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.schedules.filter((s) => unitMatch(s.unit)).map((sch) => {
                  const cls = db.classrooms.find((c) => c.id === sch.classId);
                  const subj = db.subjects.find((sb) => sb.id === sch.subjectId);
                  const tch = db.teachers.find((t) => t.id === sch.teacherId);
                  return (
                    <tr key={sch.id}>
                      <td className="px-5 py-3 font-mono tabular-nums">{sch.day} · {sch.startTime}-{sch.endTime}</td>
                      <td className="px-4 py-3">[{sch.unit}] {cls?.name}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{subj?.name}</td>
                      <td className="px-4 py-3 text-slate-700">{tch?.name}</td>
                      <td className="px-5 py-3 text-slate-500">{sch.room}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'jurnal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={handleSaveJournal} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Isi Jurnal Kelas KBM (Modul 17)</h2>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Sesi Jadwal</label>
              <select value={jrnScheduleId} onChange={(e) => setJrnScheduleId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {db.schedules.map((sch) => {
                  const subj = db.subjects.find((s) => s.id === sch.subjectId);
                  const cls = db.classrooms.find((c) => c.id === sch.classId);
                  return (
                    <option key={sch.id} value={sch.id}>
                      {sch.day} {sch.startTime} · {cls?.name} · {subj?.name}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Materi yang Diajarkan</label>
              <input required value={jrnTopic} onChange={(e) => setJrnTopic(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Catatan Pertemuan</label>
              <textarea rows={3} value={jrnNotes} onChange={(e) => setJrnNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Simpan Jurnal & Kehadiran Mengajar
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Riwayat Jurnal Kelas Terisi</h2>
            {db.journals.map((j) => {
              const subj = db.subjects.find((s) => s.id === j.subjectId);
              const cls = db.classrooms.find((c) => c.id === j.classId);
              return (
                <div key={j.id} className="p-4 border border-slate-200 rounded-lg space-y-1">
                  <p className="text-slate-500 font-mono">{j.date} · [{j.unit}] {cls?.name} · {subj?.name}</p>
                  <p className="font-bold text-slate-900 text-sm">{j.topic}</p>
                  <p className="text-slate-600">{j.notes}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'izin' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Permohonan Izin & Sakit dari Orang Tua</h2>
          <div className="divide-y divide-slate-200">
            {db.leaveRequests.map((lr) => {
              const st = db.students.find((s) => s.id === lr.studentId);
              return (
                <div key={lr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900">{st?.name || lr.studentId} ({lr.type}) · {lr.date}</p>
                    <p className="text-slate-600">{lr.reason} — Diajukan oleh {lr.submittedBy}</p>
                  </div>
                  {lr.status === 'DISETUJUI' ? (
                    <span className="font-semibold text-emerald-800">Disetujui & Masuk Absensi</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => approveLeave(lr.id)}
                      className="px-3 py-1.5 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Setujui & Catat di Absensi
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
