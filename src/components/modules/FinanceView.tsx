import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Printer, Receipt } from 'lucide-react';
import { apiRequest, formatRupiah } from '../../lib/api';
import type { SisitDatabase, UnitCode, UserAccount } from '../../shared/types';
import type { PrintableDoc } from '../PrintDocumentModal';

interface FinanceViewProps {
  user: UserAccount;
  db: SisitDatabase;
  activeUnit: UnitCode | 'ALL';
  onRefresh: () => void;
  onPrint: (doc: PrintableDoc) => void;
  navigationFocus?: { key: number; subTab?: string; query?: string } | null;
}

export function FinanceView({ user, db, activeUnit, onRefresh, onPrint, navigationFocus }: FinanceViewProps) {
  const [tab, setTab] = useState<'tagihan' | 'pembayaran' | 'keringanan' | 'tunggakan'>('tagihan');
  const [financeSearch, setFinanceSearch] = useState('');
  const unitMatch = (u: UnitCode) => activeUnit === 'ALL' || u === activeUnit;

  useEffect(() => {
    if (!navigationFocus) return;
    if (navigationFocus.subTab === 'pembayaran') setTab('pembayaran');
    else if (navigationFocus.subTab === 'tagihan') setTab('tagihan');
    if (navigationFocus.query !== undefined) setFinanceSearch(navigationFocus.query);
  }, [navigationFocus]);

  const [monthLabel, setMonthLabel] = useState('Januari 2027');
  const [payInvoiceId, setPayInvoiceId] = useState(db.invoices.find((i) => i.status !== 'LUNAS')?.id || '');
  const [payAmount, setPayAmount] = useState('750000');
  const [payMethod, setPayMethod] = useState<'TUNAI' | 'TRANSFER'>('TRANSFER');
  const [payNote, setPayNote] = useState('');

  const [waiverStudentId, setWaiverStudentId] = useState(db.students[0]?.id || '');
  const [waiverAmount, setWaiverAmount] = useState('150000');
  const [waiverReason, setWaiverReason] = useState('');

  const visibleInvoices = db.invoices.filter((i) => {
    if (!unitMatch(i.unit)) return false;
    if (!financeSearch.trim()) return true;
    const st = db.students.find((s) => s.id === i.studentId);
    return `${i.invoiceNumber} ${i.category} ${i.monthLabel} ${i.status} ${st?.name || ''} ${st?.nis || ''}`
      .toLowerCase()
      .includes(financeSearch.trim().toLowerCase());
  });
  const arrearsInvoices = db.invoices.filter((i) => unitMatch(i.unit) && i.status !== 'LUNAS');

  async function handleGenerateMonthly() {
    await apiRequest('/api/finance/generate-monthly', {
      method: 'POST',
      body: JSON.stringify({ monthLabel, unit: activeUnit }),
    });
    onRefresh();
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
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
  }

  async function handleRequestWaiver(e: FormEvent) {
    e.preventDefault();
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
  }

  async function handleDecideWaiver(id: string, status: 'DISETUJUI' | 'DITOLAK') {
    await apiRequest(`/api/finance/waivers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Modul 7 · Pencatatan TU & Persetujuan Yayasan</p>
          <h1 className="text-2xl font-bold text-slate-900">Keuangan, Tagihan SPP & Keringanan</h1>
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            ['tagihan', 'Tagihan & Generate SPP'],
            ['pembayaran', 'Catat Bayar & Kuitansi'],
            ['keringanan', 'Keringanan / Beasiswa'],
            ['tunggakan', 'Rekap Tunggakan'],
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
              <input
                aria-label="Filter tagihan atau siswa"
                value={financeSearch}
                onChange={(e) => setFinanceSearch(e.target.value)}
                placeholder="Cari no. tagihan atau nama siswa..."
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-full sm:w-64"
              />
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
                {visibleInvoices.map((inv) => {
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
                      <td className="px-5 py-3 font-mono font-semibold">{inv.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
                {arrearsInvoices.map((inv) => {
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
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'TUNAI' | 'TRANSFER')} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="TRANSFER">Transfer Bank / VA</option>
                <option value="TUNAI">Tunai di Loket TU</option>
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
              <input
                aria-label="Filter pembayaran atau kuitansi"
                value={financeSearch}
                onChange={(e) => setFinanceSearch(e.target.value)}
                placeholder="Cari no. kuitansi atau nama siswa..."
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-full sm:w-64"
              />
            </div>
            {db.payments
              .filter((p) => {
                if (!unitMatch(p.unit)) return false;
                if (!financeSearch.trim()) return true;
                const st = db.students.find((s) => s.id === p.studentId);
                return `${p.receiptNumber} ${p.method} ${p.date} ${st?.name || ''} ${st?.nis || ''}`
                  .toLowerCase()
                  .includes(financeSearch.trim().toLowerCase());
              })
              .map((pay) => {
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
                  <span className="font-mono font-bold tabular-nums text-amber-800">{formatRupiah(rem)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
