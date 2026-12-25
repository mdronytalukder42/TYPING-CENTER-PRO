import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, CheckCircle2, CheckSquare, CreditCard, FileSpreadsheet, FileText, Pencil, Plus, Square, Trash2, Wallet } from 'lucide-react';
import { EmptyState, Modal, PageHeader, SearchInput, StatCard, StatusLabel } from '../components/ui/Primitives';
import { InvoiceDocumentModal, InvoicePaymentRow } from '../components/invoices/InvoiceDocumentModal';
import { useApp } from '../context/AppContext';
import {
  ApplicationCardPaymentStatus,
  ApplicationPaymentMethod,
  ApplicationPaymentStatus,
  ApplicationStatus,
  BankTransactionType,
  CustomerApplication,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  QatarBankName,
} from '../types/database';
import { exportToExcel, formatDateOnly, formatDateTime, formatQAR } from '../utils/formatters';

type CardSourceMode = 'owner' | 'staff' | 'other' | 'cash';

const APP_PAYMENT_OPTIONS: {
  value: ApplicationPaymentMethod;
  label: string;
  shortLabel: string;
  isOwnerDirect: boolean;
  isBankRouted: boolean;
}[] = [
  { value: 'Fawran', label: 'Fawran → Owner', shortLabel: 'Fawran', isOwnerDirect: true, isBankRouted: true },
  { value: 'Owner Transfer', label: 'Transfer → Owner', shortLabel: 'Transfer', isOwnerDirect: true, isBankRouted: true },
  { value: 'Cash to Owner', label: 'Cash → Owner', shortLabel: 'Cash→Owner', isOwnerDirect: true, isBankRouted: false },
  { value: 'Cash', label: 'Cash → Staff Hand', shortLabel: 'Staff Cash', isOwnerDirect: false, isBankRouted: false },
  { value: 'Card', label: 'Card / POS', shortLabel: 'Card/POS', isOwnerDirect: true, isBankRouted: true },
];

const isOwnerReceivedMethod = (m: ApplicationPaymentMethod) =>
  m === 'Fawran' || m === 'Owner Transfer' || m === 'Cash to Owner' || m === 'Bank Transfer' || m === 'Card';

const isBankRoutedMethod = (m: ApplicationPaymentMethod) =>
  m === 'Fawran' || m === 'Owner Transfer' || m === 'Bank Transfer' || m === 'Card';

const formatPaymentDestination = (m: ApplicationPaymentMethod): string => {
  switch (m) {
    case 'Fawran':
      return 'Fawran → Owner';
    case 'Owner Transfer':
      return 'Transfer → Owner';
    case 'Cash to Owner':
      return 'Cash → Owner';
    case 'Cash':
      return 'Cash → Staff';
    case 'Card':
      return 'Card / POS';
    case 'Bank Transfer':
      return 'Bank Transfer';
    case 'Online Staff Card':
      return 'Online Staff Card';
    default:
      return m;
  }
};

const isOwnerCardName = (holder: string | undefined, ownerName: string): boolean => {
  if (!holder) return false;
  const h = holder.toLowerCase();
  const o = ownerName.toLowerCase();
  return h.includes('owner') || (Boolean(o) && h.includes(o));
};

const statusShowsCardSection = (status: ApplicationStatus): boolean =>
  status === 'Submitted' || status === 'Confirmed' || status === 'Completed';

