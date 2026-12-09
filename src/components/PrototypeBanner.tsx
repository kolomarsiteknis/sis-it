import { useEffect, useState } from 'react';
import { FlaskConical, RotateCcw, TriangleAlert } from 'lucide-react';
import { isStaticDemo, PROTOTYPE_BUILD_LABEL, resetStaticDemo } from '../lib/staticDemo';

/**
 * Label "Mode Prototipe" + tombol Reset Data Demo.
 * Hanya tampil pada mode demo statis (GitHub Pages); pada server sungguhan tidak dirender.
 */
export function PrototypeBanner({ compact = false }: { compact?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [storageFull, setStorageFull] = useState(false);

  useEffect(() => {
    const onFull = () => setStorageFull(true);
    window.addEventListener('sisit-storage-full', onFull);
    return () => window.removeEventListener('sisit-storage-full', onFull);
  }, []);

  if (!isStaticDemo) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-950">
      <div
        className={`mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs ${
          compact ? '' : 'max-w-7xl sm:px-6'
        }`}
      >
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <FlaskConical className="h-3.5 w-3.5 shrink-0" />
          <strong>Mode Prototipe</strong>
          <span className="hidden sm:inline">
            — data contoh; perubahan hanya tersimpan di browser ini, bukan data sekolah sungguhan.
          </span>
          <span className="font-mono text-[11px] text-amber-800">{PROTOTYPE_BUILD_LABEL}</span>
        </span>
        {confirming ? (
          <span className="inline-flex items-center gap-2">
            <span className="font-medium">Hapus semua perubahan & kembali ke data contoh awal?</span>
            <button
              type="button"
              onClick={() => resetStaticDemo()}
              className="px-2.5 py-1 bg-amber-800 text-white font-semibold rounded-md cursor-pointer"
            >
              Ya, Reset Data Demo
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-2.5 py-1 border border-amber-300 bg-white font-medium rounded-md cursor-pointer"
            >
              Batal
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-amber-300 bg-white font-semibold rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Data Demo
          </button>
        )}
      </div>
      {storageFull && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pb-2 text-xs font-medium text-red-800 flex items-center gap-1.5">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          Penyimpanan browser penuh — perubahan terakhir (mis. unggahan berkas besar) mungkin tidak tersimpan.
          Gunakan Reset Data Demo atau berkas yang lebih kecil.
        </div>
      )}
    </div>
  );
}
