import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Printer,
  QrCode,
  Radio,
  Receipt,
  Send,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiRequest, formatRupiah } from '../../lib/api';
import {
  buildExpenseCategoryBreakdown,
  buildMonthlyCashflowSeries,
  buildSppTargetVsRealization,
  evaluateSppDueReminders,
} from '../../shared/sisitLogic';
import type { ExpenseCategory, Invoice, SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';
import { PaginationBar, SearchInput, usePagination } from '../ListControls';
import { QrCodeCanvas } from '../QrCodeCanvas';

interface FinanceViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
  onPrint: (doc: PrintableDoc) => void;
  navigationFocus?: { key: number; subTab?: string; query?: string } | null;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Gaji & Tunjangan',
  'Operasional & Utilitas',
  'Sarana & Prasarana',
  'Kegiatan & KBM',
  'Lainnya',
];

const EXPENSE_COLORS: Record<ExpenseCategory, string> = {
  'Gaji & Tunjangan': '#065f46',
  'Operasional & Utilitas': '#d97706',
  'Sarana & Prasarana': '#1d4ed8',
  'Kegiatan & KBM': '#0d9488',
  Lainnya: '#64748b',
};

function formatCompactIdr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const jt = abs / 1_000_000;
    return `${sign}${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1)} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)} rb`;
  }
  return `${value}`;
}

