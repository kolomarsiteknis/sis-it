import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Loader2, X } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Lenis smooth scroll global, sinkron GSAP ScrollTrigger. Mati saat reduced-motion. */
export function useLenis() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({ duration: 1.05, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);
}

/**
 * GSAP + ScrollTrigger: judul h1/h2 teks polos muncul per kata saat masuk layar.
 * Hanya judul tanpa elemen anak kompleks; reduced-motion -> fade singkat.
 * Panggil ulang tiap view/modul berubah (dep), judul yang sudah diproses dilewati.
 */
export function useHeadingWordReveal(dep: unknown) {
  useEffect(() => {
    const reduced = prefersReducedMotion();
    const headings = Array.from(document.querySelectorAll<HTMLElement>('h1, h2')).filter(
      (h) => !h.dataset.fxWords && h.children.length === 0 && (h.textContent || '').trim().length > 0
    );
    const triggers: ScrollTrigger[] = [];
    headings.forEach((h) => {
      h.dataset.fxWords = '1';
      const words = (h.textContent || '').trim().split(/\s+/);
      h.textContent = '';
      const spans = words.map((w) => {
        const s = document.createElement('span');
        s.className = 'fx-word';
        s.textContent = w;
        h.appendChild(s);
        h.appendChild(document.createTextNode(' '));
        return s;
      });
      const tween = reduced
        ? gsap.fromTo(spans, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'power2.out' })
        : gsap.fromTo(
            spans,
            { opacity: 0, y: 14, rotateX: -35 },
            { opacity: 1, y: 0, rotateX: 0, duration: 0.45, ease: 'power3.out', stagger: 0.045 }
          );
      tween.pause();
      triggers.push(
        ScrollTrigger.create({
          trigger: h,
          start: 'top 92%',
          once: true,
          onEnter: () => tween.play(),
        })
      );
    });
    ScrollTrigger.refresh();
    return () => triggers.forEach((t) => t.kill());
  }, [dep]);
}

/** Card entrance Motion: spring halus, stagger lewat prop index, hover terangkat. */
export function FxCard({
  children,
  index = 0,
  className = '',
  layoutId,
  onClick,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  layoutId?: string;
  onClick?: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      layoutId={layoutId}
      onClick={onClick}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{
        type: 'spring',
        stiffness: 320,
        damping: 28,
        delay: Math.min(index, 8) * 0.04,
      }}
      whileHover={reduced ? undefined : { y: -3, boxShadow: '0 10px 24px rgba(2,44,34,0.10)' }}
      whileTap={onClick ? { scale: 0.985 } : undefined}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Bottom sheet mobile / modal tengah desktop.
 * Swipe ke bawah untuk menutup (mobile), overlay, silang, Escape.
 * Exit lebih cepat dari masuk. Isi data-lenis-prevent.
 */
export function BottomSheet({
  open,
  title,
  onClose,
  children,
  layoutId,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  layoutId?: string;
}) {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-slate-950/55"
            onClick={onClose}
          />
          <motion.div
            layoutId={layoutId}
            initial={reduced ? { opacity: 0 } : { y: '100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0, transition: { duration: 0.15 } } : { y: '100%', transition: { duration: 0.18, ease: 'easeIn' } }}
            transition={{ type: 'spring', stiffness: 340, damping: 32 }}
            drag={reduced ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
            className="relative w-full sm:max-w-lg max-h-[86dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden" aria-hidden="true">
              <span className="h-1.5 w-11 rounded-full bg-slate-300" />
            </div>
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-900 truncate">{title}</p>
              <button
                type="button"
                aria-label="Tutup"
                onClick={onClose}
                className="min-h-11 min-w-11 -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div data-lenis-prevent className="overflow-y-auto px-5 py-4 text-sm text-slate-700">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Toast swipe menyamping untuk menutup, exit cepat. */
export function SwipeToast({ message, onDismiss }: { message: string | null; onDismiss: () => void }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: 80, transition: { duration: 0.15 } }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          drag={reduced ? false : 'x'}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.7}
          onDragEnd={(_, info) => {
            if (Math.abs(info.offset.x) > 70) onDismiss();
          }}
          className="fixed top-3 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-[60] px-4 py-3 rounded-xl bg-emerald-950 text-white text-xs font-medium shadow-xl flex items-center justify-between gap-3"
          role="status"
        >
          <span>{message}</span>
          <button type="button" aria-label="Tutup notifikasi" onClick={onDismiss} className="min-h-8 min-w-8 flex items-center justify-center cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Rolling numbers: digit bergulir ke nilai baru, nilai akhir persis data. */
export function RollingNumber({
  value,
  format = (n: number) => Math.round(n).toLocaleString('id-ID'),
  className = '',
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const prev = useRef(0);
  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      prev.current = value;
      return;
    }
    const from = prev.current;
    const controls = gsap.to(
      { n: from },
      {
        n: value,
        duration: 0.7,
        ease: 'power3.out',
        onUpdate: function () {
          setDisplay((this.targets()[0] as { n: number }).n);
        },
        onComplete: () => {
          prev.current = value;
          setDisplay(value);
        },
      }
    );
    return () => {
      controls.kill();
    };
  }, [value, reduced]);
  return <span className={`tabular-nums ${className}`}>{format(display)}</span>;
}

/** Skeleton loading shimmer berbentuk kartu. */
export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Memuat data" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="fx-skeleton h-3 w-2/3 rounded" />
          <div className="fx-skeleton h-7 w-1/2 rounded" />
          <div className="fx-skeleton h-3 w-5/6 rounded" />
        </div>
      ))}
    </div>
  );
}

