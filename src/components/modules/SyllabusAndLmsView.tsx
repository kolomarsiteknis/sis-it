import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BellRing, BookOpen, Clock, MessageSquare, PlayCircle, Send, Video } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  evaluateStudentExamTaskReminders,
  formatReminderCountdownLabel,
} from '../../shared/sisitLogic';
import type { LmsCourse, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';

interface SyllabusAndLmsViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

export function SyllabusAndLmsView({ user, db, activeUnit, onRefresh }: SyllabusAndLmsViewProps) {
  const [tab, setTab] = useState<'lms' | 'silabus'>('lms');
  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;

  const courses = db.lmsCourses.filter((c) => unitMatch(c.unit));
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || db.lmsCourses[0]?.id || '');
  const activeCourse: LmsCourse | undefined =
    courses.find((c) => c.id === selectedCourseId) || courses[0];

  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingReminders = useMemo(
    () => evaluateStudentExamTaskReminders(db, todayStr, 7, activeUnit),
    [db, todayStr, activeUnit]
  );

  // Exam runner state
  const [runningExamId, setRunningExamId] = useState<string | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, string | number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [examScoreMsg, setExamScoreMsg] = useState('');
  const [lmsNotice, setLmsNotice] = useState('');

  // Assignment submission & creation
  const [asgAnswer, setAsgAnswer] = useState('');
  const [newAsgTitle, setNewAsgTitle] = useState('');
  const [newAsgDueDate, setNewAsgDueDate] = useState('2026-12-11');
  const [newAsgDesc, setNewAsgDesc] = useState('');
  const [forumMsg, setForumMsg] = useState('');

  // Teacher add syllabus / material
  const [sylSubjectId, setSylSubjectId] = useState(db.subjects[0]?.id || '');
  const [sylClassId, setSylClassId] = useState(db.classrooms[0]?.id || '');
  const [sylComp, setSylComp] = useState('');
  const [sylTopic, setSylTopic] = useState('');

  const [matTitle, setMatTitle] = useState('');
  const [matType, setMatType] = useState<'PDF' | 'VIDEO' | 'SLIDE' | 'BERKAS'>('PDF');
  const [matSummary, setMatSummary] = useState('');

  useEffect(() => {
    if (!runningExamId || secondsLeft <= 0) return;
    const timer = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [runningExamId, secondsLeft]);

  function startExam(exam: LmsCourse['exams'][number]) {
    setRunningExamId(exam.id);
    setExamAnswers({});
    setExamScoreMsg('');
    setSecondsLeft(exam.durationMinutes * 60);
  }

  async function submitExam(courseId: string, examId: string) {
    const res = await apiRequest<{ totalScore: number; objectiveScore: number }>(
      `/api/lms/courses/${courseId}/exams/${examId}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ answers: examAnswers }),
      }
    );
    setRunningExamId(null);
    setExamScoreMsg(`Ujian selesai! Nilai otomatis: ${res.totalScore} (otomatis mengalir ke Modul 5 Nilai & Rapor).`);
    onRefresh();
  }

  async function submitAssignment(courseId: string, asgId: string) {
    if (!asgAnswer.trim()) return;
    await apiRequest(`/api/lms/courses/${courseId}/assignments/${asgId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answerText: asgAnswer }),
    });
    setAsgAnswer('');
    onRefresh();
  }

  async function postForum(e: FormEvent) {
    e.preventDefault();
    if (!activeCourse || !forumMsg.trim()) return;
    await apiRequest(`/api/lms/courses/${activeCourse.id}/forum`, {
      method: 'POST',
      body: JSON.stringify({ message: forumMsg }),
    });
    setForumMsg('');
    onRefresh();
  }

  async function addSyllabus(e: FormEvent) {
    e.preventDefault();
    const cls = db.classrooms.find((c) => c.id === sylClassId);
    await apiRequest('/api/syllabus', {
      method: 'POST',
      body: JSON.stringify({
        unit: cls?.unit || 'SD',
        subjectId: sylSubjectId,
        classId: sylClassId,
        meetingNumber: db.syllabus.length + 1,
        competency: sylComp,
        topic: sylTopic,
        durationMinutes: 90,
      }),
    });
    setSylComp('');
    setSylTopic('');
    onRefresh();
  }

  async function addMaterial(e: FormEvent) {
    e.preventDefault();
    if (!activeCourse) return;
    await apiRequest(`/api/lms/courses/${activeCourse.id}/materials`, {
      method: 'POST',
      body: JSON.stringify({
        title: matTitle,
        type: matType,
        urlOrSummary: matSummary,
      }),
    });
    setMatTitle('');
    setMatSummary('');
    onRefresh();
  }

  async function addAssignment(e: FormEvent) {
    e.preventDefault();
    if (!activeCourse) return;
    await apiRequest(`/api/lms/courses/${activeCourse.id}/assignments`, {
      method: 'POST',
      body: JSON.stringify({
        title: newAsgTitle,
        dueDate: newAsgDueDate,
        description: newAsgDesc,
        notifyStudents: true,
      }),
    });
    setNewAsgTitle('');
    setNewAsgDesc('');
    setLmsNotice('Tugas baru berhasil dibuat dan notifikasi push pengingat otomatis dikirim ke siswa.');
    onRefresh();
  }

  async function dispatchLmsReminders() {
    const res = await apiRequest<{ sentPushCount: number; sentEmailCount: number }>('/api/reminders/dispatch', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'EXAM_TASK',
        unit: activeUnit,
        channels: ['PUSH', 'EMAIL'],
        windowDays: 7,
        refDate: todayStr,
      }),
    });
    setLmsNotice(`Pengingat jadwal ujian & tugas terkirim: ${res.sentPushCount} push dan ${res.sentEmailCount} email ke siswa.`);
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 18 & 19 · Silabus Terhubung ke Jurnal Kelas, LMS & Modul Nilai</p>
          <h1 className="text-2xl font-bold text-slate-900">Silabus, Evaluasi & Learning Management System (LMS)</h1>
        </div>
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('lms')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'lms' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Kursus & Ujian LMS
          </button>
          <button
            type="button"
            onClick={() => setTab('silabus')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'silabus' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Silabus & Ketuntasan KD
          </button>
        </div>
      </div>

      {lmsNotice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {lmsNotice}
        </div>
      )}

      {upcomingReminders.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-950">
              <BellRing className="h-4 w-4 text-amber-700" />
              <span>
                Pengingat Tenggat Tugas & Jadwal Ujian ({upcomingReminders.length})
              </span>
            </div>
            {['GURU', 'WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(user.role) && (
              <button
                type="button"
                onClick={dispatchLmsReminders}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                Kirim Pengingat Ujian/Tugas (Push & Email)
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {upcomingReminders.slice(0, 4).map((rem) => (
              <div key={rem.id} className="px-3 py-2 bg-white/80 border border-amber-200/80 rounded-lg flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{rem.itemTitle}</p>
                  <p className="text-[11px] text-slate-600 truncate">
                    {rem.studentName} · {rem.subjectName} · {rem.dueDate}
                  </p>
                </div>
                <span className="font-mono font-bold text-amber-900 shrink-0">
                  {formatReminderCountdownLabel(rem.daysRemaining)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'lms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Course List */}
          <div className="lg:col-span-4 space-y-3">
            {courses.map((c) => {
              const cls = db.classrooms.find((cl) => cl.id === c.classId);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCourseId(c.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    activeCourse?.id === c.id
                      ? 'bg-emerald-950 text-white border-emerald-950'
                      : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className={`text-[11px] ${activeCourse?.id === c.id ? 'text-emerald-200' : 'text-slate-500'}`}>
                    Unit {c.unit} · {cls?.name || '-'}
                  </p>
                  <p className="text-sm font-bold mt-0.5">{c.title}</p>
                  <p className={`mt-1 ${activeCourse?.id === c.id ? 'text-emerald-100' : 'text-slate-600'}`}>
                    {c.materials.length} materi · {c.assignments.length} tugas · {c.exams.length} ujian
                  </p>
                </button>
              );
            })}
          </div>

          {/* Course Detail */}
          {activeCourse ? (
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-slate-500 font-mono">Unit {activeCourse.unit}</p>
                    <h2 className="text-lg font-bold text-slate-900">{activeCourse.title}</h2>
                    <p className="text-slate-600 mt-1">{activeCourse.description}</p>
                  </div>
                  {activeCourse.liveSessionUrl && (
                    <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 shrink-0">
                      <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Video className="h-3.5 w-3.5 text-emerald-800" />
                        Sesi Langsung Eksternal
                      </p>
                      <p className="text-slate-500 mt-0.5">{activeCourse.liveSessionSchedule}</p>
                      <a
                        href={activeCourse.liveSessionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block mt-1.5 font-semibold text-emerald-800 underline"
                      >
                        Buka Tautan Pertemuan
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {examScoreMsg && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">{examScoreMsg}</div>
              )}

              {/* Materials */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-emerald-800" />
                  <h3 className="text-sm font-bold text-slate-900">Materi Multimedia & Pelacakan Kemajuan</h3>
                </div>
                <div className="space-y-2">
                  {activeCourse.materials.map((m) => (
                    <div key={m.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">[{m.type}] {m.title}</p>
                        <p className="text-slate-600">{m.urlOrSummary}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">Dibuka oleh {m.openedByStudentIds.length} siswa</p>
                      </div>
                      {user.role === 'SISWA' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/lms/courses/${activeCourse.id}/materials/${m.id}/open`, { method: 'POST' });
                            onRefresh();
                          }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded-md font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Tandai Selesai Baca
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {['GURU', 'WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(user.role) && (
                  <form onSubmit={addMaterial} className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input required value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder="Judul materi baru" className="px-3 py-2 border border-slate-300 rounded-lg" />
                    <select value={matType} onChange={(e) => setMatType(e.target.value as typeof matType)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="PDF">PDF</option>
                      <option value="VIDEO">Video</option>
                      <option value="SLIDE">Slide</option>
                      <option value="BERKAS">Berkas Unduhan</option>
                    </select>
                    <button type="submit" className="px-3 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                      Tambah Materi
                    </button>
                    <input required value={matSummary} onChange={(e) => setMatSummary(e.target.value)} placeholder="Ringkasan atau tautan materi" className="sm:col-span-3 px-3 py-2 border border-slate-300 rounded-lg" />
                  </form>
                )}
              </div>

              {/* Assignments */}
              {(activeCourse.assignments.length > 0 || ['GURU', 'WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(user.role)) && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">Tugas Online (Nilai Mengalir ke Modul 5)</h3>
                  {activeCourse.assignments.map((asg) => (
                    <div key={asg.id} className="p-4 border border-slate-200 rounded-lg space-y-3">
                      <div className="flex justify-between">
                        <p className="font-bold text-slate-900">{asg.title}</p>
                        <span className="font-mono text-slate-500">Tenggat: {asg.dueDate}</span>
                      </div>
                      <p className="text-slate-600">{asg.description}</p>
                      {user.role === 'SISWA' && (
                        <div className="flex gap-2">
                          <input
                            value={asgAnswer}
                            onChange={(e) => setAsgAnswer(e.target.value)}
                            placeholder="Ketik jawaban tugas Anda..."
                            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => submitAssignment(activeCourse.id, asg.id)}
                            className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
                          >
                            Kumpulkan
                          </button>
                        </div>
                      )}
                      {asg.submissions.map((sub) => {
                        const st = db.students.find((s) => s.id === sub.studentId);
                        return (
                          <div key={sub.studentId} className="p-2.5 bg-slate-50 rounded border border-slate-200 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-slate-900">{st?.name || sub.studentId}</p>
                              <p className="text-slate-600">{sub.answerText}</p>
                            </div>
                            <span className="font-mono font-bold text-emerald-800 shrink-0">
                              {sub.score !== undefined ? `Nilai: ${sub.score}` : 'Belum dinilai'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}

                  {['GURU', 'WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(user.role) && (
                    <form onSubmit={addAssignment} className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        required
                        value={newAsgTitle}
                        onChange={(e) => setNewAsgTitle(e.target.value)}
                        placeholder="Judul tugas baru"
                        className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <input
                        type="date"
                        required
                        value={newAsgDueDate}
                        onChange={(e) => setNewAsgDueDate(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                      <input
                        value={newAsgDesc}
                        onChange={(e) => setNewAsgDesc(e.target.value)}
                        placeholder="Instruksi singkat tugas (otomatis kirim notifikasi siswa)..."
                        className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <button type="submit" className="px-3 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                        Buat Tugas & Notifikasi
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Exams */}
              {activeCourse.exams.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">Ujian Online (Timer & Nilai Otomatis PG)</h3>
                  {activeCourse.exams.map((exm) => (
                    <div key={exm.id} className="p-4 border border-slate-200 rounded-lg space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-bold text-slate-900">{exm.title}</p>
                          <p className="text-slate-500 font-mono">{exm.questions.length} soal · Durasi {exm.durationMinutes} menit</p>
                        </div>
                        {runningExamId === exm.id ? (
                          <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-800">
                            <Clock className="h-4 w-4" />
                            {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                          </span>
                        ) : (
                          user.role === 'SISWA' && (
                            <button
                              type="button"
                              onClick={() => startExam(exm)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              Mulai Ujian
                            </button>
                          )
                        )}
                      </div>

                      {runningExamId === exm.id && (
                        <div className="space-y-4 pt-3 border-t border-slate-200">
                          {exm.questions.map((q, qi) => (
                            <div key={q.id} className="space-y-2">
                              <p className="font-semibold text-slate-900">{qi + 1}. {q.prompt} ({q.points} poin)</p>
                              {q.options?.map((opt, oi) => (
                                <label key={opt} className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={q.id}
                                    checked={examAnswers[q.id] === oi}
                                    onChange={() => setExamAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                                  />
                                  {opt}
                                </label>
                              ))}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => submitExam(activeCourse.id, exm.id)}
                            className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
                          >
                            Kirim Jawaban Ujian
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Forum */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-emerald-800" />
                  <h3 className="text-sm font-bold text-slate-900">Forum Diskusi Kelas</h3>
                </div>
                <div className="space-y-2">
                  {activeCourse.forumPosts.map((fp) => (
                    <div key={fp.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="font-semibold text-slate-900">{fp.authorName}</p>
                      <p className="text-slate-700 mt-0.5">{fp.message}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={postForum} className="flex gap-2">
                  <input
                    value={forumMsg}
                    onChange={(e) => setForumMsg(e.target.value)}
                    placeholder="Tulis pertanyaan atau diskusi materi..."
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                  />
                  <button type="submit" className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer">
                    Kirim
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 text-slate-500">
              Belum ada kursus LMS aktif untuk unit yang dipilih.
            </div>
          )}
        </div>
      )}

      {tab === 'silabus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {['GURU', 'WALI_KELAS', 'KEPALA_UNIT', 'YAYASAN'].includes(user.role) && (
            <form onSubmit={addSyllabus} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-slate-900">Tambah Silabus & Rencana Pertemuan</h2>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kelas</label>
                <select value={sylClassId} onChange={(e) => setSylClassId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.classrooms.map((c) => (
                    <option key={c.id} value={c.id}>[{c.unit}] {c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mata Pelajaran</label>
                <select value={sylSubjectId} onChange={(e) => setSylSubjectId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.subjects.map((s) => (
                    <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kompetensi Dasar / Tujuan</label>
                <input required value={sylComp} onChange={(e) => setSylComp(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Materi Pertemuan</label>
                <input required value={sylTopic} onChange={(e) => setSylTopic(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
                Simpan Silabus
              </button>
            </form>
          )}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {db.syllabus.filter((s) => unitMatch(s.unit)).map((syl) => {
              const subj = db.subjects.find((sb) => sb.id === syl.subjectId);
              const cls = db.classrooms.find((c) => c.id === syl.classId);
              return (
                <div key={syl.id} className="p-5 space-y-1">
                  <p className="font-mono text-slate-500">Pertemuan {syl.meetingNumber} · [{syl.unit}] {cls?.name} · {subj?.name} ({syl.durationMinutes} menit)</p>
                  <p className="text-sm font-bold text-slate-900">{syl.topic}</p>
                  <p className="text-slate-600">{syl.competency}</p>
                  {syl.teachingDocName && <p className="text-emerald-800 font-mono">Perangkat ajar: {syl.teachingDocName}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