export function FinanceView({ user, db, activeUnit, onRefresh, onPrint, navigationFocus }: FinanceViewProps) {
  const [tab, setTab] = useState<'tagihan' | 'pembayaran' | 'pengeluaran' | 'keringanan' | 'tunggakan'>('tagihan');
  const [financeSearch, setFinanceSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [reminderNotice, setReminderNotice] = useState('');
  const [sendingReminders, setSendingReminders] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;
  const todayStr = new Date().toISOString().slice(0, 10);
  const sppDueCandidates = useMemo(
    () => evaluateSppDueReminders(db, todayStr, 7, activeUnit),
    [db, todayStr, activeUnit]
  );

  async function handleDispatchSppReminders() {
    setSendingReminders(true);
    setErrorMsg('');
    setReminderNotice('');
    try {
      const res = await apiRequest<{ sentPushCount: number; sentEmailCount: number }>('/api/reminders/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'SPP',
          unit: activeUnit,
          channels: ['PUSH', 'EMAIL'],
          windowDays: 7,
          refDate: todayStr,
        }),
      });
      setReminderNotice(
        `Pengingat jatuh tempo SPP terkirim ke orang tua: ${res.sentPushCount} push/in-app dan ${res.sentEmailCount} email.`
      );
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pengingat SPP.');
    } finally {
      setSendingReminders(false);
    }
  }

  useEffect(() => {
    if (!navigationFocus) return;
    if (navigationFocus.subTab === 'pembayaran') setTab('pembayaran');
    else if (navigationFocus.subTab === 'pengeluaran') setTab('pengeluaran');
    else if (navigationFocus.subTab === 'tagihan') setTab('tagihan');
    if (navigationFocus.query !== undefined) setFinanceSearch(navigationFocus.query);
  }, [navigationFocus]);

  const arrearsInvoices = useMemo(
    () => db.invoices.filter((i) => unitMatch(i.unit) && i.status !== 'LUNAS'),
    [db.invoices, activeUnit]
  );

  const [monthLabel, setMonthLabel] = useState('Januari 2027');
  const [payInvoiceId, setPayInvoiceId] = useState(arrearsInvoices[0]?.id || '');
  const [payAmount, setPayAmount] = useState('750000');
  const [payMethod, setPayMethod] = useState<'TUNAI' | 'TRANSFER' | 'QRIS'>('TRANSFER');
  const [payNote, setPayNote] = useState('');

  useEffect(() => {
    if (arrearsInvoices.length > 0 && !arrearsInvoices.some((i) => i.id === payInvoiceId)) {
      setPayInvoiceId(arrearsInvoices[0].id);
    }
  }, [arrearsInvoices, payInvoiceId]);

  const allowedUnitsForForm: UnitCode[] = user.role === 'YAYASAN' ? ['TK', 'SD', 'SMP'] : user.units;
  const defaultUnitForForm: UnitCode =
    activeUnit !== 'ALL' && allowedUnitsForForm.includes(activeUnit)
      ? activeUnit
      : allowedUnitsForForm[0] || 'SD';

  const [expUnit, setExpUnit] = useState<UnitCode>(defaultUnitForForm);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Sarana & Prasarana');
  const [expDate, setExpDate] = useState('2026-12-06');
  const [expAmount, setExpAmount] = useState('450000');
  const [expDesc, setExpDesc] = useState('');

  useEffect(() => {
    if (activeUnit !== 'ALL' && allowedUnitsForForm.includes(activeUnit)) {
      setExpUnit(activeUnit);
    }
  }, [activeUnit, user.units]);

  const [waiverStudentId, setWaiverStudentId] = useState(db.students[0]?.id || '');
  const [waiverAmount, setWaiverAmount] = useState('150000');
  const [waiverReason, setWaiverReason] = useState('');

  const expenses = db.expenses || [];

  const cashflowSeries = useMemo(
    () => buildMonthlyCashflowSeries(db.payments, expenses, activeUnit),
    [db.payments, expenses, activeUnit]
  );

  const sppComparison = useMemo(
    () => buildSppTargetVsRealization(db.invoices, activeUnit),
    [db.invoices, activeUnit]
  );

  const expenseBreakdown = useMemo(
    () => buildExpenseCategoryBreakdown(expenses, activeUnit),
    [expenses, activeUnit]
  );

  const totalCashIn = useMemo(
    () => db.payments.filter((p) => unitMatch(p.unit)).reduce((sum, p) => sum + p.amount, 0),
    [db.payments, activeUnit]
  );
  const totalCashOut = useMemo(
    () => expenses.filter((e) => unitMatch(e.unit)).reduce((sum, e) => sum + e.amount, 0),
    [expenses, activeUnit]
  );
  const netBalance = totalCashIn - totalCashOut;
  const totalSppTarget = useMemo(() => sppComparison.reduce((s, r) => s + r.target, 0), [sppComparison]);
  const totalSppRealized = useMemo(() => sppComparison.reduce((s, r) => s + r.realisasi, 0), [sppComparison]);
  const sppPercent = totalSppTarget > 0 ? Math.round((totalSppRealized / totalSppTarget) * 1000) / 10 : 0;

  const visibleInvoices = db.invoices.filter((i) => {
    if (!unitMatch(i.unit)) return false;
    if (!financeSearch.trim()) return true;
    const st = db.students.find((s) => s.id === i.studentId);
    return `${i.invoiceNumber} ${i.category} ${i.monthLabel} ${i.status} ${st?.name || ''} ${st?.nis || ''}`
      .toLowerCase()
      .includes(financeSearch.trim().toLowerCase());
  });

  const visibleExpenses = expenses
    .filter((exp) => {
      if (!unitMatch(exp.unit)) return false;
      if (!financeSearch.trim()) return true;
      return `${exp.description} ${exp.category} ${exp.unit} ${exp.date} ${exp.recordedBy}`
        .toLowerCase()
        .includes(financeSearch.trim().toLowerCase());
    })
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const visiblePayments = db.payments.filter((p) => {
    if (!unitMatch(p.unit)) return false;
    if (!financeSearch.trim()) return true;
    const st = db.students.find((s) => s.id === p.studentId);
    return `${p.receiptNumber} ${p.method} ${p.date} ${st?.name || ''} ${st?.nis || ''}`
      .toLowerCase()
      .includes(financeSearch.trim().toLowerCase());
  });
  const invoicePg = usePagination(visibleInvoices, `${financeSearch}|${activeUnit}|tagihan`);
  const paymentPg = usePagination(visiblePayments, `${financeSearch}|${activeUnit}|bayar`);
  const expensePg = usePagination(visibleExpenses, `${financeSearch}|${activeUnit}|keluar`);
  const arrearsPg = usePagination(arrearsInvoices, `${activeUnit}|tunggakan`);

  async function handleGenerateMonthly() {
    setErrorMsg('');
    try {
      await apiRequest('/api/finance/generate-monthly', {
        method: 'POST',
        body: JSON.stringify({ monthLabel, unit: activeUnit }),
      });
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menerbitkan tagihan bulanan.');
    }
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiRequest('/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: payInvoiceId,
          amount: Number(payAmount),
          method: payMethod,
          note: payNote,
        }),
      });
      setPayNote('');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    }
  }

  // --- Simulasi pembayaran QRIS (prototipe, bukan pembayaran sungguhan) ---
  const [qrisInvoice, setQrisInvoice] = useState<Invoice | null>(null);
  const [qrisCountdown, setQrisCountdown] = useState(120);
  const [qrisPaying, setQrisPaying] = useState(false);
  const [qrisNotice, setQrisNotice] = useState('');

  useEffect(() => {
    if (!qrisInvoice) return;
    setQrisCountdown(120);
    const timer = setInterval(() => setQrisCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [qrisInvoice]);

  const qrisRemaining = qrisInvoice
    ? Math.max(0, qrisInvoice.amount - qrisInvoice.discountAmount - qrisInvoice.paidAmount)
    : 0;
  const qrisStudent = qrisInvoice ? db.students.find((s) => s.id === qrisInvoice.studentId) : undefined;

  async function handleQrisSimulatedPaid() {
    if (!qrisInvoice || qrisRemaining <= 0) return;
    setQrisPaying(true);
    setErrorMsg('');
    try {
      await apiRequest('/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: qrisInvoice.id,
          amount: qrisRemaining,
          method: 'QRIS',
          note: 'Pembayaran QRIS (SIMULASI prototipe — bukan pembayaran sungguhan)',
        }),
      });
      setQrisNotice(
        `Simulasi QRIS berhasil: tagihan ${qrisInvoice.invoiceNumber} sebesar ${formatRupiah(qrisRemaining)} tercatat LUNAS. Ini simulasi prototipe, tidak ada uang sungguhan yang berpindah.`
      );
      setQrisInvoice(null);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mencatat pembayaran simulasi QRIS.');
    } finally {
      setQrisPaying(false);
    }
  }

  async function handleCreateExpense(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await apiRequest('/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({
          unit: expUnit,
          category: expCategory,
          date: expDate,
          amount: Number(expAmount),
          description: expDesc,
        }),
      });
      setExpDesc('');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteExpense(id: string) {
    setErrorMsg('');
    try {
      await apiRequest(`/api/finance/expenses/${id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus pengeluaran.');
    }
  }

  async function handleRequestWaiver(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiRequest('/api/finance/waivers', {
        method: 'POST',
        body: JSON.stringify({
          studentId: waiverStudentId,
          requestedDiscount: Number(waiverAmount),
          reason: waiverReason,
        }),
      });
      setWaiverReason('');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pengajuan keringanan.');
    }
  }

  async function handleDecideWaiver(id: string, status: 'DISETUJUI' | 'DITOLAK') {
    setErrorMsg('');
    try {
      await apiRequest(`/api/finance/waivers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses keputusan yayasan.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Modul 7 · Pencatatan TU & Persetujuan Yayasan</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px] whitespace-nowrap">
              <Radio className="h-3 w-3 animate-pulse" />
              Visualisasi Real-Time ({activeUnit === 'ALL' ? 'Gabungan 3 Unit' : `Unit ${activeUnit}`})
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">Keuangan, Arus Kas & Realisasi SPP</h1>
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {([
            ['tagihan', 'Tagihan SPP'],
            ['pembayaran', 'Catat Bayar & Kuitansi'],
            ['pengeluaran', 'Pengeluaran Sekolah'],
            ['keringanan', 'Keringanan / Beasiswa'],
            ['tunggakan', 'Tunggakan'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-3 rounded-xl font-medium">
          {errorMsg}
        </div>
      )}

      {qrisNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-3 rounded-xl font-medium">
          {qrisNotice}
        </div>
      )}

      {reminderNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-3 rounded-xl font-medium">
          {reminderNotice}
        </div>
      )}

      {sppDueCandidates.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-2.5 text-amber-950">
            <BellRing className="h-4 w-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Terdapat <strong>{sppDueCandidates.length} tagihan SPP</strong> mendekati atau melewati jatuh tempo. Kirim pengingat langsung ke orang tua melalui Push & Email.
            </span>
          </div>
          <button
            type="button"
            disabled={sendingReminders}
            onClick={handleDispatchSppReminders}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            {sendingReminders ? 'Mengirim...' : 'Kirim Pengingat SPP (Push & Email)'}
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Kas Masuk</p>
            <p className="text-lg font-bold text-emerald-800 font-mono tabular-nums mt-1">{formatRupiah(totalCashIn)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {db.payments.filter((p) => unitMatch(p.unit)).length} transaksi kuitansi
            </p>
          </div>
          <span className="p-2 rounded-lg bg-emerald-50 text-emerald-800">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Pengeluaran</p>
            <p className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-1">{formatRupiah(totalCashOut)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {expenses.filter((e) => unitMatch(e.unit)).length} pos belanja sekolah
            </p>
          </div>
          <span className="p-2 rounded-lg bg-amber-50 text-amber-700">
            <ArrowDownRight className="h-4 w-4" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Saldo Kas Bersih</p>
            <p className={`text-lg font-bold font-mono tabular-nums mt-1 ${netBalance >= 0 ? 'text-slate-900' : 'text-red-700'}`}>
              {formatRupiah(netBalance)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Akumulasi pemasukan - pengeluaran</p>
          </div>
          <span className="p-2 rounded-lg bg-slate-100 text-slate-800">
            <Wallet className="h-4 w-4" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Capaian Realisasi SPP</p>
            <p className="text-lg font-bold text-emerald-800 font-mono tabular-nums mt-1">{sppPercent}%</p>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
              {formatRupiah(totalSppRealized)} / {formatRupiah(totalSppTarget)}
            </p>
          </div>
          <span className="p-2 rounded-lg bg-emerald-50 text-emerald-800">
            <TrendingUp className="h-4 w-4" />
          </span>
        </div>
      </div>

      {/* Real-Time Recharts Analytics Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5" data-testid="finance-charts-grid">
        {/* 1. Arus Kas Bulanan */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Arus Kas Bulanan</h2>
              <p className="text-[11px] text-slate-500">Perbandingan kas masuk, pengeluaran, dan saldo bersih</p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
              {cashflowSeries.length} Bulan
            </span>
          </div>
          <div className="w-full min-w-0 h-[240px]" data-testid="chart-cashflow">
            {cashflowSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data transaksi arus kas untuk unit ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <ComposedChart data={cashflowSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                  <YAxis
                    tickFormatter={formatCompactIdr}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(val, name) => [formatRupiah(Number(val ?? 0)), String(name)]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '10px',
                      borderColor: '#cbd5e1',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                  <Bar dataKey="masuk" name="Kas Masuk" fill="#065f46" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="keluar" name="Kas Keluar" fill="#d97706" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Line
                    type="monotone"
                    dataKey="saldo"
                    name="Saldo Bersih"
                    stroke="#0f172a"
                    strokeWidth={2.2}
                    dot={{ r: 3.5, fill: '#0f172a' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 2. Target vs Realisasi SPP */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Target vs Realisasi SPP</h2>
              <p className="text-[11px] text-slate-500">Tagihan SPP netto dibandingkan pembayaran diterima</p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
              {sppPercent}% Tercapai
            </span>
          </div>
          <div className="w-full min-w-0 h-[200px]" data-testid="chart-spp-target">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={sppComparison} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis
                  tickFormatter={formatCompactIdr}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  formatter={(val, name) => [formatRupiah(Number(val ?? 0)), String(name)]}
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: '10px',
                    borderColor: '#cbd5e1',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }} />
                <Bar dataKey="target" name="Target Netto" fill="#cbd5e1" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="realisasi" name="Realisasi SPP" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-3 gap-2">
            {sppComparison.map((item) => (
              <div key={item.unit} className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                <p className="text-[11px] font-semibold text-slate-700">{item.label}</p>
                <p className="text-xs font-mono font-bold text-emerald-800 tabular-nums">{item.persentase}%</p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Kategori Pengeluaran Sekolah */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Kategori Pengeluaran Sekolah</h2>
              <p className="text-[11px] text-slate-500">Proporsi belanja operasional & sarana</p>
            </div>
          </div>
          <div className="w-full min-w-0 h-[175px]" data-testid="chart-expense-category">
            {expenseBreakdown.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada catatan pengeluaran.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={175}>
                <PieChart>
                  <Pie
                    data={expenseBreakdown}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={72}
                    paddingAngle={2}
                  >
                    {expenseBreakdown.map((entry) => (
                      <Cell key={entry.category} fill={EXPENSE_COLORS[entry.category]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [formatRupiah(Number(val ?? 0)), String(name)]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '10px',
                      borderColor: '#cbd5e1',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="space-y-1.5 mt-1">
            {expenseBreakdown.map((item) => (
              <div key={item.category} className="flex items-center justify-between text-[11px] gap-2">
                <span className="flex items-center gap-1.5 text-slate-700 truncate">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: EXPENSE_COLORS[item.category] }}
                  />
                  <span className="truncate">{item.category}</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                  {item.percentage}% · {formatCompactIdr(item.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {tab === 'tagihan' && (
        <div className="space-y-6 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Terbitkan Tagihan SPP Bulanan Otomatis</h2>
              <p className="text-slate-500">Membentuk tagihan untuk seluruh siswa aktif sesuai tarif per unit.</p>
            </div>
            <div className="flex items-center gap-2">
              <input
                aria-label="Label Bulan Tagihan"
                value={monthLabel}
                onChange={(e) => setMonthLabel(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg w-40"
              />
              <button
                type="button"
                onClick={handleGenerateMonthly}
                className="px-4 py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                Generate Tagihan
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Daftar Tagihan ({visibleInvoices.length})</h2>
<SearchInput value={financeSearch} onChange={setFinanceSearch} placeholder="Cari no. tagihan atau nama siswa..." ariaLabel="Filter tagihan atau siswa" />
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">No. Tagihan</th>
                  <th className="px-4 py-3 text-left font-semibold">Siswa & Unit</th>
                  <th className="px-4 py-3 text-left font-semibold">Periode</th>
                  <th className="px-4 py-3 text-right font-semibold">Tagihan Netto</th>
                  <th className="px-4 py-3 text-right font-semibold">Terbayar</th>
                  <th className="px-5 py-3 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoicePg.pageItems.map((inv) => {
                  const st = db.students.find((s) => s.id === inv.studentId);
                  const net = Math.max(0, inv.amount - inv.discountAmount);
                  return (
                    <tr key={inv.id}>
                      <td className="px-5 py-3 font-mono text-slate-500">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">[{inv.unit}] {st?.name || inv.studentId}</td>
                      <td className="px-4 py-3">{inv.category} · {inv.monthLabel}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatRupiah(net)}
                        {inv.discountAmount > 0 && <span className="block text-[10px] text-emerald-700">Potongan {formatRupiah(inv.discountAmount)}</span>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(inv.paidAmount)}</td>
                      <td className="px-5 py-3">
                        <span className="font-mono font-semibold">{inv.status}</span>
                        {inv.status !== 'LUNAS' && (
                          <button
                            type="button"
                            onClick={() => setQrisInvoice(inv)}
                            className="mt-1 flex items-center gap-1 px-2.5 py-1 bg-emerald-800 text-white text-[11px] font-semibold rounded-md cursor-pointer whitespace-nowrap"
                          >
                            <QrCode className="h-3 w-3" />
                            Bayar via QRIS (Simulasi)
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <PaginationBar pg={invoicePg} label="tagihan" />
          </div>
        </div>
      )}

      {tab === 'pembayaran' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={handleRecordPayment} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">Catat Pembayaran (TU)</h2>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pilih Tagihan Belum Lunas</label>
              <select value={payInvoiceId} onChange={(e) => setPayInvoiceId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {arrearsPg.pageItems.map((inv) => {
                  const st = db.students.find((s) => s.id === inv.studentId);
                  const rem = Math.max(0, inv.amount - inv.discountAmount - inv.paidAmount);
                  return (
                    <option key={inv.id} value={inv.id}>
                      {st?.name} · {inv.monthLabel} (Sisa {formatRupiah(rem)})
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nominal Bayar (Rp)</label>
              <input type="number" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Metode</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'TUNAI' | 'TRANSFER' | 'QRIS')} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="TRANSFER">Transfer Bank / VA</option>
                <option value="TUNAI">Tunai di Loket TU</option>
                <option value="QRIS">QRIS (Simulasi)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Catatan</label>
              <input value={payNote} onChange={(e) => setPayNote(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="w-full py-2 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer">
              Simpan & Terbitkan Kuitansi
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Riwayat Pembayaran</h2>
<SearchInput value={financeSearch} onChange={setFinanceSearch} placeholder="Cari no. kuitansi atau nama siswa..." ariaLabel="Filter pembayaran atau kuitansi" />
            </div>
            {paymentPg.pageItems.map((pay) => {
                const st = db.students.find((s) => s.id === pay.studentId);
                return (
                  <div key={pay.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-slate-500">{pay.receiptNumber} · {pay.date} · {pay.method}</p>
                      <p className="font-bold text-slate-900 text-sm">{st?.name || pay.studentId}</p>
                      <p className="text-slate-600 font-mono tabular-nums">{formatRupiah(pay.amount)} — Petugas: {pay.recordedBy}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPrint({ type: 'KUITANSI', payment: pay, student: st })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak Kuitansi PDF
                    </button>
                  </div>
                );
              })}
            <PaginationBar pg={paymentPg} label="pembayaran" />
          </div>
        </div>
      )}

      {tab === 'pengeluaran' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={handleCreateExpense} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Catat Pengeluaran Sekolah</h2>
            <p className="text-slate-500">Data langsung memperbarui grafik arus kas & proporsi pengeluaran.</p>
            <div>
              <label className="block font-medium text-slate-700 mb-1" htmlFor="exp-unit">Unit Sekolah</label>
              <select
                id="exp-unit"
                value={expUnit}
                onChange={(e) => setExpUnit(e.target.value as UnitCode)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {allowedUnitsForForm.map((u) => (
                  <option key={u} value={u}>Unit {u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1" htmlFor="exp-category">Kategori Pengeluaran</label>
              <select
                id="exp-category"
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="exp-date">Tanggal</label>
                <input
                  id="exp-date"
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="exp-amount">Nominal (Rp)</label>
                <input
                  id="exp-amount"
                  type="number"
                  min={1000}
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1" htmlFor="exp-desc">Uraian Pengeluaran</label>
              <textarea
                id="exp-desc"
                required
                rows={3}
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Contoh: Pemeliharaan proyektor kelas & perangkat KBM"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Pengeluaran Sekolah'}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Buku Kas Pengeluaran ({visibleExpenses.length})</h2>
<SearchInput value={financeSearch} onChange={setFinanceSearch} placeholder="Cari kategori atau uraian..." ariaLabel="Filter pengeluaran sekolah" />
            </div>
            <div className="divide-y divide-slate-100">
              {visibleExpenses.length === 0 ? (
                <p className="p-6 text-center text-slate-500">Belum ada data pengeluaran yang cocok.</p>
              ) : (
                expensePg.pageItems.map((exp) => (
                  <div key={exp.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-slate-500">{exp.date}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">Unit {exp.unit}</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: EXPENSE_COLORS[exp.category] }}
                          />
                          {exp.category}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 text-sm truncate">{exp.description}</p>
                      <p className="text-slate-500">Dicatat oleh: {exp.recordedBy}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-bold text-amber-700 tabular-nums text-sm">
                        {formatRupiah(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id)}
                        title="Hapus catatan pengeluaran"
                        aria-label={`Hapus pengeluaran ${exp.description}`}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <PaginationBar pg={expensePg} label="pengeluaran" />
          </div>
        </div>
      )}

      {tab === 'keringanan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form onSubmit={handleRequestWaiver} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Ajukan Keringanan / Beasiswa SPP</h2>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Siswa</label>
              <select value={waiverStudentId} onChange={(e) => setWaiverStudentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {db.students.filter((s) => unitMatch(s.unit)).map((s) => (
                  <option key={s.id} value={s.id}>[{s.unit}] {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nominal Potongan (Rp)</label>
              <input type="number" required value={waiverAmount} onChange={(e) => setWaiverAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Alasan Pengajuan</label>
              <textarea required rows={3} value={waiverReason} onChange={(e) => setWaiverReason(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="w-full py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer">
              Kirim ke Yayasan
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {db.waivers.filter((w) => unitMatch(w.unit)).map((w) => {
              const st = db.students.find((s) => s.id === w.studentId);
              return (
                <div key={w.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-slate-500">Unit {w.unit} · Potongan {formatRupiah(w.requestedDiscount)}</p>
                    <p className="text-sm font-bold text-slate-900">{st?.name || w.studentId}</p>
                    <p className="text-slate-600">{w.reason}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {w.status === 'MENUNGGU_YAYASAN' && user.role === 'YAYASAN' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDecideWaiver(w.id, 'DISETUJUI')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecideWaiver(w.id, 'DITOLAK')}
                          className="px-3 py-1.5 border border-red-300 text-red-700 font-semibold rounded-lg cursor-pointer"
                        >
                          Tolak
                        </button>
                      </>
                    ) : (
                      <span className="font-mono font-semibold text-slate-800">{w.status}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {qrisInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true" aria-label="Simulasi pembayaran QRIS">
          <div className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-xs">
            <div className="bg-amber-400 text-amber-950 text-center font-bold py-2 tracking-wide">
              SIMULASI — BUKAN PEMBAYARAN SUNGGUHAN
            </div>
            <div className="p-6 space-y-4 text-center">
              <div>
                <p className="text-sm font-bold text-slate-900">Bayar via QRIS (Simulasi)</p>
                <p className="text-slate-500 mt-0.5">
                  {db.identity.schoolName} · {qrisInvoice.invoiceNumber}
                </p>
                <p className="text-slate-600">
                  {qrisStudent?.name || qrisInvoice.studentId} · {qrisInvoice.category} {qrisInvoice.monthLabel}
                </p>
              </div>
              <div className="flex justify-center">
                <QrCodeCanvas
                  value={`00020101021226670018ID.CO.QRIS.SIMULASI0118SISIT-PROTOTIPE520454145303360540${String(qrisRemaining).length}${qrisRemaining}5802ID5914${db.identity.schoolName.slice(0, 14).toUpperCase()}6007SIMULASI62070703SIM6304DEMO`}
                  size={196}
                  label="Kode QRIS simulasi"
                />
              </div>
              <div>
                <p className="text-slate-500">Nominal yang harus dibayar</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">{formatRupiah(qrisRemaining)}</p>
                <p className="font-mono tabular-nums text-amber-800 font-semibold mt-1">
                  Kode berlaku {String(Math.floor(qrisCountdown / 60)).padStart(2, '0')}:
                  {String(qrisCountdown % 60).padStart(2, '0')}
                  {qrisCountdown === 0 ? ' — kode kedaluwarsa, tutup dan buka lagi' : ''}
                </p>
              </div>
              <ol className="text-left text-slate-600 space-y-1 list-decimal list-inside bg-slate-50 border border-slate-200 rounded-lg p-3">
                <li>Buka aplikasi bank/e-wallet (simulasi: lewati langkah ini).</li>
                <li>Pindai kode QR di atas dan periksa nominalnya.</li>
                <li>Konfirmasi dengan tombol di bawah untuk mencatat pembayaran simulasi.</li>
              </ol>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setQrisInvoice(null)}
                  className="flex-1 py-2.5 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={qrisPaying || qrisCountdown === 0}
                  onClick={handleQrisSimulatedPaid}
                  className="flex-1 py-2.5 bg-emerald-800 text-white font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {qrisPaying ? 'Mencatat...' : 'Saya sudah bayar (simulasi)'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'tunggakan' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Daftar Siswa Menunggak</h2>
            <p className="font-mono font-bold text-amber-800 tabular-nums">
              Total Tunggakan: {formatRupiah(arrearsInvoices.reduce((s, i) => s + Math.max(0, i.amount - i.discountAmount - i.paidAmount), 0))}
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {arrearsInvoices.map((inv) => {
              const st = db.students.find((s) => s.id === inv.studentId);
              const rem = Math.max(0, inv.amount - inv.discountAmount - inv.paidAmount);
              return (
                <div key={inv.id} className="py-3 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">[{inv.unit}] {st?.name}</p>
                    <p className="text-slate-500">{inv.category} · {inv.monthLabel} · Jatuh tempo {inv.dueDate}</p>
                  </div>
                  <span className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-bold tabular-nums text-amber-800">{formatRupiah(rem)}</span>
                    <button
                      type="button"
                      onClick={() => setQrisInvoice(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-800 text-white text-[11px] font-semibold rounded-md cursor-pointer whitespace-nowrap"
                    >
                      <QrCode className="h-3 w-3" />
                      Bayar via QRIS (Simulasi)
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
          <PaginationBar pg={arrearsPg} label="tunggakan" />
        </div>
      )}
    </div>
  );
}
