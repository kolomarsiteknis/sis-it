import { useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardList, Globe, Plus, Store, UserCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { PpdbApplicant, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';

interface PpdbViewProps {
  user?: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

const PHYSICAL_DOC_OPTIONS = [
  'Formulir Fisik TU',
  'Fotokopi Akta Kelahiran',
  'Fotokopi KK',
  'Pas Foto 3x4',
  'Rapor / SKL Asal',
];

export function PpdbView({ user, db, activeUnit, onRefresh }: PpdbViewProps) {
  const unitFilter = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const allUnitApplicants = db.ppdbApplicants.filter((a) => unitFilter(a.unit));
  const waves = db.ppdbWaves.filter((w) => unitFilter(w.unit));

  const [channelFilter, setChannelFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [applicantSearch, setApplicantSearch] = useState('');
  const [showOfflineForm, setShowOfflineForm] = useState(false);

  const defaultUnit: UnitCode = activeUnit === 'ALL' ? (user?.units[0] || 'SD') : activeUnit;
  const [offUnit, setOffUnit] = useState<UnitCode>(defaultUnit);
  const [offWaveId, setOffWaveId] = useState(
    db.ppdbWaves.find((w) => w.unit === defaultUnit)?.id || db.ppdbWaves[0]?.id || ''
  );
  const [studentName, setStudentName] = useState('');
  const [gender, setGender] = useState<'L' | 'P'>('L');
  const [birthDate, setBirthDate] = useState('2019-05-10');
  const [originSchool, setOriginSchool] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [address, setAddress] = useState('');
  const [physicalDocs, setPhysicalDocs] = useState<string[]>(['Formulir Fisik TU', 'Fotokopi Akta Kelahiran', 'Fotokopi KK']);
  const [docsComplete, setDocsComplete] = useState(true);
  const [selectionDate, setSelectionDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const applicants = allUnitApplicants.filter((a) => {
    const ch = a.registrationChannel || 'ONLINE';
    if (channelFilter !== 'ALL' && ch !== channelFilter) return false;
    if (!applicantSearch.trim()) return true;
    return `${a.studentName} ${a.registrationNumber} ${a.parentName} ${a.originSchool} ${a.decisionStatus}`
      .toLowerCase()
      .includes(applicantSearch.trim().toLowerCase());
  });
  const applicantPg = usePagination(applicants, `${applicantSearch}|${channelFilter}|${activeUnit}`);

  const onlineCount = allUnitApplicants.filter((a) => (a.registrationChannel || 'ONLINE') === 'ONLINE').length;
  const offlineCount = allUnitApplicants.filter((a) => a.registrationChannel === 'OFFLINE').length;
  const acceptedCount = allUnitApplicants.filter((a) => a.decisionStatus === 'DITERIMA').length;

  const allowedUnitsForOffline: UnitCode[] =
    user && user.role !== 'YAYASAN' ? user.units : (['TK', 'SD', 'SMP'] as UnitCode[]);

  async function updateApplicant(app: PpdbApplicant, patch: Record<string, unknown>) {
    await apiRequest(`/api/ppdb/applicants/${app.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    onRefresh();
  }

  function handleUnitChange(nextUnit: UnitCode) {
    setOffUnit(nextUnit);
    const matchingWave = db.ppdbWaves.find((w) => w.unit === nextUnit);
    if (matchingWave) setOffWaveId(matchingWave.id);
  }

  function togglePhysicalDoc(doc: string) {
    setPhysicalDocs((prev) => (prev.includes(doc) ? prev.filter((d) => d !== doc) : [...prev, doc]));
  }

  async function handleCreateOffline(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setNotice('');
    setErrorMsg('');
    try {
      const created = await apiRequest<PpdbApplicant>('/api/ppdb/offline', {
        method: 'POST',
        body: JSON.stringify({
          unit: offUnit,
          waveId: offWaveId,
          studentName,
          gender,
          birthDate,
          originSchool,
          parentName,
          parentPhone,
          parentEmail,
          address,
          physicalDocs,
          docsComplete,
          selectionDate: selectionDate || undefined,
        }),
      });
      setStudentName('');
      setOriginSchool('');
      setParentName('');
      setParentPhone('');
      setParentEmail('');
      setAddress('');
      setSelectionDate('');
      setShowOfflineForm(false);
      setNotice(`Pendaftar offline ${created.studentName} berhasil dicatat dengan nomor ${created.registrationNumber}.`);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pendaftaran offline.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 3 · Pendaftaran Online & Loket Offline TU → Siswa Aktif</p>
          <h1 className="text-2xl font-bold text-slate-900">PPDB Online & Offline</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowOfflineForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          {showOfflineForm ? 'Tutup Form Offline' : 'Daftar PPDB Offline (Loket TU)'}
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}

      {/* Offline Registration Form */}
      {showOfflineForm && (
        <form onSubmit={handleCreateOffline} className="bg-white border border-emerald-200 rounded-xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-emerald-800" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Pendaftaran Offline / Walk-In Loket TU</h2>
                <p className="text-xs text-slate-500">
                  Untuk calon wali murid yang datang langsung ke sekolah menyerahkan berkas fisik.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unit Tujuan</label>
              <select
                value={offUnit}
                onChange={(e) => handleUnitChange(e.target.value as UnitCode)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {allowedUnitsForOffline.map((u) => (
                  <option key={u} value={u}>Unit {u}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Gelombang</label>
              <select
                value={offWaveId}
                onChange={(e) => setOffWaveId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {db.ppdbWaves
                  .filter((w) => w.unit === offUnit)
                  .map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Calon Siswa *</label>
              <input
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="cth. Ahmad Zidan"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Jenis Kelamin & Tgl Lahir</label>
              <div className="flex gap-2">
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'L' | 'P')}
                  className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="L">L</option>
                  <option value="P">P</option>
                </select>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="flex-1 px-2.5 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Asal Sekolah / TK</label>
              <input
                value={originSchool}
                onChange={(e) => setOriginSchool(e.target.value)}
                placeholder="cth. TKIT Permata"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Orang Tua / Wali *</label>
              <input
                required
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="Nama ayah/ibu"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">No. HP / WhatsApp *</label>
              <input
                required
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Email Orang Tua (Opsional)</label>
              <input
                type="email"
                value={parentEmail}
                onChange={(e) => setParentEmail(e.target.value)}
                placeholder="email@contoh.id"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Alamat Domisili</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Alamat lengkap calon siswa"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jadwal Observasi / Seleksi (Opsional)</label>
              <input
                value={selectionDate}
                onChange={(e) => setSelectionDate(e.target.value)}
                placeholder="cth. 2026-12-18 09:00"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block font-medium text-slate-700">Checklist Berkas Fisik Diterima di Loket TU</span>
            <div className="flex flex-wrap gap-3">
              {PHYSICAL_DOC_OPTIONS.map((doc) => (
                <label key={doc} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={physicalDocs.includes(doc)}
                    onChange={() => togglePhysicalDoc(doc)}
                  />
                  {doc}
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={docsComplete}
                onChange={(e) => setDocsComplete(e.target.checked)}
              />
              Tandai berkas fisik sudah LENGKAP diverifikasi di loket
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Pendaftar Offline'}
            </button>
          </div>
        </form>
      )}

      {/* KPI Channel Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Pendaftar</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{allUnitApplicants.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Jalur Online</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-800 mt-1">{onlineCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Jalur Offline (Loket TU)</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">{offlineCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Diterima (Siswa Aktif)</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">{acceptedCount}</p>
        </div>
      </div>

      {/* Rekap per gelombang */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {waves.map((w) => {
          const waveApps = db.ppdbApplicants.filter((a) => a.waveId === w.id);
          const count = waveApps.length;
          const waveOffline = waveApps.filter((a) => a.registrationChannel === 'OFFLINE').length;
          const accepted = waveApps.filter((a) => a.decisionStatus === 'DITERIMA').length;
          return (
            <div key={w.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Unit {w.unit}</span>
                <span className="font-mono tabular-nums">Kuota {w.quota}</span>
              </div>
              <p className="text-sm font-bold text-slate-900">{w.name}</p>
              <p className="font-mono tabular-nums text-slate-700">
                Total: {count} (Online {count - waveOffline} · Offline {waveOffline}) · Diterima: {accepted}
              </p>
            </div>
          );
        })}
      </div>

      {/* Applicant List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-emerald-800" />
            <h2 className="text-sm font-bold text-slate-900">Verifikasi Berkas, Seleksi & Penetapan Siswa</h2>
          </div>
          <SearchInput value={applicantSearch} onChange={setApplicantSearch} placeholder="Cari nama, no. pendaftaran, orang tua..." ariaLabel="Cari pendaftar PPDB" />
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {([
              ['ALL', `Semua (${allUnitApplicants.length})`],
              ['ONLINE', `Online (${onlineCount})`],
              ['OFFLINE', `Offline TU (${offlineCount})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannelFilter(key)}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  channelFilter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-slate-200">
          {applicants.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">Belum ada pendaftar PPDB untuk filter ini.</p>
          ) : (
            applicantPg.pageItems.map((app) => {
              const isOffline = app.registrationChannel === 'OFFLINE';
              return (
                <div key={app.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-slate-500 font-mono">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-sans font-semibold text-[11px] ${
                          isOffline
                            ? 'bg-amber-50 border border-amber-200 text-amber-800'
                            : 'bg-sky-50 border border-sky-200 text-sky-800'
                        }`}
                      >
                        {isOffline ? <Store className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                        {isOffline ? 'OFFLINE · Loket TU' : 'ONLINE'}
                      </span>
                      <span>{app.registrationNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>Unit {app.unit}</span>
                      <span aria-hidden="true">·</span>
                      <span>Asal: {app.originSchool}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{app.studentName}</p>
                    <p className="text-slate-600">
                      Orang Tua: {app.parentName} ({app.parentPhone}) · Berkas: {app.uploadedDocs.join(', ') || '-'}
                    </p>
                    {app.uploadedDocFiles && app.uploadedDocFiles.length > 0 && (
                      <p className="flex flex-wrap gap-2">
                        {app.uploadedDocFiles.map((doc, i) => (
                          <a key={i} href={doc.dataUrl} download={doc.name} className="text-emerald-800 font-medium underline">
                            Unduh {doc.name}
                          </a>
                        ))}
                      </p>
                    )}
                    <p className="text-slate-500">Catatan TU: {app.docsNote}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status berkas ${app.studentName}`}
                      value={app.docsStatus}
                      onChange={(e) =>
                        updateApplicant(app, {
                          docsStatus: e.target.value,
                          docsNote:
                            e.target.value === 'LENGKAP'
                              ? 'Seluruh berkas telah diverifikasi lengkap oleh TU.'
                              : 'Mohon lengkapi berkas yang kurang.',
                        })
                      }
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    >
                      <option value="LENGKAP">Berkas: LENGKAP</option>
                      <option value="KURANG">Berkas: KURANG</option>
                      <option value="DITOLAK">Berkas: DITOLAK</option>
                    </select>

                    <select
                      aria-label={`Hasil seleksi ${app.studentName}`}
                      value={app.selectionResult || 'MENUNGGU'}
                      onChange={(e) => updateApplicant(app, { selectionResult: e.target.value })}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    >
                      <option value="MENUNGGU">Seleksi: MENUNGGU</option>
                      <option value="LULUS_SELEKSI">LULUS SELEKSI</option>
                      <option value="CADANGAN">CADANGAN</option>
                      <option value="TIDAK_LULUS">TIDAK LULUS</option>
                    </select>

                    {app.decisionStatus === 'DITERIMA' ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold rounded-lg">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Sudah Menjadi Siswa Aktif
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateApplicant(app, { decisionStatus: 'DITERIMA', docsStatus: 'LENGKAP', selectionResult: 'LULUS_SELEKSI' })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Terima & Jadikan Siswa Aktif
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
        <PaginationBar pg={applicantPg} label="pendaftar" />
      </div>
    </div>
  );
}
