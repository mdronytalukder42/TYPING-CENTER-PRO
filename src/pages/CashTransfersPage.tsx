import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Printer } from 'lucide-react';
import { EmptyState, Modal, PageHeader, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { CashTransfer } from '../types/database';
import { formatDateTime, formatQAR } from '../utils/formatters';

export const CashTransfersPage: React.FC = () => {
  const { db, currentUser, t, lang, requestCashTransfer, processCashTransfer } = useApp();
  const isStaffOnly = currentUser?.role === 'STAFF';
  const canApprove =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const myAccount = db.cashAccounts.find((c) => c.staffId === currentUser?.staffId);
  const ownerAccount = db.cashAccounts.find((c) => c.ownerType === 'OWNER_MAIN');
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptTransfer, setReceiptTransfer] = useState<CashTransfer | null>(null);

  useEffect(() => {
    if (myAccount?.id) {
      setFromAccountId(myAccount.id);
    } else if (!fromAccountId && db.cashAccounts.length > 0) {
      const firstStaffAcc = db.cashAccounts.find((c) => c.ownerType !== 'OWNER_MAIN') ?? db.cashAccounts[0];
      setFromAccountId(firstStaffAcc.id);
    }
  }, [myAccount?.id, db.cashAccounts, fromAccountId]);

  useEffect(() => {
    if (!toAccountId) {
      if (ownerAccount?.id) {
        setToAccountId(ownerAccount.id);
      } else if (db.cashAccounts.length > 0) {
        setToAccountId(db.cashAccounts[0].id);
      }
    }
  }, [ownerAccount?.id, db.cashAccounts, toAccountId]);

  const visibleTransfers = useMemo(() => {
    if (!isStaffOnly) return db.cashTransfers;
    return db.cashTransfers.filter(
      (tr) => tr.fromAccountId === myAccount?.id || tr.toAccountId === myAccount?.id
    );
  }, [db.cashTransfers, isStaffOnly, myAccount]);

  const getAccountName = (id: string) =>
    db.cashAccounts.find((c) => c.id === id)?.accountName ?? id;

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await requestCashTransfer({
        fromAccountId,
        toAccountId,
        amount: Number(amount) || 0,
        reason,
        notes,
      });
      if (res.ok) {
        setShowNew(false);
        setAmount('');
        setReason('');
        setNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.cashTransfers}
        subtitle={
          lang === 'ar'
            ? 'تحويلات العهد النقدية بين الموظفين وتسليم المبالغ إلى خزينة المالك مع تحديث متزامن للحسابين'
            : 'Atomic staff-to-staff and staff-to-owner cash transfers with approval workflow & handover receipts'
        }
        actions={
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>New Cash Transfer</span>
          </button>
        }
      />

      {visibleTransfers.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Transfer ID</th>
                <th className="text-start px-4 py-3">Date</th>
                <th className="text-start px-4 py-3">From Account</th>
                <th className="text-start px-4 py-3">To Account</th>
                <th className="text-start px-4 py-3">Reason</th>
                <th className="text-end px-4 py-3">Amount</th>
                <th className="text-start px-4 py-3">{t.status}</th>
                <th className="text-end px-4 py-3">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {visibleTransfers.map((tr) => (
                <tr key={tr.id} className="hover:bg-[#F7FAF7]/60">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{tr.transferCode}</td>
                  <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(tr.transferDate, lang)}</td>
                  <td className="px-4 py-2.5 text-xs font-medium">{getAccountName(tr.fromAccountId)}</td>
                  <td className="px-4 py-2.5 text-xs font-medium">{getAccountName(tr.toAccountId)}</td>
                  <td className="px-4 py-2.5 text-xs text-[#4B5563]">{tr.reason}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num font-bold">{formatQAR(tr.amount)}</td>
                  <td className="px-4 py-2.5"><StatusLabel status={tr.status} /></td>
                  <td className="px-4 py-2.5 text-end space-x-1.5 whitespace-nowrap">
                    {canApprove && tr.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void processCashTransfer(tr.id, 'Approve')}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#16A34A] rounded-lg"
                        >
                          {t.approve}
                        </button>
                        <button
                          type="button"
                          onClick={() => void processCashTransfer(tr.id, 'Reject')}
                          className="px-2.5 py-1 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] rounded-lg"
                        >
                          {t.reject}
                        </button>
                      </>
                    )}
                    {canApprove && tr.status === 'Completed' && (
                      <button
                        type="button"
                        onClick={() => void processCashTransfer(tr.id, 'Reverse')}
                        className="px-2.5 py-1 text-xs font-semibold text-[#DC2626] border border-[#FECACA] rounded-lg"
                      >
                        {t.reverse}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReceiptTransfer(tr)}
                      className="px-2.5 py-1 text-xs font-semibold border border-[#E5E7EB] rounded-lg inline-flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Receipt</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* New Transfer Modal */}
      <Modal open={showNew} onClose={() => setShowNew(false)} title="Initiate Cash Transfer">
        <form onSubmit={handleRequest} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">From Cash Account</label>
            <select
              value={fromAccountId}
              disabled={isStaffOnly}
              onChange={(e) => setFromAccountId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            >
              {db.cashAccounts.map((ca) => (
                <option key={ca.id} value={ca.id}>
                  {ca.accountName} ({formatQAR(ca.currentBalance)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">To Cash Account</label>
            <select
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            >
              {db.cashAccounts.map((ca) => (
                <option key={ca.id} value={ca.id}>
                  {ca.accountName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Amount (QAR) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reason *</label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., End-of-shift cash handover to Owner Safe"
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.notes}</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">Submit Transfer</button>
          </div>
        </form>
      </Modal>

      {/* Printable Handover Receipt Modal */}
      <Modal
        open={Boolean(receiptTransfer)}
        onClose={() => setReceiptTransfer(null)}
        title={`Cash Handover Receipt · ${receiptTransfer?.transferCode ?? ''}`}
      >
        {receiptTransfer && (
          <div className="space-y-4">
            <div id="printable-invoice-area" className="border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-sm">
              <div className="text-center border-b border-[#E5E7EB] pb-3">
                <div className="font-bold text-[#14532D]">{db.settings.companyNameEn}</div>
                <div className="text-xs text-[#6B7280]">CASH HANDOVER &amp; TRANSFER RECEIPT</div>
                <div className="font-mono-num font-bold mt-1">{receiptTransfer.transferCode}</div>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between"><span className="text-[#6B7280]">Date:</span><span>{formatDateTime(receiptTransfer.transferDate, lang)}</span></div>
                <div className="flex justify-between"><span className="text-[#6B7280]">From Account:</span><span className="font-semibold">{getAccountName(receiptTransfer.fromAccountId)}</span></div>
                <div className="flex justify-between"><span className="text-[#6B7280]">To Account:</span><span className="font-semibold">{getAccountName(receiptTransfer.toAccountId)}</span></div>
                <div className="flex justify-between"><span className="text-[#6B7280]">Reason:</span><span>{receiptTransfer.reason}</span></div>
                <div className="flex justify-between"><span className="text-[#6B7280]">Status:</span><span className="font-bold">{receiptTransfer.status}</span></div>
                <div className="flex justify-between text-base font-bold text-[#14532D] pt-2 border-t border-[#E5E7EB]">
                  <span>Amount Transferred:</span>
                  <span className="font-mono-num">{formatQAR(receiptTransfer.amount)}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-6 pt-8 text-xs text-center text-[#6B7280]">
                <div className="border-t border-[#9CA3AF] pt-1">Handed Over By</div>
                <div className="border-t border-[#9CA3AF] pt-1">Received &amp; Verified By</div>
              </div>
            </div>
            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
