import React, { useEffect, useState } from 'react';
import { Download, MessageCircle, Printer, Receipt, RotateCcw, Stamp } from 'lucide-react';
import { Modal, StatusLabel } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';
import { Invoice, InvoiceItem, PaymentMethodType } from '../../types/database';
import {
  buildInvoiceWhatsAppMessage,
  buildInvoiceWhatsAppUrl,
  exportInvoicePDF,
  exportThermalReceiptPDF,
  formatDateTime,
  formatQAR,
  resolveInvoiceBrand,
} from '../../utils/formatters';

export interface InvoicePaymentRow {
  id: string;
  referenceNumber: string;
  paymentMethod: string;
  amount: number;
  status: 'Completed' | 'Reversed' | 'Refunded';
  paymentDate: string;
}

export const InvoiceDocumentModal: React.FC<{
  invoice: Invoice | null;
  onClose: () => void;
  customItems?: InvoiceItem[];
  customPayments?: InvoicePaymentRow[];
  readOnly?: boolean;
}> = ({ invoice, onClose, customItems, customPayments, readOnly = false }) => {
  const { db, currentUser, t, lang, recordInvoicePayment, refundInvoice } = useApp();
  const [viewMode, setViewMode] = useState<'a4' | 'thermal'>('a4');
  const [showStamp, setShowStamp] = useState(true);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethodType>('Cash');
  const [bankId, setBankId] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [showRefundBox, setShowRefundBox] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!bankId && db.bankAccounts.length > 0) {
      setBankId(db.bankAccounts[0].id);
    }
  }, [db.bankAccounts, bankId]);

  if (!invoice) return null;

  const brand = resolveInvoiceBrand(db.settings);
  const items = customItems ?? db.invoiceItems.filter((it) => it.invoiceId === invoice.id);
  const payments: InvoicePaymentRow[] =
    customPayments ?? db.payments.filter((p) => p.invoiceId === invoice.id);
  const staff = db.staff.find((s) => s.id === invoice.assignedStaffId);
  const staffName = staff ? (lang === 'ar' ? staff.fullNameAr : staff.fullName) : 'Staff';
  const canAuthorize =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const isPaid = invoice.status === 'Paid';
  const isPartial = invoice.status === 'Partially Paid';
  const isVoid = invoice.status === 'Refunded' || invoice.status === 'Cancelled';
  const stampDateStr = (payments[payments.length - 1]?.paymentDate ?? invoice.invoiceDate).slice(0, 10);

  const handlePrint = () => {
    const styleId = 'dynamic-print-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      viewMode === 'thermal'
        ? '@page { size: 80mm auto; margin: 2mm; }'
        : '@page { size: A4 portrait; margin: 8mm; }';

    const cleanup = () => {
      document.getElementById(styleId)?.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  const handleDownloadPdf = () => {
    if (viewMode === 'thermal') {
      void exportThermalReceiptPDF(invoice, items, staff?.fullName ?? 'Staff', db.settings, showStamp);
    } else {
      void exportInvoicePDF(invoice, items, staff?.fullName ?? 'Staff', db.settings, showStamp);
    }
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(payAmount);
    if (!Number.isFinite(num) || num <= 0 || submitting) return;
    setSubmitting(true);
    try {
      const res = await recordInvoicePayment(invoice.id, {
        method: payMethod,
        amount: num,
        bankAccountId: payMethod === 'Bank Transfer' || payMethod === 'Card' ? bankId || undefined : undefined,
      });
      if (res.ok) setPayAmount('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefund = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await refundInvoice(invoice.id, refundReason);
      if (res.ok) {
        setShowRefundBox(false);
        setRefundReason('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={Boolean(invoice)} onClose={onClose} title={`${invoice.invoiceNumber}`} maxWidth="max-w-4xl">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[#E5E7EB] no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F7FAF7] border border-[#E5E7EB] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('a4')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                viewMode === 'a4' ? 'bg-white text-[#14532D] shadow-sm' : 'text-[#6B7280]'
              }`}
            >
              A4 Bilingual Invoice
            </button>
            <button
              type="button"
              onClick={() => setViewMode('thermal')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                viewMode === 'thermal' ? 'bg-white text-[#14532D] shadow-sm' : 'text-[#6B7280]'
              }`}
            >
              80mm Thermal Receipt
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowStamp((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
              showStamp
                ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                : 'bg-white border-[#E5E7EB] text-[#6B7280]'
            }`}
          >
            <Stamp className="w-3.5 h-3.5" />
            <span>{showStamp ? 'Seal: ON' : 'Seal: OFF'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={buildInvoiceWhatsAppUrl(
              invoice.customerMobile,
              buildInvoiceWhatsAppMessage(invoice, items, staffName, db.settings)
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{viewMode === 'a4' ? 'Download A4 PDF' : 'Download 80mm PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#16A34A] rounded-lg inline-flex items-center gap-1.5"
          >
            {viewMode === 'a4' ? <Printer className="w-3.5 h-3.5" /> : <Receipt className="w-3.5 h-3.5" />}
            <span>{viewMode === 'a4' ? 'Print A4' : 'Print 80mm'}</span>
          </button>
          {!readOnly && canAuthorize && invoice.status !== 'Refunded' && invoice.status !== 'Cancelled' && invoice.status !== 'Draft' && (
            <button
              type="button"
              onClick={() => setShowRefundBox((prev) => !prev)}
              className="px-3 py-1.5 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.refund}</span>
            </button>
          )}
        </div>
      </div>

      {/* Refund Box */}
      {!readOnly && showRefundBox && (
        <div className="mb-4 p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl space-y-2.5 no-print">
          <p className="text-xs font-semibold text-[#DC2626]">
            Authorized Refund Reversal (creates reversal ledger entries for all posted payments)
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Enter mandatory refund reason..."
              className="flex-1 px-3 py-2 text-xs bg-white border border-[#FECACA] rounded-lg"
            />
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleRefund()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg"
            >
              Confirm Refund
            </button>
          </div>
        </div>
      )}

      {/* Due Payment Collection Box */}
      {!readOnly && invoice.dueAmount > 0 && invoice.status !== 'Refunded' && invoice.status !== 'Cancelled' && invoice.status !== 'Draft' && (
        <form
          onSubmit={(e) => void handleCollectDue(e)}
          className="mb-4 p-4 bg-[#F7FAF7] border border-[#BBF7D0] rounded-xl flex flex-wrap items-end gap-3 no-print"
        >
          <div>
            <label className="block text-xs font-semibold text-[#14532D] mb-1">Collect Due Amount (QAR)</label>
            <input
              type="number"
              step="0.01"
              max={invoice.dueAmount}
              min="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder={invoice.dueAmount.toFixed(2)}
              className="w-36 px-3 py-1.5 text-sm bg-white border border-[#E5E7EB] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532D] mb-1">Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethodType)}
              className="px-3 py-1.5 text-sm bg-white border border-[#E5E7EB] rounded-lg"
            >
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>
          {(payMethod === 'Bank Transfer' || payMethod === 'Card') && (
            <div>
              <label className="block text-xs font-semibold text-[#14532D] mb-1">Bank Account</label>
              <select
                value={bankId}
                onChange={(e) => setBankId(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white border border-[#E5E7EB] rounded-lg"
              >
                {db.bankAccounts.length === 0 ? (
                  <option value="">No bank accounts</option>
                ) : (
                  db.bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bankName} (•••• {b.lastFourDigits})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg"
          >
            {submitting ? '...' : 'Record Payment'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              try {
                const res = await recordInvoicePayment(invoice.id, {
                  method: payMethod,
                  amount: invoice.dueAmount,
                  bankAccountId: payMethod === 'Bank Transfer' || payMethod === 'Card' ? bankId || undefined : undefined,
                });
                if (res.ok) setPayAmount('');
              } finally {
                setSubmitting(false);
              }
            }}
            className="px-4 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] border border-[#86EFAC] rounded-lg"
          >
            Mark Full Paid ({formatQAR(invoice.dueAmount)})
          </button>
        </form>
      )}

      {/* Printable Preview */}
      {viewMode === 'a4' ? (
        <div
          id="printable-invoice-area"
          className="bg-white border border-[#D1D5DB] rounded-xl overflow-hidden shadow-sm"
        >
          {/* Top Emerald + Gold Brand Ribbon */}
          <div className="h-2.5 bg-[#14532D]" />
          <div className="h-1 bg-[#EAB308]" />

          <div className="p-6 sm:p-7 space-y-5">
            {/* Bilingual Letterhead Header: English Left | Official Logo Center | Arabic Right */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 pb-5 border-b-2 border-[#14532D]/15">
              {/* English Side */}
              <div className="sm:col-span-5 text-start space-y-0.5">
                <h3 className="text-lg font-extrabold tracking-tight text-[#14532D] leading-tight uppercase">
                  {brand.nameEn}
                </h3>
                {brand.taglineEn && (
                  <p className="text-xs font-semibold text-[#374151]">{brand.taglineEn}</p>
                )}
                <div className="pt-1 text-[11px] text-[#4B5563] font-mono-num space-y-0.5">
                  <div>
                    <span className="font-semibold text-[#1F2937]">C.R:</span> {brand.crNumber} · {brand.addressEn}
                  </div>
                  <div>
                    <span className="font-semibold text-[#1F2937]">Mob:</span> {brand.mobile} ·{' '}
                    <span className="font-semibold text-[#1F2937]">Tel:</span> {brand.tel}
                  </div>
                </div>
              </div>

              {/* Center Official Transparent Logo */}
              <div className="sm:col-span-2 flex justify-center">
                <img
                  src={brand.logoUrl}
                  alt={brand.fullNameEn}
                  className="h-20 w-auto max-w-[96px] object-contain shrink-0"
                />
              </div>

              {/* Arabic Side */}
              <div className="sm:col-span-5 text-end space-y-0.5" dir="rtl">
                <h3 className="text-xl font-extrabold text-[#14532D] leading-tight">
                  {brand.nameAr}
                </h3>
                {brand.taglineAr && (
                  <p className="text-xs font-semibold text-[#374151]">{brand.taglineAr}</p>
                )}
                <div className="pt-1 text-[11px] text-[#4B5563] space-y-0.5">
                  <div>
                    <span className="font-semibold text-[#1F2937]">س.ت :</span>{' '}
                    <span className="font-mono-num">{brand.crNumber}</span> · {brand.addressAr}
                  </div>
                  <div>
                    <span className="font-semibold text-[#1F2937]">جوال :</span>{' '}
                    <span className="font-mono-num" dir="ltr">{brand.mobile}</span> ·{' '}
                    <span className="font-semibold text-[#1F2937]">هاتف :</span>{' '}
                    <span className="font-mono-num" dir="ltr">{brand.tel}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Invoice Title & Meta Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#F7FAF7] border border-[#E5E7EB] rounded-lg">
              <div>
                <div className="text-[11px] font-bold tracking-wider uppercase text-[#14532D]">
                  SERVICE INVOICE <span className="text-[#9CA3AF] mx-1">/</span>{' '}
                  <span dir="rtl">فاتورة خدمات</span>
                </div>
                <div className="text-xl font-extrabold font-mono-num text-[#111827] leading-tight mt-0.5">
                  {invoice.invoiceNumber}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:text-end">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    Date / التاريخ
                  </div>
                  <div className="text-xs font-bold font-mono-num text-[#1F2937]">
                    {formatDateTime(invoice.invoiceDate, lang)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280] mb-0.5">
                    Status / الحالة
                  </div>
                  <StatusLabel status={invoice.status} />
                </div>
              </div>
            </div>

            {/* Bill To & Transaction Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="p-3.5 border border-[#E5E7EB] rounded-lg space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#6B7280] mb-1">
                  Bill To / بيانات العميل
                </div>
                <div dir="auto" className="text-sm font-bold text-[#111827]">
                  {invoice.customerName || 'Walk-in Customer'}
                </div>
                {invoice.customerMobile && (
                  <div className="text-[#4B5563] font-mono-num">Mob: {invoice.customerMobile}</div>
                )}
                {invoice.customerQid && (
                  <div className="text-[#4B5563] font-mono-num">QID: {invoice.customerQid}</div>
                )}
              </div>

              <div className="p-3.5 border border-[#E5E7EB] rounded-lg space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#6B7280] mb-1">
                  Handled By / الموظف المسؤول
                </div>
                <div className="text-sm font-bold text-[#111827]">{staffName}</div>
                <div className="text-[#4B5563]">
                  {invoice.notes || 'Printing, Translation & Typing Center Processing'}
                </div>
              </div>
            </div>

            {/* Services Table */}
            <div className="overflow-x-auto border border-[#E5E7EB] rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-[#14532D] text-white">
                  <tr>
                    <th className="text-center px-2.5 py-2.5 w-10">#</th>
                    <th className="text-start px-3 py-2.5">Service Description / وصف الخدمة</th>
                    <th className="text-center px-2 py-2.5 w-12">Qty</th>
                    <th className="text-end px-2 py-2.5">Gov Fee</th>
                    <th className="text-end px-2 py-2.5">Service Fee</th>
                    <th className="text-end px-2 py-2.5">Addl.</th>
                    <th className="text-end px-2 py-2.5">Disc.</th>
                    <th className="text-end px-3 py-2.5">Total (QAR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {items.map((it, idx) => (
                    <tr key={it.id} className={idx % 2 === 1 ? 'bg-[#F9FAFB]' : 'bg-white'}>
                      <td className="px-2.5 py-2.5 text-center font-mono-num text-[#6B7280]">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[#111827]">{it.serviceNameEn}</div>
                        <div className="text-[11px] text-[#6B7280]" dir="rtl">
                          {it.serviceNameAr}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono-num font-semibold">{it.quantity}</td>
                      <td className="px-2 py-2.5 text-end font-mono-num">{it.governmentFee.toFixed(2)}</td>
                      <td className="px-2 py-2.5 text-end font-mono-num">{it.serviceCharge.toFixed(2)}</td>
                      <td className="px-2 py-2.5 text-end font-mono-num">{it.additionalCharge.toFixed(2)}</td>
                      <td className="px-2 py-2.5 text-end font-mono-num text-[#DC2626]">{it.discount.toFixed(2)}</td>
                      <td className="px-3 py-2.5 text-end font-mono-num font-bold text-[#14532D]">
                        {it.lineTotal.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Payments + Official Stamp/Seal (Left) & Totals Box (Right) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 pt-1 items-start">
              <div className="sm:col-span-7 space-y-4">
                <div className="text-xs space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-[#6B7280]">
                    Payment Records / سجل الدفعات
                  </div>
                  {payments.length === 0 ? (
                    <div className="text-[#6B7280] italic">No payments recorded yet.</div>
                  ) : (
                    <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg overflow-hidden">
                      {payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-3 py-1.5 bg-white text-[#374151]"
                        >
                          <span>
                            <span className="font-mono-num font-semibold text-[#111827]">{p.referenceNumber}</span>{' '}
                            · {p.paymentMethod}
                            {p.status !== 'Completed' && (
                              <span className="ms-1.5 text-[10px] font-semibold text-[#DC2626]">({p.status})</span>
                            )}
                          </span>
                          <span
                            className={`font-mono-num font-semibold ${
                              p.status !== 'Completed' ? 'line-through text-[#DC2626]' : 'text-[#14532D]'
                            }`}
                          >
                            {formatQAR(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Official Rubber Seal + Status Stamp Area */}
                <div className="flex flex-wrap items-end justify-between gap-4 pt-2 min-h-[108px]">
                  <div className="flex items-center gap-3">
                    {showStamp && (
                      <img
                        src={brand.sealUrl}
                        alt="Dar Altamayuz Official Seal"
                        className="w-40 h-auto object-contain select-none -rotate-3 opacity-95"
                      />
                    )}
                    {showStamp && isPaid && (
                      <div className="-rotate-12 border-[3px] border-[#16A34A] rounded-lg p-0.5 select-none bg-[#F0FDF4]/60">
                        <div className="border border-[#16A34A] rounded px-3.5 py-1 text-center">
                          <div className="text-lg font-black tracking-[0.18em] text-[#15803D] leading-none">
                            PAID
                          </div>
                          <div className="text-[10px] font-bold text-[#15803D] leading-tight mt-0.5" dir="rtl">
                            مدفوع
                          </div>
                          <div className="text-[9px] font-mono-num font-semibold text-[#166534] border-t border-[#16A34A]/50 mt-0.5 pt-0.5">
                            {stampDateStr}
                          </div>
                        </div>
                      </div>
                    )}
                    {showStamp && isPartial && (
                      <div className="-rotate-6 border-2 border-[#D97706] rounded-lg px-3 py-1 text-center bg-[#FFFBEB]/80">
                        <div className="text-xs font-extrabold tracking-widest text-[#B45309]">
                          PARTIAL PAID
                        </div>
                        <div className="text-[9px] font-bold text-[#B45309]" dir="rtl">
                          مدفوع جزئياً
                        </div>
                      </div>
                    )}
                    {showStamp && isVoid && (
                      <div className="-rotate-6 border-2 border-[#DC2626] rounded-lg px-3 py-1 text-center bg-[#FEF2F2]/80">
                        <div className="text-xs font-extrabold tracking-widest text-[#B91C1C] uppercase">
                          {invoice.status}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="text-[10px] text-[#6B7280] pt-2 border-t border-[#9CA3AF] min-w-[140px] text-center">
                    Authorized Signature / التوقيع المعتمد
                  </div>
                </div>
              </div>

              {/* Totals Summary Box */}
              <div className="sm:col-span-5 border border-[#E5E7EB] rounded-lg overflow-hidden text-xs">
                <div className="p-3.5 space-y-2 bg-[#F7FAF7]">
                  <div className="flex justify-between">
                    <span className="text-[#4B5563]">Gov Fees / الرسوم الحكومية</span>
                    <span className="font-mono-num font-medium">{formatQAR(invoice.subtotalGovFee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#4B5563]">Service Fee / أتعاب الخدمة</span>
                    <span className="font-mono-num font-medium">
                      {formatQAR(invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#DC2626]">
                    <span>Discount / الخصم</span>
                    <span className="font-mono-num font-medium">- {formatQAR(invoice.totalDiscount)}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center px-3.5 py-2.5 bg-[#14532D] text-white font-bold text-sm">
                  <span>Total / الإجمالي</span>
                  <span className="font-mono-num">{formatQAR(invoice.totalAmount)}</span>
                </div>

                <div className="p-3.5 space-y-1.5 bg-white">
                  <div className="flex justify-between text-[#15803D] font-bold">
                    <span>Paid / المدفوع</span>
                    <span className="font-mono-num">{formatQAR(invoice.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[#DC2626] font-bold">
                    <span>Balance Due / المتبقي</span>
                    <span className="font-mono-num">{formatQAR(invoice.dueAmount)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="text-center pt-4 border-t border-[#E5E7EB] space-y-0.5">
              <div className="text-[11px] font-semibold text-[#14532D]">{brand.footerNote}</div>
              <div className="text-[10px] text-[#6B7280] font-mono-num">
                {brand.fullNameEn} · C.R: {brand.crNumber} · Mob: {brand.mobile} · Tel: {brand.tel} · {brand.addressEn}
              </div>
            </div>
          </div>

          <div className="h-1.5 bg-[#EAB308]" />
        </div>
      ) : (
        /* 80mm Thermal Receipt Layout */
        <div
          id="printable-receipt-area"
          className="thermal-80mm mx-auto w-[320px] bg-white border border-[#D1D5DB] rounded-lg p-4 text-[11px] font-mono-num space-y-2.5"
        >
          <div className="text-center border-b border-dashed border-[#9CA3AF] pb-2.5 space-y-1">
            <img
              src={brand.logoUrl}
              alt={brand.fullNameEn}
              className="h-14 w-auto mx-auto object-contain"
            />
            <div className="font-extrabold text-sm text-[#14532D] leading-tight">{brand.nameEn}</div>
            {brand.taglineEn && <div className="text-[9.5px] font-semibold text-[#374151]">{brand.taglineEn}</div>}
            <div className="font-bold text-xs text-[#111827]" dir="rtl">{brand.fullNameAr}</div>
            <div className="text-[10px] text-[#4B5563]">C.R: {brand.crNumber} · {brand.addressEn}</div>
            <div className="text-[10px] font-semibold text-[#1F2937]">Mob: {brand.mobile} · Tel: {brand.tel}</div>
          </div>

          <div className="space-y-0.5 border-b border-dashed border-[#9CA3AF] pb-2">
            <div className="flex justify-between"><span>Inv #:</span><span className="font-bold">{invoice.invoiceNumber}</span></div>
            <div className="flex justify-between"><span>Date:</span><span>{invoice.invoiceDate.slice(0, 16).replace('T', ' ')}</span></div>
            <div className="flex justify-between gap-2"><span>Customer:</span><span dir="auto" className="truncate max-w-[170px] text-end">{invoice.customerName || 'Walk-in Customer'}</span></div>
            {invoice.customerMobile && (
              <div className="flex justify-between"><span>Mobile:</span><span>{invoice.customerMobile}</span></div>
            )}
            <div className="flex justify-between"><span>Staff:</span><span>{staff?.fullName ?? 'Staff'}</span></div>
          </div>

          <div className="space-y-1.5 border-b border-dashed border-[#9CA3AF] pb-2">
            {items.map((it, idx) => (
              <div key={it.id}>
                <div className="font-semibold">
                  {idx + 1}. {it.serviceNameEn} (x{it.quantity})
                </div>
                <div className="flex justify-between text-[10px] text-[#4B5563]">
                  <span>Gov:{it.governmentFee} + Svc:{it.serviceCharge + it.additionalCharge}</span>
                  <span className="font-bold text-[#111827]">{it.lineTotal.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-0.5 border-b border-dashed border-[#9CA3AF] pb-2">
            <div className="flex justify-between"><span>Gov Fees:</span><span>{invoice.subtotalGovFee.toFixed(2)} QAR</span></div>
            <div className="flex justify-between"><span>Service Fee:</span><span>{(invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge).toFixed(2)} QAR</span></div>
            <div className="flex justify-between"><span>Discount:</span><span>-{invoice.totalDiscount.toFixed(2)} QAR</span></div>
            <div className="flex justify-between font-extrabold text-xs pt-1 text-[#14532D]"><span>TOTAL:</span><span>{invoice.totalAmount.toFixed(2)} QAR</span></div>
            <div className="flex justify-between font-bold text-[#15803D]"><span>PAID:</span><span>{invoice.paidAmount.toFixed(2)} QAR</span></div>
            <div className="flex justify-between font-bold text-[#DC2626]"><span>DUE:</span><span>{invoice.dueAmount.toFixed(2)} QAR</span></div>
          </div>

          {showStamp && (
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <img
                src={brand.sealUrl}
                alt="Dar Altamayuz Seal"
                className="w-28 h-auto object-contain -rotate-2"
              />
              {isPaid && (
                <div className="-rotate-12 border-2 border-[#16A34A] rounded px-2 py-0.5 text-center bg-[#F0FDF4]/70">
                  <div className="text-xs font-black tracking-widest text-[#15803D]">PAID</div>
                  <div className="text-[8px] font-bold text-[#15803D]" dir="rtl">مدفوع</div>
                </div>
              )}
            </div>
          )}

          <div className="text-center text-[10px] text-[#4B5563] pt-1">
            {brand.footerNote}
          </div>
        </div>
      )}
    </Modal>
  );
};
