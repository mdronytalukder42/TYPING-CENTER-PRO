export type UserRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'CASHIER' | 'STAFF';
export type Language = 'en' | 'ar';
export type CompensationType = 'SALARY' | 'COMMISSION_PERCENT' | 'SALARY_PLUS_COMMISSION';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  fullNameAr: string;
  role: UserRole;
  staffId: string | null;
  avatarInitials: string;
  assignedPermissions?: string[];
  isActive: boolean;
  createdAt: string;
}

export interface RolePermission {
  role: UserRole;
  permissions: string[];
}

export interface StaffMember {
  id: string;
  employeeCode: string;
  fullName: string;
  fullNameAr: string;
  phone: string;
  email: string;
  qidNumber?: string;
  position: string;
  positionAr: string;
  role: UserRole;
  joiningDate: string;
  compensationType: CompensationType;
  basicSalary: number;
  commissionRate: number; // percentage e.g. 10
  status: 'Active' | 'Inactive';
  hasLoginAccount: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  customerCode: string;
  fullName: string;
  mobile: string;
  email?: string;
  qidNumber?: string;
  notes?: string;
  registrationDate: string;
  createdAt: string;
}

export interface ServiceCategory {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ServiceItem {
  id: string;
  categoryId: string;
  nameEn: string;
  nameAr: string;
  governmentFee: number;
  serviceCharge: number;
  additionalCharge: number;
  defaultPrice: number;
  staffCommission: number;
  description?: string;
  isCustomOneTime?: boolean;
  isActive: boolean;
  createdAt: string;
}

export type PaymentMethodType = 'Cash' | 'Card' | 'Bank Transfer' | 'Online Staff Card';
export type InvoiceStatus = 'Draft' | 'Finalized' | 'Partially Paid' | 'Paid' | 'Refunded' | 'Cancelled';

export interface InvoiceItem {
  id: string;
  invoiceId: string;
  serviceId: string | null;
  categoryId: string;
  serviceNameEn: string;
  serviceNameAr: string;
  isCustomService: boolean;
  quantity: number;
  governmentFee: number;
  serviceCharge: number;
  additionalCharge: number;
  discount: number;
  lineTotal: number;
  commissionAmount: number;
  notes?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // INV-2026-00001
  invoiceDate: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerQid?: string;
  assignedStaffId: string;
  subtotalGovFee: number;
  subtotalServiceCharge: number;
  subtotalAdditionalCharge: number;
  totalDiscount: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: InvoiceStatus;
  notes?: string;
  createdBy: string;
  updatedAt: string;
}

export interface PaymentAllocation {
  id: string;
  paymentId: string;
  invoiceId: string;
  amount: number;
}

export interface Payment {
  id: string;
  referenceNumber: string;
  invoiceId: string;
  customerId: string;
  collectedByStaffId: string;
  paymentMethod: PaymentMethodType;
  amount: number;
  bankAccountId?: string;
  staffCardId?: string;
  paymentDate: string;
  status: 'Completed' | 'Reversed' | 'Refunded';
  notes?: string;
  createdBy: string;
}

export interface CashAccount {
  id: string;
  ownerType: 'OWNER_MAIN' | 'STAFF';
  staffId: string | null;
  accountName: string;
  accountNameAr: string;
  openingBalance: number;
  currentBalance: number;
  updatedAt: string;
}

export type CashTransactionType =
  | 'OPENING_BALANCE'
  | 'CASH_SALES'
  | 'CASH_RECEIVED'
  | 'CASH_EXPENSE'
  | 'CASH_HANDOVER'
  | 'CASH_TRANSFER_IN'
  | 'CASH_TRANSFER_OUT'
  | 'CASH_REFUND'
  | 'CORRECTION_REVERSAL';

export interface CashTransaction {
  id: string;
  referenceNumber: string;
  cashAccountId: string;
  staffId: string | null;
  transactionDate: string;
  transactionType: CashTransactionType;
  direction: 'IN' | 'OUT';
  amount: number;
  balanceAfter: number;
  reason: string;
  relatedInvoiceId?: string;
  relatedTransferId?: string;
  relatedExpenseId?: string;
  createdBy: string;
  approvedBy?: string;
  receiptAttachment?: string;
  status: 'Posted' | 'Reversed';
}

export type TransferStatus = 'Pending' | 'Approved' | 'Completed' | 'Rejected' | 'Reversed';

export interface CashTransfer {
  id: string;
  transferCode: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  transferDate: string;
  reason: string;
  notes?: string;
  attachment?: string;
  requestedBy: string;
  approvedBy?: string;
  receivedConfirmedBy?: string;
  receivedConfirmedAt?: string;
  status: TransferStatus;
}

export type QatarBankName =
  | 'Commercial Bank of Qatar (CBQ)'
  | 'Qatar Islamic Bank (QIB)'
  | 'Qatar International Islamic Bank (QIIB)'
  | 'Qatar National Bank (QNB)'
  | 'Masraf Al Rayan'
  | 'Other Banks';

export interface StaffCard {
  id: string;
  cardOwner: string;
  assignedStaffId: string;
  bankName: QatarBankName;
  cardType: 'Debit' | 'Credit' | 'Prepaid';
  lastFourDigits: string; // strictly 4 digits only
  cardNickname: string;
  status: 'Active' | 'Inactive';
  notes?: string;
  createdAt: string;
}

export type OnlinePaymentStatus = 'Pending' | 'Successful' | 'Failed' | 'Refunded' | 'Reversed';

export interface OnlinePayment {
  id: string;
  paymentReferenceNumber: string;
  invoiceId?: string;
  invoiceNumber?: string;
  customerId?: string;
  customerName: string;
  assignedStaffId: string;
  staffCardId: string;
  cardOwner: string;
  bankName: string;
  lastFourDigits: string;
  serviceName: string;
  paymentAmount: number;
  paymentDate: string;
  paymentStatus: OnlinePaymentStatus;
  isReimbursableToStaff: boolean;
  isReimbursed: boolean;
  settlementId?: string;
  screenshotRef?: string;
  notes?: string;
  createdBy: string;
}

export interface CardSettlement {
  id: string;
  settlementRef: string;
  staffId: string;
  staffCardId?: string;
  amount: number;
  paidFromSource: 'OWNER_CASH' | 'BANK';
  bankAccountId?: string;
  settlementDate: string;
  onlinePaymentIds: string[];
  notes?: string;
  settledBy: string;
}

export type IncomeCategory =
  | 'Service Income'
  | 'Typing Income'
  | 'Printing Income'
  | 'Corporate Service Income'
  | 'Other Income';

export interface IncomeRecord {
  id: string;
  referenceNumber: string;
  category: IncomeCategory;
  amount: number;
  receivedInto: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
  staffId?: string;
  bankAccountId?: string;
  incomeDate: string;
  description: string;
  relatedInvoiceId?: string;
  createdBy: string;
  status: 'Posted' | 'Reversed';
}

export type ExpenseCategoryName =
  | 'Office Rent'
  | 'Staff Salary'
  | 'Staff Advance'
  | 'Internet'
  | 'Electricity'
  | 'Stationery'
  | 'Transportation'
  | 'Tea and Food'
  | 'Office Maintenance'
  | 'Other Expenses';

export interface ExpenseRecord {
  id: string;
  referenceNumber: string;
  category: ExpenseCategoryName;
  amount: number;
  paidFromAccount: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
  staffId?: string;
  bankAccountId?: string;
  paidTo: string;
  expenseDate: string;
  reason: string;
  receiptRef?: string;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected' | 'Reversed';
  createdBy: string;
  approvedBy?: string;
}

export interface BankAccount {
  id: string;
  bankName: QatarBankName;
  accountName: string;
  accountType: 'Current' | 'Business Savings' | 'WPS Corporate';
  lastFourDigits: string;
  openingBalance: number;
  currentBalance: number;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

export type BankTransactionType =
  | 'Deposit'
  | 'Withdrawal'
  | 'Bank Transfer'
  | 'Card Payment Settlement'
  | 'Bank Charges'
  | 'Invoice Payment'
  | 'Expense Payment'
  | 'Reconciliation';

export interface BankTransaction {
  id: string;
  referenceNumber: string;
  bankAccountId: string;
  transactionType: BankTransactionType;
  direction: 'IN' | 'OUT';
  amount: number;
  balanceAfter: number;
  transactionDate: string;
  description: string;
  isReconciled: boolean;
  createdBy: string;
  status: 'Posted' | 'Reversed';
}

export interface CommissionRecord {
  id: string;
  staffId: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  commissionDate: string;
  status: 'Accrued' | 'Paid' | 'Reversed';
}

export type ApplicationStatus =
  | 'New Request'
  | 'Processing'
  | 'Submitted'
  | 'Confirmed'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export type ApplicationPaymentStatus = 'Unpaid' | 'Partially Paid' | 'Paid';
export type ApplicationCardPaymentStatus = 'Not Required' | 'Unpaid' | 'Paid';
export type ApplicationPaymentMethod =
  | 'Fawran'
  | 'Owner Transfer'
  | 'Cash to Owner'
  | 'Cash'
  | 'Card'
  | 'Bank Transfer'
  | 'Online Staff Card';

export interface ApplicationPaymentLog {
  id: string;
  amount: number;
  method: ApplicationPaymentMethod;
  paidBy: string;
  collectedBy: string;
  receivedByName?: string;
  paidAt: string;
  postedToLedger: boolean;
  note?: string;
}

export interface ApplicationStatusHistoryItem {
  id: string;
  applicationId: string;
  status: ApplicationStatus;
  changedBy: string;
  changedAt: string;
  note?: string;
}

export interface CustomerApplication {
  id: string;
  applicationNumber: string; // APP-2026-0001
  customerId: string;
  customerName: string;
  applicantPhone?: string;
  serviceId?: string;
  serviceName: string;
  categoryLabel?: string;
  assignedStaffId: string;
  relatedInvoiceId?: string;
  relatedInvoiceNumber?: string;
  referenceNumber?: string;
  submissionDate: string;
  deadline: string;
  status: ApplicationStatus;
  agreedAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: ApplicationPaymentStatus;
  govCharge: number;
  cardUsedId?: string;
  cardHolderName?: string;
  cardPaymentStatus: ApplicationCardPaymentStatus;
  cardPaidAt?: string;
  cardPaidNote?: string;
  paymentLogs: ApplicationPaymentLog[];
  notes?: string;
  documents: string[];
  history: ApplicationStatusHistoryItem[];
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action:
    | 'INVOICE_CREATED'
    | 'INVOICE_UPDATED'
    | 'PAYMENT_RECEIVED'
    | 'CASH_ENTRY'
    | 'CASH_TRANSFER'
    | 'EXPENSE_ENTRY'
    | 'INCOME_ENTRY'
    | 'REFUND'
    | 'CARD_PAYMENT'
    | 'CARD_SETTLEMENT'
    | 'BANK_TRANSACTION'
    | 'SERVICE_UPDATED'
    | 'STAFF_UPDATED'
    | 'APPLICATION_UPDATED'
    | 'APPROVAL_CHANGED'
    | 'SETTINGS_UPDATED';
  recordType: string;
  recordId: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  timestamp: string;
}

export interface CenterSettings {
  id?: string;
  companyNameEn: string;
  companyNameAr: string;
  crNumber: string;
  addressEn: string;
  addressAr: string;
  phone: string;
  email: string;
  currency: 'QAR';
  invoicePrefix: string;
  taxOrVatEnabled: boolean;
  defaultCashShortageThreshold: number;
  requireManagerApprovalForTransfers: boolean;
  requireOwnerApprovalForExpensesOver: number;
  thermalHeaderNote: string;
  thermalFooterNote: string;
  lastBackupAt?: string;
}

export interface DatabaseState {
  profiles: Profile[];
  staff: StaffMember[];
  customers: Customer[];
  serviceCategories: ServiceCategory[];
  services: ServiceItem[];
  invoices: Invoice[];
  invoiceItems: InvoiceItem[];
  payments: Payment[];
  paymentAllocations: PaymentAllocation[];
  cashAccounts: CashAccount[];
  cashTransactions: CashTransaction[];
  cashTransfers: CashTransfer[];
  staffCards: StaffCard[];
  onlinePayments: OnlinePayment[];
  cardSettlements: CardSettlement[];
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  bankAccounts: BankAccount[];
  bankTransactions: BankTransaction[];
  commissions: CommissionRecord[];
  applications: CustomerApplication[];
  auditLogs: AuditLog[];
  settings: CenterSettings;
}
