import { useState, type ChangeEvent } from 'react';
import { FileUp, X } from 'lucide-react';

export interface UploadedFile {
  name: string;
  size: number;
  dataUrl: string;
}

export const MAX_UPLOAD_BYTES = 1.5 * 1024 * 1024; // 1,5 MB — aman untuk localStorage

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

interface UploadFieldProps {
  label: string;
  accept: string;
  hint?: string;
  /** data URL / URL pratinjau gambar saat ini (opsional) */
  previewUrl?: string;
  fileName?: string;
  onSelect: (file: UploadedFile) => void;
  onClear?: () => void;
}

/**
 * Unggah berkas sebagai data URL (tersimpan di browser pada mode prototipe).
 * Menolak berkas > 1,5 MB dengan pesan jelas agar localStorage tidak jebol.
 */
export function UploadField({ label, accept, hint, previewUrl, fileName, onSelect, onClear }: UploadFieldProps) {
  const [error, setError] = useState('');

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(
        `Berkas "${file.name}" berukuran ${formatFileSize(file.size)} — melebihi batas 1,5 MB. ` +
          'Perkecil/kompres berkas lalu coba lagi (penyimpanan browser terbatas).'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onSelect({ name: file.name, size: file.size, dataUrl: String(reader.result || '') });
    };
    reader.onerror = () => setError('Gagal membaca berkas. Coba berkas lain.');
    reader.readAsDataURL(file);
  }

  const isImagePreview = Boolean(previewUrl && (previewUrl.startsWith('data:image') || /\.(png|jpe?g|webp|gif|svg)$/i.test(previewUrl)));

  return (
    <div className="space-y-1.5">
      <label className="block font-medium text-slate-700">{label}</label>
      <div className="flex items-center gap-3">
        {isImagePreview && (
          <img
            src={previewUrl}
            alt={`Pratinjau ${label}`}
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-lg border border-slate-200 bg-white object-contain p-0.5 shrink-0"
          />
        )}
        <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 font-medium cursor-pointer">
          <FileUp className="h-3.5 w-3.5 text-emerald-800" />
          Pilih Berkas
          <input type="file" accept={accept} onChange={handleChange} className="sr-only" aria-label={label} />
        </label>
        {fileName && (
          <span className="inline-flex items-center gap-1 text-slate-600 min-w-0">
            <span className="truncate max-w-[180px]">{fileName}</span>
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                aria-label={`Hapus ${label}`}
                className="p-0.5 text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        )}
      </div>
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
      {error && (
        <p role="alert" className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
          {error}
        </p>
      )}
    </div>
  );
}
