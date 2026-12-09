import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';

interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

function getBarcodeDetector(): BarcodeDetectorCtor | null {
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return typeof ctor === 'function' ? ctor : null;
}

/**
 * Pemindai QR kartu siswa memakai kamera perangkat (BarcodeDetector native).
 * Membutuhkan HTTPS (GitHub Pages sudah HTTPS) dan browser yang mendukung
 * BarcodeDetector (Chrome/Edge Android & desktop). Bila tidak tersedia,
 * tampilkan pesan dan pengguna tetap bisa memasukkan token manual.
 */
export function QrCameraScanner({ onDetected }: { onDetected: (token: string) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const detectedRef = useRef(false);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  const supported = typeof window !== 'undefined' && Boolean(getBarcodeDetector()) && Boolean(navigator.mediaDevices?.getUserMedia);

  function stop() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActive(false);
  }

  useEffect(() => stop, []); // matikan kamera saat komponen dilepas

  async function start() {
    setError('');
    detectedRef.current = false;
    const Detector = getBarcodeDetector();
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setError(
        'Kamera/BarcodeDetector tidak tersedia di browser ini. Gunakan Chrome/Edge lewat HTTPS, atau masukkan token QR secara manual di bawah.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setActive(true);
      // tunggu elemen video terpasang
      requestAnimationFrame(async () => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        const detector = new Detector({ formats: ['qr_code'] });
        const tick = async () => {
          if (detectedRef.current || !streamRef.current) return;
          try {
            if (video.readyState >= 2) {
              const codes = await detector.detect(video);
              const value = codes[0]?.rawValue?.trim();
              if (value) {
                detectedRef.current = true;
                stop();
                onDetected(value);
                return;
              }
            }
          } catch {
            // frame belum siap; lanjutkan
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      setActive(false);
      setError(
        'Tidak bisa membuka kamera (izin ditolak atau kamera dipakai aplikasi lain). Periksa izin kamera browser — kamera hanya berjalan di HTTPS — atau masukkan token manual.'
      );
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {!active ? (
          <button
            type="button"
            onClick={start}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
          >
            <Camera className="h-4 w-4" />
            Pindai dengan Kamera HP
          </button>
        ) : (
          <button
            type="button"
            onClick={stop}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-red-300 text-red-700 font-semibold rounded-lg cursor-pointer"
          >
            <CameraOff className="h-4 w-4" />
            Matikan Kamera
          </button>
        )}
        <span className="text-[11px] text-slate-500">
          Kamera memerlukan HTTPS dan browser pendukung BarcodeDetector (Chrome/Edge). Arahkan ke QR kartu siswa;
          token terbaca otomatis lalu tampil pratinjau untuk dikonfirmasi.
        </span>
      </div>
      {!supported && !error && (
        <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
          Browser ini belum mendukung pemindaian kamera (BarcodeDetector/getUserMedia tidak tersedia).
          Token QR tetap bisa dimasukkan manual di bawah.
        </p>
      )}
      {error && (
        <p role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700">
          {error}
        </p>
      )}
      {active && (
        <div className="relative max-w-sm rounded-xl overflow-hidden border border-slate-300 bg-slate-900">
          <video ref={videoRef} playsInline muted className="w-full aspect-[4/3] object-cover" />
          <div className="absolute inset-8 border-2 border-emerald-400/80 rounded-lg pointer-events-none" />
          <p className="absolute inset-x-0 bottom-0 bg-slate-900/70 text-white text-[11px] px-3 py-1.5 text-center">
            Mencari kode QR kartu siswa…
          </p>
        </div>
      )}
    </div>
  );
}
