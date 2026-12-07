import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { GraduationCap, Search, UserCheck, Wallet, X } from 'lucide-react';
import {
  searchWorkspaceRecords,
  type GlobalSearchCategory,
  type GlobalSearchResult,
} from '../shared/sisitLogic';
import type { SisitDatabase, UnitCode, UserAccount } from '../shared/types';

interface GlobalSearchBarProps {
  db: SisitDatabase;
  user: UserAccount;
  activeUnit: UnitCode | 'ALL';
  onSelectResult: (result: GlobalSearchResult) => void;
}

const CATEGORY_META: Record<
  GlobalSearchCategory,
  { label: string; icon: typeof GraduationCap; badgeClass: string }
> = {
  STUDENT: {
    label: 'Siswa',
    icon: GraduationCap,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  TEACHER: {
    label: 'Guru & PTK',
    icon: UserCheck,
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  FINANCE: {
    label: 'Keuangan & Pembayaran',
    icon: Wallet,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export function GlobalSearchBar({ db, user, activeUnit, onSelectResult }: GlobalSearchBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const results = useMemo(
    () => searchWorkspaceRecords(db, user, activeUnit, query, 12),
    [db, user, activeUnit, query]
  );

  const groupedResults = useMemo(() => {
    const groups: Array<{ category: GlobalSearchCategory; items: GlobalSearchResult[] }> = [];
    const order: GlobalSearchCategory[] = ['STUDENT', 'TEACHER', 'FINANCE'];
    for (const cat of order) {
      const items = results.filter((r) => r.category === cat);
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    }
    return groups;
  }, [results]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, activeUnit]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleShortcut(e: globalThis.KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleShortcut);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleShortcut);
    };
  }, []);

  function chooseResult(item: GlobalSearchResult) {
    onSelectResult(item);
    setOpen(false);
    setQuery('');
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!open || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = results[activeIndex];
      if (target) {
        chooseResult(target);
      }
    }
  }

  const trimmedQuery = query.trim();
  const showDropdown = open && trimmedQuery.length > 0;

  // Build flat index lookup so keyboard highlighting works across category groups
  const flatIndexMap = new Map<string, number>();
  results.forEach((r, idx) => flatIndexMap.set(r.id, idx));

  return (
    <div ref={containerRef} role="search" className="relative w-full md:w-80 lg:w-96">
      <div className="relative flex items-center">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 pointer-events-none" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-label="Cari siswa, guru, atau data keuangan"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Cari siswa, guru, atau tagihan..."
          className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 transition-colors"
        />
        {query ? (
          <button
            type="button"
            aria-label="Bersihkan pencarian"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="hidden xl:inline-block absolute right-2.5 text-[10px] font-mono text-slate-400 border border-slate-200 bg-white px-1 rounded pointer-events-none">
            ⌘K
          </kbd>
        )}
      </div>

      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Hasil pencarian global"
          className="absolute left-0 right-0 md:min-w-[26rem] md:left-1/2 md:-translate-x-1/2 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40 max-h-96 overflow-y-auto"
        >
          {groupedResults.length === 0 ? (
            <div className="px-4 py-5 text-center text-xs text-slate-500">
              Tidak ada data siswa, guru, atau keuangan yang cocok untuk &ldquo;{trimmedQuery}&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {groupedResults.map((group) => {
                const meta = CATEGORY_META[group.category];
                const Icon = meta.icon;
                return (
                  <div key={group.category} className="py-1.5">
                    <div className="px-3 py-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      <span>{meta.label}</span>
                    </div>
                    {group.items.map((item) => {
                      const idx = flatIndexMap.get(item.id) ?? 0;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => chooseResult(item)}
                          className={`w-full text-left px-3 py-2 flex items-start justify-between gap-2.5 text-xs transition-colors cursor-pointer ${
                            isActive ? 'bg-emerald-50/90' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{item.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border whitespace-nowrap shrink-0 ${meta.badgeClass}`}
                          >
                            {item.unitLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
