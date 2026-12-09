import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

export interface PaginationState<T> {
  pageItems: T[];
  page: number;
  setPage: (p: number) => void;
  totalPages: number;
  total: number;
  from: number;
  to: number;
  pageSize: number;
  setPageSize: (n: number) => void;
}

/** Paginasi sisi-klien untuk daftar panjang. resetKey berubah -> kembali ke halaman 1. */
export function usePagination<T>(items: T[], resetKey = '', initialPageSize = 20): PaginationState<T> {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(total, safePage * pageSize);
  const pageItems = items.slice(from === 0 ? 0 : from - 1, to);

  return { pageItems, page: safePage, setPage, totalPages, total, from, to, pageSize, setPageSize };
}

export function PaginationBar<T>({ pg, label = 'data' }: { pg: PaginationState<T>; label?: string }) {
  if (pg.total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50/60 text-xs text-slate-600">
      <span>
        Menampilkan <strong className="text-slate-900">{pg.from}–{pg.to}</strong> dari{' '}
        <strong className="text-slate-900">{pg.total}</strong> {label}
      </span>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1">
          Per halaman
          <select
            aria-label="Jumlah data per halaman"
            value={pg.pageSize}
            onChange={(e) => pg.setPageSize(Number(e.target.value))}
            className="px-1.5 py-1 border border-slate-300 rounded bg-white"
          >
            {[10, 15, 20, 25, 50].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={pg.page <= 1}
          onClick={() => pg.setPage(pg.page - 1)}
          className="inline-flex items-center gap-0.5 px-2 py-1 border border-slate-300 rounded bg-white font-medium disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Sebelumnya
        </button>
        <span className="font-mono tabular-nums">
          Hal. {pg.page}/{pg.totalPages}
        </span>
        <button
          type="button"
          disabled={pg.page >= pg.totalPages}
          onClick={() => pg.setPage(pg.page + 1)}
          className="inline-flex items-center gap-0.5 px-2 py-1 border border-slate-300 rounded bg-white font-medium disabled:opacity-40 cursor-pointer"
        >
          Berikutnya <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  ariaLabel: string;
}) {
  return (
    <span className="relative inline-block w-full sm:w-64">
      <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
      />
    </span>
  );
}