/** Morph tombol: idle -> loading -> sukses -> kembali, ukuran stabil. */
export function MorphButton({
  state,
  idleLabel,
  loadingLabel,
  successLabel,
  className = '',
  type = 'submit',
  disabled,
  onClick,
  style,
}: {
  state: 'idle' | 'loading' | 'success';
  idleLabel: string;
  loadingLabel: string;
  successLabel: string;
  className?: string;
  type?: 'submit' | 'button';
  disabled?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled || state === 'loading'}
      onClick={onClick}
      style={style}
      whileTap={{ scale: 0.98 }}
      className={`inline-flex items-center justify-center gap-2 min-h-11 ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={state}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="inline-flex items-center gap-2 whitespace-nowrap"
        >
          {state === 'loading' && <Loader2 className="h-4 w-4 animate-spin" />}
          {state === 'success' && <Check className="h-4 w-4" />}
          {state === 'loading' ? loadingLabel : state === 'success' ? successLabel : idleLabel}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

/**
 * Pull to refresh halaman aplikasi: tarik dari scroll paling atas.
 * Indikator mengikuti tarikan; lepas melewati ambang -> onRefresh.
 */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => void | Promise<void>; children: ReactNode }) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const THRESHOLD = 72;

  return (
    <div
      onTouchStart={(e) => {
        if (window.scrollY <= 0 && !refreshing) startY.current = e.touches[0].clientY;
      }}
      onTouchMove={(e) => {
        if (startY.current === null) return;
        const dy = e.touches[0].clientY - startY.current;
        if (dy > 0 && window.scrollY <= 0) setPull(Math.min(dy * 0.5, 96));
      }}
      onTouchEnd={async () => {
        if (pull >= THRESHOLD && !refreshing) {
          setRefreshing(true);
          setPull(56);
          try {
            await onRefresh();
          } finally {
            setRefreshing(false);
            setPull(0);
          }
        } else {
          setPull(0);
        }
        startY.current = null;
      }}
    >
      <div
        className="overflow-hidden flex items-end justify-center text-[11px] font-semibold text-emerald-800"
        style={{ height: pull, transition: startY.current === null ? 'height 200ms ease-out' : 'none' }}
        aria-live="polite"
      >
        {pull > 8 && (
          <span className="pb-2 inline-flex items-center gap-2">
            {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {refreshing ? 'Menyegarkan…' : pull >= THRESHOLD ? 'Lepas untuk menyegarkan' : 'Tarik untuk menyegarkan'}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
