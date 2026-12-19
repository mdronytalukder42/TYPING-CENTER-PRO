import React, { useEffect, useState } from 'react';
import { Download, MessageCircle, Printer, Receipt, RotateCcw } from 'lucide-react';
import { Modal, StatusLabel } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';
import { Invoice, PaymentMethodType } from '../../types/database';
import {
  buildInvoiceWhatsAppMessage,
  buildInvoiceWhatsAppUrl,
  exportInvoicePDF,
  formatDateTime,
  formatQAR,
} from '../../utils/formatters';

export const InvoiceDocumentModal: React.FC<{
  invoice: Invoice | null;
  onClose: () => void;
}> = ({ invoice, onClose }) => {
  const { db, currentUser, t, lang, recordInvoicePayment, refundInvoice } = useApp();
  const [viewMode, setViewMode] = useState<'a4' | 'thermal'>('a4');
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

  const items = db.invoiceItems.filter((it) => it.invoiceId === invoice.id);
  const payments = db.payments.filter((p) => p.invoiceId === invoice.id);
  const staff = db.staff.find((s) => s.id === invoice.assignedStaffId);
  const staffName = staff ? (lang === 'ar' ? staff.fullNameAr : staff.fullName) : 'Staff';
  const canAuthorize =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const handlePrint = () => {
    window.print();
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
            onClick={() => exportInvoicePDF(invoice, items, staff?.fullName ?? 'Staff', db.settings)}
            className="px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.downloadPdf}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#16A34A] rounded-lg inline-flex items-center gap-1.5"
          >
            {viewMode === 'a4' ? <Printer className="w-3.5 h-3.5" /> : <Receipt className="w-3.5 h-3.5" />}
            <span>{viewMode === 'a4' ? t.printA4 : t.printThermal}</span>
          </button>
          {canAuthorize && invoice.status !== 'Refunded' && invoice.status !== 'Draft' && (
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
      {showRefundBox && (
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
      {invoice.dueAmount > 0 && invoice.status !== 'Refunded' && invoice.status !== 'Draft' && (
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
        </form>
      )}

      {/* Printable Preview */}
      {viewMode === 'a4' ? (
        <div id="printable-invoice-area" className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
            <div>
              <h3 className="text-lg font-bold text-[#14532D]">{db.settings.companyNameEn}</h3>
              <p className="text-sm font-semibold text-[#16A34A]" dir="rtl">
                {db.settings.companyNameAr}
              </p>
              <p className="text-xs text-[#6B7280] mt-1">
                {db.settings.addressEn} · {db.settings.phone} · {db.settings.crNumber}
              </p>
            </div>
            <div className="sm:text-end">
              <div className="text-xs font-semibold text-[#6B7280]">SERVICE INVOICE / فاتورة خدمات</div>
              <div className="text-lg font-bold font-mono-num text-[#1F2937]">{invoice.invoiceNumber}</div>
              <div className="text-xs text-[#6B7280]">{formatDateTime(invoice.invoiceDate, lang)}</div>
              <div className="mt-1">
                <StatusLabel status={invoice.status} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3 bg-[#F7FAF7] rounded-lg">
              <div className="font-semibold text-[#6B7280] mb-1">Customer / العميل</div>
              <div className="text-sm font-bold text-[#1F2937]">{invoice.customerName}</div>
              <div className="text-[#4B5563] font-mono-num">{invoice.customerMobile}</div>
              {invoice.customerQid && <div className="text-[#4B5563] font-mono-num">QID: {invoice.customerQid}</div>}
            </div>
            <div className="p-3 bg-[#F7FAF7] rounded-lg">
              <div className="font-semibold text-[#6B7280] mb-1">Handled By / الموظف المسؤول</div>
              <div className="text-sm font-bold text-[#1F2937]">{staffName}</div>
              <div className="text-[#4B5563]">{invoice.notes || 'Standard Typing Center Processing'}</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border border-[#E5E7EB]">
              <thead className="bg-[#14532D] text-white">
                <tr>
                  <th className="text-start px-3 py-2">Service / الخدمة</th>
                  <th className="text-center px-2 py-2">Qty</th>
                  <th className="text-end px-2 py-2">Gov Fee</th>
                  <th className="text-end px-2 py-2">Service Fee</th>
                  <th className="text-end px-2 py-2">Addl.</th>
                  <th className="text-end px-2 py-2">Disc.</th>
                  <th className="text-end px-3 py-2">Total (QAR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-[#1F2937]">{it.serviceNameEn}</div>
                      <div className="text-[#6B7280]" dir="rtl">{it.serviceNameAr}</div>
                    </td>
                    <td className="px-2 py-2 text-center font-mono-num">{it.quantity}</td>
                    <td className="px-2 py-2 text-end font-mono-num">{it.governmentFee.toFixed(2)}</td>
                    <td className="px-2 py-2 text-end font-mono-num">{it.serviceCharge.toFixed(2)}</td>
                    <td className="px-2 py-2 text-end font-mono-num">{it.additionalCharge.toFixed(2)}</td>
                    <td className="px-2 py-2 text-end font-mono-num text-[#DC2626]">{it.discount.toFixed(2)}</td>
                    <td className="px-3 py-2 text-end font-mono-num font-bold">{it.lineTotal.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="text-xs space-y-1.5">
              <div className="font-semibold text-[#1F2937]">Payments / المدفوعات</div>
              {payments.length === 0 ? (
                <div className="text-[#6B7280]">No payments recorded yet.</div>
              ) : (
                payments.map((p) => (
                  <div key={p.id} className="flex justify-between text-[#4B5563]">
                    <span>
                      {p.referenceNumber} · {p.paymentMethod} ({p.status})
                    </span>
                    <span className="font-mono-num font-semibold">{formatQAR(p.amount)}</span>
                  </div>
                ))
              )}
            </div>
            <div className="space-y-1.5 text-xs bg-[#F7FAF7] p-4 rounded-lg">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Government Fees / الرسوم الحكومية</span>
                <span className="font-mono-num">{formatQAR(invoice.subtotalGovFee)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Service Revenue / أتعاب الخدمة</span>
                <span className="font-mono-num">
                  {formatQAR(invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge)}
                </span>
              </div>
              <div className="flex justify-between text-[#DC2626]">
                <span>Discount / الخصم</span>
                <span className="font-mono-num">- {formatQAR(invoice.totalDiscount)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#14532D] pt-2 border-t border-[#E5E7EB]">
                <span>Total / الإجمالي</span>
                <span className="font-mono-num">{formatQAR(invoice.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[#16A34A] font-semibold">
                <span>Paid / المدفوع</span>
                <span className="font-mono-num">{formatQAR(invoice.paidAmount)}</span>
              </div>
              <div className="flex justify-between text-[#DC2626] font-semibold">
                <span>Due / المتبقي</span>
                <span className="font-mono-num">{formatQAR(invoice.dueAmount)}</span>
              </div>
            </div>
          </div>

          <div className="text-center text-[11px] text-[#6B7280] pt-3 border-t border-[#E5E7EB]">
            {db.settings.thermalFooterNote}
          </div>
        </div>
      ) : (
        /* 80mm Thermal Receipt Layout */
        <div
          id="printable-receipt-area"
          className="thermal-80mm mx-auto w-[310px] bg-white border border-[#E5E7EB] p-4 text-[11px] font-mono-num space-y-2.5"
        >
          <div className="text-center border-b border-dashed border-[#9CA3AF] pb-2">
            <div className="font-bold text-sm">{db.settings.companyNameEn}</div>
            <div className="font-semibold">{db.settings.companyNameAr}</div>
            <div className="text-[10px] text-[#4B5563]">{db.settings.phone} · {db.settings.crNumber}</div>
            <div className="text-[10px] text-[#4B5563]">{db.settings.thermalHeaderNote}</div>
          </div>
          <div className="space-y-0.5 border-b border-dashed border-[#9CA3AF] pb-2">
            <div className="flex justify-between"><span>Inv:</span><span className="font-bold">{invoice.invoiceNumber}</span></div>
            <div className="flex justify-between"><span>Date:</span><span>{invoice.invoiceDate.slice(0, 16).replace('T', ' ')}</span></div>
            <div className="flex justify-between"><span>Cust:</span><span className="truncate max-w-[170px]">{invoice.customerName}</span></div>
            <div className="flex justify-between"><span>Staff:</span><span>{staff?.fullName ?? 'Staff'}</span></div>
          </div>
          <div className="space-y-1.5 border-b border-dashed border-[#9CA3AF] pb-2">
            {items.map((it) => (
              <div key={it.id}>
                <div className="font-semibold">{it.serviceNameEn} (x{it.quantity})</div>
                <div className="flex justify-between text-[10px] text-[#4B5563]">
                  <span>Gov:{it.governmentFee} + Svc:{it.serviceCharge + it.additionalCharge}</span>
                  <span className="font-bold text-[#111827]">{it.lineTotal.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-0.5 border-b border-dashed border-[#9CA3AF] pb-2">
            <div className="flex justify-between"><span>Gov Fees:</span><span>{invoice.subtotalGovFee.toFixed(2)} QAR</span></div>
            <div className="flex justify-between"><span>Service Rev:</span><span>{(invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge).toFixed(2)} QAR</span></div>
            <div className="flex justify-between"><span>Discount:</span><span>-{invoice.totalDiscount.toFixed(2)} QAR</span></div>
            <div className="flex justify-between font-bold text-xs pt-1"><span>TOTAL:</span><span>{invoice.totalAmount.toFixed(2)} QAR</span></div>
            <div className="flex justify-between"><span>PAID:</span><span>{invoice.paidAmount.toFixed(2)} QAR</span></div>
            <div className="flex justify-between font-bold"><span>DUE:</span><span>{invoice.dueAmount.toFixed(2)} QAR</span></div>
          </div>
          <div className="text-center text-[10px] text-[#4B5563] pt-1">
            {db.settings.thermalFooterNote}
          </div>
        </div>
      )}
    </Modal>
  );
};
