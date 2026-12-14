import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Plus } from 'lucide-react';
import { EmptyState, Modal, PageHeader, SearchInput, StatCard, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { ExpenseCategoryName, IncomeCategory } from '../types/database';
import { exportToExcel, formatDateTime, formatQAR } from '../utils/formatters';

const INCOME_CATEGORIES: IncomeCategory[] = [
  'Service Income',
  'Typing Income',
  'Printing Income',
  'Corporate Service Income',
  'Other Income',
];

const EXPENSE_CATEGORIES: ExpenseCategoryName[] = [
  'Office Rent',
  'Staff Salary',
  'Staff Advance',
  'Internet',
  'Electricity',
  'Stationery',
  'Transportation',
  'Tea and Food',
  'Office Maintenance',
  'Other Expenses',
];

export const IncomeManagementPage: React.FC = () => {
  const { db, currentUser, t, lang, recordIncome } = useApp();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [category, setCategory] = useState<IncomeCategory>('Typing Income');
  const [amount, setAmount] = useState('');
  const [receivedInto, setReceivedInto] = useState<'OWNER_CASH' | 'STAFF_CASH' | 'BANK'>('OWNER_CASH');
  const [staffId, setStaffId] = useState(currentUser?.staffId ?? '');
  const [bankAccountId, setBankAccountId] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (currentUser?.staffId) {
      setStaffId(currentUser.staffId);
    } else if (!staffId && db.staff.length > 0) {
      setStaffId(db.staff[0].id);
    }
  }, [currentUser?.staffId, db.staff, staffId]);

  useEffect(() => {
    if (!bankAccountId && db.bankAccounts.length > 0) {
      setBankAccountId(db.bankAccounts[0].id);
    }
  }, [db.bankAccounts, bankAccountId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.incomes.filter((i) => {
      if (!q) return true;
      return (
        i.referenceNumber.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q)
      );
    });
  }, [db.incomes, search]);

  const totalPosted = filtered.filter((i) => i.status === 'Posted').reduce((s, i) => s + i.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await recordIncome({
        category,
        amount: Number(amount) || 0,
        receivedInto,
        staffId: receivedInto === 'STAFF_CASH' ? staffId : undefined,
        bankAccountId: receivedInto === 'BANK' ? bankAccountId : undefined,
        description,
      });
      if (res.ok) {
        setShowAdd(false);
        setAmount('');
        setDescription('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    exportToExcel(
      'income-ledger',
      'Income',
      filtered.map((i) => ({
        Ref: i.referenceNumber,
        Date: i.incomeDate,
        Category: i.category,
        Description: i.description,
        ReceivedInto: i.receivedInto,
        AmountQAR: i.amount,
        Status: i.status,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.income}
        subtitle="Track earned service revenue & non-invoice income separately from government fees"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Record Income</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard label="Posted Earned Income" value={formatQAR(totalPosted)} tone="green" />
        <StatCard label="Records Count" value={String(filtered.length)} />
        <StatCard label="Reversed Entries" value={String(filtered.filter((i) => i.status === 'Reversed').length)} />
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex">
        <SearchInput value={search} onChange={setSearch} placeholder="Search reference, category, description..." />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Ref</th>
                <th className="text-start px-4 py-3">Date</th>
                <th className="text-start px-4 py-3">Category</th>
                <th className="text-start px-4 py-3">Description</th>
                <th className="text-start px-4 py-3">Account</th>
                <th className="text-end px-4 py-3">Amount</th>
                <th className="text-start px-4 py-3">{t.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((inc) => (
                <tr key={inc.id} className="hover:bg-[#F7FAF7]/60">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{inc.referenceNumber}</td>
                  <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(inc.incomeDate, lang)}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold">{inc.category}</td>
                  <td className="px-4 py-2.5 text-xs text-[#4B5563]">{inc.description}</td>
                  <td className="px-4 py-2.5 text-xs">{inc.receivedInto}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num font-bold text-[#16A34A]">{formatQAR(inc.amount)}</td>
                  <td className="px-4 py-2.5"><StatusLabel status={inc.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Record Business Income">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Income Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as IncomeCategory)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              {INCOME_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Amount (QAR) *</label>
            <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Deposit Into</label>
            <select value={receivedInto} onChange={(e) => setReceivedInto(e.target.value as 'OWNER_CASH' | 'STAFF_CASH' | 'BANK')} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              <option value="OWNER_CASH">Owner Main Cash Safe</option>
              <option value="STAFF_CASH">Staff Cash Ledger</option>
              <option value="BANK">Bank Account</option>
            </select>
          </div>
          {receivedInto === 'STAFF_CASH' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Staff Account</label>
              <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.staff.map((s) => (<option key={s.id} value={s.id}>{s.fullName}</option>))}
              </select>
            </div>
          )}
          {receivedInto === 'BANK' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Bank Account</label>
              <select value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.bankAccounts.map((b) => (<option key={b.id} value={b.id}>{b.bankName}</option>))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">Description *</label>
            <input required value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const ExpenseManagementPage: React.FC = () => {
  const { db, currentUser, t, lang, recordExpense, processExpenseApproval } = useApp();
  const isStaffOnly = currentUser?.role === 'STAFF';
  const canApprove =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [category, setCategory] = useState<ExpenseCategoryName>('Stationery');
  const [amount, setAmount] = useState('');
  const [paidFrom, setPaidFrom] = useState<'OWNER_CASH' | 'STAFF_CASH' | 'BANK'>(
    isStaffOnly ? 'STAFF_CASH' : 'OWNER_CASH'
  );
  const [staffId, setStaffId] = useState(currentUser?.staffId ?? '');
  const [bankAccountId, setBankAccountId] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [reason, setReason] = useState('');
  const [receiptRef, setReceiptRef] = useState('');

  useEffect(() => {
    if (currentUser?.staffId) {
      setStaffId(currentUser.staffId);
    } else if (!staffId && db.staff.length > 0) {
      setStaffId(db.staff[0].id);
    }
  }, [currentUser?.staffId, db.staff, staffId]);

  useEffect(() => {
    if (!bankAccountId && db.bankAccounts.length > 0) {
      setBankAccountId(db.bankAccounts[0].id);
    }
  }, [db.bankAccounts, bankAccountId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.expenses.filter((e) => {
      if (isStaffOnly && e.staffId !== currentUser?.staffId && e.createdBy !== currentUser?.id) return false;
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (!q) return true;
      return (
        e.referenceNumber.toLowerCase().includes(q) ||
        e.paidTo.toLowerCase().includes(q) ||
        e.reason.toLowerCase().includes(q)
      );
    });
  }, [db.expenses, isStaffOnly, currentUser, catFilter, search]);

  const approvedTotal = filtered
    .filter((e) => e.approvalStatus === 'Approved')
    .reduce((s, e) => s + e.amount, 0);
  const pendingTotal = filtered
    .filter((e) => e.approvalStatus === 'Pending')
    .reduce((s, e) => s + e.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await recordExpense({
        category,
        amount: Number(amount) || 0,
        paidFromAccount: paidFrom,
        staffId: paidFrom === 'STAFF_CASH' ? staffId : undefined,
        bankAccountId: paidFrom === 'BANK' ? bankAccountId : undefined,
        paidTo,
        reason,
        receiptRef,
      });
      if (res.ok) {
        setShowAdd(false);
        setAmount('');
        setPaidTo('');
        setReason('');
        setReceiptRef('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    exportToExcel(
      'expenses-ledger',
      'Expenses',
      filtered.map((e) => ({
        Ref: e.referenceNumber,
        Date: e.expenseDate,
        Category: e.category,
        PaidTo: e.paidTo,
        Reason: e.reason,
        PaidFrom: e.paidFromAccount,
        AmountQAR: e.amount,
        Status: e.approvalStatus,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.expenses}
        subtitle="Record office & operational expenses from Owner Cash, Staff Cash, or Bank Accounts with approval control"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Record Expense</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard label="Approved Expenses" value={formatQAR(approvedTotal)} tone="warning" />
        <StatCard label="Pending Approval" value={formatQAR(pendingTotal)} tone={pendingTotal > 0 ? 'danger' : 'default'} />
        <StatCard label="Total Records" value={String(filtered.length)} />
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search ref #, payee, or reason..." />
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">{t.all} Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Ref</th>
                <th className="text-start px-4 py-3">Date</th>
                <th className="text-start px-4 py-3">Category</th>
                <th className="text-start px-4 py-3">Paid To &amp; Reason</th>
                <th className="text-start px-4 py-3">Source</th>
                <th className="text-end px-4 py-3">Amount</th>
                <th className="text-start px-4 py-3">{t.status}</th>
                {canApprove && <th className="text-end px-4 py-3">{t.actions}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((exp) => (
                <tr key={exp.id} className="hover:bg-[#F7FAF7]/60">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{exp.referenceNumber}</td>
                  <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(exp.expenseDate, lang)}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold">{exp.category}</td>
                  <td className="px-4 py-2.5 text-xs">
                    <div className="font-semibold text-[#1F2937]">{exp.paidTo}</div>
                    <div className="text-[#6B7280]">{exp.reason}</div>
                  </td>
                  <td className="px-4 py-2.5 text-xs">{exp.paidFromAccount}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num font-bold text-[#DC2626]">{formatQAR(exp.amount)}</td>
                  <td className="px-4 py-2.5"><StatusLabel status={exp.approvalStatus} /></td>
                  {canApprove && (
                    <td className="px-4 py-2.5 text-end space-x-1.5 whitespace-nowrap">
                      {exp.approvalStatus === 'Pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void processExpenseApproval(exp.id, 'Approved')}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#16A34A] rounded-lg"
                          >
                            {t.approve}
                          </button>
                          <button
                            type="button"
                            onClick={() => void processExpenseApproval(exp.id, 'Rejected')}
                            className="px-2.5 py-1 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] rounded-lg"
                          >
                            {t.reject}
                          </button>
                        </>
                      )}
                      {exp.approvalStatus === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => void processExpenseApproval(exp.id, 'Reversed')}
                          className="px-2.5 py-1 text-xs font-semibold text-[#DC2626] border border-[#FECACA] rounded-lg"
                        >
                          {t.reverse}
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

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Record New Expense">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategoryName)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {EXPENSE_CATEGORIES.map((c) => (<option key={c} value={c}>{c}</option>))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Amount (QAR) *</label>
              <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Paid From Account</label>
            <select
              value={paidFrom}
              onChange={(e) => setPaidFrom(e.target.value as 'OWNER_CASH' | 'STAFF_CASH' | 'BANK')}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            >
              {!isStaffOnly && <option value="OWNER_CASH">Owner Main Cash Safe</option>}
              <option value="STAFF_CASH">Staff Cash Ledger</option>
              {!isStaffOnly && <option value="BANK">Company Bank Account</option>}
            </select>
          </div>
          {paidFrom === 'STAFF_CASH' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Staff Account</label>
              <select value={staffId} disabled={isStaffOnly} onChange={(e) => setStaffId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.staff.map((s) => (<option key={s.id} value={s.id}>{s.fullName}</option>))}
              </select>
            </div>
          )}
          {paidFrom === 'BANK' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Bank Account</label>
              <select value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.bankAccounts.map((b) => (<option key={b.id} value={b.id}>{b.bankName}</option>))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">Paid To (Vendor / Payee) *</label>
            <input required value={paidTo} onChange={(e) => setPaidTo(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reason *</label>
            <input required value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Receipt Ref (Optional)</label>
            <input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
