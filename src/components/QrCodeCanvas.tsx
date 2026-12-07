import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeCanvas({ value, size = 112, label }: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value || 'SISIT', {
      width: size * 2,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center border border-slate-200 bg-slate-50 text-[10px] font-mono text-slate-500"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={label || `Kode QR ${value}`}
      style={{ width: size, height: size }}
      className="block rounded border border-slate-200 bg-white p-1"
    />
  );
}
