import { CheckCircle2, UserCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { PpdbApplicant, SisitDatabase, UnitCode } from '../../shared/types';

interface PpdbViewProps {
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
}

export function PpdbView({ db, activeUnit, onRefresh }: PpdbViewProps) {
  const unitFilter = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const applicants = db.ppdbApplicants.filter((a) => unitFilter(a.unit));
  const waves = db.ppdbWaves.filter((w) => unitFilter(w.unit));

  async function updateApplicant(app: PpdbApplicant, patch: Record<string, unknown>) {
    await apiRequest(`/api/ppdb/applicants/${app.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Modul 3 · Alur Otomatis Pendaftar → Siswa Aktif</p>
        <h1 className="text-2xl font-bold text-slate-900">Penerimaan Peserta Didik Baru (PPDB)</h1>
      </div>

      {/* Rekap per gelombang */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {waves.map((w) => {
          const count = db.ppdbApplicants.filter((a) => a.waveId === w.id).length;
          const accepted = db.ppdbApplicants.filter((a) => a.waveId === w.id && a.decisionStatus === 'DITERIMA').length;
          return (
            <div key={w.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Unit {w.unit}</span>
                <span className="font-mono tabular-nums">Kuota {w.quota}</span>
              </div>
              <p className="text-sm font-bold text-slate-900">{w.name}</p>
              <p className="font-mono tabular-nums text-slate-700">
                Pendaftar: {count} · Diterima: {accepted}
              </p>
            </div>
          );
        })}
      </div>

      {/* Applicant List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Verifikasi Berkas, Seleksi & Penetapan Siswa</h2>
        </div>
        <div className="divide-y divide-slate-200">
          {applicants.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">Belum ada pendaftar PPDB pada unit ini.</p>
          ) : (
            applicants.map((app) => (
              <div key={app.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 font-mono">
                    <span>{app.registrationNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>Unit {app.unit}</span>
                    <span aria-hidden="true">·</span>
                    <span>Asal: {app.originSchool}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{app.studentName}</p>
                  <p className="text-slate-600">
                    Orang Tua: {app.parentName} ({app.parentPhone}) · Berkas: {app.uploadedDocs.join(', ')}
                  </p>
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
            ))
          )}
        </div>
      </div>
    </div>
  );
}