export const BankAccountsPage: React.FC = () => {
  const { db, t, lang, addBankAccount, recordBankTransaction, toggleBankReconcile } = useApp();
  const [selectedBankId, setSelectedBankId] = useState('');
  const [showAddBank, setShowAddBank] = useState(false);
  const [showAddTx, setShowAddTx] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [bankName, setBankName] = useState<QatarBankName>('Qatar National Bank (QNB)');
  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState<'Current' | 'Business Savings' | 'WPS Corporate'>('Current');
  const [lastFourDigits, setLastFourDigits] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');

  const [txType, setTxType] = useState<BankTransactionType>('Deposit');
  const [direction, setDirection] = useState<'IN' | 'OUT'>('IN');
  const [txAmount, setTxAmount] = useState('');
  const [txDesc, setTxDesc] = useState('');
  const [txRef, setTxRef] = useState('');

  useEffect(() => {
    if (!selectedBankId && db.bankAccounts.length > 0) {
      setSelectedBankId(db.bankAccounts[0].id);
    }
  }, [db.bankAccounts, selectedBankId]);

  const totalBankBalance = db.bankAccounts.reduce((s, b) => s + b.currentBalance, 0);
  const txs = useMemo(
    () =>
      db.bankTransactions.filter((tx) => !selectedBankId || tx.bankAccountId === selectedBankId),
    [db.bankTransactions, selectedBankId]
  );

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await addBankAccount({
        bankName,
        accountName,
        accountType,
        lastFourDigits,
        openingBalance: Number(openingBalance) || 0,
        status: 'Active',
      });
      if (res.ok) {
        if (res.id) setSelectedBankId(res.id);
        setShowAddBank(false);
        setAccountName('');
        setLastFourDigits('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await recordBankTransaction({
        bankAccountId: selectedBankId || db.bankAccounts[0]?.id,
        transactionType: txType,
        direction,
        amount: Number(txAmount) || 0,
        description: txDesc,
        referenceNumber: txRef,
      });
      if (res.ok) {
        setShowAddTx(false);
        setTxAmount('');
        setTxDesc('');
        setTxRef('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.banks}
        subtitle="Manage Qatar business bank accounts, deposits, withdrawals, bank charges, and reconciliation"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAddTx(true)}
              className="px-4 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg"
            >
              + Bank Entry
            </button>
            <button
              type="button"
              onClick={() => setShowAddBank(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Bank Account</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard label="Total Bank Liquidity" value={formatQAR(totalBankBalance)} tone="green" />
        {db.bankAccounts.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setSelectedBankId(b.id)}
            className={`text-start p-4 rounded-xl border transition-colors ${
              selectedBankId === b.id
                ? 'bg-[#DCFCE7] border-[#16A34A]'
                : 'bg-white border-[#E5E7EB] hover:border-[#16A34A]'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-[#6B7280]">
              <span>{b.accountType}</span>
              <span className="font-mono-num">•••• {b.lastFourDigits}</span>
            </div>
            <div className="font-bold text-sm text-[#1F2937] mt-1 truncate">{b.bankName}</div>
            <div className="font-mono-num text-lg font-bold text-[#14532D] mt-1">
              {formatQAR(b.currentBalance)}
            </div>
          </button>
        ))}
      </div>

      {txs.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Ref</th>
                <th className="text-start px-4 py-3">Date</th>
                <th className="text-start px-4 py-3">Type</th>
                <th className="text-start px-4 py-3">Description</th>
                <th className="text-end px-4 py-3">Amount</th>
                <th className="text-end px-4 py-3">Balance After</th>
                <th className="text-center px-4 py-3">Reconciled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {txs.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#F7FAF7]/60">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{tx.referenceNumber}</td>
                  <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(tx.transactionDate, lang)}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold">{tx.transactionType}</td>
                  <td className="px-4 py-2.5 text-xs text-[#4B5563]">{tx.description}</td>
                  <td
                    className={`px-4 py-2.5 text-end font-mono-num font-bold ${
                      tx.direction === 'IN' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {tx.direction === 'IN' ? '+' : '-'} {formatQAR(tx.amount)}
                  </td>
                  <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(tx.balanceAfter)}</td>
                  <td className="px-4 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => void toggleBankReconcile(tx.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D]"
                    >
                      {tx.isReconciled ? (
                        <CheckSquare className="w-4 h-4 text-[#16A34A]" />
                      ) : (
                        <Square className="w-4 h-4 text-[#9CA3AF]" />
                      )}
                      <span>{tx.isReconciled ? 'Yes' : 'No'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Bank Modal */}
      <Modal open={showAddBank} onClose={() => setShowAddBank(false)} title="Add Business Bank Account">
        <form onSubmit={handleAddBank} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Bank</label>
            <select value={bankName} onChange={(e) => setBankName(e.target.value as QatarBankName)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              <option value="Qatar National Bank (QNB)">Qatar National Bank (QNB)</option>
              <option value="Qatar Islamic Bank (QIB)">Qatar Islamic Bank (QIB)</option>
              <option value="Commercial Bank of Qatar (CBQ)">Commercial Bank of Qatar (CBQ)</option>
              <option value="Qatar International Islamic Bank (QIIB)">Qatar International Islamic Bank (QIIB)</option>
              <option value="Masraf Al Rayan">Masraf Al Rayan</option>
              <option value="Other Banks">Other Banks</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Account Title *</label>
            <input required value={accountName} onChange={(e) => setAccountName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Account Type</label>
              <select value={accountType} onChange={(e) => setAccountType(e.target.value as 'Current' | 'Business Savings' | 'WPS Corporate')} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                <option value="Current">Current</option>
                <option value="Business Savings">Business Savings</option>
                <option value="WPS Corporate">WPS Corporate</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Last 4 Digits *</label>
              <input required maxLength={4} pattern="\d{4}" value={lastFourDigits} onChange={(e) => setLastFourDigits(e.target.value.replace(/\D/g, '').slice(0, 4))} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Opening Balance (QAR)</label>
            <input type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddBank(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>

      {/* Bank Transaction Modal */}
      <Modal open={showAddTx} onClose={() => setShowAddTx(false)} title="Record Bank Transaction">
        <form onSubmit={handleAddTx} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Bank Account</label>
            <select value={selectedBankId} onChange={(e) => setSelectedBankId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              {db.bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>{b.bankName} (•••• {b.lastFourDigits})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Transaction Type</label>
              <select
                value={txType}
                onChange={(e) => {
                  const v = e.target.value as BankTransactionType;
                  setTxType(v);
                  setDirection(v === 'Deposit' || v === 'Invoice Payment' ? 'IN' : 'OUT');
                }}
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              >
                <option value="Deposit">Bank Deposit (+)</option>
                <option value="Withdrawal">Bank Withdrawal (-)</option>
                <option value="Bank Transfer">Bank Transfer (-)</option>
                <option value="Bank Charges">Bank Charges (-)</option>
                <option value="Card Payment Settlement">Card Payment Settlement (-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Amount (QAR) *</label>
              <input type="number" step="0.01" min="0.01" required value={txAmount} onChange={(e) => setTxAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reference # (Optional)</label>
            <input value={txRef} onChange={(e) => setTxRef(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description *</label>
            <input required value={txDesc} onChange={(e) => setTxDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddTx(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const ApplicationTrackingPage: React.FC = () => {
  const {
    db,
    currentUser,
    t,
    lang,
    createApplication,
    updateApplicationStatus,
    updateApplication,
    deleteApplication,
    updateApplicationCardSettlement,
    recordApplicationPayment,
  } = useApp();
  const isStaffOnly = currentUser?.role === 'STAFF';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | ApplicationPaymentStatus>('all');
  const [destFilter, setDestFilter] = useState<'all' | 'owner' | 'staff_cash' | 'Fawran' | 'Owner Transfer' | 'Cash to Owner' | 'Cash'>('all');
  const [cardFilter, setCardFilter] = useState<'all' | ApplicationCardPaymentStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showNew, setShowNew] = useState(false);
  const [selectedApp, setSelectedApp] = useState<CustomerApplication | null>(null);
  const [editingApp, setEditingApp] = useState<CustomerApplication | null>(null);
  const [deletingApp, setDeletingApp] = useState<CustomerApplication | null>(null);
  const [invoiceApp, setInvoiceApp] = useState<CustomerApplication | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit Application modal state
  const [formServiceName, setFormServiceName] = useState('');
  const [formCategoryLabel, setFormCategoryLabel] = useState('');
  const [formCustomerName, setFormCustomerName] = useState('');
  const [formApplicantPhone, setFormApplicantPhone] = useState('');
  const [formAssignedStaffId, setFormAssignedStaffId] = useState('');
  const [formReferenceNumber, setFormReferenceNumber] = useState('');
  const [formDeadline, setFormDeadline] = useState('');
  const [formStatus, setFormStatus] = useState<ApplicationStatus>('New Request');
  const [formAgreedAmount, setFormAgreedAmount] = useState('0');
  const [formGovCharge, setFormGovCharge] = useState('0');
  const [formCardMode, setFormCardMode] = useState<CardSourceMode>('owner');
  const [formCardUsedId, setFormCardUsedId] = useState('');
  const [formCardHolderName, setFormCardHolderName] = useState('');
  const [formCardStatus, setFormCardStatus] = useState<ApplicationCardPaymentStatus>('Not Required');
  const [formCardNote, setFormCardNote] = useState('');
  const [formDocuments, setFormDocuments] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const activeOwnerMember = useMemo(
    () =>
      db.staff.find((s) => s.role === 'OWNER' && s.status === 'Active') ??
      db.staff.find((s) => s.role === 'OWNER'),
    [db.staff]
  );
  const activeOwnerName = useMemo(() => {
    if (activeOwnerMember?.fullName) return activeOwnerMember.fullName;
    const ownerProfile = db.profiles.find((p) => p.role === 'OWNER');
    return ownerProfile?.fullName || 'Owner';
  }, [activeOwnerMember, db.profiles]);

  const ownerRegisteredCard = useMemo(() => {
    const ownerNameLower = activeOwnerName.toLowerCase();
    return (
      db.staffCards.find((c) => activeOwnerMember && c.assignedStaffId === activeOwnerMember.id) ??
      db.staffCards.find((c) => {
        const name = c.cardOwner.toLowerCase();
        return name.includes('owner') || (ownerNameLower.length > 0 && name.includes(ownerNameLower));
      })
    );
  }, [db.staffCards, activeOwnerMember, activeOwnerName]);

  // New application form state
  const [customerId, setCustomerId] = useState('');
  const [customCustomerName, setCustomCustomerName] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [entryMode, setEntryMode] = useState<'ksa' | 'cbq' | 'catalog' | 'custom'>('ksa');
  const [serviceId, setServiceId] = useState('');
  const [serviceName, setServiceName] = useState('KSA Visa Application');
  const [categoryLabel, setCategoryLabel] = useState('KSA Visa');
  const [initialStatus, setInitialStatus] = useState<ApplicationStatus>('New Request');
  const [assignedStaffId, setAssignedStaffId] = useState(currentUser?.staffId ?? '');
  const [relatedInvoiceId, setRelatedInvoiceId] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [deadline, setDeadline] = useState(new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  const [agreedAmount, setAgreedAmount] = useState('450');
  const [govCharge, setGovCharge] = useState('0');
  const [cardSourceMode, setCardSourceMode] = useState<CardSourceMode>('owner');
  const [cardUsedId, setCardUsedId] = useState('');
  const [cardHolderName, setCardHolderName] = useState('');
  const [cardPaymentStatus, setCardPaymentStatus] = useState<ApplicationCardPaymentStatus>('Not Required');
  const [cardPaidNote, setCardPaidNote] = useState('');
  const [initialPaidAmount, setInitialPaidAmount] = useState('0');
  const [initialPaymentMethod, setInitialPaymentMethod] = useState<ApplicationPaymentMethod>('Fawran');
  const [paidByName, setPaidByName] = useState('');
  const [receivedByName, setReceivedByName] = useState('');
  const [postToLedger, setPostToLedger] = useState(true);
  const [bankAccountId, setBankAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [docList, setDocList] = useState('Passport_Copy.pdf, QID_Copy.pdf');

  // Manage modal state
  const [statusNote, setStatusNote] = useState('');
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState<ApplicationPaymentMethod>('Fawran');
  const [collectPaidBy, setCollectPaidBy] = useState('');
  const [collectReceivedBy, setCollectReceivedBy] = useState('');
  const [collectBankId, setCollectBankId] = useState('');
  const [collectNote, setCollectNote] = useState('');
  const [collectPostLedger, setCollectPostLedger] = useState(true);
  const [editGovCharge, setEditGovCharge] = useState('0');
  const [editCardMode, setEditCardMode] = useState<CardSourceMode>('owner');
  const [editCardId, setEditCardId] = useState('');
  const [editCardHolder, setEditCardHolder] = useState('');
  const [editCardStatus, setEditCardStatus] = useState<ApplicationCardPaymentStatus>('Not Required');
  const [editCardNote, setEditCardNote] = useState('');

  useEffect(() => {
    if (currentUser?.staffId) {
      setAssignedStaffId(currentUser.staffId);
    } else if (!assignedStaffId && db.staff.length > 0) {
      setAssignedStaffId(db.staff[0].id);
    }
  }, [currentUser?.staffId, db.staff, assignedStaffId]);

  useEffect(() => {
    if (db.bankAccounts.length > 0) {
      if (!bankAccountId) setBankAccountId(db.bankAccounts[0].id);
      if (!collectBankId) setCollectBankId(db.bankAccounts[0].id);
    }
  }, [db.bankAccounts, bankAccountId, collectBankId]);

  const getStaffNameById = (staffId: string) =>
    db.staff.find((s) => s.id === staffId)?.fullName ?? currentUser?.fullName ?? 'Staff';

  const selectPaymentMethod = (method: ApplicationPaymentMethod, targetStaffId = assignedStaffId) => {
    setInitialPaymentMethod(method);
    if (isOwnerReceivedMethod(method)) {
      setReceivedByName(activeOwnerName);
      setPostToLedger(isBankRoutedMethod(method) ? db.bankAccounts.length > 0 : true);
    } else {
      setReceivedByName(getStaffNameById(targetStaffId));
      setPostToLedger(true);
    }
    if (cardSourceMode === 'owner') {
      setCardPaymentStatus('Not Required');
    } else if (cardSourceMode === 'staff' || cardSourceMode === 'other') {
      setCardPaymentStatus('Unpaid');
    }
  };

  const selectCardMode = (
    mode: CardSourceMode,
    target: 'new' | 'edit' = 'new',
    staffIdOverride?: string
  ) => {
    const sid = staffIdOverride ?? assignedStaffId;
    const staffName = getStaffNameById(sid);
    if (mode === 'owner') {
      const card = ownerRegisteredCard;
      const holder = card
        ? `${card.cardOwner} (${card.bankName} •••• ${card.lastFourDigits})`
        : activeOwnerName;
      if (target === 'new') {
        setCardSourceMode('owner');
        setCardUsedId(card?.id ?? '');
        setCardHolderName(holder);
        setCardPaymentStatus('Not Required');
      } else {
        setEditCardMode('owner');
        setEditCardId(card?.id ?? '');
        setEditCardHolder(holder);
        setEditCardStatus('Not Required');
      }
    } else if (mode === 'staff') {
      const staffCard = db.staffCards.find((c) => c.assignedStaffId === sid);
      const holder = staffCard
        ? `${staffCard.cardOwner} (${staffCard.bankName} •••• ${staffCard.lastFourDigits})`
        : staffName;
      if (target === 'new') {
        setCardSourceMode('staff');
        setCardUsedId(staffCard?.id ?? '');
        setCardHolderName(holder);
        setCardPaymentStatus('Unpaid');
      } else {
        setEditCardMode('staff');
        setEditCardId(staffCard?.id ?? '');
        setEditCardHolder(holder);
        setEditCardStatus('Unpaid');
      }
    } else if (mode === 'other') {
      if (target === 'new') {
        setCardSourceMode('other');
        setCardUsedId('');
        setCardHolderName('');
        setCardPaymentStatus('Unpaid');
      } else {
        setEditCardMode('other');
        setEditCardId('');
        setEditCardHolder('');
        setEditCardStatus('Unpaid');
      }
    } else {
      if (target === 'new') {
        setCardSourceMode('cash');
        setCardUsedId('');
        setCardHolderName('');
        setCardPaymentStatus('Not Required');
      } else {
        setEditCardMode('cash');
        setEditCardId('');
        setEditCardHolder('');
        setEditCardStatus('Not Required');
      }
    }
  };

  const visibleApps = useMemo(() => {
    return db.applications.filter((a) => !isStaffOnly || a.assignedStaffId === currentUser?.staffId);
  }, [db.applications, isStaffOnly, currentUser]);

  const summary = useMemo(() => {
    const total = visibleApps.length;
    const inProgress = visibleApps.filter((a) =>
      ['New Request', 'Processing', 'Submitted'].includes(a.status)
    ).length;
    const confirmedOrDone = visibleApps.filter((a) =>
      ['Confirmed', 'Completed'].includes(a.status)
    ).length;
    const totalAgreed = visibleApps.reduce((s, a) => s + a.agreedAmount, 0);
    const totalPaid = visibleApps.reduce((s, a) => s + a.paidAmount, 0);
    const totalDue = visibleApps.reduce((s, a) => s + a.dueAmount, 0);
    let ownerReceivedTotal = 0;
    let staffCashTotal = 0;
    for (const a of visibleApps) {
      for (const p of a.paymentLogs) {
        if (isOwnerReceivedMethod(p.method)) {
          ownerReceivedTotal += p.amount;
        } else {
          staffCashTotal += p.amount;
        }
      }
    }
    const activeApps = visibleApps.filter(
      (a) => a.status !== 'Cancelled' && a.status !== 'Rejected'
    );
    const totalGovCharge = activeApps.reduce((s, a) => s + (a.govCharge ?? 0), 0);
    const visaProfitTotal = activeApps.reduce(
      (s, a) => s + (a.agreedAmount - (a.govCharge ?? 0)),
      0
    );
    const visaProfitPaid = activeApps
      .filter((a) => a.paymentStatus === 'Paid')
      .reduce((s, a) => s + (a.agreedAmount - (a.govCharge ?? 0)), 0);
    const totalCardUnpaid = visibleApps
      .filter((a) => a.cardPaymentStatus === 'Unpaid')
      .reduce((s, a) => s + a.govCharge, 0);
    const countCardUnpaid = visibleApps.filter((a) => a.cardPaymentStatus === 'Unpaid').length;
    return {
      total,
      inProgress,
      confirmedOrDone,
      totalAgreed,
      totalPaid,
      totalDue,
      totalGovCharge,
      visaProfitTotal,
      visaProfitPaid,
      ownerReceivedTotal,
      staffCashTotal,
      totalCardUnpaid,
      countCardUnpaid,
    };
  }, [visibleApps]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleApps.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (paymentFilter !== 'all' && a.paymentStatus !== paymentFilter) return false;
      if (cardFilter !== 'all' && a.cardPaymentStatus !== cardFilter) return false;
      if (destFilter !== 'all') {
        if (destFilter === 'owner') {
          if (!a.paymentLogs.some((p) => isOwnerReceivedMethod(p.method))) return false;
        } else if (destFilter === 'staff_cash') {
          if (!a.paymentLogs.some((p) => !isOwnerReceivedMethod(p.method))) return false;
        } else if (!a.paymentLogs.some((p) => p.method === destFilter)) {
          return false;
        }
      }
      if (categoryFilter !== 'all') {
        const hay = `${a.categoryLabel ?? ''} ${a.serviceName}`.toLowerCase();
        if (categoryFilter === 'KSA Visa' && !hay.includes('ksa')) return false;
        if (categoryFilter === 'Corporate CBQ' && !hay.includes('cbq')) return false;
        if (categoryFilter === 'MOI & Passport' && !hay.includes('moi') && !hay.includes('passport') && !hay.includes('residence') && !hay.includes('visa')) return false;
      }
      if (!q) return true;
      const payerNames = a.paymentLogs.map((p) => `${p.paidBy} ${p.receivedByName ?? ''} ${p.method}`.toLowerCase()).join(' ');
      return (
        a.applicationNumber.toLowerCase().includes(q) ||
        a.customerName.toLowerCase().includes(q) ||
        (a.applicantPhone ?? '').toLowerCase().includes(q) ||
        a.serviceName.toLowerCase().includes(q) ||
        (a.categoryLabel ?? '').toLowerCase().includes(q) ||
        (a.referenceNumber ?? '').toLowerCase().includes(q) ||
        (a.cardHolderName ?? '').toLowerCase().includes(q) ||
        payerNames.includes(q)
      );
    });
  }, [visibleApps, statusFilter, paymentFilter, destFilter, cardFilter, categoryFilter, search]);

  const applyPreset = (mode: 'ksa' | 'cbq' | 'catalog' | 'custom') => {
    setEntryMode(mode);
    if (mode === 'ksa') {
      const ksaSrv = db.services.find((s) => s.nameEn.toLowerCase().includes('ksa visa'));
      setServiceId(ksaSrv?.id ?? '');
      setServiceName('KSA Visa Application');
      setCategoryLabel('KSA Visa');
      setAgreedAmount(String(ksaSrv?.defaultPrice ?? 700));
      setGovCharge(String(ksaSrv?.governmentFee ?? 0));
      setDocList('Passport_Copy.pdf, QID_Copy.pdf, Photo.jpg');
    } else if (mode === 'cbq') {
      const cbqSrv = db.services.find((s) => s.nameEn.toLowerCase().includes('cbq'));
      setServiceId(cbqSrv?.id ?? '');
      setServiceName('Corporate CBQ Bank Account Opening');
      setCategoryLabel('Corporate CBQ Bank');
      setAgreedAmount(String(cbqSrv?.defaultPrice ?? 850));
      setGovCharge(String(cbqSrv?.governmentFee ?? 0));
      setDocList('CR_Copy.pdf, Computer_Card.pdf, Signatory_QID.pdf, CBQ_Form.pdf');
    } else if (mode === 'catalog') {
      const first = db.services[0];
      if (first) {
        setServiceId(first.id);
        setServiceName(first.nameEn);
        const cat = db.serviceCategories.find((c) => c.id === first.categoryId);
        setCategoryLabel(cat?.nameEn ?? '');
        setAgreedAmount(String(first.defaultPrice));
        setGovCharge(String(first.governmentFee));
      }
    } else {
      setServiceId('');
      setServiceName('');
      setCategoryLabel('');
      setAgreedAmount('0');
      setGovCharge('0');
    }
  };

  const openNewModal = () => {
    applyPreset('ksa');
    setCustomerId('');
    setCustomCustomerName('');
    setApplicantPhone('');
    setInitialStatus('New Request');
    setInitialPaidAmount('0');
    setInitialPaymentMethod('Fawran');
    setReceivedByName(activeOwnerName);
    setPostToLedger(db.bankAccounts.length > 0);
    setGovCharge('0');
    setCardSourceMode('owner');
    setCardUsedId(ownerRegisteredCard?.id ?? '');
    setCardHolderName(
      ownerRegisteredCard
        ? `${ownerRegisteredCard.cardOwner} (${ownerRegisteredCard.bankName} •••• ${ownerRegisteredCard.lastFourDigits})`
        : activeOwnerName
    );
    setCardPaymentStatus('Not Required');
    setCardPaidNote('');
    setPaidByName('');
    setReferenceNumber('');
    setRelatedInvoiceId('');
    setNotes('');
    setShowNew(true);
  };

  const openEditModal = (app: CustomerApplication) => {
    setEditingApp(app);
    setFormServiceName(app.serviceName);
    setFormCategoryLabel(app.categoryLabel ?? '');
    setFormCustomerName(app.customerName);
    setFormApplicantPhone(app.applicantPhone ?? '');
    setFormAssignedStaffId(app.assignedStaffId);
    setFormReferenceNumber(app.referenceNumber ?? '');
    setFormDeadline(app.deadline);
    setFormStatus(app.status);
    setFormAgreedAmount(String(app.agreedAmount));
    setFormGovCharge(String(app.govCharge ?? 0));
    setFormCardUsedId(app.cardUsedId ?? '');
    setFormCardHolderName(app.cardHolderName ?? '');
    setFormCardStatus(app.cardPaymentStatus ?? 'Not Required');
    setFormCardNote(app.cardPaidNote ?? '');
    if (!app.cardHolderName) {
      setFormCardMode(statusShowsCardSection(app.status) ? 'owner' : 'cash');
      if (statusShowsCardSection(app.status)) {
        setFormCardUsedId(ownerRegisteredCard?.id ?? '');
        setFormCardHolderName(
          ownerRegisteredCard
            ? `${ownerRegisteredCard.cardOwner} (${ownerRegisteredCard.bankName} •••• ${ownerRegisteredCard.lastFourDigits})`
            : activeOwnerName
        );
      }
    } else if (isOwnerCardName(app.cardHolderName, activeOwnerName)) {
      setFormCardMode('owner');
    } else {
      setFormCardMode('other');
    }
    setFormDocuments(app.documents.join(', '));
    setFormNotes(app.notes ?? '');
  };

  const openDeleteModal = (app: CustomerApplication) => {
    setDeletingApp(app);
    setDeleteReason('');
  };

  const selectFormCardMode = (mode: CardSourceMode) => {
    const sid = formAssignedStaffId || assignedStaffId;
    const staffName = getStaffNameById(sid);
    if (mode === 'owner') {
      const card = ownerRegisteredCard;
      setFormCardMode('owner');
      setFormCardUsedId(card?.id ?? '');
      setFormCardHolderName(
        card ? `${card.cardOwner} (${card.bankName} •••• ${card.lastFourDigits})` : activeOwnerName
      );
      setFormCardStatus('Not Required');
    } else if (mode === 'staff') {
      const staffCard = db.staffCards.find((c) => c.assignedStaffId === sid);
      setFormCardMode('staff');
      setFormCardUsedId(staffCard?.id ?? '');
      setFormCardHolderName(
        staffCard
          ? `${staffCard.cardOwner} (${staffCard.bankName} •••• ${staffCard.lastFourDigits})`
          : staffName
      );
      setFormCardStatus('Unpaid');
    } else if (mode === 'other') {
      setFormCardMode('other');
      setFormCardUsedId('');
      setFormCardHolderName('');
      setFormCardStatus('Unpaid');
    } else {
      setFormCardMode('cash');
      setFormCardUsedId('');
      setFormCardHolderName('');
      setFormCardStatus('Not Required');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp || submitting) return;
    setSubmitting(true);
    try {
      const keepCard =
        statusShowsCardSection(formStatus) ||
        editingApp.govCharge > 0 ||
        Boolean(editingApp.cardHolderName);
      const res = await updateApplication(editingApp.id, {
        serviceName: formServiceName.trim(),
        categoryLabel: formCategoryLabel.trim() || undefined,
        customerName: formCustomerName.trim(),
        applicantPhone: formApplicantPhone.trim() || undefined,
        assignedStaffId: formAssignedStaffId || undefined,
        referenceNumber: formReferenceNumber.trim() || undefined,
        deadline: formDeadline,
        status: formStatus,
        agreedAmount: Number(formAgreedAmount) || 0,
        govCharge: keepCard ? Number(formGovCharge) || 0 : 0,
        cardUsedId: keepCard ? formCardUsedId || undefined : undefined,
        cardHolderName: keepCard ? formCardHolderName.trim() || undefined : undefined,
        cardPaymentStatus: keepCard ? formCardStatus : 'Not Required',
        cardPaidNote: keepCard ? formCardNote.trim() || undefined : undefined,
        documents: formDocuments.split(',').map((s) => s.trim()).filter(Boolean),
        notes: formNotes.trim() || undefined,
      });
      if (res.ok) {
        setEditingApp(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingApp || submitting) return;
    setSubmitting(true);
    try {
      const res = await deleteApplication(
        deletingApp.id,
        deleteReason.trim() || 'Deleted from Application Tracking'
      );
      if (res.ok) {
        if (selectedApp?.id === deletingApp.id) setSelectedApp(null);
        setDeletingApp(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openManageModal = (app: CustomerApplication) => {
    setSelectedApp(app);
    setStatusNote('');
    setCollectAmount(app.dueAmount > 0 ? String(app.dueAmount) : '');
    setCollectPaidBy(app.paymentLogs[0]?.paidBy || app.customerName);
    setCollectMethod('Fawran');
    setCollectReceivedBy(activeOwnerName);
    setCollectNote('');
    setCollectPostLedger(!app.relatedInvoiceId && db.bankAccounts.length > 0);
    setEditGovCharge(String(app.govCharge ?? 0));
    setEditCardId(app.cardUsedId ?? '');
    setEditCardHolder(app.cardHolderName ?? '');
    setEditCardStatus(app.cardPaymentStatus ?? 'Not Required');
    setEditCardNote(app.cardPaidNote ?? '');
    if (!app.cardHolderName) {
      setEditCardMode(statusShowsCardSection(app.status) ? 'owner' : 'cash');
      if (statusShowsCardSection(app.status)) {
        setEditCardId(ownerRegisteredCard?.id ?? '');
        setEditCardHolder(
          ownerRegisteredCard
            ? `${ownerRegisteredCard.cardOwner} (${ownerRegisteredCard.bankName} •••• ${ownerRegisteredCard.lastFourDigits})`
            : activeOwnerName
        );
      }
    } else if (isOwnerCardName(app.cardHolderName, activeOwnerName)) {
      setEditCardMode('owner');
    } else {
      setEditCardMode('other');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const trimmedName = customCustomerName.trim();
      const matchedCustomer = customerId
        ? db.customers.find((c) => c.id === customerId)
        : db.customers.find((c) => c.fullName.trim().toLowerCase() === trimmedName.toLowerCase());

      const shouldPostLedger =
        !relatedInvoiceId &&
        postToLedger &&
        (!isBankRoutedMethod(initialPaymentMethod) || db.bankAccounts.length > 0);
      const includeCard = statusShowsCardSection(initialStatus);

      const res = await createApplication({
        customerId: matchedCustomer?.id,
        customCustomerName: matchedCustomer ? undefined : trimmedName,
        applicantPhone,
        serviceId: serviceId || undefined,
        serviceName,
        categoryLabel,
        assignedStaffId,
        relatedInvoiceId: relatedInvoiceId || undefined,
        referenceNumber,
        deadline,
        status: initialStatus,
        agreedAmount: Number(agreedAmount) || 0,
        govCharge: includeCard ? Number(govCharge) || 0 : 0,
        cardUsedId: includeCard ? cardUsedId || undefined : undefined,
        cardHolderName: includeCard ? cardHolderName.trim() || undefined : undefined,
        cardPaymentStatus: includeCard ? cardPaymentStatus : 'Not Required',
        cardPaidNote: includeCard ? cardPaidNote.trim() || undefined : undefined,
        initialPaidAmount: Number(initialPaidAmount) || 0,
        initialPaymentMethod,
        paidByName: paidByName || matchedCustomer?.fullName || trimmedName,
        receivedByName:
          receivedByName.trim() ||
          (isOwnerReceivedMethod(initialPaymentMethod)
            ? activeOwnerName
            : getStaffNameById(assignedStaffId)),
        postToLedger: shouldPostLedger,
        bankAccountId:
          isBankRoutedMethod(initialPaymentMethod) && db.bankAccounts.length > 0
            ? bankAccountId
            : undefined,
        notes,
        documents: docList.split(',').map((s) => s.trim()).filter(Boolean),
      });
      if (res.ok) {
        setShowNew(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCardSettlement = async (
    app: CustomerApplication,
    overrideStatus?: ApplicationCardPaymentStatus
  ) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const nextStatus = overrideStatus ?? editCardStatus;
      const res = await updateApplicationCardSettlement({
        appId: app.id,
        govCharge: Number(editGovCharge) || 0,
        cardUsedId: editCardId || undefined,
        cardHolderName: editCardHolder.trim() || undefined,
        cardPaymentStatus: nextStatus,
        cardPaidNote: editCardNote.trim() || undefined,
      });
      if (res.ok && overrideStatus) {
        setEditCardStatus(overrideStatus);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent, app: CustomerApplication) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const shouldPostLedger =
        collectPostLedger &&
        (!isBankRoutedMethod(collectMethod) || db.bankAccounts.length > 0);
      const res = await recordApplicationPayment({
        appId: app.id,
        amount: Number(collectAmount) || 0,
        method: collectMethod,
        paidBy: collectPaidBy,
        receivedByName:
          collectReceivedBy.trim() ||
          (isOwnerReceivedMethod(collectMethod)
            ? activeOwnerName
            : getStaffNameById(app.assignedStaffId)),
        postToLedger: shouldPostLedger,
        bankAccountId:
          isBankRoutedMethod(collectMethod) && db.bankAccounts.length > 0
            ? collectBankId
            : undefined,
        note: collectNote,
      });
      if (res.ok) {
        const remaining = Math.max(0, app.dueAmount - (Number(collectAmount) || 0));
        setCollectAmount(remaining > 0 ? remaining.toFixed(2) : '');
        setCollectNote('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportApps = () => {
    exportToExcel(
      'applications-tracker',
      'Applications',
      filtered.map((a) => {
        const ownerAmt = a.paymentLogs
          .filter((p) => isOwnerReceivedMethod(p.method))
          .reduce((s, p) => s + p.amount, 0);
        const staffCashAmt = a.paymentLogs
          .filter((p) => !isOwnerReceivedMethod(p.method))
          .reduce((s, p) => s + p.amount, 0);
        return {
          AppNumber: a.applicationNumber,
          Customer: a.customerName,
          Phone: a.applicantPhone || '',
          Service: a.serviceName,
          Category: a.categoryLabel || '',
          PortalRef: a.referenceNumber || '',
          AgreedQAR: a.agreedAmount,
          PaidQAR: a.paidAmount,
          DueQAR: a.dueAmount,
          OwnerFawranQAR: ownerAmt,
          StaffCashQAR: staffCashAmt,
          PaymentMethods: a.paymentLogs.map((p) => p.method).join(', '),
          ReceivedBy: a.paymentLogs.map((p) => p.receivedByName || p.collectedBy).join(', '),
          GovChargeQAR: a.govCharge,
          NetProfitQAR: Math.max(0, a.agreedAmount - a.govCharge),
          CardHolder: a.cardHolderName || '',
          CardPaymentStatus: a.cardPaymentStatus,
          PaymentStatus: a.paymentStatus,
          Deadline: a.deadline,
          AppStatus: a.status,
        };
      })
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.applications}
        subtitle="Track KSA Visa, Corporate CBQ Bank Account, MOI & Passport applications — payment status, who paid, confirmation, rejection & completion"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportApps}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={openNewModal}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>New Application</span>
            </button>
          </div>
        }
      />

      {/* Financial & Status Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          label="Total Applications"
          value={String(summary.total)}
          onClick={() => {
            setStatusFilter('all');
            setPaymentFilter('all');
            setDestFilter('all');
            setCardFilter('all');
          }}
        />
        <StatCard
          label="Pending / Processing"
          value={String(summary.inProgress)}
          tone="warning"
          onClick={() => setStatusFilter('Processing')}
        />
        <StatCard
          label="Confirmed / Done"
          value={String(summary.confirmedOrDone)}
          tone="green"
          onClick={() => setStatusFilter('Confirmed')}
        />
        <StatCard
          label="Visa Profit"
          value={formatQAR(summary.visaProfitTotal)}
          tone={summary.visaProfitTotal >= 0 ? 'green' : 'danger'}
          subtext={`Paid: ${formatQAR(summary.visaProfitPaid)} · Gov: ${formatQAR(summary.totalGovCharge)}`}
        />
        <StatCard
          label="Owner / Fawran Recv."
          value={formatQAR(summary.ownerReceivedTotal)}
          tone="green"
          subtext={`of ${formatQAR(summary.totalAgreed)}`}
          onClick={() => setDestFilter(destFilter === 'owner' ? 'all' : 'owner')}
        />
        <StatCard
          label="Staff Cash Held"
          value={formatQAR(summary.staffCashTotal)}
          tone={summary.staffCashTotal > 0 ? 'warning' : 'default'}
          subtext="Cash in hand"
          onClick={() => setDestFilter(destFilter === 'staff_cash' ? 'all' : 'staff_cash')}
        />
        <StatCard
          label="Unpaid / Due"
          value={formatQAR(summary.totalDue)}
          tone={summary.totalDue > 0 ? 'warning' : 'default'}
          onClick={() => setPaymentFilter('Unpaid')}
        />
        <StatCard
          label="Card Due (Gov)"
          value={formatQAR(summary.totalCardUnpaid)}
          tone={summary.totalCardUnpaid > 0 ? 'danger' : 'default'}
          subtext={`${summary.countCardUnpaid} unpaid`}
          onClick={() => setCardFilter('Unpaid')}
        />
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search APP #, customer, payer, receiver, card holder, KSA / CBQ..."
        />
        <select
          value={destFilter}
          onChange={(e) => setDestFilter(e.target.value as typeof destFilter)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">All Money Destinations</option>
          <option value="owner">All Owner / Fawran</option>
          <option value="Fawran">Fawran → Owner</option>
          <option value="Owner Transfer">Transfer → Owner</option>
          <option value="Cash to Owner">Cash → Owner</option>
          <option value="staff_cash">Cash → Staff Hand</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">All Types</option>
          <option value="KSA Visa">KSA Visa</option>
          <option value="Corporate CBQ">Corporate CBQ Bank</option>
          <option value="MOI & Passport">MOI &amp; Passport</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ApplicationStatus)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">{t.all} App Statuses</option>
          <option value="New Request">New Request</option>
          <option value="Processing">Processing</option>
          <option value="Submitted">Submitted</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Completed">Completed</option>
          <option value="Rejected">Rejected</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value as 'all' | ApplicationPaymentStatus)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">{t.all} Client Payments</option>
          <option value="Unpaid">Unpaid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Paid">Paid</option>
        </select>
        <select
          value={cardFilter}
          onChange={(e) => setCardFilter(e.target.value as 'all' | ApplicationCardPaymentStatus)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">{t.all} Card Status</option>
          <option value="Unpaid">Card Unpaid (Due)</option>
          <option value="Paid">Card Paid (Settled)</option>
          <option value="Not Required">Owner Direct / No Card</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">App #</th>
                <th className="text-start px-4 py-3">Applicant / Customer</th>
                <th className="text-start px-4 py-3">Service &amp; Portal Ref</th>
                <th className="text-start px-4 py-3">Gov Charge &amp; Card</th>
                <th className="text-start px-4 py-3">Client Payment &amp; Flow</th>
                <th className="text-start px-4 py-3">Deadline</th>
                <th className="text-start px-4 py-3">App Status</th>
                <th className="text-end px-4 py-3">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((app) => {
                const stf = db.staff.find((s) => s.id === app.assignedStaffId);
                const latestLog = app.paymentLogs[0];
                const netProfit = app.agreedAmount - app.govCharge;
                const ownerDirectCard =
                  app.cardPaymentStatus === 'Not Required' &&
                  isOwnerCardName(app.cardHolderName, activeOwnerName);
                const destIsOwner = latestLog ? isOwnerReceivedMethod(latestLog.method) : false;
                return (
                  <tr key={app.id} className="hover:bg-[#F7FAF7]/60">
                    <td className="px-4 py-2.5 align-top">
                      <div className="font-mono-num text-xs font-semibold text-[#14532D]">{app.applicationNumber}</div>
                      <div className="text-[11px] text-[#6B7280] font-mono-num">{formatDateOnly(app.submissionDate, lang)}</div>
                    </td>
                    <td className="px-4 py-2.5 align-top">
                      <div className="font-medium text-[#1F2937]">{app.customerName}</div>
                      <div className="text-[11px] text-[#6B7280] font-mono-num">
                        {app.applicantPhone || '—'} {!isStaffOnly && stf ? `· ${stf.fullName}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs align-top">
                      <div className="font-semibold text-[#1F2937]">{app.serviceName}</div>
                      <div className="text-[#6B7280] font-mono-num">
                        {app.categoryLabel ? `${app.categoryLabel} · ` : ''}
                        {app.referenceNumber || 'No portal ref'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs align-top">
                      <div className="font-mono-num font-semibold text-[#1F2937]">
                        Gov: {formatQAR(app.govCharge)}
                      </div>
                      <div className="text-[11px] text-[#16A34A] font-mono-num">
                        Visa Profit: {formatQAR(netProfit)}
                      </div>
                      {app.cardHolderName ? (
                        <div className="text-[11px] text-[#4B5563] mt-0.5 truncate max-w-[180px]" title={app.cardHolderName}>
                          Card: {app.cardHolderName}
                        </div>
                      ) : null}
                      {app.cardPaymentStatus === 'Unpaid' ? (
                        <span className="inline-flex items-center mt-0.5 text-[11px] font-bold text-[#DC2626]">
                          Card Unpaid (Due)
                        </span>
                      ) : app.cardPaymentStatus === 'Paid' ? (
                        <span className="inline-flex items-center mt-0.5 text-[11px] font-bold text-[#16A34A]">
                          Card Paid
                        </span>
                      ) : ownerDirectCard ? (
                        <span className="inline-flex items-center mt-0.5 text-[11px] font-semibold text-[#14532D]">
                          Owner Direct
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-xs align-top">
                      <div className="flex items-center gap-2">
                        <StatusLabel status={app.paymentStatus} />
                        <span className="font-mono-num font-semibold text-[#1F2937]">
                          {formatQAR(app.paidAmount)} / {formatQAR(app.agreedAmount)}
                        </span>
                      </div>
                      {latestLog ? (
                        <div className="text-[11px] mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-semibold ${
                              destIsOwner ? 'text-[#14532D]' : 'text-[#B45309]'
                            }`}
                          >
                            {formatPaymentDestination(latestLog.method)}
                            {latestLog.receivedByName ? ` (${latestLog.receivedByName})` : ''}
                          </span>
                          <span className="text-[#6B7280]">· from {latestLog.paidBy}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#6B7280] mt-0.5">Not paid yet</div>
                      )}
                      {app.dueAmount > 0 ? (
                        <div className="text-[11px] text-[#DC2626] font-mono-num font-semibold mt-0.5">
                          Due: {formatQAR(app.dueAmount)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono-num align-top">{formatDateOnly(app.deadline, lang)}</td>
                    <td className="px-4 py-2.5 align-top"><StatusLabel status={app.status} /></td>
                    <td className="px-4 py-2.5 text-end align-top whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {(app.dueAmount > 0 || app.agreedAmount === 0) && (
                          <button
                            type="button"
                            onClick={() => openManageModal(app)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Collect</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceApp(app)}
                          title="View / Download Invoice"
                          className="px-2.5 py-1.5 text-xs font-semibold text-[#14532D] bg-[#F7FAF7] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded-lg inline-flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Invoice</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openManageModal(app)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg"
                        >
                          Manage
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(app)}
                          title="Edit Application"
                          className="p-1.5 text-[#14532D] bg-[#F7FAF7] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded-lg"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteModal(app)}
                          title="Delete Application"
                          className="p-1.5 text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* New Application Modal */}
      <Modal open={showNew} onClose={() => setShowNew(false)} title="New Application & Fee Entry" maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="space-y-4">
          {/* Quick Presets */}
          <div>
            <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">Application Preset</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'ksa', label: 'KSA Visa' },
                  { id: 'cbq', label: 'Corporate CBQ Bank' },
                  { id: 'catalog', label: 'Catalog Service' },
                  { id: 'custom', label: 'Custom Service' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border text-center transition-colors ${
                    entryMode === preset.id
                      ? 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D]'
                      : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:border-[#16A34A]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {entryMode === 'catalog' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Select Catalog Service</label>
              <select
                value={serviceId}
                onChange={(e) => {
                  const s = db.services.find((x) => x.id === e.target.value);
                  setServiceId(e.target.value);
                  if (s) {
                    setServiceName(s.nameEn);
                    const cat = db.serviceCategories.find((c) => c.id === s.categoryId);
                    setCategoryLabel(cat?.nameEn ?? '');
                    setAgreedAmount(String(s.defaultPrice));
                    setGovCharge(String(s.governmentFee));
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              >
                {db.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nameEn} ({formatQAR(s.defaultPrice)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Service / Application Name *</label>
              <input
                required
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="e.g. KSA Visa Application"
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category Tag</label>
              <input
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                placeholder="e.g. KSA Visa, Corporate CBQ Bank"
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              />
            </div>
          </div>

          {/* Customer / Applicant */}
          <div className="p-3.5 bg-[#F7FAF7] border border-[#E5E7EB] rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1F2937]">Applicant / Client Details</span>
              <span className="text-[11px] text-[#6B7280]">
                {customerId ? 'Linked to existing customer' : 'Type new client name or select existing'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Select Existing Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setCustomerId(id);
                    if (!id) {
                      setCustomCustomerName('');
                      setApplicantPhone('');
                      setPaidByName('');
                      return;
                    }
                    const c = db.customers.find((x) => x.id === id);
                    if (c) {
                      setCustomCustomerName(c.fullName);
                      setApplicantPhone(c.mobile);
                      setPaidByName(c.fullName);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="">-- Type New Client --</option>
                  {db.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Client / Customer Name *</label>
                <input
                  required
                  value={customCustomerName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomCustomerName(val);
                    setPaidByName(val);
                    const exact = db.customers.find(
                      (c) => c.fullName.trim().toLowerCase() === val.trim().toLowerCase()
                    );
                    setCustomerId(exact?.id ?? '');
                  }}
                  placeholder="Type client or company name..."
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone / Mobile</label>
                <input
                  value={applicantPhone}
                  onChange={(e) => setApplicantPhone(e.target.value)}
                  placeholder="+974 ..."
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Portal Ref, Deadline, Status, Staff */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Initial App Status</label>
              <select
                value={initialStatus}
                onChange={(e) => {
                  const next = e.target.value as ApplicationStatus;
                  setInitialStatus(next);
                  if (statusShowsCardSection(next) && !cardHolderName.trim() && cardSourceMode !== 'cash') {
                    selectCardMode('owner', 'new');
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              >
                <option value="New Request">New Request</option>
                <option value="Processing">Processing</option>
                <option value="Submitted">Submitted (Enter Card)</option>
                <option value="Confirmed">Confirmed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Gov / Bank Ref #</label>
              <input
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="e.g. KSA-30812 / CBQ-902"
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Deadline</label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Assigned Staff</label>
              <select
                value={assignedStaffId}
                disabled={isStaffOnly}
                onChange={(e) => {
                  const sid = e.target.value;
                  setAssignedStaffId(sid);
                  if (initialPaymentMethod === 'Cash') {
                    setReceivedByName(getStaffNameById(sid));
                  }
                  if (cardSourceMode === 'staff') {
                    selectCardMode('staff', 'new', sid);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              >
                {db.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Fee & Payment Collection (Fawran / Owner Transfer / Staff Cash) */}
          <div className="p-3.5 border border-[#E5E7EB] rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1F2937]">
                1. Fee &amp; Where Did Client Pay?
              </span>
              <span className="text-xs font-mono-num text-[#6B7280]">
                Due after entry:{' '}
                <strong className="text-[#1F2937]">
                  {formatQAR(Math.max(0, (Number(agreedAmount) || 0) - (Number(initialPaidAmount) || 0)))}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Total Service Fee (QAR) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={agreedAmount}
                  onChange={(e) => setAgreedAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold">Paid Now (QAR)</label>
                  <button
                    type="button"
                    onClick={() => setInitialPaidAmount(agreedAmount)}
                    className="text-[11px] font-semibold text-[#16A34A] hover:underline"
                  >
                    Full Paid
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={initialPaidAmount}
                  onChange={(e) => setInitialPaidAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Linked Invoice (Optional)</label>
                <select
                  value={relatedInvoiceId}
                  onChange={(e) => setRelatedInvoiceId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                >
                  <option value="">— None —</option>
                  {db.invoices.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.invoiceNumber}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {Number(initialPaidAmount) > 0 && (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    Money Went To (Select Destination) *
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {APP_PAYMENT_OPTIONS.map((opt) => {
                      const active = initialPaymentMethod === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => selectPaymentMethod(opt.value)}
                          className={`py-2 px-2 text-[11px] font-bold rounded-lg border text-center transition-colors ${
                            active
                              ? opt.isOwnerDirect
                                ? 'bg-[#16A34A] text-white border-[#16A34A]'
                                : 'bg-[#B45309] text-white border-[#B45309]'
                              : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#16A34A]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Paid By (Client / Payer) *</label>
                    <input
                      required
                      value={paidByName}
                      onChange={(e) => setPaidByName(e.target.value)}
                      placeholder="Who sent the money?"
                      className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Money Received By</label>
                    <input
                      value={receivedByName}
                      onChange={(e) => setReceivedByName(e.target.value)}
                      placeholder={isOwnerReceivedMethod(initialPaymentMethod) ? activeOwnerName : 'Staff name'}
                      className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                    />
                  </div>
                  {isBankRoutedMethod(initialPaymentMethod) && db.bankAccounts.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">Deposit To Bank</label>
                      <select
                        value={bankAccountId}
                        onChange={(e) => setBankAccountId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                      >
                        {db.bankAccounts.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.bankName} (•••• {b.lastFourDigits})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {!relatedInvoiceId && (
                  isBankRoutedMethod(initialPaymentMethod) && db.bankAccounts.length === 0 ? (
                    <div className="text-[11px] text-[#14532D] bg-[#F7FAF7] border border-[#D1FAE5] rounded-lg px-3 py-2">
                      Recorded under <strong>{formatPaymentDestination(initialPaymentMethod)} ({receivedByName || activeOwnerName})</strong> — NOT added to Staff Cash Hand. No bank account linked yet, so this saves cleanly without affecting bank ledger.
                    </div>
                  ) : (
                    <label className="flex items-center gap-2 text-xs text-[#4B5563]">
                      <input
                        type="checkbox"
                        checked={postToLedger}
                        onChange={(e) => setPostToLedger(e.target.checked)}
                      />
                      <span>
                        {initialPaymentMethod === 'Cash'
                          ? `Add ${formatQAR(Number(initialPaidAmount) || 0)} to Staff Cash Hand ledger`
                          : initialPaymentMethod === 'Cash to Owner'
                          ? `Add ${formatQAR(Number(initialPaidAmount) || 0)} directly to Owner Main Safe (NOT Staff Cash)`
                          : `Add ${formatQAR(Number(initialPaidAmount) || 0)} to Owner Bank ledger (NOT Staff Cash)`}
                      </span>
                    </label>
                  )
                )}
              </div>
            )}
          </div>

          {/* Gov Charge & Card Holder Settlement — shown ONLY once status is Submitted / Confirmed / Completed */}
          {statusShowsCardSection(initialStatus) ? (
            <div className="p-3.5 bg-[#F7FAF7] border border-[#BBF7D0] rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#14532D] inline-flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#16A34A]" />
                  <span>2. Gov Charge &amp; Whose Card Was Used?</span>
                </span>
                <span className="text-xs font-mono-num text-[#6B7280]">
                  Est. Profit:{' '}
                  <strong
                    className={
                      (Number(agreedAmount) || 0) - (Number(govCharge) || 0) >= 0
                        ? 'text-[#16A34A]'
                        : 'text-[#DC2626]'
                    }
                  >
                    {formatQAR((Number(agreedAmount) || 0) - (Number(govCharge) || 0))}
                  </strong>
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#4B5563] mb-1.5">
                  Quick Card Select (Default: Owner Card)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      ['owner', 'Owner Card'],
                      ['staff', 'Staff / My Card'],
                      ['other', 'Other Person'],
                      ['cash', 'Cash / No Card'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => selectCardMode(mode, 'new')}
                      className={`py-2 px-2 text-[11px] font-bold rounded-lg border transition-colors ${
                        cardSourceMode === mode
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#16A34A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Gov / Portal Charge (QAR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={govCharge}
                    onChange={(e) => setGovCharge(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Registered Card (Optional)</label>
                  <select
                    value={cardUsedId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setCardUsedId(id);
                      const found = db.staffCards.find((c) => c.id === id);
                      if (found) {
                        const holderText = `${found.cardOwner} (${found.bankName} •••• ${found.lastFourDigits})`;
                        setCardHolderName(holderText);
                        if (isOwnerCardName(holderText, activeOwnerName)) {
                          setCardSourceMode('owner');
                          setCardPaymentStatus('Not Required');
                        } else {
                          setCardSourceMode('other');
                          setCardPaymentStatus('Unpaid');
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg"
                  >
                    <option value="">-- Custom Name / Owner --</option>
                    {db.staffCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.cardOwner} · {c.bankName} •••• {c.lastFourDigits}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Card Holder Name</label>
                  <input
                    value={cardHolderName}
                    disabled={cardSourceMode === 'cash'}
                    onChange={(e) => setCardHolderName(e.target.value)}
                    placeholder={cardSourceMode === 'cash' ? 'Paid by cash' : `e.g. ${activeOwnerName}`}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg disabled:bg-[#F3F4F6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Card Settlement Status
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['Not Required', cardSourceMode === 'owner' ? 'Owner Direct' : 'No Card'],
                        ['Unpaid', 'Unpaid (Due)'],
                        ['Paid', 'Paid (Done)'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCardPaymentStatus(val)}
                        className={`py-2 px-2 text-[11px] font-bold rounded-lg border transition-colors ${
                          cardPaymentStatus === val
                            ? val === 'Paid'
                              ? 'bg-[#16A34A] text-white border-[#16A34A]'
                              : val === 'Unpaid'
                              ? 'bg-[#DC2626] text-white border-[#DC2626]'
                              : 'bg-[#14532D] text-white border-[#14532D]'
                            : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#16A34A]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Card / Settlement Note</label>
                  <input
                    value={cardPaidNote}
                    onChange={(e) => setCardPaidNote(e.target.value)}
                    placeholder="e.g. Owner Fawran + Owner Card"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>

              {/* Live 1-line Money Flow Summary */}
              <div className="px-3 py-2 bg-white border border-[#D1FAE5] rounded-lg text-[11px] text-[#1F2937] flex flex-wrap items-center justify-between gap-2">
                <div>
                  {Number(initialPaidAmount) > 0 ? (
                    <>
                      Client <strong className="font-mono-num">{formatQAR(Number(initialPaidAmount) || 0)}</strong> →{' '}
                      <strong className={isOwnerReceivedMethod(initialPaymentMethod) ? 'text-[#14532D]' : 'text-[#B45309]'}>
                        {formatPaymentDestination(initialPaymentMethod)}
                        {receivedByName ? ` (${receivedByName})` : ''}
                      </strong>
                    </>
                  ) : (
                    <span>Client Payment: <strong className="text-[#DC2626]">Unpaid</strong></span>
                  )}
                  {Number(govCharge) > 0 && (
                    <>
                      {' · '}Gov <strong className="font-mono-num">{formatQAR(Number(govCharge) || 0)}</strong> →{' '}
                      <strong>
                        {cardSourceMode === 'cash'
                          ? 'Cash'
                          : cardHolderName.trim() || 'Card'}
                      </strong>
                    </>
                  )}
                </div>
                <div className="font-bold">
                  {cardPaymentStatus === 'Unpaid' && Number(govCharge) > 0 ? (
                    <span className="text-[#DC2626]">
                      Due to card holder: {formatQAR(Number(govCharge) || 0)}
                    </span>
                  ) : cardSourceMode === 'owner' && isOwnerReceivedMethod(initialPaymentMethod) && Number(initialPaidAmount) > 0 ? (
                    <span className="text-[#16A34A]">No Repayment Needed (Owner Direct)</span>
                  ) : (
                    <span className="text-[#16A34A]">
                      Profit: {formatQAR((Number(agreedAmount) || 0) - (Number(govCharge) || 0))}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="px-3.5 py-2.5 bg-[#F7FAF7] border border-dashed border-[#BBF7D0] rounded-xl text-xs text-[#4B5563] flex flex-wrap items-center justify-between gap-2">
              <span>
                No card needed for <strong>{initialStatus}</strong>. Card &amp; Gov Charge options appear automatically when you select <strong>Submitted</strong>.
              </span>
              <button
                type="button"
                onClick={() => {
                  setInitialStatus('Submitted');
                  selectCardMode('owner', 'new');
                }}
                className="text-xs font-bold text-[#14532D] hover:underline shrink-0"
              >
                Already Submitted?
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Documents (comma separated)</label>
              <input value={docList} onChange={(e) => setDocList(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t.notes}</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Portal status or payment remarks..." className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>

      {/* Application Status, Payment Collection & History Modal */}
      <Modal
        open={Boolean(selectedApp)}
        onClose={() => setSelectedApp(null)}
        title={selectedApp ? `${selectedApp.applicationNumber} · ${selectedApp.serviceName}` : ''}
        maxWidth="max-w-3xl"
      >
        {selectedApp && (() => {
          const liveApp = db.applications.find((a) => a.id === selectedApp.id) ?? selectedApp;
          return (
            <div className="space-y-4 text-sm">
              {/* Top Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-[#F7FAF7] border border-[#E5E7EB] rounded-xl text-xs">
                <div>
                  <div className="text-[#6B7280]">Applicant / Client</div>
                  <div className="font-bold text-[#1F2937]">{liveApp.customerName}</div>
                  {liveApp.applicantPhone && <div className="font-mono-num text-[#6B7280]">{liveApp.applicantPhone}</div>}
                </div>
                <div>
                  <div className="text-[#6B7280]">Portal / Bank Ref</div>
                  <div className="font-mono-num font-semibold text-[#1F2937]">{liveApp.referenceNumber || '—'}</div>
                  {liveApp.categoryLabel && <div className="text-[#6B7280]">{liveApp.categoryLabel}</div>}
                </div>
                <div>
                  <div className="text-[#6B7280]">Application Status</div>
                  <div className="mt-0.5"><StatusLabel status={liveApp.status} /></div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Payment Status</div>
                  <div className="mt-0.5"><StatusLabel status={liveApp.paymentStatus} /></div>
                </div>
              </div>

              {/* Financial Payment Summary & Collection */}
              <div className="p-4 border border-[#E5E7EB] rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E5E7EB]">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1F2937]">
                    <Wallet className="w-4 h-4 text-[#16A34A]" />
                    <span>Fee &amp; Payment Collection (Who Paid)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
                    <span>Agreed: <strong>{formatQAR(liveApp.agreedAmount)}</strong></span>
                    <span className="text-[#16A34A]">Paid: <strong>{formatQAR(liveApp.paidAmount)}</strong></span>
                    <span className={liveApp.dueAmount > 0 ? 'text-[#DC2626]' : 'text-[#6B7280]'}>
                      Due: <strong>{formatQAR(liveApp.dueAmount)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setInvoiceApp(liveApp)}
                      className="px-2.5 py-1 text-xs font-sans font-semibold text-white bg-[#14532D] hover:bg-[#16A34A] rounded-lg inline-flex items-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Invoice / PDF</span>
                    </button>
                  </div>
                </div>

                {(liveApp.dueAmount > 0 || liveApp.agreedAmount === 0) && (
                  <form onSubmit={(e) => void handleRecordPayment(e, liveApp)} className="space-y-2.5 bg-[#F7FAF7] p-3 rounded-lg border border-[#E5E7EB]">
                    <div className="text-xs font-semibold text-[#14532D]">Record Payment Received</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {APP_PAYMENT_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setCollectMethod(opt.value);
                            setCollectReceivedBy(
                              opt.isOwnerDirect
                                ? activeOwnerName
                                : getStaffNameById(liveApp.assignedStaffId)
                            );
                            setCollectPostLedger(
                              !liveApp.relatedInvoiceId &&
                                (!opt.isBankRouted || db.bankAccounts.length > 0)
                            );
                          }}
                          className={`py-1.5 px-2 text-[11px] font-bold rounded-lg border transition-colors ${
                            collectMethod === opt.value
                              ? opt.isOwnerDirect
                                ? 'bg-[#16A34A] text-white border-[#16A34A]'
                                : 'bg-[#B45309] text-white border-[#B45309]'
                              : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#16A34A]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Amount (QAR) *</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={liveApp.agreedAmount > 0 ? liveApp.dueAmount : undefined}
                          required
                          value={collectAmount}
                          onChange={(e) => setCollectAmount(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Paid By (Client / Payer) *</label>
                        <input
                          required
                          value={collectPaidBy}
                          onChange={(e) => setCollectPaidBy(e.target.value)}
                          placeholder="Name of person / company"
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Money Received By</label>
                        <input
                          value={collectReceivedBy}
                          onChange={(e) => setCollectReceivedBy(e.target.value)}
                          placeholder={isOwnerReceivedMethod(collectMethod) ? activeOwnerName : 'Staff name'}
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      {isBankRoutedMethod(collectMethod) && db.bankAccounts.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Deposit Bank</label>
                          <select
                            value={collectBankId}
                            onChange={(e) => setCollectBankId(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                          >
                            {db.bankAccounts.map((b) => (
                              <option key={b.id} value={b.id}>{b.bankName}</option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className={isBankRoutedMethod(collectMethod) && db.bankAccounts.length > 0 ? '' : 'sm:col-span-2'}>
                        <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Note</label>
                        <input
                          value={collectNote}
                          onChange={(e) => setCollectNote(e.target.value)}
                          placeholder="e.g. Client sent via Fawran to owner"
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="flex items-center gap-2 text-xs text-[#4B5563]">
                        {isBankRoutedMethod(collectMethod) && db.bankAccounts.length === 0 ? (
                          <span className="text-[11px] text-[#14532D]">
                            Tracked under {formatPaymentDestination(collectMethod)} (no staff cash affected).
                          </span>
                        ) : (
                          <>
                            <input
                              type="checkbox"
                              checked={collectPostLedger}
                              onChange={(e) => setCollectPostLedger(e.target.checked)}
                            />
                            <span>
                              {collectMethod === 'Cash'
                                ? 'Post to Staff Cash Hand'
                                : collectMethod === 'Cash to Owner'
                                ? 'Post to Owner Main Safe'
                                : 'Post to Owner Bank Ledger'}
                            </span>
                          </>
                        )}
                      </label>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg"
                      >
                        Save Payment Received
                      </button>
                    </div>
                  </form>
                )}

                <div>
                  <div className="text-xs font-semibold text-[#4B5563] mb-1.5">
                    Payment History ({liveApp.paymentLogs.length})
                  </div>
                  {liveApp.paymentLogs.length === 0 ? (
                    <div className="text-xs text-[#DC2626] py-2">No payment collected yet for this application.</div>
                  ) : (
                    <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg">
                      {liveApp.paymentLogs.map((log) => (
                        <div key={log.id} className="px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[#1F2937]">{log.paidBy}</span>
                            <span
                              className={`font-semibold ${
                                isOwnerReceivedMethod(log.method) ? 'text-[#14532D]' : 'text-[#B45309]'
                              }`}
                            >
                              {' '}· {formatPaymentDestination(log.method)}
                              {log.receivedByName ? ` (${log.receivedByName})` : ''}
                            </span>
                            {log.note && <span className="text-[#6B7280]"> · {log.note}</span>}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono-num font-bold text-[#16A34A]">{formatQAR(log.amount)}</span>
                            <span className="text-[#6B7280] font-mono-num">{formatDateTime(log.paidAt, lang)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Gov Charge & Card Holder Reimbursement Panel — hidden until Submitted (or if card already saved) */}
              {!statusShowsCardSection(liveApp.status) &&
              liveApp.govCharge <= 0 &&
              !liveApp.cardHolderName ? (
                <div className="p-4 border border-dashed border-[#BBF7D0] bg-[#F7FAF7] rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#4B5563]">
                    <div className="font-bold text-[#14532D] mb-0.5">
                      Card Not Used Yet ({liveApp.status})
                    </div>
                    <div>
                      Mark this application as <strong>Submitted</strong> to record Gov Charge &amp; which card was used.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      selectCardMode('owner', 'edit', liveApp.assignedStaffId);
                      void updateApplicationStatus(liveApp.id, 'Submitted', 'Submitted to portal — ready to record card');
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg shrink-0"
                  >
                    Mark Submitted &amp; Enter Card
                  </button>
                </div>
              ) : (
              <div className="p-4 border border-[#BBF7D0] bg-[#F7FAF7] rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D1FAE5]">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                    <CreditCard className="w-4 h-4 text-[#16A34A]" />
                    <span>Gov Charge &amp; Card Holder Settlement</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
                    <span>Gov: <strong>{formatQAR(liveApp.govCharge)}</strong></span>
                    <span className="text-[#16A34A]">
                      Profit: <strong>{formatQAR(liveApp.agreedAmount - liveApp.govCharge)}</strong>
                    </span>
                    <span
                      className={`font-bold ${
                        liveApp.cardPaymentStatus === 'Paid'
                          ? 'text-[#16A34A]'
                          : liveApp.cardPaymentStatus === 'Unpaid'
                          ? 'text-[#DC2626]'
                          : 'text-[#14532D]'
                      }`}
                    >
                      {liveApp.cardPaymentStatus === 'Paid'
                        ? 'Card Paid'
                        : liveApp.cardPaymentStatus === 'Unpaid'
                        ? 'Card Unpaid (Due)'
                        : isOwnerCardName(liveApp.cardHolderName, activeOwnerName)
                        ? 'Owner Direct'
                        : 'No Card'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      ['owner', 'Owner Card'],
                      ['staff', 'Staff Card'],
                      ['other', 'Other Person'],
                      ['cash', 'Cash / No Card'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => selectCardMode(mode, 'edit', liveApp.assignedStaffId)}
                      className={`py-1.5 px-2 text-[11px] font-bold rounded-lg border transition-colors ${
                        editCardMode === mode
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#16A34A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Gov Charge (QAR)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editGovCharge}
                      onChange={(e) => setEditGovCharge(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Registered Card</label>
                    <select
                      value={editCardId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setEditCardId(id);
                        const found = db.staffCards.find((c) => c.id === id);
                        if (found) {
                          const holderText = `${found.cardOwner} (${found.bankName} •••• ${found.lastFourDigits})`;
                          setEditCardHolder(holderText);
                          if (isOwnerCardName(holderText, activeOwnerName)) {
                            setEditCardMode('owner');
                            setEditCardStatus('Not Required');
                          } else {
                            setEditCardMode('other');
                            setEditCardStatus('Unpaid');
                          }
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                    >
                      <option value="">-- Custom / Owner --</option>
                      {db.staffCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.cardOwner} · {c.bankName} •••• {c.lastFourDigits}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Card Holder Name</label>
                    <input
                      value={editCardHolder}
                      onChange={(e) => setEditCardHolder(e.target.value)}
                      placeholder="Whose card was used?"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                      Card Reimbursement Status
                    </label>
                    <select
                      value={editCardStatus}
                      onChange={(e) => setEditCardStatus(e.target.value as ApplicationCardPaymentStatus)}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white font-semibold"
                    >
                      <option value="Not Required">Owner Direct / No Card (Not Required)</option>
                      <option value="Unpaid">Unpaid — Still Owe Card Holder</option>
                      <option value="Paid">Paid — Card Holder Settled</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Note</label>
                    <input
                      value={editCardNote}
                      onChange={(e) => setEditCardNote(e.target.value)}
                      placeholder="e.g. Paid back by cash / bank transfer"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-[#6B7280]">
                    {liveApp.cardPaidAt
                      ? `Settled on ${formatDateTime(liveApp.cardPaidAt, lang)}`
                      : 'Update card info or mark paid with one click.'}
                  </div>
                  <div className="flex items-center gap-2">
                    {liveApp.cardPaymentStatus !== 'Paid' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSaveCardSettlement(liveApp, 'Paid')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Card Paid</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSaveCardSettlement(liveApp)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-white border border-[#16A34A] hover:bg-[#DCFCE7] rounded-lg"
                    >
                      Save Card Info
                    </button>
                  </div>
                </div>
              </div>
              )}

              {/* Update Application Status */}
              <div className="space-y-2 p-3.5 border border-[#E5E7EB] rounded-xl">
                <label className="block text-xs font-bold">Update Application Status (Confirm / Complete / Reject)</label>
                <input
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Enter status update note or rejection reason..."
                  className="w-full px-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(
                    ['New Request', 'Processing', 'Submitted', 'Confirmed', 'Completed', 'Rejected', 'Cancelled'] as ApplicationStatus[]
                  ).map((st) => {
                    const isReject = st === 'Rejected' || st === 'Cancelled';
                    const isActive = liveApp.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          void updateApplicationStatus(liveApp.id, st, statusNote);
                          setStatusNote('');
                        }}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                          isActive
                            ? isReject
                              ? 'bg-[#DC2626] text-white border-[#DC2626]'
                              : 'bg-[#16A34A] text-white border-[#16A34A]'
                            : isReject
                            ? 'bg-white text-[#DC2626] border-[#E5E7EB] hover:border-[#DC2626]'
                            : 'bg-white text-[#1F2937] border-[#E5E7EB] hover:border-[#16A34A]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold mb-1">Documents ({liveApp.documents.length})</h4>
                <div className="text-xs text-[#4B5563]">
                  {liveApp.documents.length > 0 ? liveApp.documents.join(' · ') : 'No documents attached.'}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold mb-2">Status Timeline</h4>
                <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg">
                  {liveApp.history.map((h) => (
                    <div key={h.id} className="px-3 py-2 text-xs flex justify-between gap-3">
                      <div>
                        <StatusLabel status={h.status} />
                        <span className="ms-2 text-[#4B5563]">{h.note}</span>
                      </div>
                      <span className="text-[#6B7280] shrink-0">
                        {h.changedBy} · {formatDateTime(h.changedAt, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Edit Application Modal */}
      <Modal
        open={Boolean(editingApp)}
        onClose={() => setEditingApp(null)}
        title={editingApp ? `Edit Application · ${editingApp.applicationNumber}` : ''}
        maxWidth="max-w-2xl"
      >
        {editingApp && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Service / Application Name *</label>
                <input
                  required
                  value={formServiceName}
                  onChange={(e) => setFormServiceName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category Tag</label>
                <input
                  value={formCategoryLabel}
                  onChange={(e) => setFormCategoryLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Client / Customer Name *</label>
                <input
                  required
                  value={formCustomerName}
                  onChange={(e) => setFormCustomerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone / Mobile</label>
                <input
                  value={formApplicantPhone}
                  onChange={(e) => setFormApplicantPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Total Service Fee (QAR) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={formAgreedAmount}
                  onChange={(e) => setFormAgreedAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">App Status</label>
                <select
                  value={formStatus}
                  onChange={(e) => {
                    const next = e.target.value as ApplicationStatus;
                    setFormStatus(next);
                    if (statusShowsCardSection(next) && !formCardHolderName.trim() && formCardMode !== 'cash') {
                      selectFormCardMode('owner');
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                >
                  <option value="New Request">New Request</option>
                  <option value="Processing">Processing</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Completed">Completed</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Gov / Bank Ref #</label>
                <input
                  value={formReferenceNumber}
                  onChange={(e) => setFormReferenceNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Deadline</label>
                <input
                  type="date"
                  required
                  value={formDeadline}
                  onChange={(e) => setFormDeadline(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Assigned Staff</label>
                <select
                  value={formAssignedStaffId}
                  disabled={isStaffOnly}
                  onChange={(e) => setFormAssignedStaffId(e.target.value)}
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

            {statusShowsCardSection(formStatus) || editingApp.govCharge > 0 || Boolean(editingApp.cardHolderName) ? (
              <div className="p-3.5 bg-[#F7FAF7] border border-[#BBF7D0] rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#14532D] inline-flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#16A34A]" />
                    <span>Gov Charge &amp; Card Used</span>
                  </span>
                  <span className="text-xs font-mono-num text-[#16A34A] font-bold">
                    Est. Profit: {formatQAR((Number(formAgreedAmount) || 0) - (Number(formGovCharge) || 0))}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      ['owner', 'Owner Card'],
                      ['staff', 'Staff / My Card'],
                      ['other', 'Other Person'],
                      ['cash', 'Cash / No Card'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => selectFormCardMode(mode)}
                      className={`py-1.5 px-2 text-[11px] font-bold rounded-lg border transition-colors ${
                        formCardMode === mode
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#16A34A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Gov Charge (QAR)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formGovCharge}
                      onChange={(e) => setFormGovCharge(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Card Holder Name</label>
                    <input
                      value={formCardHolderName}
                      disabled={formCardMode === 'cash'}
                      onChange={(e) => setFormCardHolderName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg disabled:bg-[#F3F4F6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Settlement Status</label>
                    <select
                      value={formCardStatus}
                      onChange={(e) => setFormCardStatus(e.target.value as ApplicationCardPaymentStatus)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg"
                    >
                      <option value="Not Required">Owner Direct / No Card</option>
                      <option value="Unpaid">Unpaid (Due)</option>
                      <option value="Paid">Paid (Done)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Card / Settlement Note</label>
                  <input
                    value={formCardNote}
                    onChange={(e) => setFormCardNote(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>
            ) : (
              <div className="px-3.5 py-2.5 bg-[#F7FAF7] border border-dashed border-[#BBF7D0] rounded-xl text-xs text-[#4B5563]">
                No card needed for <strong>{formStatus}</strong>. Change status to <strong>Submitted</strong> to enter Gov Charge &amp; Card Used.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Documents (comma separated)</label>
                <input
                  value={formDocuments}
                  onChange={(e) => setFormDocuments(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t.notes}</label>
                <input
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg disabled:opacity-60"
              >
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Application Confirmation Modal */}
      <Modal
        open={Boolean(deletingApp)}
        onClose={() => setDeletingApp(null)}
        title={deletingApp ? `Delete Application · ${deletingApp.applicationNumber}` : ''}
        maxWidth="max-w-md"
      >
        {deletingApp && (
          <div className="space-y-4">
            <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B] space-y-1">
              <div className="font-bold">Are you sure you want to delete this application?</div>
              <div>
                Client: <strong>{deletingApp.customerName}</strong> · Service:{' '}
                <strong>{deletingApp.serviceName}</strong>
              </div>
              <div>
                Fee: <strong className="font-mono-num">{formatQAR(deletingApp.agreedAmount)}</strong> · Paid:{' '}
                <strong className="font-mono-num">{formatQAR(deletingApp.paidAmount)}</strong>
              </div>
              <div>
                Any ledger-posted payment for this application will be reversed automatically.
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                Reason (Optional)
              </label>
              <input
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="e.g. Duplicate entry / client cancelled"
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingApp(null)}
                className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg disabled:opacity-60"
              >
                {submitting ? 'Deleting...' : 'Delete Application'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Application Invoice Preview / Download / Print / WhatsApp Modal */}
      {(() => {
        const liveInvApp = invoiceApp
          ? db.applications.find((a) => a.id === invoiceApp.id) ?? invoiceApp
          : null;
        if (!liveInvApp) return null;

        const linkedInvoice = liveInvApp.relatedInvoiceId
          ? db.invoices.find((i) => i.id === liveInvApp.relatedInvoiceId)
          : undefined;
        if (linkedInvoice) {
          return (
            <InvoiceDocumentModal
              invoice={linkedInvoice}
              onClose={() => setInvoiceApp(null)}
            />
          );
        }

        const agreed = Math.max(0, liveInvApp.agreedAmount);
        const gov = Math.max(0, liveInvApp.govCharge ?? 0);
        const svcFee = Math.max(0, agreed - gov);
        const status: InvoiceStatus =
          liveInvApp.status === 'Cancelled'
            ? 'Cancelled'
            : liveInvApp.paymentStatus === 'Paid' && agreed > 0
            ? 'Paid'
            : liveInvApp.paymentStatus === 'Partially Paid'
            ? 'Partially Paid'
            : 'Finalized';
        const latestDate =
          liveInvApp.paymentLogs[0]?.paidAt ?? `${liveInvApp.submissionDate}T12:00:00.000Z`;
        const desc = liveInvApp.referenceNumber
          ? `${liveInvApp.serviceName} — Ref: ${liveInvApp.referenceNumber}`
          : liveInvApp.serviceName;

        const syntheticInvoice: Invoice = {
          id: `app-inv-${liveInvApp.id}`,
          invoiceNumber: liveInvApp.applicationNumber,
          invoiceDate: latestDate,
          customerId: liveInvApp.customerId,
          customerName: liveInvApp.customerName,
          customerMobile: liveInvApp.applicantPhone ?? '',
          assignedStaffId: liveInvApp.assignedStaffId,
          subtotalGovFee: gov,
          subtotalServiceCharge: svcFee,
          subtotalAdditionalCharge: 0,
          totalDiscount: 0,
          totalAmount: agreed,
          paidAmount: liveInvApp.paidAmount,
          dueAmount: liveInvApp.dueAmount,
          status,
          notes: [
            liveInvApp.categoryLabel,
            liveInvApp.referenceNumber ? `Portal Ref: ${liveInvApp.referenceNumber}` : '',
            liveInvApp.notes,
          ]
            .filter(Boolean)
            .join(' · '),
          createdBy: liveInvApp.assignedStaffId,
          updatedAt: latestDate,
        };

        const syntheticItems: InvoiceItem[] = [
          {
            id: `app-item-${liveInvApp.id}`,
            invoiceId: syntheticInvoice.id,
            serviceId: liveInvApp.serviceId ?? null,
            categoryId: '',
            serviceNameEn: desc,
            serviceNameAr: liveInvApp.serviceName,
            isCustomService: true,
            quantity: 1,
            governmentFee: gov,
            serviceCharge: svcFee,
            additionalCharge: 0,
            discount: 0,
            lineTotal: agreed,
            commissionAmount: 0,
          },
        ];

        const syntheticPayments: InvoicePaymentRow[] = liveInvApp.paymentLogs.map((log, idx) => ({
          id: log.id,
          referenceNumber: `PAY-${String(idx + 1).padStart(2, '0')}`,
          paymentMethod: `${formatPaymentDestination(log.method)}${
            log.receivedByName ? ` (${log.receivedByName})` : ''
          }`,
          amount: log.amount,
          status: 'Completed',
          paymentDate: log.paidAt,
        }));

        return (
          <InvoiceDocumentModal
            invoice={syntheticInvoice}
            customItems={syntheticItems}
            customPayments={syntheticPayments}
            readOnly
            onClose={() => setInvoiceApp(null)}
          />
        );
      })()}
    </div>
  );
};
