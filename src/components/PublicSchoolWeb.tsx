import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  GraduationCap,
  Lock,
  MapPin,
  Phone,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest, loginAccount, setAuthToken, type PublicWebPayload } from '../lib/api';
import type { UnitCode, UserAccount } from '../shared/types';
import { PrintDocumentModal, type PrintableDoc } from './PrintDocumentModal';
import { PrototypeBanner } from './PrototypeBanner';
import { UploadField, type UploadedFile } from './UploadField';
import { BottomSheet, FxCard, MorphButton, RollingNumber } from './effects';
import { AnimatePresence, motion } from 'motion/react';

interface PublicSchoolWebProps {
  data: PublicWebPayload;
  onAuthenticated: (user: UserAccount) => void | Promise<void>;
  onRefreshPublic: () => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Yayasan (Semua Unit)', email: 'yayasan@sitalhikmah.sch.id' },
  { label: 'Kepala Unit SD', email: 'kepala.sd@sitalhikmah.sch.id' },
  { label: 'TU / Admin SD + UKS', email: 'tu.sd@sitalhikmah.sch.id' },
  { label: 'Guru Lintas (SD & SMP)', email: 'guru@sitalhikmah.sch.id' },
  { label: 'Wali Kelas 5A', email: 'walikelas@sitalhikmah.sch.id' },
  { label: 'Siswa SMP', email: 'rafi.siswa@sitalhikmah.sch.id' },
  { label: 'Orang Tua (TK & SD)', email: 'ortu@sitalhikmah.sch.id' },
];

