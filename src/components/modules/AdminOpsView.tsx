import { useState, type FormEvent } from 'react';
import { HeartPulse, Printer, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { ModuleKey, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';
import { QrCodeCanvas } from '../QrCodeCanvas';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';
import { UploadField, type UploadedFile } from '../UploadField';

interface AdminOpsViewProps {
  section: Extract<ModuleKey, 'alumni' | 'surat' | 'buku_tamu' | 'uks' | 'kartu_siswa'>;
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
  onPrint: (doc: PrintableDoc) => void;
}

export function AdminOpsView({ section, user, db, activeUnit, onRefresh, onPrint }: AdminOpsViewProps) {
  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const [listSearch, setListSearch] = useState('');
  const q = listSearch.trim().toLowerCase();
  const matchQ = (text: string) => !q || text.toLowerCase().includes(q);
  const alumniList = db.alumni.filter((a) => unitMatch(a.unit) && matchQ(`${a.name} ${a.institutionName} ${a.graduationYear} ${a.pathway}`));
  const alumniPg = usePagination(alumniList, `${listSearch}|${activeUnit}|alumni`);
  const lettersList = db.letters.filter((l) => unitMatch(l.unit) && matchQ(`${l.subject} ${l.counterparty} ${l.letterNumber}`));
  const lettersPg = usePagination(lettersList, `${listSearch}|${activeUnit}|surat`);
  const guestList = db.guestbook.filter((g) => unitMatch(g.unit) && matchQ(`${g.visitorName} ${g.organization} ${g.purpose}`));
  const guestPg = usePagination(guestList, `${listSearch}|${activeUnit}|tamu`);
  const uksList = db.uksVisits.filter((v) => {
    const st = db.students.find((s) => s.id === v.studentId);
    return matchQ(`${st?.name || ''} ${v.complaint} ${v.treatment}`);
  });
  const uksPg = usePagination(uksList, `${listSearch}|uks`);
  const cardList = db.students.filter((s) => s.status === 'AKTIF' && unitMatch(s.unit) && matchQ(`${s.name} ${s.nis}`));
  const cardPg = usePagination(cardList, `${listSearch}|${activeUnit}|kartu`, 12);
  const [letterAttachment, setLetterAttachment] = useState<UploadedFile | null>(null);

  // Surat form
  const [direction, setDirection] = useState<'MASUK' | 'KELUAR'>('KELUAR');
  const [letterUnit, setLetterUnit] = useState<UnitCode>('SD');
  const [counterparty, setCounterparty] = useState('');
  const [subject, setSubject] = useState('');
  const [fileSummary, setFileSummary] = useState('');
  const [dispTo, setDispTo] = useState('Kepala Unit SD');
  const [dispDeadline, setDispDeadline] = useState('2026-12-12');

  // Guestbook form
  const [gVisitor, setGVisitor] = useState('');
  const [gOrg, setGOrg] = useState('');
  const [gPurpose, setGPurpose] = useState('');
  const [gTarget, setGTarget] = useState('');

  // UKS form
  const [uStudentId, setUStudentId] = useState(db.students[0]?.id || '');
  const [uComplaint, setUComplaint] = useState('');
  const [uTemp, setUTemp] = useState('36.6 °C');
  const [uBp, setUBp] = useState('105/70 mmHg');
  const [uTreatment, setUTreatment] = useState('');
  const [uMedicine, setUMedicine] = useState('');
  const [uReferred, setUReferred] = useState(false);

  async function handleSaveLetter(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/letters', {
      method: 'POST',
      body: JSON.stringify({
        direction,
        unit: letterUnit,
        counterparty,
        subject,
        fileSummary,
        dispositionTo: direction === 'MASUK' ? dispTo : undefined,
        dispositionDeadline: direction === 'MASUK' ? dispDeadline : undefined,
        attachment: letterAttachment ? { name: letterAttachment.name, size: letterAttachment.size, dataUrl: letterAttachment.dataUrl } : undefined,
      }),
    });
    setCounterparty('');
    setSubject('');
    setFileSummary('');
    setLetterAttachment(null);
    onRefresh();
  }

  async function handleAddGuest(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/guestbook', {
      method: 'POST',
      body: JSON.stringify({
        unit: activeUnit === 'ALL' ? 'SD' : activeUnit,
        visitorName: gVisitor,
        organization: gOrg,
        purpose: gPurpose,
        targetPerson: gTarget,
      }),
    });
    setGVisitor('');
    setGOrg('');
    setGPurpose('');
    setGTarget('');
    onRefresh();
  }

  async function handleAddUks(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/uks', {
      method: 'POST',
      body: JSON.stringify({
        studentId: uStudentId,
        complaint: uComplaint,
        temperature: uTemp,
        bloodPressure: uBp,
        treatment: uTreatment,
        medicine: uMedicine,
        referred: uReferred,
        referralNote: uReferred ? uTreatment : undefined,
      }),
    });
    setUComplaint('');
    setUTreatment('');
    setUMedicine('');
    onRefresh();
  }

  if (section === 'alumni') {
    const alumni = alumniList;
    return (
      <div className="space-y-6 text-xs">
        <div>
          <p className="text-slate-500">Modul 11 · Terbentuk Otomatis Saat Siswa Lulus</p>
          <h1 className="text-2xl font-bold text-slate-900">Database Alumni & Tracer Study</h1>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {(['KULIAH', 'MONDOK', 'BEKERJA', 'LANJUT_JENJANG'] as const).map((pw) => (
            <div key={pw} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-slate-500">{pw.replace('_', ' ')}</p>
              <p className="text-xl font-bold font-mono tabular-nums mt-1">{alumni.filter((a) => a.pathway === pw).length}</p>
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <SearchInput value={listSearch} onChange={setListSearch} placeholder="Cari nama alumni atau institusi..." ariaLabel="Cari alumni" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">Nama Alumni</th>
                <th className="px-4 py-3 text-left font-semibold">Unit & Lulus</th>
                <th className="px-4 py-3 text-left font-semibold">Jalur Tracer</th>
                <th className="px-5 py-3 text-left font-semibold">Institusi / Tempat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alumniPg.pageItems.map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3 font-semibold text-slate-900">{a.name}</td>
                  <td className="px-4 py-3 font-mono">{a.unit} · {a.graduationYear}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Tracer ${a.name}`}
                      value={a.pathway}
                      onChange={async (e) => {
                        await apiRequest(`/api/alumni/${a.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ pathway: e.target.value }),
                        });
                        onRefresh();
                      }}
                      className="px-2 py-1 border border-slate-300 rounded bg-white"
                    >
                      <option value="KULIAH">Kuliah</option>
                      <option value="MONDOK">Mondok</option>
                      <option value="BEKERJA">Bekerja</option>
                      <option value="LANJUT_JENJANG">Lanjut Jenjang</option>
                    </select>
                  </td>
                  <td className="px-5 py-3 text-slate-700">{a.institutionName}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationBar pg={alumniPg} label="alumni" />
        </div>
      </div>
    );
  }

  if (section === 'surat') {
    return (
      <div className="space-y-6 text-xs">
        <div>
          <p className="text-slate-500">Modul 12 · Surat Masuk, Disposisi & Surat Keluar Bernomor Otomatis</p>
          <h1 className="text-2xl font-bold text-slate-900">Surat Menyurat & Pengarsipan</h1>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveLetter} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Catat / Buat Surat</h2>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jenis</label>
                <select value={direction} onChange={(e) => setDirection(e.target.value as 'MASUK' | 'KELUAR')} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="KELUAR">Surat Keluar</option>
                  <option value="MASUK">Surat Masuk</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit</label>
                <select value={letterUnit} onChange={(e) => setLetterUnit(e.target.value as UnitCode)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="TK">TK</option>
                  <option value="SD">SD</option>
                  <option value="SMP">SMP</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{direction === 'MASUK' ? 'Pengirim' : 'Tujuan Surat'}</label>
              <input required value={counterparty} onChange={(e) => setCounterparty(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Perihal</label>
              <input required value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Ringkasan / Isi Surat</label>
              <textarea required rows={3} value={fileSummary} onChange={(e) => setFileSummary(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            {direction === 'MASUK' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Disposisi ke</label>
                  <input value={dispTo} onChange={(e) => setDispTo(e.target.value)} className="w-full px-2 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tenggat</label>
                  <input type="date" value={dispDeadline} onChange={(e) => setDispDeadline(e.target.value)} className="w-full px-2 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>
            )}
            <UploadField
              label="Lampiran Pindaian Surat (opsional)"
              accept=".pdf,image/*"
              hint="PDF/gambar maks. 1,5 MB; tersimpan di browser pada mode prototipe."
              previewUrl={letterAttachment?.dataUrl}
              fileName={letterAttachment?.name}
              onSelect={setLetterAttachment}
              onClear={() => setLetterAttachment(null)}
            />
            <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Simpan & Arsipkan
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="p-3 flex justify-end">
              <SearchInput value={listSearch} onChange={setListSearch} placeholder="Cari perihal, pengirim/tujuan, nomor..." ariaLabel="Cari surat" />
            </div>
            {lettersPg.pageItems.map((l) => (
              <div key={l.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-slate-500">{l.direction} · {l.letterNumber} · {l.date}</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{l.subject}</p>
                  <p className="text-slate-600">{l.counterparty}</p>
                  {l.attachment && (
                    <a href={l.attachment.dataUrl} download={l.attachment.name} className="text-emerald-800 font-medium underline">
                      Unduh lampiran: {l.attachment.name}
                    </a>
                  )}
                  {l.dispositionTo && (
                    <p className="text-amber-800 mt-1">
                      Disposisi ke {l.dispositionTo} (Tenggat {l.dispositionDeadline}) · {l.dispositionStatus}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {l.direction === 'MASUK' && l.dispositionStatus !== 'SELESAI' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/letters/${l.id}/disposition`, {
                          method: 'PATCH',
                          body: JSON.stringify({ dispositionStatus: 'SELESAI' }),
                        });
                        onRefresh();
                      }}
                      className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
                    >
                      Selesaikan Disposisi
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onPrint({ type: 'SURAT', letter: l })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak PDF
                  </button>
                </div>
              </div>
            ))}
            <PaginationBar pg={lettersPg} label="surat" />
          </div>
        </div>
      </div>
    );
  }

  if (section === 'buku_tamu') {
    return (
      <div className="space-y-6 text-xs">
        <div>
          <p className="text-slate-500">Modul 13 · Pencatatan Kunjungan per Unit & Rekap Yayasan</p>
          <h1 className="text-2xl font-bold text-slate-900">Buku Tamu Digital</h1>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleAddGuest} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Catat Tamu Baru</h2>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Tamu</label>
              <input required value={gVisitor} onChange={(e) => setGVisitor(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Instansi</label>
              <input value={gOrg} onChange={(e) => setGOrg(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Orang yang Dituju</label>
              <input required value={gTarget} onChange={(e) => setGTarget(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Keperluan</label>
              <input required value={gPurpose} onChange={(e) => setGPurpose(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Catat Jam Datang
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="p-3 flex justify-end">
              <SearchInput value={listSearch} onChange={setListSearch} placeholder="Cari nama tamu atau keperluan..." ariaLabel="Cari buku tamu" />
            </div>
            {guestPg.pageItems.map((g) => (
              <div key={g.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-slate-500">Unit {g.unit} · Datang {g.checkInTime.replace('T', ' ').slice(0, 16)}</p>
                  <p className="text-sm font-bold text-slate-900">{g.visitorName} ({g.organization})</p>
                  <p className="text-slate-600">Keperluan: {g.purpose} → {g.targetPerson}</p>
                </div>
                {g.checkOutTime ? (
                  <span className="font-mono text-slate-500">Pulang {g.checkOutTime.slice(11, 16)}</span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/guestbook/${g.id}/checkout`, { method: 'PATCH' });
                      onRefresh();
                    }}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                  >
                    Catat Pulang
                  </button>
                )}
              </div>
            ))}
            <PaginationBar pg={guestPg} label="tamu" />
          </div>
        </div>
      </div>
    );
  }

  if (section === 'uks') {
    const canWriteUks = Boolean(user.isUksOfficer || user.role === 'YAYASAN' || user.role === 'WALI_KELAS');
    return (
      <div className="space-y-6 text-xs">
        <div>
          <p className="text-slate-500">Modul 14 · Privasi Ketat: Hanya Petugas UKS, Wali Kelas & Orang Tua Siswa Terkait</p>
          <h1 className="text-2xl font-bold text-slate-900">Kesehatan Siswa (UKS)</h1>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canWriteUks && (
            <form onSubmit={handleAddUks} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
              <div className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-rose-700" />
                <h2 className="text-sm font-bold text-slate-900">Catat Kunjungan UKS</h2>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Siswa</label>
                <select value={uStudentId} onChange={(e) => setUStudentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {db.students.filter((s) => unitMatch(s.unit)).map((s) => (
                    <option key={s.id} value={s.id}>[{s.unit}] {s.name} (Gol. Darah {s.bloodType})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Keluhan</label>
                <input required value={uComplaint} onChange={(e) => setUComplaint(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Suhu Tubuh</label>
                  <input value={uTemp} onChange={(e) => setUTemp(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tekanan Darah</label>
                  <input value={uBp} onChange={(e) => setUBp(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Penanganan</label>
                <input required value={uTreatment} onChange={(e) => setUTreatment(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Obat Diberikan</label>
                <input value={uMedicine} onChange={(e) => setUMedicine(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={uReferred} onChange={(e) => setUReferred(e.target.checked)} />
                Rujuk & kirim pemberitahuan penting ke Orang Tua
              </label>
              <button type="submit" className="w-full py-2 bg-rose-700 text-white font-semibold rounded-lg cursor-pointer">
                Simpan Rekam UKS
              </button>
            </form>
          )}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="p-3 flex justify-end">
              <SearchInput value={listSearch} onChange={setListSearch} placeholder="Cari siswa atau keluhan..." ariaLabel="Cari kunjungan UKS" />
            </div>
            {uksPg.pageItems.map((v) => {
              const st = db.students.find((s) => s.id === v.studentId);
              return (
                <div key={v.id} className="p-5 space-y-1">
                  <p className="font-mono text-slate-500">{v.date} · Suhu {v.temperature} · TD {v.bloodPressure}</p>
                  <p className="text-sm font-bold text-slate-900">{st?.name || v.studentId} (Darurat: {st?.emergencyContact})</p>
                  <p className="text-slate-700">Keluhan: {v.complaint} — Penanganan: {v.treatment} ({v.medicine})</p>
                  {v.allergyNote && <p className="text-rose-700 font-semibold">Catatan Khusus/Alergi: {v.allergyNote}</p>}
                </div>
              );
            })}
            <PaginationBar pg={uksPg} label="kunjungan UKS" />
          </div>
        </div>
      </div>
    );
  }

  // Kartu Siswa (Modul 16)
  const cardStudents = db.students.filter((s) => s.status === 'AKTIF' && unitMatch(s.unit)); // untuk cetak massal semua kartu
  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-slate-500">Modul 16 · Token QR Unik Tanpa Data Pribadi & Cetak Massal PDF</p>
          <h1 className="text-2xl font-bold text-slate-900">Kartu Siswa Digital & Kode QR</h1>
        </div>
        <button
          type="button"
          onClick={() => onPrint({ type: 'KARTU_SISWA', students: cardStudents, classrooms: db.classrooms })}
          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="h-4 w-4" />
          Cetak Massal ({cardStudents.length} Kartu PDF)
        </button>
      </div>

      <div className="flex justify-end">
        <SearchInput value={listSearch} onChange={setListSearch} placeholder="Cari nama atau NIS siswa..." ariaLabel="Cari kartu siswa" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cardPg.pageItems.map((st) => {
          const cls = db.classrooms.find((c) => c.id === st.classId);
          return (
            <div key={st.id} className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
              {st.photoUrl && (
                <img src={st.photoUrl} alt={`Foto ${st.name}`} className="h-14 w-11 rounded object-cover border border-slate-200 shrink-0" />
              )}
              <div className="space-y-1 min-w-0 flex-1">
                <p className="text-slate-500 font-mono">Unit {st.unit} · {cls?.name || '-'} · NIS {st.nis}</p>
                <p className="text-base font-bold text-slate-900 truncate">{st.name}</p>
                <p className="font-mono text-[11px] text-slate-500 truncate">Token QR: {st.qrToken}</p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onPrint({ type: 'KARTU_SISWA', students: [st], classrooms: db.classrooms })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="h-3 w-3 shrink-0" />
                    Cetak Kartu
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/cards/${st.id}/reissue`, { method: 'POST' });
                      onRefresh();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-amber-300 text-amber-800 rounded-md font-semibold hover:bg-amber-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3 w-3 shrink-0" />
                    Terbitkan Ulang QR
                  </button>
                </div>
              </div>
              <QrCodeCanvas value={st.qrToken} size={92} label={`QR ${st.name}`} />
            </div>
          );
        })}
      </div>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <PaginationBar pg={cardPg} label="kartu siswa" />
      </div>
    </div>
  );
}
