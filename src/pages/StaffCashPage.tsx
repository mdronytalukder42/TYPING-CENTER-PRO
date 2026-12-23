import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Plus, RotateCcw } from 'lucide-react';
import { EmptyState, Modal, PageHeader, SearchInput, StatCard, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { exportToExcel, formatDateTime, formatQAR } from '../utils/formatters';

export const StaffCashPage: React.FC = () => {
  const { db, currentUser, t, lang, recordCashEntry, reverseCashTransaction } = useApp();
  const isStaffOnly = currentUser?.role === 'STAFF';
  const canReverse =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const visibleAccounts = useMemo(() => {
    if (isStaffOnly) {
      return db.cashAccounts.filter((c) => c.staffId === currentUser?.staffId);
    }
    return db.cashAccounts;
  }, [db.cashAccounts, isStaffOnly, currentUser]);

  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [entryDirection, setEntryDirection] = useState<'IN' | 'OUT'>('IN');
  const [entryType, setEntryType] = useState<'CASH_RECEIVED' | 'CASH_HANDOVER' | 'CASH_EXPENSE'>('CASH_RECEIVED');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryReason, setEntryReason] = useState('');

  useEffect(() => {
    if (visibleAccounts.length > 0 && !visibleAccounts.some((a) => a.id === selectedAccountId)) {
      setSelectedAccountId(visibleAccounts[0].id);
    }
  }, [visibleAccounts, selectedAccountId]);

  const activeAccount =
    visibleAccounts.find((a) => a.id === selectedAccountId) ?? visibleAccounts[0];

  const accountTransactions = useMemo(() => {
    if (!activeAccount) return [];
    const q = search.trim().toLowerCase();
    return db.cashTransactions.filter((tx) => {
      if (tx.cashAccountId !== activeAccount.id) return false;
      if (!q) return true;
      return (
        tx.referenceNumber.toLowerCase().includes(q) ||
        tx.reason.toLowerCase().includes(q) ||
        tx.transactionType.toLowerCase().includes(q)
      );
    });
  }, [db.cashTransactions, activeAccount, search]);

  const ledgerBreakdown = useMemo(() => {
    if (!activeAccount) {
      return {
        opening: 0,
        cashReceived: 0,
        cashSales: 0,
        cashIn: 0,
        cashExpenses: 0,
        cashHandovers: 0,
        cashOut: 0,
        cashRefunds: 0,
        closing: 0,
      };
    }
    const txs = db.cashTransactions.filter((tx) => tx.cashAccountId === activeAccount.id);
    const cancelledInvoiceIds = new Set(
      db.invoices.filter((i) => i.status === 'Cancelled').map((i) => i.id)
    );
    const isDeletedInvoiceTx = (tx: (typeof txs)[number]) =>
      Boolean(tx.relatedInvoiceId && cancelledInvoiceIds.has(tx.relatedInvoiceId));
    const isAppDeletionRefund = (tx: (typeof txs)[number]) =>
      tx.transactionType === 'CASH_REFUND' && tx.referenceNumber.startsWith('APP-DEL-');
    const isInvoiceDeletionRefund = (tx: (typeof txs)[number]) =>
      tx.transactionType === 'CASH_REFUND' &&
      (isDeletedInvoiceTx(tx) || tx.referenceNumber.startsWith('DEL-'));

    // Top summary cards exclude deleted-invoice entries & deletion reversals;
    // bottom ledger table keeps every historical row intact for auditability.
    const activeTxs = txs.filter(
      (tx) => !isDeletedInvoiceTx(tx) && !isInvoiceDeletionRefund(tx) && !isAppDeletionRefund(tx)
    );
    const appDeletionRefunds = txs
      .filter(isAppDeletionRefund)
      .reduce((s, tx) => s + tx.amount, 0);

    const sumType = (type: string, dir?: 'IN' | 'OUT') =>
      activeTxs
        .filter((tx) => tx.transactionType === type && (!dir || tx.direction === dir))
        .reduce((s, tx) => s + tx.amount, 0);

    return {
      opening: activeAccount.openingBalance,
      cashReceived: Math.max(0, sumType('CASH_RECEIVED') - appDeletionRefunds),
      cashSales: sumType('CASH_SALES'),
      cashIn: sumType('CASH_TRANSFER_IN') + sumType('CORRECTION_REVERSAL', 'IN'),
      cashExpenses: sumType('CASH_EXPENSE'),
      cashHandovers: sumType('CASH_HANDOVER'),
      cashOut: sumType('CASH_TRANSFER_OUT') + sumType('CORRECTION_REVERSAL', 'OUT'),
      cashRefunds: sumType('CASH_REFUND'),
      closing: activeAccount.currentBalance,
    };
  }, [db.cashTransactions, db.invoices, activeAccount]);

  const handleRecordEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount) return;
    setSaving(true);
    const res = await recordCashEntry({
      cashAccountId: activeAccount.id,
      direction: entryDirection,
      transactionType: entryType,
      amount: Number(entryAmount) || 0,
      reason: entryReason,
    });
    setSaving(false);
    if (res.ok) {
      setShowEntryModal(false);
      setEntryAmount('');
      setEntryReason('');
    }
  };

  const handleExportExcel = () => {
    if (!activeAccount) return;
    exportToExcel(
      `cash-ledger-${activeAccount.accountName.toLowerCase().replace(/\s+/g, '-')}`,
      'Cash Ledger',
      accountTransactions.map((tx) => ({
        Reference: tx.referenceNumber,
        Date: tx.transactionDate,
        Type: tx.transactionType,
        Direction: tx.direction,
        AmountQAR: tx.amount,
        BalanceAfterQAR: tx.balanceAfter,
        Reason: tx.reason,
        Status: tx.status,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.staffCash}
        subtitle={`${t.ledger.formulaNote} · ${t.ledger.noDeleteRule}`}
        actions={
          activeAccount && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={accountTransactions.length === 0}
                className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{t.exportExcel}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowEntryModal(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Record Cash Entry</span>
              </button>
            </div>
          )
        }
      />

      {visibleAccounts.length === 0 ? (
        <EmptyState title={t.noDataChart} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {visibleAccounts.map((acc) => {
              const isSelected = activeAccount?.id === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedAccountId(acc.id)}
                  className={`text-start p-3.5 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-[#DCFCE7] border-[#16A34A]'
                      : 'bg-white border-[#E5E7EB] hover:border-[#16A34A]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#1F2937] truncate">
                    {lang === 'ar' ? acc.accountNameAr : acc.accountName}
                  </div>
                  <div className="text-lg font-bold font-mono-num text-[#14532D] mt-1">
                    {formatQAR(acc.currentBalance)}
                  </div>
                  <div className="text-[11px] text-[#6B7280] mt-0.5">
                    {acc.ownerType === 'OWNER_MAIN' ? 'Main Treasury' : 'Staff Ledger'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-9 gap-2.5">
            <StatCard label={t.ledger.openingBalance} value={formatQAR(ledgerBreakdown.opening)} />
            <StatCard label={t.ledger.cashSales} value={formatQAR(ledgerBreakdown.cashSales)} tone="green" />
            <StatCard label={t.ledger.cashReceived} value={formatQAR(ledgerBreakdown.cashReceived)} tone="green" />
            <StatCard label={t.ledger.cashIn} value={formatQAR(ledgerBreakdown.cashIn)} tone="green" />
            <StatCard label={t.ledger.cashExpenses} value={formatQAR(ledgerBreakdown.cashExpenses)} tone="warning" />
            <StatCard label={t.ledger.cashHandovers} value={formatQAR(ledgerBreakdown.cashHandovers)} />
            <StatCard label={t.ledger.cashOut} value={formatQAR(ledgerBreakdown.cashOut)} />
            <StatCard label={t.ledger.cashRefunds} value={formatQAR(ledgerBreakdown.cashRefunds)} tone="danger" />
            <StatCard label={t.ledger.closingBalance} value={formatQAR(ledgerBreakdown.closing)} tone="green" />
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex">
            <SearchInput value={search} onChange={setSearch} placeholder="Search cash reference, type, or reason..." />
          </div>

          {accountTransactions.length === 0 ? (
            <EmptyState title={t.noRecords} />
          ) : (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                  <tr>
                    <th className="text-start px-4 py-3">Tx ID / Ref</th>
                    <th className="text-start px-4 py-3">Date &amp; Time</th>
                    <th className="text-start px-4 py-3">Type</th>
                    <th className="text-start px-4 py-3">Reason</th>
                    <th className="text-end px-4 py-3">Amount</th>
                    <th className="text-end px-4 py-3">Balance After</th>
                    <th className="text-start px-4 py-3">{t.status}</th>
                    {canReverse && <th className="text-end px-4 py-3">{t.actions}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {accountTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F7FAF7]/60">
                      <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{tx.referenceNumber}</td>
                      <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(tx.transactionDate, lang)}</td>
                      <td className="px-4 py-2.5 text-xs">{tx.transactionType}</td>
                      <td className="px-4 py-2.5 text-xs text-[#4B5563] max-w-sm">{tx.reason}</td>
                      <td
                        className={`px-4 py-2.5 text-end font-mono-num font-bold ${
                          tx.direction === 'IN' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {tx.direction === 'IN' ? '+' : '-'} {formatQAR(tx.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(tx.balanceAfter)}</td>
                      <td className="px-4 py-2.5"><StatusLabel status={tx.status} /></td>
                      {canReverse && (
                        <td className="px-4 py-2.5 text-end">
                          {tx.status === 'Posted' && tx.transactionType !== 'CORRECTION_REVERSAL' && (
                            <button
                              type="button"
                              onClick={() => void reverseCashTransaction(tx.id, 'Authorized ledger correction')}
                              className="px-2.5 py-1 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] rounded-lg inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{t.reverse}</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <Modal open={showEntryModal} onClose={() => setShowEntryModal(false)} title="Record Staff Cash Entry">
        <form onSubmit={(e) => void handleRecordEntry(e)} className="space-y-3">
          <div className="p-3 bg-[#F7FAF7] rounded-lg text-xs font-semibold text-[#14532D]">
            Account: {activeAccount?.accountName} ({formatQAR(activeAccount?.currentBalance ?? 0)})
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Entry Type</label>
            <select
              value={entryType}
              onChange={(e) => {
                const v = e.target.value as 'CASH_RECEIVED' | 'CASH_HANDOVER' | 'CASH_EXPENSE';
                setEntryType(v);
                setEntryDirection(v === 'CASH_RECEIVED' ? 'IN' : 'OUT');
              }}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            >
              <option value="CASH_RECEIVED">Cash Received (+ Inflow)</option>
              <option value="CASH_HANDOVER">Cash Handover (- Outflow)</option>
              <option value="CASH_EXPENSE">Petty Cash Expense (- Outflow)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Amount (QAR) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={entryAmount}
              onChange={(e) => setEntryAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reason *</label>
            <input
              required
              value={entryReason}
              onChange={(e) => setEntryReason(e.target.value)}
              placeholder="e.g., Customer advance cash deposit or petty cash receipt"
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowEntryModal(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">
              {saving ? '...' : t.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