export function PublicSchoolWeb({ data, onAuthenticated, onRefreshPublic }: PublicSchoolWebProps) {
  const { identity, webSections, ppdbWaves, announcements, facilities, gallery, alumniSummary, unitStats } = data;
  const visibleSections = webSections.filter((s) => s.visibility === 'PUBLIC').sort((a, b) => a.order - b.order);

  const [loginOpen, setLoginOpen] = useState(false);
  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintableDoc | null>(null);

  // Login state
  const [email, setEmail] = useState('yayasan@sitalhikmah.sch.id');
  const [password, setPassword] = useState('amanah123');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Public PPDB form state
  const [ppdbUnit, setPpdbUnit] = useState<UnitCode>('SD');
  const [studentName, setStudentName] = useState('');
  const [gender, setGender] = useState<'L' | 'P'>('L');
  const [birthDate, setBirthDate] = useState('2020-05-14');
  const [originSchool, setOriginSchool] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [address, setAddress] = useState('');
  const [ppdbSubmitting, setPpdbSubmitting] = useState(false);
  const [ppdbCreatedReg, setPpdbCreatedReg] = useState<string | null>(null);
  const [ppdbError, setPpdbError] = useState('');
  const [ppdbDoc, setPpdbDoc] = useState<UploadedFile | null>(null);

  // Status check state
  const [trackReg, setTrackReg] = useState('PPDB-SD-2027-001');
  const [trackResult, setTrackResult] = useState<{
    registrationNumber: string;
    studentName: string;
    unit: string;
    docsStatus: string;
    docsNote: string;
    selectionDate?: string;
    selectionResult?: string;
    decisionStatus: string;
  } | null>(null);
  const [trackError, setTrackError] = useState('');

  // Guestbook self check-in
  const [guestUnit, setGuestUnit] = useState<UnitCode>('SD');
  const [guestName, setGuestName] = useState('');
  const [guestOrg, setGuestOrg] = useState('');
  const [guestPurpose, setGuestPurpose] = useState('');
  const [guestTarget, setGuestTarget] = useState('');
  const [guestDone, setGuestDone] = useState(false);
  const [chipUnit, setChipUnit] = useState<UnitCode | 'ALL'>('ALL');
  const [facilityDetail, setFacilityDetail] = useState<(typeof facilities)[number] | null>(null);
  const visibleFacilities = facilities.filter((f) => chipUnit === 'ALL' || f.unit === 'ALL' || f.unit === chipUnit);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await loginAccount(email, password);
      if (!res?.token || !res?.user?.role) {
        throw new Error('Data akun tidak valid. Silakan coba masuk kembali.');
      }
      setAuthToken(res.token);
      await onAuthenticated(res.user);
    } catch (err) {
      setAuthToken(null);
      setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke portal.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handlePpdbSubmit(e: FormEvent) {
    e.preventDefault();
    setPpdbError('');
    setPpdbCreatedReg(null);
    setPpdbSubmitting(true);
    const wave = ppdbWaves.find((w) => w.unit === ppdbUnit) || ppdbWaves[0];
    try {
      const res = await apiRequest<{ registrationNumber: string }>('/api/public/ppdb', {
        method: 'POST',
        body: JSON.stringify({
          unit: ppdbUnit,
          waveId: wave?.id || 'wav-sd-1',
          studentName,
          gender,
          birthDate,
          originSchool,
          parentName,
          parentPhone,
          parentEmail,
          address,
          uploadedDocs: ppdbDoc ? [ppdbDoc.name] : [],
          uploadedDocFiles: ppdbDoc
            ? [{ name: ppdbDoc.name, size: ppdbDoc.size, dataUrl: ppdbDoc.dataUrl }]
            : [],
        }),
      });
      setPpdbCreatedReg(res.registrationNumber);
      setTrackReg(res.registrationNumber);
      setStudentName('');
      setOriginSchool('');
      setParentName('');
      setParentPhone('');
      setParentEmail('');
      setAddress('');
      setPpdbDoc(null);
      onRefreshPublic();
    } catch (err) {
      setPpdbError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
    } finally {
      setPpdbSubmitting(false);
    }
  }

  async function handleTrackStatus() {
    setTrackError('');
    setTrackResult(null);
    try {
      const res = await apiRequest<typeof trackResult>(`/api/ppdb/status/${encodeURIComponent(trackReg)}`);
      setTrackResult(res);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Nomor tidak ditemukan.');
    }
  }

  async function handleGuestbookSubmit(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/public/guestbook', {
      method: 'POST',
      body: JSON.stringify({
        unit: guestUnit,
        visitorName: guestName,
        organization: guestOrg,
        purpose: guestPurpose,
        targetPerson: guestTarget,
      }),
    });
    setGuestDone(true);
    setGuestName('');
    setGuestOrg('');
    setGuestPurpose('');
    setGuestTarget('');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <PrototypeBanner />
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {identity.schoolName}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#tentang" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Tentang</a>
            <a href="#admission" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Admission</a>
            <a href="#ppdb" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">PPDB</a>
            <a href="#artikel" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Berita</a>
            <a href="#alumni" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Alumni</a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: identity.primaryColor }}
            >
              Masuk Portal
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                <span>{identity.yayasanName}</span>
                <span aria-hidden="true">·</span>
                <span>Berdiri {identity.foundedYear}</span>
                <span aria-hidden="true">·</span>
                <span>Akreditasi {identity.accreditation}</span>
              </div>

              <h1
                className="font-bold tracking-tight text-slate-900 leading-[1.12]"
                style={{ fontSize: 'clamp(2.25rem, 3.6vw, 3.4rem)', textWrap: 'balance' }}
              >
                {identity.motto} dalam Satu Ekosistem Pendidikan Terpadu
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                {identity.vision}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a
                  href="#ppdb"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white rounded-lg transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
                  style={{ backgroundColor: identity.primaryColor }}
                >
                  Daftar PPDB Online
                  <ArrowRight className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  Akses SISIT Terpadu
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={identity.heroPhotoUrl}
                  alt={`Kampus ${identity.schoolName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent text-white">
                  <p className="text-xs font-medium text-emerald-200">Tiga Jenjang Terintegrasi</p>
                  <p className="text-sm font-semibold mt-0.5">{identity.schoolName} · TKIT, SDIT, dan SMPIT</p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Quantitative Strip below hero */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-12 pt-8 border-t border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Siswa Aktif TKIT</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1"><RollingNumber value={unitStats.TK} /> Ananda</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Siswa Aktif SDIT</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1"><RollingNumber value={unitStats.SD} /> Siswa</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Siswa Aktif SMPIT</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1"><RollingNumber value={unitStats.SMP} /> Siswa</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Legalitas & NPSN</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{identity.npsn}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Configured Sections (Modul 15) */}
      <div className="max-w-7xl mx-auto px-6 pt-8">
        <div className="flex gap-2 overflow-x-auto pb-1" data-lenis-prevent role="group" aria-label="Filter jenjang">
          {([['ALL', 'Semua Jenjang'], ['TK', 'TKIT'], ['SD', 'SDIT'], ['SMP', 'SMPIT']] as Array<[UnitCode | 'ALL', string]>).map(([u, label]) => (
            <button
              key={u}
              type="button"
              className="fx-chip"
              aria-pressed={chipUnit === u}
              onClick={() => { setChipUnit(u); if (u !== 'ALL') setPpdbUnit(u); }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-6 py-12 pb-32 md:pb-12 space-y-16">
        {visibleSections.map((section) => {
          if (section.key === 'tentang') {
            return (
              <section key={section.id} id="tentang" className="scroll-mt-20">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-5 space-y-4">
                    <p className="text-xs font-semibold text-emerald-800">01. Profil & Identitas Lembaga</p>
                    <h2 className="text-2xl font-bold text-slate-900">{section.title}</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{identity.mission}</p>
                    <div className="flex items-center gap-4 pt-2">
                      <img
                        src={identity.logoUrl}
                        alt={identity.schoolName}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-lg border border-slate-200 bg-white p-1 object-contain"
                      />
                      <div className="text-xs text-slate-600 space-y-0.5">
                        <p className="font-semibold text-slate-900">{identity.headmasterName}</p>
                        <p>Kepala Sekolah · Izin Operasional {identity.operationalPermit}</p>
                      </div>
                    </div>
                  </div>
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {(['TK', 'SD', 'SMP'] as UnitCode[]).map((u) => (
                      <div key={u} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                        <p className="text-xs font-mono text-slate-500">Jenjang {u}</p>
                        <h3 className="text-base font-bold text-slate-900">
                          {u === 'TK' ? 'TK Islam Terpadu' : u === 'SD' ? 'SD Islam Terpadu' : 'SMP Islam Terpadu'}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {u === 'TK'
                            ? 'Laporan perkembangan naratif 5 aspek, pembiasaan ibadah harian, dan panduan belajar keluarga.'
                            : u === 'SD'
                              ? 'Kurikulum terpadu tahfidz Al-Quran, bahasa Arab, sains dasar, dan kemandirian LMS.'
                              : 'Penguatan hafalan lanjutan, riset sains & robotika, serta pembinaan karakter remaja.'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          if (section.key === 'admission') {
            return (
              <section key={section.id} id="admission" className="scroll-mt-20 pt-8 border-t border-slate-200">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                  <div>
                    <p className="text-xs font-semibold text-emerald-800">02. Gelombang & Kuota Resmi</p>
                    <h2 className="text-2xl font-bold text-slate-900 mt-1">{section.title}</h2>
                  </div>
                  <p className="text-xs text-slate-500">Data gelombang ditarik langsung dari modul PPDB sekolah</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {ppdbWaves.map((wave) => (
                    <div key={wave.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>Unit {wave.unit}</span>
                          <span className="font-mono tabular-nums">Kuota {wave.quota} kursi</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{wave.name}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{wave.requirements}</p>
                      </div>
                      <div className="pt-4 border-t border-slate-100 text-xs space-y-1">
                        <p className="font-semibold text-slate-900">{wave.feeInfo}</p>
                        <p className="font-mono text-slate-500 tabular-nums">Periode: {wave.startDate} s.d. {wave.endDate}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          }

          if (section.key === 'fasilitas') {
            return (
              <section key={section.id} id="fasilitas" className="scroll-mt-20 pt-8 border-t border-slate-200">
                <p className="text-xs font-semibold text-emerald-800">03. Sarana Pembelajaran</p>
                <h2 className="text-2xl font-bold text-slate-900 mt-1 mb-6">{section.title}</h2>
                <div className="fx-snap-row md:grid-cols-2" data-lenis-prevent>
                  <AnimatePresence mode="popLayout">
                  {visibleFacilities.map((fac, i) => (
                    <FxCard key={fac.id} index={i} layoutId={`facility-${fac.id}`} onClick={() => setFacilityDetail(fac)} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col sm:flex-row cursor-pointer">
                      <div className="sm:w-48 h-44 sm:h-auto shrink-0 bg-slate-100">
                        <img
                          src={fac.imageUrl}
                          alt={fac.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-5 flex flex-col justify-center space-y-2">
                        <p className="text-xs text-slate-500">Lingkup Unit: {fac.unit === 'ALL' ? 'TK, SD, SMP' : fac.unit}</p>
                        <h3 className="text-base font-bold text-slate-900">{fac.name}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{fac.description}</p>
                        <p className="text-[11px] font-semibold text-emerald-800">Ketuk untuk detail</p>
                      </div>
                    </FxCard>
                  ))}
                  </AnimatePresence>
                </div>
              </section>
            );
          }

          if (section.key === 'ppdb') {
            return (
              <section key={section.id} id="ppdb" className="scroll-mt-20 pt-8 border-t border-slate-200">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div>
                      <p className="text-xs font-semibold text-emerald-800">04. Pendaftaran Langsung ke Sistem</p>
                      <h2 className="text-xl font-bold text-slate-900 mt-1">{section.title}</h2>
                      <p className="text-xs text-slate-500 mt-1">
                        Data pendaftar langsung diterima Tata Usaha unit secara real-time tanpa penginputan ulang.
                      </p>
                    </div>

                    {ppdbCreatedReg && (
                      <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs flex items-start gap-3">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
                        <div>
                          <p className="font-semibold">Pendaftaran Berhasil Terkirim</p>
                          <p className="mt-0.5">
                            Nomor pendaftaran Anda: <strong className="font-mono">{ppdbCreatedReg}</strong>. Gunakan nomor tersebut pada kolom cek status di sebelah kanan.
                          </p>
                        </div>
                      </div>
                    )}

                    {ppdbError && (
                      <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs">{ppdbError}</div>
                    )}

                    <form onSubmit={handlePpdbSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label htmlFor="ppdb-unit" className="block font-medium text-slate-700 mb-1">Unit Tujuan</label>
                        <select
                          id="ppdb-unit"
                          value={ppdbUnit}
                          onChange={(e) => setPpdbUnit(e.target.value as UnitCode)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="TK">TK Islam Terpadu</option>
                          <option value="SD">SD Islam Terpadu</option>
                          <option value="SMP">SMP Islam Terpadu</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ppdb-name" className="block font-medium text-slate-700 mb-1">Nama Lengkap Calon Siswa</label>
                        <input
                          id="ppdb-name"
                          required
                          value={studentName}
                          onChange={(e) => setStudentName(e.target.value)}
                          placeholder="Contoh: Ahmad Syarifuddin"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="ppdb-gender" className="block font-medium text-slate-700 mb-1">Jenis Kelamin</label>
                        <select
                          id="ppdb-gender"
                          value={gender}
                          onChange={(e) => setGender(e.target.value as 'L' | 'P')}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="L">Laki-laki</option>
                          <option value="P">Perempuan</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ppdb-birth" className="block font-medium text-slate-700 mb-1">Tanggal Lahir</label>
                        <input
                          id="ppdb-birth"
                          type="date"
                          value={birthDate}
                          onChange={(e) => setBirthDate(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="ppdb-origin" className="block font-medium text-slate-700 mb-1">Asal Sekolah / TK</label>
                        <input
                          id="ppdb-origin"
                          value={originSchool}
                          onChange={(e) => setOriginSchool(e.target.value)}
                          placeholder="Contoh: TKIT Bina Insani"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="ppdb-parent" className="block font-medium text-slate-700 mb-1">Nama Orang Tua / Wali</label>
                        <input
                          id="ppdb-parent"
                          required
                          value={parentName}
                          onChange={(e) => setParentName(e.target.value)}
                          placeholder="Nama Ayah/Ibu"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="ppdb-phone" className="block font-medium text-slate-700 mb-1">No. WhatsApp Orang Tua</label>
                        <input
                          id="ppdb-phone"
                          required
                          value={parentPhone}
                          onChange={(e) => setParentPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="ppdb-email" className="block font-medium text-slate-700 mb-1">Email Orang Tua</label>
                        <input
                          id="ppdb-email"
                          type="email"
                          required
                          value={parentEmail}
                          onChange={(e) => setParentEmail(e.target.value)}
                          placeholder="orangtua@contoh.id"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="ppdb-addr" className="block font-medium text-slate-700 mb-1">Alamat Domisili</label>
                        <input
                          id="ppdb-addr"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Alamat lengkap sesuai KK"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <UploadField
                          label="Unggah Berkas (Akta/KK, opsional)"
                          accept=".pdf,image/*"
                          hint="PDF/gambar maks. 1,5 MB. Pada mode prototipe berkas tersimpan di browser ini dan terlihat di modul PPDB."
                          previewUrl={ppdbDoc?.dataUrl}
                          fileName={ppdbDoc?.name}
                          onSelect={setPpdbDoc}
                          onClear={() => setPpdbDoc(null)}
                        />
                      </div>
                      <div className="sm:col-span-2 pt-1">
                        <MorphButton
                          state={ppdbSubmitting ? 'loading' : ppdbCreatedReg ? 'success' : 'idle'}
                          idleLabel="Kirim Pendaftaran PPDB"
                          loadingLabel="Mengirim Formulir..."
                          successLabel="Pendaftaran Terkirim"
                          className="px-5 py-2.5 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60"
                          style={{ backgroundColor: identity.primaryColor }}
                        />
                      </div>
                    </form>
                  </div>

                  {/* Status Checker */}
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h3 className="text-base font-bold text-slate-900">Lacak Status Berkas & Seleksi</h3>
                    <p className="text-xs text-slate-500">
                      Masukkan nomor pendaftaran untuk melihat status verifikasi berkas TU dan jadwal observasi.
                    </p>
                    <div className="flex gap-2">
                      <input
                        aria-label="Nomor Pendaftaran PPDB"
                        value={trackReg}
                        onChange={(e) => setTrackReg(e.target.value)}
                        placeholder="PPDB-SD-2027-001"
                        className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={handleTrackStatus}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Search className="h-3.5 w-3.5" />
                        Cek Status
                      </button>
                    </div>
                    {trackError && <p className="text-xs text-red-600">{trackError}</p>}
                    {trackResult && (
                      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 text-xs space-y-2">
                        <div className="flex justify-between">
                          <span className="font-mono font-semibold">{trackResult.registrationNumber}</span>
                          <span className="font-semibold text-emerald-800">Unit {trackResult.unit}</span>
                        </div>
                        <p className="font-bold text-sm text-slate-900">{trackResult.studentName}</p>
                        <p>Status Berkas: <strong className="font-mono">{trackResult.docsStatus}</strong> ({trackResult.docsNote})</p>
                        {trackResult.selectionDate && <p>Jadwal Observasi: {trackResult.selectionDate}</p>}
                        <p>Hasil Seleksi: <strong className="font-mono">{trackResult.selectionResult || 'MENUNGGU'}</strong></p>
                        <p>Keputusan Akhir: <strong className="font-mono">{trackResult.decisionStatus}</strong></p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );
          }

          if (section.key === 'artikel') {
            return (
              <section key={section.id} id="artikel" className="scroll-mt-20 pt-8 border-t border-slate-200">
                <p className="text-xs font-semibold text-emerald-800">05. Sekali Tulis untuk Web & Portal</p>
                <h2 className="text-2xl font-bold text-slate-900 mt-1 mb-6">{section.title}</h2>
                <div className="fx-snap-row md:grid-cols-3" data-lenis-prevent>
                  {announcements.map((ann, i) => (
                    <FxCard key={ann.id} index={i} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-3">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span>{ann.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ann.unit === 'ALL' ? 'Semua Unit' : `Unit ${ann.unit}`}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 leading-snug">{ann.title}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{ann.content}</p>
                      </div>
                      <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                        {ann.authorName} · {ann.createdAt.slice(0, 10)}
                      </p>
                    </FxCard>
                  ))}
                </div>
              </section>
            );
          }

          if (section.key === 'galeri') {
            return (
              <section key={section.id} id="galeri" className="scroll-mt-20 pt-8 border-t border-slate-200">
                <p className="text-xs font-semibold text-emerald-800">06. Dokumentasi Kegiatan</p>
                <h2 className="text-2xl font-bold text-slate-900 mt-1 mb-6">{section.title}</h2>
                <div className="fx-snap-row md:grid-cols-3" data-lenis-prevent>
                  {gallery.map((item, i) => (
                    <FxCard key={item.id} index={i} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="aspect-[4/3] bg-slate-100">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-slate-500">Unit {item.unit} · {item.date}</p>
                        <h3 className="text-sm font-bold text-slate-900 mt-1">{item.title}</h3>
                      </div>
                    </FxCard>
                  ))}
                </div>
              </section>
            );
          }

          if (section.key === 'alumni') {
            return (
              <section key={section.id} id="alumni" className="scroll-mt-20 pt-8 border-t border-slate-200">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
                  <div className="lg:col-span-5 space-y-3">
                    <p className="text-xs font-semibold text-emerald-800">07. Tracer Study Lulusan</p>
                    <h2 className="text-2xl font-bold text-slate-900">{section.title}</h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Rekap otomatis dari modul Alumni setelah siswa dinyatakan lulus tanpa pendataan ulang.
                    </p>
                    <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <p className="text-slate-500">Lanjut Jenjang / Kuliah</p>
                        <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
                          {alumniSummary.byPathway.KULIAH + alumniSummary.byPathway.LANJUT_JENJANG}
                        </p>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <p className="text-slate-500">Mondok & Berkarya</p>
                        <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
                          {alumniSummary.byPathway.MONDOK + alumniSummary.byPathway.BEKERJA}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {alumniSummary.featured.map((alm) => (
                      <div key={alm.id} className="p-4 border border-slate-200 rounded-lg space-y-1">
                        <p className="text-xs text-slate-500">Angkatan {alm.graduationYear} · Unit {alm.unit}</p>
                        <p className="text-sm font-bold text-slate-900">{alm.name}</p>
                        <p className="text-xs text-slate-600">{alm.institutionName}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          if (section.key === 'brosur') {
            return (
              <section key={section.id} id="brosur" className="scroll-mt-20 pt-8 border-t border-slate-200">
                <div className="bg-slate-900 text-white rounded-2xl p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-xl">
                    <p className="text-xs font-medium text-emerald-300">08. Brosur Digital Terpadu</p>
                    <h2 className="text-2xl font-bold">{section.title}</h2>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Brosur dibuat otomatis dari identitas {identity.schoolName} dan jadwal gelombang PPDB aktif untuk TK, SD, dan SMP.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintDoc({ type: 'BROSUR', waves: ppdbWaves })}
                    className="inline-flex items-center gap-2 px-5 py-3 text-xs font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Unduh / Cetak Brosur PDF
                  </button>
                </div>
              </section>
            );
          }

          return null;
        })}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-slate-600">
          <div className="space-y-1">
            <p className="font-bold text-sm text-slate-900">{identity.schoolName}</p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {identity.address}, {identity.city}, {identity.province}
            </p>
            <p className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              {identity.phone} · {identity.email}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setGuestDone(false);
                setGuestbookOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Buku Tamu Mandiri (Resepsionis)
            </button>
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white font-semibold cursor-pointer"
              style={{ backgroundColor: identity.primaryColor }}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Masuk Sistem SISIT
            </button>
          </div>
        </div>
      </footer>

      {/* Login Modal */}
      {loginOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Masuk Portal {identity.schoolName}</h2>
                <p className="text-xs text-slate-500">Satu kali login untuk Yayasan, Kepala Unit, TU, Guru, Siswa & Orang Tua</p>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog login"
                onClick={() => setLoginOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleLogin} className="p-6 space-y-4">
              {loginError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{loginError}</div>
              )}

              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1">Email Akun</label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1">Kata Sandi</label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <MorphButton
                state={loggingIn ? 'loading' : 'idle'}
                idleLabel="Masuk ke Ruang Kerja"
                loadingLabel="Memverifikasi..."
                successLabel="Berhasil Masuk"
                className="w-full py-2.5 text-sm font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: identity.primaryColor }}
              />

              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-700 mb-2">Pilih Cepat Peran Uji Coba (Kata sandi: amanah123)</p>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword('amanah123');
                      }}
                      className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                        email === acc.email
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-950 font-semibold'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Self Check-In Guestbook Kiosk Modal (Modul 13) */}
      {guestbookOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Check-In Mandiri Buku Tamu</h3>
              <button
                type="button"
                aria-label="Tutup buku tamu"
                onClick={() => setGuestbookOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {guestDone ? (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2">
                <p className="font-semibold">Selamat Datang di {identity.schoolName}</p>
                <p>Kunjungan Anda telah tercatat langsung di dasbor Tata Usaha unit.</p>
                <button
                  type="button"
                  onClick={() => setGuestbookOpen(false)}
                  className="px-3 py-1.5 bg-emerald-800 text-white rounded font-semibold cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            ) : (
              <form onSubmit={handleGuestbookSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Unit Tujuan</label>
                  <select
                    value={guestUnit}
                    onChange={(e) => setGuestUnit(e.target.value as UnitCode)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="TK">TK</option>
                    <option value="SD">SD</option>
                    <option value="SMP">SMP</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nama Tamu</label>
                  <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Instansi / Wali Murid</label>
                  <input value={guestOrg} onChange={(e) => setGuestOrg(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Orang yang Dituju</label>
                  <input required value={guestTarget} onChange={(e) => setGuestTarget(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Keperluan</label>
                  <input required value={guestPurpose} onChange={(e) => setGuestPurpose(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-white font-semibold rounded-lg cursor-pointer"
                  style={{ backgroundColor: identity.primaryColor }}
                >
                  Catat Kedatangan
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="fx-sticky-cta fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/97 backdrop-blur border-t border-slate-200 px-4 pt-3">
        <a
          href="#ppdb"
          className="flex items-center justify-center gap-2 min-h-12 w-full rounded-xl text-sm font-bold text-white"
          style={{ backgroundColor: identity.primaryColor }}
        >
          Daftar PPDB Online
          <ArrowRight className="h-4 w-4" />
        </a>
      </div>

      <BottomSheet
        open={!!facilityDetail}
        title={facilityDetail?.name || 'Detail Fasilitas'}
        layoutId={facilityDetail ? `facility-${facilityDetail.id}` : undefined}
        onClose={() => setFacilityDetail(null)}
      >
        {facilityDetail && (
          <div className="space-y-4">
            <motion.img
              src={facilityDetail.imageUrl}
              alt={facilityDetail.name}
              referrerPolicy="no-referrer"
              className="w-full aspect-[16/9] object-cover rounded-xl bg-slate-100"
            />
            <p className="text-xs text-slate-500">
              Lingkup Unit: {facilityDetail.unit === 'ALL' ? 'TK, SD, SMP' : facilityDetail.unit}
            </p>
            <p className="text-sm leading-relaxed">{facilityDetail.description}</p>
            <a
              href="#ppdb"
              onClick={() => setFacilityDetail(null)}
              className="flex items-center justify-center gap-2 min-h-11 w-full rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: identity.primaryColor }}
            >
              Daftar PPDB Online
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        )}
      </BottomSheet>

      <PrintDocumentModal identity={identity} doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
}
