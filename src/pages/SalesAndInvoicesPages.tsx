import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, FileSpreadsheet, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import {
  DeleteInvoiceModal,
  EditInvoiceModal,
  WhatsAppInvoiceModal,
} from '../components/invoices/InvoiceActionModals';
import { InvoiceDocumentModal } from '../components/invoices/InvoiceDocumentModal';
import { EmptyState, PageHeader, SearchInput, StatCard, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { InvoiceStatus } from '../types/database';
import { exportToExcel, formatDateTime, formatQAR } from '../utils/formatters';

export const SalesManagementPage: React.FC = () => {
  const { db, currentUser, t, lang, recordInvoicePayment } = useApp();
  const [payingId, setPayingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [staffFilter, setStaffFilter] = useState('all');
  const [viewId, setViewId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [waId, setWaId] = useState<string | null>(null);

  const scopedInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.invoices.filter((inv) => {
      if (inv.status === 'Cancelled') return false;
      if (currentUser?.role === 'STAFF' && inv.assignedStaffId !== currentUser.staffId) return false;
      if (staffFilter !== 'all' && inv.assignedStaffId !== staffFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerMobile.includes(q)
      );
    });
  }, [db.invoices, currentUser, search, staffFilter]);

  const active = scopedInvoices.filter((i) => i.status !== 'Refunded' && i.status !== 'Cancelled');
  const totalSales = active.reduce((s, i) => s + i.totalAmount, 0);
  const totalGovFee = active.reduce((s, i) => s + i.subtotalGovFee, 0);
  const totalRevenue = active.reduce(
    (s, i) => s + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount),
    0
  );
  const totalCollected = active.reduce((s, i) => s + i.paidAmount, 0);

  const viewInvoice = db.invoices.find((i) => i.id === viewId) ?? null;
  const editInvoice = db.invoices.find((i) => i.id === editId) ?? null;
  const deleteInvoice = db.invoices.find((i) => i.id === deleteId) ?? null;
  const waInvoice = db.invoices.find((i) => i.id === waId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.sales}
        subtitle={
          lang === 'ar'
            ? 'تحليل المبيعات مع فصل الرسوم الحكومية عن أتعاب الخدمة المكتسبة'
            : 'Sales breakdown separating pass-through government fees from earned service revenue'
        }
        actions={
          <button
            type="button"
            onClick={() =>
              exportToExcel(
                `sales-report-${new Date().toISOString().slice(0, 10)}`,
                'Sales',
                scopedInvoices.map((inv) => ({
                  InvoiceNumber: inv.invoiceNumber,
                  Date: inv.invoiceDate,
                  Customer: inv.customerName,
                  Mobile: inv.customerMobile,
                  GovFeeQAR: inv.subtotalGovFee,
                  ServiceRevenueQAR: Math.max(0, inv.subtotalServiceCharge + inv.subtotalAdditionalCharge - inv.totalDiscount),
                  TotalQAR: inv.totalAmount,
                  PaidQAR: inv.paidAmount,
                  DueQAR: inv.dueAmount,
                  Status: inv.status,
                }))
              )
            }
            disabled={scopedInvoices.length === 0}
            className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{t.exportExcel}</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard label="Gross Billed Sales" value={formatQAR(totalSales)} tone="green" />
        <StatCard label="Government Fees (Pass-through)" value={formatQAR(totalGovFee)} />
        <StatCard label="Earned Service Revenue" value={formatQAR(totalRevenue)} tone="green" />
        <StatCard label="Total Collected" value={formatQAR(totalCollected)} />
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search invoice #, customer, mobile..." />
        {currentUser?.role !== 'STAFF' && (
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
          >
            <option value="all">All Staff</option>
            {db.staff.map((s) => (
              <option key={s.id} value={s.id}>{s.fullName}</option>
            ))}
          </select>
        )}
      </div>

      {scopedInvoices.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Invoice #</th>
                <th className="text-start px-4 py-3">Date</th>
                <th className="text-start px-4 py-3">Customer</th>
                <th className="text-start px-4 py-3">Staff</th>
                <th className="text-end px-4 py-3">Gov Fee</th>
                <th className="text-end px-4 py-3">Service Rev</th>
                <th className="text-end px-4 py-3">Total</th>
                <th className="text-start px-4 py-3">{t.status}</th>
                <th className="text-end px-4 py-3">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {scopedInvoices.map((inv) => {
                const stf = db.staff.find((s) => s.id === inv.assignedStaffId);
                const svcRev = Math.max(
                  0,
                  inv.subtotalServiceCharge + inv.subtotalAdditionalCharge - inv.totalDiscount
                );
                const canModify = inv.status !== 'Refunded' && inv.status !== 'Cancelled';
                return (
                  <tr key={inv.id} className="hover:bg-[#F7FAF7]/60">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => setViewId(inv.id)}
                        className="font-mono-num font-semibold text-[#14532D] hover:underline"
                        title="Open / Print Invoice"
                      >
                        {inv.invoiceNumber}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(inv.invoiceDate, lang)}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#1F2937]">{inv.customerName}</div>
                      {inv.customerMobile ? (
                        <div className="text-[11px] text-[#6B7280] font-mono-num">{inv.customerMobile}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{stf?.fullName ?? 'Staff'}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(inv.subtotalGovFee)}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num text-[#16A34A] font-semibold">{formatQAR(svcRev)}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-bold">{formatQAR(inv.totalAmount)}</td>
                    <td className="px-4 py-2.5"><StatusLabel status={inv.status} /></td>
                    <td className="px-4 py-2.5 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {canModify && inv.status !== 'Draft' && inv.dueAmount > 0 && (
                          <button
                            type="button"
                            disabled={payingId === inv.id}
                            onClick={async () => {
                              setPayingId(inv.id);
                              try {
                                await recordInvoicePayment(inv.id, {
                                  method: 'Cash',
                                  amount: inv.dueAmount,
                                });
                              } finally {
                                setPayingId(null);
                              }
                            }}
                            title="Mark full due amount as PAID (Cash)"
                            className="px-2.5 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] border border-[#86EFAC] rounded-lg inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{payingId === inv.id ? '...' : 'Mark Paid'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setWaId(inv.id)}
                          title="Send Invoice on WhatsApp"
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditId(inv.id)}
                              title="Edit Sale / Invoice"
                              className="px-2.5 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteId(inv.id)}
                              title="Delete Sale / Invoice"
                              className="px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <InvoiceDocumentModal invoice={viewInvoice} onClose={() => setViewId(null)} />
      <WhatsAppInvoiceModal invoice={waInvoice} onClose={() => setWaId(null)} />
      <EditInvoiceModal invoice={editInvoice} onClose={() => setEditId(null)} />
      <DeleteInvoiceModal invoice={deleteInvoice} onClose={() => setDeleteId(null)} />
    </div>
  );
};

export const InvoicesPage: React.FC = () => {
  const { db, currentUser, t, lang, finalizeDraftInvoice, recordInvoicePayment } = useApp();
  const [payingId, setPayingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [waId, setWaId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.invoices.filter((inv) => {
      if (currentUser?.role === 'STAFF' && inv.assignedStaffId !== currentUser.staffId) return false;
      if (statusFilter === 'all' && inv.status === 'Cancelled') return false;
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerMobile.includes(q)
      );
    });
  }, [db.invoices, currentUser, search, statusFilter]);

  const selectedInvoice = db.invoices.find((i) => i.id === selectedId) ?? null;
  const editInvoice = db.invoices.find((i) => i.id === editId) ?? null;
  const deleteInvoice = db.invoices.find((i) => i.id === deleteId) ?? null;
  const waInvoice = db.invoices.find((i) => i.id === waId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.invoices}
        subtitle={
          lang === 'ar'
            ? 'إدارة الفواتير والطباعة الحرارية 80 مم و A4 وتحصيل الذمم والمرتجعات'
            : 'Manage invoices, print bilingual A4 / 80mm thermal receipts, send via WhatsApp, edit, delete, and process refunds'
        }
        actions={
          <button
            type="button"
            onClick={() =>
              exportToExcel(
                `invoices-${new Date().toISOString().slice(0, 10)}`,
                'Invoices',
                filtered.map((inv) => ({
                  InvoiceNumber: inv.invoiceNumber,
                  Date: inv.invoiceDate,
                  Customer: inv.customerName,
                  Mobile: inv.customerMobile,
                  TotalQAR: inv.totalAmount,
                  PaidQAR: inv.paidAmount,
                  DueQAR: inv.dueAmount,
                  Status: inv.status,
                }))
              )
            }
            disabled={filtered.length === 0}
            className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{t.exportExcel}</span>
          </button>
        }
      />

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search invoice #, customer, mobile..." />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | InvoiceStatus)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">{t.all} Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Finalized">Finalized (Due)</option>
          <option value="Draft">Draft</option>
          <option value="Refunded">Refunded</option>
          <option value="Cancelled">Cancelled / Deleted</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Invoice #</th>
                <th className="text-start px-4 py-3">Date</th>
                <th className="text-start px-4 py-3">Customer</th>
                <th className="text-end px-4 py-3">Total</th>
                <th className="text-end px-4 py-3">Paid</th>
                <th className="text-end px-4 py-3">Due</th>
                <th className="text-start px-4 py-3">{t.status}</th>
                <th className="text-end px-4 py-3">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((inv) => {
                const canModify = inv.status !== 'Refunded' && inv.status !== 'Cancelled';
                return (
                  <tr key={inv.id} className="hover:bg-[#F7FAF7]/60">
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-[#14532D]">{inv.invoiceNumber}</td>
                    <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(inv.invoiceDate, lang)}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#1F2937]">{inv.customerName}</div>
                      <div className="text-xs text-[#6B7280] font-mono-num">{inv.customerMobile}</div>
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-semibold">{formatQAR(inv.totalAmount)}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num text-[#16A34A]">{formatQAR(inv.paidAmount)}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num text-[#DC2626]">{formatQAR(inv.dueAmount)}</td>
                    <td className="px-4 py-2.5"><StatusLabel status={inv.status} /></td>
                    <td className="px-4 py-2.5 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {inv.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => void finalizeDraftInvoice(inv.id, [{ method: 'Cash', amount: inv.totalAmount }])}
                            className="px-2.5 py-1 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] rounded-lg"
                          >
                            Finalize Cash
                          </button>
                        )}
                        {canModify && inv.status !== 'Draft' && inv.dueAmount > 0 && (
                          <button
                            type="button"
                            disabled={payingId === inv.id}
                            onClick={async () => {
                              setPayingId(inv.id);
                              try {
                                await recordInvoicePayment(inv.id, {
                                  method: 'Cash',
                                  amount: inv.dueAmount,
                                });
                              } finally {
                                setPayingId(null);
                              }
                            }}
                            title="Mark full due amount as PAID (Cash)"
                            className="px-2.5 py-1 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] border border-[#86EFAC] rounded-lg inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{payingId === inv.id ? '...' : 'Mark Paid'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setWaId(inv.id)}
                          title="Send Invoice on WhatsApp"
                          className="p-1.5 text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditId(inv.id)}
                              title="Edit Invoice"
                              className="p-1.5 text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteId(inv.id)}
                              title="Delete Invoice"
                              className="p-1.5 text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedId(inv.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#16A34A] rounded-lg inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open / Print</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <InvoiceDocumentModal invoice={selectedInvoice} onClose={() => setSelectedId(null)} />
      <WhatsAppInvoiceModal invoice={waInvoice} onClose={() => setWaId(null)} />
      <EditInvoiceModal invoice={editInvoice} onClose={() => setEditId(null)} />
      <DeleteInvoiceModal invoice={deleteInvoice} onClose={() => setDeleteId(null)} />
    </div>
  );
};

