import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Download, Globe, Save } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { SchoolIdentity, SisitDatabase, WebSectionConfig } from '../../shared/types';
import { UploadField } from '../UploadField';

interface IdentityAndWebConfigViewProps {
  db: SisitDatabase;
  onRefresh: () => void;
}

export function IdentityAndWebConfigView({ db, onRefresh }: IdentityAndWebConfigViewProps) {
  const [identity, setIdentity] = useState<SchoolIdentity>(db.identity);
  const [sections, setSections] = useState<WebSectionConfig[]>(
    [...db.webSections].sort((a, b) => a.order - b.order)
  );
  const [savedMsg, setSavedMsg] = useState('');

  async function handleSaveIdentity(e: FormEvent) {
    e.preventDefault();
    setSavedMsg('');
    await apiRequest('/api/identity', {
      method: 'PATCH',
      body: JSON.stringify(identity),
    });
    setSavedMsg('Identitas sekolah disimpan dan langsung mengalir ke kop dokumen, rapor, kartu siswa, dan web sekolah.');
    onRefresh();
  }

  async function saveSections(next: WebSectionConfig[]) {
    const normalized = next.map((s, idx) => ({ ...s, order: idx + 1 }));
    setSections(normalized);
    await apiRequest('/api/web-sections', {
      method: 'PATCH',
      body: JSON.stringify({ sections: normalized }),
    });
    onRefresh();
  }

  function moveSection(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    saveSections(copy);
  }

  async function handleBackupDownload() {
    const data = await apiRequest('/api/backup');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sisit-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 10 & 15 · Pembeda Generik Multi-Sekolah & Konfigurator Web</p>
          <h1 className="text-2xl font-bold text-slate-900">Identitas Sekolah & Web Sekolah Otomatis</h1>
        </div>
        <button
          type="button"
          onClick={handleBackupDownload}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Cadangan Data (Backup JSON)
        </button>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{savedMsg}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
        <form onSubmit={handleSaveIdentity} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Halaman Identitas Sekolah (Sumber Kop & Branding)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Sekolah</label>
              <input value={identity.schoolName} onChange={(e) => setIdentity({ ...identity, schoolName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Yayasan Penyelenggara</label>
              <input value={identity.yayasanName} onChange={(e) => setIdentity({ ...identity, yayasanName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Motto Sekolah</label>
              <input value={identity.motto} onChange={(e) => setIdentity({ ...identity, motto: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Warna Identitas (Hex)</label>
              <input type="color" value={identity.primaryColor} onChange={(e) => setIdentity({ ...identity, primaryColor: e.target.value })} className="w-full h-9 px-1 py-1 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NPSN</label>
              <input value={identity.npsn} onChange={(e) => setIdentity({ ...identity, npsn: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Akreditasi & Masa Berlaku</label>
              <input value={identity.accreditation} onChange={(e) => setIdentity({ ...identity, accreditation: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Kepala Sekolah</label>
              <input value={identity.headmasterName} onChange={(e) => setIdentity({ ...identity, headmasterName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Ketua Yayasan</label>
              <input value={identity.yayasanChairName} onChange={(e) => setIdentity({ ...identity, yayasanChairName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <UploadField
                label="Logo Sekolah"
                accept="image/*"
                hint="PNG/JPG maks. 1,5 MB. Tampil di kop dokumen, kartu siswa, sidebar, dan web publik setelah disimpan. Mode prototipe: tersimpan di browser ini."
                previewUrl={identity.logoUrl}
                fileName={identity.logoUrl.startsWith('data:') ? 'Logo unggahan (data browser)' : undefined}
                onSelect={(file) => setIdentity({ ...identity, logoUrl: file.dataUrl })}
              />
            </div>
            <div>
              <UploadField
                label="Foto Utama Web Sekolah (Hero)"
                accept="image/*"
                hint="JPG/PNG maks. 1,5 MB, tampil di halaman depan web publik setelah disimpan."
                previewUrl={identity.heroPhotoUrl}
                fileName={identity.heroPhotoUrl.startsWith('data:') ? 'Foto unggahan (data browser)' : undefined}
                onSelect={(file) => setIdentity({ ...identity, heroPhotoUrl: file.dataUrl })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Alamat Lengkap</label>
              <input value={identity.address} onChange={(e) => setIdentity({ ...identity, address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Visi Sekolah</label>
              <textarea rows={2} value={identity.vision} onChange={(e) => setIdentity({ ...identity, vision: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
          </div>
          <button type="submit" className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
            <Save className="h-3.5 w-3.5" />
            Simpan Identitas Sekolah
          </button>
        </form>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-emerald-800" />
            <h2 className="text-sm font-bold text-slate-900">Panel Konfigurasi Web Sekolah (8 Bagian)</h2>
          </div>
          <p className="text-slate-500">Atur urutan dan visibilitas (Publik / Internal / Sembunyikan) tanpa mengubah kode.</p>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {sections.map((sec, idx) => (
              <div key={sec.id} className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{idx + 1}. {sec.title}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label={`Visibilitas ${sec.title}`}
                    value={sec.visibility}
                    onChange={(e) => {
                      const copy = [...sections];
                      copy[idx] = { ...sec, visibility: e.target.value as WebSectionConfig['visibility'] };
                      saveSections(copy);
                    }}
                    className="px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  >
                    <option value="PUBLIC">Publik</option>
                    <option value="INTERNAL">Internal</option>
                    <option value="HIDDEN">Sembunyikan</option>
                  </select>
                  <button type="button" aria-label="Naikkan urutan" onClick={() => moveSection(idx, -1)} className="p-1 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" aria-label="Turunkan urutan" onClick={() => moveSection(idx, 1)} className="p-1 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
