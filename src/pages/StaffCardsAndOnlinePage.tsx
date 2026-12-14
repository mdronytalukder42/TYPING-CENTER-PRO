import React, { useEffect, useMemo, useState } from 'react';
import { CreditCard, Plus, ShieldAlert } from 'lucide-react';
import { EmptyState, Modal, PageHeader, SearchInput, StatCard, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { OnlinePaymentStatus, QatarBankName } from '../types/database';
import { formatDateTime, formatQAR } from '../utils/formatters';

const QATAR_BANKS: QatarBankName[] = [
  'Commercial Bank of Qatar (CBQ)',
  'Qatar Islamic Bank (QIB)',
  'Qatar International Islamic Bank (QIIB)',
  'Qatar National Bank (QNB)',
  'Masraf Al Rayan',
  'Other Banks',
];

export const StaffCardsPage: React.FC = () => {
  const { db, currentUser, t, addStaffCard, toggleStaffCardStatus, settleStaffCardReimbursements } = useApp();
  const isStaffOnly = currentUser?.role === 'STAFF';
  const canSettle =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const [showAdd, setShowAdd] = useState(false);
  const [showSettle, setShowSettle] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [assignedStaffId, setAssignedStaffId] = useState(currentUser?.staffId ?? '');
  const [cardOwner, setCardOwner] = useState('');
  const [bankName, setBankName] = useState<QatarBankName>('Qatar Islamic Bank (QIB)');
  const [cardType, setCardType] = useState<'Debit' | 'Credit' | 'Prepaid'>('Debit');
  const [lastFourDigits, setLastFourDigits] = useState('');
  const [cardNickname, setCardNickname] = useState('');
  const [notes, setNotes] = useState('');

  // Settlement modal state
  const [settleStaffId, setSettleStaffId] = useState('');
  const [paidFromSource, setPaidFromSource] = useState<'OWNER_CASH' | 'BANK'>('OWNER_CASH');
  const [bankAccountId, setBankAccountId] = useState('');
  const [settleNotes, setSettleNotes] = useState('');

  useEffect(() => {
    if (currentUser?.staffId) {
      setAssignedStaffId(currentUser.staffId);
    } else if (!assignedStaffId && db.staff.length > 0) {
      setAssignedStaffId(db.staff[0].id);
    }
  }, [currentUser?.staffId, db.staff, assignedStaffId]);

  useEffect(() => {
    if (!settleStaffId && db.staff.length > 0) {
      setSettleStaffId(db.staff[0].id);
    }
  }, [db.staff, settleStaffId]);

  useEffect(() => {
    if (!bankAccountId && db.bankAccounts.length > 0) {
      setBankAccountId(db.bankAccounts[0].id);
    }
  }, [db.bankAccounts, bankAccountId]);

  const visibleCards = useMemo(() => {
    return isStaffOnly
      ? db.staffCards.filter((c) => c.assignedStaffId === currentUser?.staffId)
      : db.staffCards;
  }, [db.staffCards, isStaffOnly, currentUser]);

  const visibleOnline = useMemo(() => {
    return isStaffOnly
      ? db.onlinePayments.filter((o) => o.assignedStaffId === currentUser?.staffId)
      : db.onlinePayments;
  }, [db.onlinePayments, isStaffOnly, currentUser]);

  const totalCardPayments = visibleOnline
    .filter((o) => o.paymentStatus === 'Successful')
    .reduce((s, o) => s + o.paymentAmount, 0);
  const totalRefunds = visibleOnline
    .filter((o) => o.paymentStatus === 'Refunded' || o.paymentStatus === 'Reversed')
    .reduce((s, o) => s + o.paymentAmount, 0);
  const reimbursementDue = visibleOnline
    .filter((o) => o.isReimbursableToStaff && !o.isReimbursed && o.paymentStatus === 'Successful')
    .reduce((s, o) => s + o.paymentAmount, 0);

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await addStaffCard({
        cardOwner: cardOwner || db.staff.find((s) => s.id === assignedStaffId)?.fullName || 'Staff',
        assignedStaffId,
        bankName,
        cardType,
        lastFourDigits,
        cardNickname,
        notes,
      });
      if (res.ok) {
        setShowAdd(false);
        setLastFourDigits('');
        setCardNickname('');
        setNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const pendingForSettleStaff = db.onlinePayments.filter(
    (o) =>
      o.assignedStaffId === settleStaffId &&
      o.isReimbursableToStaff &&
      !o.isReimbursed &&
      o.paymentStatus === 'Successful'
  );
  const pendingSettleTotal = pendingForSettleStaff.reduce((s, o) => s + o.paymentAmount, 0);

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await settleStaffCardReimbursements({
        staffId: settleStaffId,
        onlinePaymentIds: pendingForSettleStaff.map((p) => p.id),
        paidFromSource,
        bankAccountId: paidFromSource === 'BANK' ? bankAccountId : undefined,
        notes: settleNotes,
      });
      if (res.ok) {
        setShowSettle(false);
        setSettleNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.staffCards}
        subtitle={t.security.cardRule}
        actions={
          <div className="flex flex-wrap gap-2">
            {canSettle && reimbursementDue > 0 && (
              <button
                type="button"
                onClick={() => setShowSettle(true)}
                className="px-4 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg"
              >
                Settle Reimbursements ({formatQAR(reimbursementDue)})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Register Card</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard label="Total Card Payments" value={formatQAR(totalCardPayments)} tone="green" />
        <StatCard label="Registered Active Cards" value={String(visibleCards.filter((c) => c.status === 'Active').length)} />
        <StatCard label="Total Refunds / Reversals" value={formatQAR(totalRefunds)} tone="danger" />
        <StatCard label="Reimbursement Due to Staff" value={formatQAR(reimbursementDue)} tone={reimbursementDue > 0 ? 'warning' : 'default'} />
      </div>

      {visibleCards.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleCards.map((card) => {
            const txns = visibleOnline.filter((o) => o.staffCardId === card.id);
            const paid = txns.filter((o) => o.paymentStatus === 'Successful').reduce((s, o) => s + o.paymentAmount, 0);
            const due = txns
              .filter((o) => o.isReimbursableToStaff && !o.isReimbursed && o.paymentStatus === 'Successful')
              .reduce((s, o) => s + o.paymentAmount, 0);
            return (
              <div key={card.id} className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-[#DCFCE7] text-[#14532D] flex items-center justify-center">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-[#1F2937]">{card.cardNickname}</div>
                      <div className="text-xs text-[#6B7280]">{card.bankName}</div>
                    </div>
                  </div>
                  <StatusLabel status={card.status} />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-[#F7FAF7] p-3 rounded-lg">
                  <div><div className="text-[#6B7280]">Owner</div><div className="font-semibold">{card.cardOwner}</div></div>
                  <div><div className="text-[#6B7280]">Card Reference</div><div className="font-mono-num font-bold">•••• {card.lastFourDigits} ({card.cardType})</div></div>
                  <div><div className="text-[#6B7280]">Total Paid</div><div className="font-mono-num font-bold text-[#14532D]">{formatQAR(paid)}</div></div>
                  <div><div className="text-[#6B7280]">Reimb. Due</div><div className="font-mono-num font-bold text-[#D97706]">{formatQAR(due)}</div></div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-[#6B7280]">{txns.length} transactions</span>
                  <button
                    type="button"
                    onClick={() => void toggleStaffCardStatus(card.id)}
                    className="font-semibold text-[#16A34A] hover:underline"
                  >
                    {card.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Settlement History */}
      {db.cardSettlements.length > 0 && !isStaffOnly && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E7EB] text-sm font-bold">Card Reimbursement Settlement History</div>
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr><th className="text-start px-4 py-2.5">Ref</th><th className="text-start px-4 py-2.5">Staff</th><th className="text-start px-4 py-2.5">Source</th><th className="text-end px-4 py-2.5">Amount</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {db.cardSettlements.map((s) => {
                const stf = db.staff.find((x) => x.id === s.staffId);
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{s.settlementRef}</td>
                    <td className="px-4 py-2.5">{stf?.fullName ?? 'Staff'}</td>
                    <td className="px-4 py-2.5 text-xs">{s.paidFromSource}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-bold text-[#16A34A]">{formatQAR(s.amount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Register Card Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Register Safe Staff Card Reference">
        <form onSubmit={handleAddCard} className="space-y-3">
          <div className="p-3 bg-[#F7FAF7] border border-[#BBF7D0] rounded-lg flex items-start gap-2 text-xs text-[#14532D]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t.security.cardRule}</span>
          </div>
          {!isStaffOnly && (
            <div>
              <label className="block text-xs font-semibold mb-1">Assigned Staff</label>
              <select value={assignedStaffId} onChange={(e) => setAssignedStaffId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">Card Owner Name *</label>
            <input required value={cardOwner} onChange={(e) => setCardOwner(e.target.value)} placeholder="e.g., Tariq Al-Mansoor" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Bank Name</label>
              <select value={bankName} onChange={(e) => setBankName(e.target.value as QatarBankName)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {QATAR_BANKS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Card Type</label>
              <select value={cardType} onChange={(e) => setCardType(e.target.value as 'Debit' | 'Credit' | 'Prepaid')} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                <option value="Debit">Debit</option>
                <option value="Credit">Credit</option>
                <option value="Prepaid">Prepaid</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Last 4 Digits Only *</label>
              <input
                required
                maxLength={4}
                pattern="\d{4}"
                value={lastFourDigits}
                onChange={(e) => setLastFourDigits(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1234"
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Card Nickname *</label>
              <input required value={cardNickname} onChange={(e) => setCardNickname(e.target.value)} placeholder="e.g., Tariq QIB Hukoomi" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.notes}</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>

      {/* Settle Reimbursements Modal */}
      <Modal open={showSettle} onClose={() => setShowSettle(false)} title="Settle Staff Card Reimbursement">
        <form onSubmit={handleSettle} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Staff Member</label>
            <select value={settleStaffId} onChange={(e) => setSettleStaffId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              {db.staff.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </select>
          </div>
          <div className="p-3 bg-[#F7FAF7] rounded-lg text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Unsettled Reimbursable Transactions:</span>
              <span className="font-mono-num font-bold">{pendingForSettleStaff.length}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#14532D]">
              <span>Total Reimbursement Payable:</span>
              <span className="font-mono-num">{formatQAR(pendingSettleTotal)}</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Pay From Source</label>
            <select value={paidFromSource} onChange={(e) => setPaidFromSource(e.target.value as 'OWNER_CASH' | 'BANK')} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              <option value="OWNER_CASH">Owner Main Cash Safe</option>
              <option value="BANK">Company Bank Account</option>
            </select>
          </div>
          {paidFromSource === 'BANK' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Bank Account</label>
              <select value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>{b.bankName} ({formatQAR(b.currentBalance)})</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">{t.notes}</label>
            <input value={settleNotes} onChange={(e) => setSettleNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowSettle(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" disabled={pendingSettleTotal <= 0} className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg disabled:opacity-50">
              Confirm Settlement
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const OnlinePaymentsPage: React.FC = () => {
  const { db, currentUser, t, lang, recordOnlinePayment, updateOnlinePaymentStatus } = useApp();
  const isStaffOnly = currentUser?.role === 'STAFF';
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [refNum, setRefNum] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState(currentUser?.staffId ?? '');
  const [staffCardId, setStaffCardId] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<OnlinePaymentStatus>('Successful');
  const [reimbursable, setReimbursable] = useState(true);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (currentUser?.staffId) {
      setAssignedStaffId(currentUser.staffId);
    } else if (!assignedStaffId && db.staff.length > 0) {
      setAssignedStaffId(db.staff[0].id);
    }
  }, [currentUser?.staffId, db.staff, assignedStaffId]);

  useEffect(() => {
    const eligibleCards = db.staffCards.filter(
      (c) => !isStaffOnly || c.assignedStaffId === currentUser?.staffId
    );
    if ((!staffCardId || !eligibleCards.some((c) => c.id === staffCardId)) && eligibleCards.length > 0) {
      setStaffCardId(eligibleCards[0].id);
    }
  }, [db.staffCards, isStaffOnly, currentUser?.staffId, staffCardId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.onlinePayments.filter((o) => {
      if (isStaffOnly && o.assignedStaffId !== currentUser?.staffId) return false;
      if (!q) return true;
      return (
        o.paymentReferenceNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.serviceName.toLowerCase().includes(q) ||
        o.lastFourDigits.includes(q)
      );
    });
  }, [db.onlinePayments, isStaffOnly, currentUser, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await recordOnlinePayment({
        paymentReferenceNumber: refNum,
        invoiceId: invoiceId || undefined,
        customerName,
        assignedStaffId,
        staffCardId,
        serviceName,
        paymentAmount: Number(amount) || 0,
        paymentStatus: status,
        isReimbursableToStaff: reimbursable,
        notes,
      });
      if (res.ok) {
        setShowModal(false);
        setRefNum('');
        setAmount('');
        setServiceName('');
        setNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.onlinePayments}
        subtitle={t.security.otpRule}
        actions={
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Log Online Payment</span>
          </button>
        }
      />

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex">
        <SearchInput value={search} onChange={setSearch} placeholder="Search ref #, customer, service, or card last 4..." />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Payment Ref</th>
                <th className="text-start px-4 py-3">Invoice</th>
                <th className="text-start px-4 py-3">Customer &amp; Service</th>
                <th className="text-start px-4 py-3">Card Used</th>
                <th className="text-end px-4 py-3">Amount</th>
                <th className="text-start px-4 py-3">Reimbursement</th>
                <th className="text-start px-4 py-3">{t.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-[#F7FAF7]/60">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{o.paymentReferenceNumber}</td>
                  <td className="px-4 py-2.5 font-mono-num text-xs">{o.invoiceNumber || '—'}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-[#1F2937]">{o.customerName}</div>
                    <div className="text-xs text-[#6B7280]">{o.serviceName} · {formatDateTime(o.paymentDate, lang)}</div>
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    <div>{o.cardOwner}</div>
                    <div className="text-[#6B7280] font-mono-num">{o.bankName} · •••• {o.lastFourDigits}</div>
                  </td>
                  <td className="px-4 py-2.5 text-end font-mono-num font-bold">{formatQAR(o.paymentAmount)}</td>
                  <td className="px-4 py-2.5 text-xs">
                    {!o.isReimbursableToStaff ? (
                      <span className="text-[#6B7280]">Not Claimed</span>
                    ) : o.isReimbursed ? (
                      <span className="text-[#16A34A] font-semibold">Reimbursed</span>
                    ) : (
                      <span className="text-[#D97706] font-semibold">Owed to Staff</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <select
                      value={o.paymentStatus}
                      onChange={(e) => void updateOnlinePaymentStatus(o.id, e.target.value as OnlinePaymentStatus)}
                      className="text-xs font-semibold border border-[#E5E7EB] rounded-lg px-2 py-1 bg-white"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Successful">Successful</option>
                      <option value="Failed">Failed</option>
                      <option value="Refunded">Refunded</option>
                      <option value="Reversed">Reversed</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Record Staff Online Portal Payment">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="p-3 bg-[#F7FAF7] border border-[#BBF7D0] rounded-lg text-xs text-[#14532D]">
            {t.security.otpRule}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Portal Payment Ref # *</label>
              <input required value={refNum} onChange={(e) => setRefNum(e.target.value)} placeholder="e.g., HUK-991042" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Related Invoice (Optional)</label>
              <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                <option value="">— None —</option>
                {db.invoices.map((i) => (
                  <option key={i.id} value={i.id}>{i.invoiceNumber} ({i.customerName})</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Customer Name *</label>
              <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Service Name *</label>
              <input required value={serviceName} onChange={(e) => setServiceName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Staff Member</label>
              <select value={assignedStaffId} disabled={isStaffOnly} onChange={(e) => setAssignedStaffId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Card Used</label>
              <select value={staffCardId} onChange={(e) => setStaffCardId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                {db.staffCards
                  .filter((c) => !isStaffOnly || c.assignedStaffId === currentUser?.staffId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.cardNickname} (•••• {c.lastFourDigits})</option>
                  ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Amount (QAR) *</label>
              <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as OnlinePaymentStatus)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                <option value="Successful">Successful</option>
                <option value="Pending">Pending</option>
                <option value="Failed">Failed</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={reimbursable} onChange={(e) => setReimbursable(e.target.checked)} />
            <span>Staff paid on personal card — company owes reimbursement to staff</span>
          </label>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.notes}</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
