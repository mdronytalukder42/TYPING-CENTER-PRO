import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../ui/Primitives';
import { PosLineInput, useApp } from '../../context/AppContext';
import { Invoice } from '../../types/database';
import {
  buildInvoiceWhatsAppMessage,
  buildInvoiceWhatsAppUrl,
  exportInvoicePDF,
  formatQAR,
} from '../../utils/formatters';

export const WhatsAppInvoiceModal: React.FC<{
  invoice: Invoice | null;
  onClose: () => void;
}> = ({ invoice, onClose }) => {
  const { db, lang } = useApp();
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const items = useMemo(
    () => (invoice ? db.invoiceItems.filter((it) => it.invoiceId === invoice.id) : []),
    [db.invoiceItems, invoice]
  );

  const staff = useMemo(
    () => (invoice ? db.staff.find((s) => s.id === invoice.assignedStaffId) : undefined),
    [db.staff, invoice]
  );

  useEffect(() => {
    if (!invoice) return;
    const staffName = staff ? (lang === 'ar' ? staff.fullNameAr : staff.fullName) : 'Staff';
    setPhone(invoice.customerMobile || '');
    setMessage(buildInvoiceWhatsAppMessage(invoice, items, staffName, db.settings));
    setCopied(false);
  }, [invoice, items, staff, lang, db.settings]);

  if (!invoice) return null;

  const waUrl = buildInvoiceWhatsAppUrl(phone, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={`Send Invoice on WhatsApp · ${invoice.invoiceNumber}`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="p-3 bg-[#F7FAF7] border border-[#BBF7D0] rounded-xl flex items-center justify-between gap-2 text-xs">
          <div>
            <div className="font-bold text-[#14532D]">{invoice.customerName}</div>
            <div className="text-[#6B7280] font-mono-num">{invoice.invoiceNumber}</div>
          </div>
          <div className="text-end font-mono-num">
            <div className="font-bold text-[#1F2937]">{formatQAR(invoice.totalAmount)}</div>
            <div className="text-[#16A34A] font-semibold">{invoice.status}</div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4B5563] mb-1">
            Customer WhatsApp Number (Qatar 8 digits auto adds +974)
          </label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. +974 5512 3456"
            className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-[#4B5563]">
              Invoice Message Preview (editable)
            </label>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1 hover:underline"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <textarea
            rows={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono-num border border-[#E5E7EB] rounded-lg bg-[#F9FAFB] leading-relaxed"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => exportInvoicePDF(invoice, items, staff?.fullName ?? 'Staff', db.settings)}
            className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg"
            >
              Cancel
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export const EditInvoiceModal: React.FC<{
  invoice: Invoice | null;
  onClose: () => void;
}> = ({ invoice, onClose }) => {
  const { db, currentUser, updateInvoice } = useApp();
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerQid, setCustomerQid] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<PosLineInput[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const canReassign =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  useEffect(() => {
    if (!invoice) return;
    setCustomerName(invoice.customerName);
    setCustomerMobile(invoice.customerMobile);
    setCustomerQid(invoice.customerQid ?? '');
    setAssignedStaffId(invoice.assignedStaffId);
    setNotes(invoice.notes ?? '');
    const invItems = db.invoiceItems.filter((it) => it.invoiceId === invoice.id);
    setItems(
      invItems.map((it) => ({
        id: it.id,
        serviceId: it.serviceId,
        categoryId: it.categoryId,
        serviceNameEn: it.serviceNameEn,
        serviceNameAr: it.serviceNameAr,
        isCustomService: it.isCustomService,
        quantity: it.quantity,
        governmentFee: it.governmentFee,
        serviceCharge: it.serviceCharge,
        additionalCharge: it.additionalCharge,
        discount: it.discount,
        commissionPerUnit: it.quantity > 0 ? it.commissionAmount / it.quantity : 0,
        notes: it.notes,
      }))
    );
  }, [invoice, db.invoiceItems]);

  if (!invoice) return null;

  const totals = items.reduce(
    (acc, it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const gov = Math.max(0, Number(it.governmentFee) || 0) * qty;
      const svc = Math.max(0, Number(it.serviceCharge) || 0) * qty;
      const addl = Math.max(0, Number(it.additionalCharge) || 0) * qty;
      const disc = Math.max(0, Number(it.discount) || 0);
      acc.gov += gov;
      acc.svcRev += Math.max(0, svc + addl - disc);
      acc.disc += disc;
      acc.total += Math.max(0, gov + svc + addl - disc);
      return acc;
    },
    { gov: 0, svcRev: 0, disc: 0, total: 0 }
  );

  const newDue = Math.max(0, totals.total - invoice.paidAmount);

  const updateItemField = (index: number, patch: Partial<PosLineInput>) => {
    setItems((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const addBlankItem = () => {
    const firstCat = db.serviceCategories[0]?.id ?? '';
    setItems((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}`,
        serviceId: null,
        categoryId: firstCat,
        serviceNameEn: '',
        serviceNameAr: '',
        isCustomService: true,
        quantity: 1,
        governmentFee: 0,
        serviceCharge: 0,
        additionalCharge: 0,
        discount: 0,
        commissionPerUnit: 0,
      },
    ]);
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || items.length === 0) return;
    setSubmitting(true);
    try {
      const res = await updateInvoice({
        invoiceId: invoice.id,
        customerName,
        customerMobile,
        customerQid,
        assignedStaffId,
        notes,
        items,
      });
      if (res.ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={`Edit Sale / Invoice · ${invoice.invoiceNumber}`}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Customer Name *</label>
            <input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Mobile / WhatsApp *</label>
            <input
              required
              value={customerMobile}
              onChange={(e) => setCustomerMobile(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">QID (Optional)</label>
            <input
              value={customerQid}
              onChange={(e) => setCustomerQid(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Assigned Staff</label>
            <select
              value={assignedStaffId}
              disabled={!canReassign}
              onChange={(e) => setAssignedStaffId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg disabled:bg-[#F3F4F6]"
            >
              {db.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="bg-[#F7FAF7] px-3.5 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between">
            <span className="text-xs font-bold text-[#1F2937]">
              Services &amp; Amounts ({items.length})
            </span>
            <button
              type="button"
              onClick={addBlankItem}
              className="px-2.5 py-1 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>
          <div className="divide-y divide-[#E5E7EB]">
            {items.map((it, idx) => {
              const qty = Math.max(1, Number(it.quantity) || 1);
              const lineTotal = Math.max(
                0,
                ((Number(it.governmentFee) || 0) +
                  (Number(it.serviceCharge) || 0) +
                  (Number(it.additionalCharge) || 0)) *
                  qty -
                  (Number(it.discount) || 0)
              );
              return (
                <div key={it.id} className="p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-0.5">
                        Service Name *
                      </label>
                      <input
                        required
                        value={it.serviceNameEn}
                        onChange={(e) => updateItemField(idx, { serviceNameEn: e.target.value })}
                        placeholder="Service name..."
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-0.5">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={it.quantity}
                        onChange={(e) =>
                          updateItemField(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-0.5">
                        Gov Fee
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.governmentFee}
                        onChange={(e) =>
                          updateItemField(idx, { governmentFee: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-0.5">
                        Service Fee
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.serviceCharge}
                        onChange={(e) =>
                          updateItemField(idx, { serviceCharge: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end pt-4">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="p-1.5 text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-0.5">
                        Addl. Charge
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.additionalCharge}
                        onChange={(e) =>
                          updateItemField(idx, { additionalCharge: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-0.5">
                        Discount
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.discount}
                        onChange={(e) =>
                          updateItemField(idx, { discount: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-6 text-end pt-3 text-xs font-mono-num">
                      Line Total: <strong className="text-[#14532D]">{formatQAR(lineTotal)}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Notes</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional remarks..."
            className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
          />
        </div>

        <div className="p-3.5 bg-[#F7FAF7] border border-[#BBF7D0] rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs font-mono-num">
          <div className="flex flex-wrap gap-4">
            <span>Gov Fee: <strong>{formatQAR(totals.gov)}</strong></span>
            <span className="text-[#16A34A]">Service Rev: <strong>{formatQAR(totals.svcRev)}</strong></span>
            <span>New Total: <strong className="text-[#14532D]">{formatQAR(totals.total)}</strong></span>
          </div>
          <div className="flex flex-wrap gap-4">
            <span>Already Paid: <strong>{formatQAR(invoice.paidAmount)}</strong></span>
            <span className={newDue > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
              New Due: <strong>{formatQAR(newDue)}</strong>
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || items.length === 0}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg disabled:opacity-60"
          >
            {submitting ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export const DeleteInvoiceModal: React.FC<{
  invoice: Invoice | null;
  onClose: () => void;
}> = ({ invoice, onClose }) => {
  const { deleteInvoice } = useApp();
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setReason('');
  }, [invoice]);

  if (!invoice) return null;

  const handleDelete = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await deleteInvoice(invoice.id, reason.trim() || 'Deleted from Sales Management');
      if (res.ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={`Delete Sale / Invoice · ${invoice.invoiceNumber}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B] space-y-1">
          <div className="font-bold">Are you sure you want to delete this sale?</div>
          <div>
            Customer: <strong>{invoice.customerName}</strong> · Total:{' '}
            <strong className="font-mono-num">{formatQAR(invoice.totalAmount)}</strong>
          </div>
          <div>
            Any linked cash/bank payment will be automatically reversed so your cash &amp; bank balances stay accurate.
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4B5563] mb-1">
            Reason (Optional)
          </label>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Wrong entry / duplicate sale"
            className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleDelete()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg disabled:opacity-60"
          >
            {submitting ? 'Deleting...' : 'Delete Invoice'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
