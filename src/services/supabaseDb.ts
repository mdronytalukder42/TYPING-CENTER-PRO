import { DEFAULT_EMPTY_SETTINGS, supabase } from '../lib/supabase';
import {
  ApplicationCardPaymentStatus,
  ApplicationPaymentLog,
  ApplicationPaymentMethod,
  ApplicationPaymentStatus,
  ApplicationStatus,
  ApplicationStatusHistoryItem,
  AuditLog,
  BankAccount,
  BankTransaction,
  BankTransactionType,
  CardSettlement,
  CashAccount,
  CashTransaction,
  CashTransactionType,
  CashTransfer,
  CenterSettings,
  CommissionRecord,
  CompensationType,
  Customer,
  CustomerApplication,
  DatabaseState,
  ExpenseCategoryName,
  ExpenseRecord,
  IncomeCategory,
  IncomeRecord,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  OnlinePayment,
  OnlinePaymentStatus,
  Payment,
  PaymentAllocation,
  PaymentMethodType,
  Profile,
  QatarBankName,
  ServiceCategory,
  ServiceItem,
  StaffCard,
  StaffMember,
  TransferStatus,
  UserRole,
} from '../types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

function num(v: unknown, fallback = 0): number {
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  return parts
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/* ============================================================================
 * ROW MAPPERS (PostgreSQL snake_case -> TypeScript camelCase)
 * ============================================================================ */

function mapProfile(r: Record<string, unknown>): Profile {
  const fullName = String(r.full_name ?? '');
  return {
    id: String(r.id),
    email: String(r.email ?? ''),
    fullName,
    fullNameAr: String(r.full_name_ar ?? fullName),
    role: (r.role_code as UserRole) ?? 'STAFF',
    staffId: r.staff_id ? String(r.staff_id) : null,
    avatarInitials: initialsFrom(fullName),
    assignedPermissions: Array.isArray(r.assigned_permissions)
      ? r.assigned_permissions.map(String)
      : [],
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function mapStaff(r: Record<string, unknown>): StaffMember {
  return {
    id: String(r.id),
    employeeCode: String(r.employee_code ?? ''),
    fullName: String(r.full_name ?? ''),
    fullNameAr: String(r.full_name_ar ?? r.full_name ?? ''),
    phone: String(r.phone ?? ''),
    email: String(r.email ?? ''),
    qidNumber: r.qid_number ? String(r.qid_number) : undefined,
    position: String(r.position ?? ''),
    positionAr: String(r.position_ar ?? ''),
    role: (r.role_code as UserRole) ?? 'STAFF',
    joiningDate: String(r.joining_date ?? ''),
    compensationType: (r.compensation_type as CompensationType) ?? 'SALARY',
    basicSalary: num(r.basic_salary),
    commissionRate: num(r.commission_rate),
    status: (r.status as 'Active' | 'Inactive') ?? 'Active',
    hasLoginAccount: Boolean(r.has_login_account),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function mapCustomer(r: Record<string, unknown>): Customer {
  return {
    id: String(r.id),
    customerCode: String(r.customer_code ?? ''),
    fullName: String(r.full_name ?? ''),
    mobile: String(r.mobile ?? ''),
    email: r.email ? String(r.email) : undefined,
    qidNumber: r.qid_number ? String(r.qid_number) : undefined,
    notes: r.notes ? String(r.notes) : undefined,
    registrationDate: String(r.registration_date ?? '').slice(0, 10),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function mapServiceCategory(r: Record<string, unknown>): ServiceCategory {
  return {
    id: String(r.id),
    code: String(r.code ?? ''),
    nameEn: String(r.name_en ?? ''),
    nameAr: String(r.name_ar ?? ''),
    sortOrder: num(r.sort_order),
    isActive: Boolean(r.is_active),
  };
}

function mapService(r: Record<string, unknown>): ServiceItem {
  const gov = num(r.government_fee);
  const svc = num(r.service_charge);
  const addl = num(r.additional_charge);
  return {
    id: String(r.id),
    categoryId: String(r.category_id),
    nameEn: String(r.name_en ?? ''),
    nameAr: String(r.name_ar ?? ''),
    governmentFee: gov,
    serviceCharge: svc,
    additionalCharge: addl,
    defaultPrice: r.default_price !== undefined ? num(r.default_price) : Number((gov + svc + addl).toFixed(2)),
    staffCommission: num(r.staff_commission),
    description: r.description ? String(r.description) : undefined,
    isCustomOneTime: Boolean(r.is_custom_one_time),
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function mapInvoice(r: Record<string, unknown>): Invoice {
  return {
    id: String(r.id),
    invoiceNumber: String(r.invoice_number ?? ''),
    invoiceDate: String(r.invoice_date ?? ''),
    customerId: String(r.customer_id),
    customerName: String(r.customer_name ?? ''),
    customerMobile: String(r.customer_mobile ?? ''),
    customerQid: r.customer_qid ? String(r.customer_qid) : undefined,
    assignedStaffId: String(r.assigned_staff_id),
    subtotalGovFee: num(r.subtotal_gov_fee),
    subtotalServiceCharge: num(r.subtotal_service_charge),
    subtotalAdditionalCharge: num(r.subtotal_additional_charge),
    totalDiscount: num(r.total_discount),
    totalAmount: num(r.total_amount),
    paidAmount: num(r.paid_amount),
    dueAmount: num(r.due_amount),
    status: (r.status as InvoiceStatus) ?? 'Finalized',
    notes: r.notes ? String(r.notes) : undefined,
    createdBy: String(r.created_by ?? ''),
    updatedAt: String(r.updated_at ?? ''),
  };
}

function mapInvoiceItem(r: Record<string, unknown>): InvoiceItem {
  return {
    id: String(r.id),
    invoiceId: String(r.invoice_id),
    serviceId: r.service_id ? String(r.service_id) : null,
    categoryId: String(r.category_id),
    serviceNameEn: String(r.service_name_en ?? ''),
    serviceNameAr: String(r.service_name_ar ?? ''),
    isCustomService: Boolean(r.is_custom_service),
    quantity: num(r.quantity, 1),
    governmentFee: num(r.government_fee),
    serviceCharge: num(r.service_charge),
    additionalCharge: num(r.additional_charge),
    discount: num(r.discount),
    lineTotal: num(r.line_total),
    commissionAmount: num(r.commission_amount),
    notes: r.notes ? String(r.notes) : undefined,
  };
}

function mapPayment(r: Record<string, unknown>): Payment {
  return {
    id: String(r.id),
    referenceNumber: String(r.reference_number ?? ''),
    invoiceId: String(r.invoice_id),
    customerId: String(r.customer_id),
    collectedByStaffId: String(r.collected_by_staff_id),
    paymentMethod: (r.payment_method as PaymentMethodType) ?? 'Cash',
    amount: num(r.amount),
    bankAccountId: r.bank_account_id ? String(r.bank_account_id) : undefined,
    staffCardId: r.staff_card_id ? String(r.staff_card_id) : undefined,
    paymentDate: String(r.payment_date ?? ''),
    status: (r.status as 'Completed' | 'Reversed' | 'Refunded') ?? 'Completed',
    notes: r.notes ? String(r.notes) : undefined,
    createdBy: String(r.created_by ?? ''),
  };
}

function mapPaymentAllocation(r: Record<string, unknown>): PaymentAllocation {
  return {
    id: String(r.id),
    paymentId: String(r.payment_id),
    invoiceId: String(r.invoice_id),
    amount: num(r.amount),
  };
}

function mapCashAccount(r: Record<string, unknown>): CashAccount {
  return {
    id: String(r.id),
    ownerType: (r.owner_type as 'OWNER_MAIN' | 'STAFF') ?? 'STAFF',
    staffId: r.staff_id ? String(r.staff_id) : null,
    accountName: String(r.account_name ?? ''),
    accountNameAr: String(r.account_name_ar ?? ''),
    openingBalance: num(r.opening_balance),
    currentBalance: num(r.current_balance),
    updatedAt: String(r.updated_at ?? ''),
  };
}

function mapCashTransaction(r: Record<string, unknown>): CashTransaction {
  return {
    id: String(r.id),
    referenceNumber: String(r.reference_number ?? ''),
    cashAccountId: String(r.cash_account_id),
    staffId: r.staff_id ? String(r.staff_id) : null,
    transactionDate: String(r.transaction_date ?? ''),
    transactionType: (r.transaction_type as CashTransactionType) ?? 'CASH_RECEIVED',
    direction: (r.direction as 'IN' | 'OUT') ?? 'IN',
    amount: num(r.amount),
    balanceAfter: num(r.balance_after),
    reason: String(r.reason ?? ''),
    relatedInvoiceId: r.related_invoice_id ? String(r.related_invoice_id) : undefined,
    relatedTransferId: r.related_transfer_id ? String(r.related_transfer_id) : undefined,
    relatedExpenseId: r.related_expense_id ? String(r.related_expense_id) : undefined,
    createdBy: String(r.created_by ?? ''),
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    receiptAttachment: r.receipt_attachment ? String(r.receipt_attachment) : undefined,
    status: (r.status as 'Posted' | 'Reversed') ?? 'Posted',
  };
}

function mapCashTransfer(r: Record<string, unknown>): CashTransfer {
  return {
    id: String(r.id),
    transferCode: String(r.transfer_code ?? ''),
    fromAccountId: String(r.from_account_id),
    toAccountId: String(r.to_account_id),
    amount: num(r.amount),
    transferDate: String(r.transfer_date ?? ''),
    reason: String(r.reason ?? ''),
    notes: r.notes ? String(r.notes) : undefined,
    attachment: r.attachment ? String(r.attachment) : undefined,
    requestedBy: String(r.requested_by ?? ''),
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    receivedConfirmedBy: r.received_confirmed_by ? String(r.received_confirmed_by) : undefined,
    receivedConfirmedAt: r.received_confirmed_at ? String(r.received_confirmed_at) : undefined,
    status: (r.status as TransferStatus) ?? 'Pending',
  };
}

function mapStaffCard(r: Record<string, unknown>): StaffCard {
  return {
    id: String(r.id),
    cardOwner: String(r.card_owner ?? ''),
    assignedStaffId: String(r.assigned_staff_id),
    bankName: (r.bank_name as QatarBankName) ?? 'Other Banks',
    cardType: (r.card_type as 'Debit' | 'Credit' | 'Prepaid') ?? 'Debit',
    lastFourDigits: String(r.last_four_digits ?? '0000'),
    cardNickname: String(r.card_nickname ?? ''),
    status: (r.status as 'Active' | 'Inactive') ?? 'Active',
    notes: r.notes ? String(r.notes) : undefined,
    createdAt: String(r.created_at ?? ''),
  };
}

function mapOnlinePayment(r: Record<string, unknown>): OnlinePayment {
  return {
    id: String(r.id),
    paymentReferenceNumber: String(r.payment_reference_number ?? ''),
    invoiceId: r.invoice_id ? String(r.invoice_id) : undefined,
    invoiceNumber: r.invoice_number ? String(r.invoice_number) : undefined,
    customerId: r.customer_id ? String(r.customer_id) : undefined,
    customerName: String(r.customer_name ?? 'Walk-in Customer'),
    assignedStaffId: String(r.assigned_staff_id),
    staffCardId: String(r.staff_card_id),
    cardOwner: String(r.card_owner ?? ''),
    bankName: String(r.bank_name ?? ''),
    lastFourDigits: String(r.last_four_digits ?? '0000'),
    serviceName: String(r.service_name ?? ''),
    paymentAmount: num(r.payment_amount),
    paymentDate: String(r.payment_date ?? ''),
    paymentStatus: (r.payment_status as OnlinePaymentStatus) ?? 'Pending',
    isReimbursableToStaff: Boolean(r.is_reimbursable_to_staff),
    isReimbursed: Boolean(r.is_reimbursed),
    settlementId: r.settlement_id ? String(r.settlement_id) : undefined,
    screenshotRef: r.screenshot_ref ? String(r.screenshot_ref) : undefined,
    notes: r.notes ? String(r.notes) : undefined,
    createdBy: String(r.created_by ?? ''),
  };
}

function mapCardSettlement(r: Record<string, unknown>): CardSettlement {
  return {
    id: String(r.id),
    settlementRef: String(r.settlement_ref ?? ''),
    staffId: String(r.staff_id),
    staffCardId: r.staff_card_id ? String(r.staff_card_id) : undefined,
    amount: num(r.amount),
    paidFromSource: (r.paid_from_source as 'OWNER_CASH' | 'BANK') ?? 'OWNER_CASH',
    bankAccountId: r.bank_account_id ? String(r.bank_account_id) : undefined,
    settlementDate: String(r.settlement_date ?? ''),
    onlinePaymentIds: Array.isArray(r.online_payment_ids)
      ? r.online_payment_ids.map(String)
      : [],
    notes: r.notes ? String(r.notes) : undefined,
    settledBy: String(r.settled_by ?? ''),
  };
}

function mapIncome(r: Record<string, unknown>): IncomeRecord {
  return {
    id: String(r.id),
    referenceNumber: String(r.reference_number ?? ''),
    category: (r.category_name as IncomeCategory) ?? 'Service Income',
    amount: num(r.amount),
    receivedInto: (r.received_into as 'OWNER_CASH' | 'STAFF_CASH' | 'BANK') ?? 'OWNER_CASH',
    staffId: r.staff_id ? String(r.staff_id) : undefined,
    bankAccountId: r.bank_account_id ? String(r.bank_account_id) : undefined,
    incomeDate: String(r.income_date ?? ''),
    description: String(r.description ?? ''),
    relatedInvoiceId: r.related_invoice_id ? String(r.related_invoice_id) : undefined,
    createdBy: String(r.created_by ?? ''),
    status: (r.status as 'Posted' | 'Reversed') ?? 'Posted',
  };
}

function mapExpense(r: Record<string, unknown>): ExpenseRecord {
  return {
    id: String(r.id),
    referenceNumber: String(r.reference_number ?? ''),
    category: (r.category_name as ExpenseCategoryName) ?? 'Other Expenses',
    amount: num(r.amount),
    paidFromAccount: (r.paid_from_account as 'OWNER_CASH' | 'STAFF_CASH' | 'BANK') ?? 'STAFF_CASH',
    staffId: r.staff_id ? String(r.staff_id) : undefined,
    bankAccountId: r.bank_account_id ? String(r.bank_account_id) : undefined,
    paidTo: String(r.paid_to ?? ''),
    expenseDate: String(r.expense_date ?? ''),
    reason: String(r.reason ?? ''),
    receiptRef: r.receipt_ref ? String(r.receipt_ref) : undefined,
    approvalStatus: (r.approval_status as 'Pending' | 'Approved' | 'Rejected' | 'Reversed') ?? 'Pending',
    createdBy: String(r.created_by ?? ''),
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
  };
}

function mapBankAccount(r: Record<string, unknown>): BankAccount {
  return {
    id: String(r.id),
    bankName: (r.bank_name as QatarBankName) ?? 'Other Banks',
    accountName: String(r.account_name ?? ''),
    accountType: (r.account_type as 'Current' | 'Business Savings' | 'WPS Corporate') ?? 'Current',
    lastFourDigits: String(r.last_four_digits ?? '0000'),
    openingBalance: num(r.opening_balance),
    currentBalance: num(r.current_balance),
    status: (r.status as 'Active' | 'Inactive') ?? 'Active',
    createdAt: String(r.created_at ?? ''),
  };
}

function mapBankTransaction(r: Record<string, unknown>): BankTransaction {
  return {
    id: String(r.id),
    referenceNumber: String(r.reference_number ?? ''),
    bankAccountId: String(r.bank_account_id),
    transactionType: (r.transaction_type as BankTransactionType) ?? 'Deposit',
    direction: (r.direction as 'IN' | 'OUT') ?? 'IN',
    amount: num(r.amount),
    balanceAfter: num(r.balance_after),
    transactionDate: String(r.transaction_date ?? ''),
    description: String(r.description ?? ''),
    isReconciled: Boolean(r.is_reconciled),
    createdBy: String(r.created_by ?? ''),
    status: (r.status as 'Posted' | 'Reversed') ?? 'Posted',
  };
}

function mapCommission(r: Record<string, unknown>): CommissionRecord {
  return {
    id: String(r.id),
    staffId: String(r.staff_id),
    invoiceId: String(r.invoice_id),
    invoiceNumber: String(r.invoice_number ?? ''),
    amount: num(r.amount),
    commissionDate: String(r.commission_date ?? ''),
    status: (r.status as 'Accrued' | 'Paid' | 'Reversed') ?? 'Accrued',
  };
}

function mapApplicationPayment(r: Record<string, unknown>): ApplicationPaymentLog & { applicationId: string } {
  return {
    id: String(r.id),
    applicationId: String(r.application_id),
    amount: num(r.amount),
    method: (r.method as ApplicationPaymentMethod) ?? 'Cash',
    paidBy: String(r.paid_by ?? ''),
    collectedBy: String(r.collected_by ?? ''),
    receivedByName: r.received_by_name ? String(r.received_by_name) : undefined,
    paidAt: String(r.paid_at ?? ''),
    postedToLedger: Boolean(r.posted_to_ledger),
    note: r.note ? String(r.note) : undefined,
  };
}

function mapApplicationHistory(r: Record<string, unknown>): ApplicationStatusHistoryItem {
  return {
    id: String(r.id),
    applicationId: String(r.application_id),
    status: (r.status as ApplicationStatus) ?? 'New Request',
    changedBy: String(r.changed_by_name || r.changed_by || 'System'),
    changedAt: String(r.changed_at ?? ''),
    note: r.note ? String(r.note) : undefined,
  };
}

function mapAuditLog(r: Record<string, unknown>): AuditLog {
  return {
    id: String(r.id),
    userId: String(r.user_id ?? ''),
    userName: String(r.user_name ?? ''),
    userRole: (r.user_role as UserRole) ?? 'STAFF',
    action: (r.action as AuditLog['action']) ?? 'INVOICE_CREATED',
    recordType: String(r.record_type ?? ''),
    recordId: String(r.record_id ?? ''),
    oldValues: (r.old_values as Record<string, unknown> | null) ?? null,
    newValues: (r.new_values as Record<string, unknown> | null) ?? null,
    timestamp: String(r.timestamp ?? ''),
  };
}

function mapSettings(r: Record<string, unknown> | null): CenterSettings {
  if (!r) return { ...DEFAULT_EMPTY_SETTINGS };
  return {
    id: String(r.id),
    companyNameEn: String(r.company_name_en ?? DEFAULT_EMPTY_SETTINGS.companyNameEn),
    companyNameAr: String(r.company_name_ar ?? DEFAULT_EMPTY_SETTINGS.companyNameAr),
    crNumber: String(r.cr_number ?? ''),
    addressEn: String(r.address_en ?? DEFAULT_EMPTY_SETTINGS.addressEn),
    addressAr: String(r.address_ar ?? DEFAULT_EMPTY_SETTINGS.addressAr),
    phone: String(r.phone ?? ''),
    email: String(r.email ?? ''),
    currency: 'QAR',
    invoicePrefix: String(r.invoice_prefix ?? 'INV-2026-'),
    taxOrVatEnabled: Boolean(r.tax_or_vat_enabled),
    defaultCashShortageThreshold: num(r.default_cash_shortage_threshold, 5000),
    requireManagerApprovalForTransfers:
      r.require_manager_approval_transfers !== undefined
        ? Boolean(r.require_manager_approval_transfers)
        : true,
    requireOwnerApprovalForExpensesOver: num(r.require_owner_approval_expenses_over, 500),
    thermalHeaderNote: String(r.thermal_header_note ?? DEFAULT_EMPTY_SETTINGS.thermalHeaderNote),
    thermalFooterNote: String(r.thermal_footer_note ?? DEFAULT_EMPTY_SETTINGS.thermalFooterNote),
    lastBackupAt: r.last_backup_at ? String(r.last_backup_at) : undefined,
  };
}

/* ============================================================================
 * AUTH & BOOTSTRAP HELPERS
 * ============================================================================ */

export async function checkOwnerAccountExists(): Promise<boolean> {
  const client = requireClient();
  const { data, error } = await client.rpc('owner_account_exists');
  if (error) throw error;
  return Boolean(data);
}

export async function fetchUserProfile(userId: string): Promise<Profile | null> {
  const client = requireClient();
  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapProfile(data as Record<string, unknown>) : null;
}

export async function bootstrapFirstOwnerRpc(params: {
  fullName: string;
  fullNameAr: string;
  phone: string;
  companyNameEn: string;
  companyNameAr: string;
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('bootstrap_first_owner', {
    p_full_name: params.fullName,
    p_full_name_ar: params.fullNameAr,
    p_phone: params.phone,
    p_company_name_en: params.companyNameEn,
    p_company_name_ar: params.companyNameAr,
  });
  if (error) throw error;
  return String(data);
}

/* ============================================================================
 * FULL DATABASE STATE LOADER (RLS-SCOPED BY USER SESSION)
 * ============================================================================ */

export async function fetchFullDatabaseState(currentProfile: Profile): Promise<DatabaseState> {
  const client = requireClient();

  const [
    profilesRes,
    staffRes,
    customersRes,
    categoriesRes,
    servicesRes,
    invoicesRes,
    invoiceItemsRes,
    paymentsRes,
    allocsRes,
    cashAccRes,
    cashTxRes,
    cashTrfRes,
    staffCardsRes,
    onlinePayRes,
    settlementsRes,
    incomeRes,
    expensesRes,
    bankAccRes,
    bankTxRes,
    commissionsRes,
    appsRes,
    appPayRes,
    appHistRes,
    auditRes,
    settingsRes,
  ] = await Promise.all([
    client.from('profiles').select('*').order('created_at', { ascending: true }),
    client.from('staff').select('*').order('employee_code', { ascending: true }),
    client.from('customers').select('*').order('created_at', { ascending: false }),
    client.from('service_categories').select('*').order('sort_order', { ascending: true }),
    client.from('services').select('*').order('created_at', { ascending: true }),
    client.from('invoices').select('*').order('invoice_date', { ascending: false }),
    client.from('invoice_items').select('*'),
    client.from('payments').select('*').order('payment_date', { ascending: false }),
    client.from('payment_allocations').select('*'),
    client.from('cash_accounts').select('*').order('owner_type', { ascending: true }),
    client.from('cash_transactions').select('*').order('transaction_date', { ascending: false }),
    client.from('cash_transfers').select('*').order('transfer_date', { ascending: false }),
    client.from('staff_cards').select('*').order('created_at', { ascending: false }),
    client.from('online_payments').select('*').order('payment_date', { ascending: false }),
    client.from('card_settlements').select('*').order('settlement_date', { ascending: false }),
    client.from('income').select('*').order('income_date', { ascending: false }),
    client.from('expenses').select('*').order('expense_date', { ascending: false }),
    client.from('bank_accounts').select('*').order('created_at', { ascending: true }),
    client.from('bank_transactions').select('*').order('transaction_date', { ascending: false }),
    client.from('commissions').select('*').order('commission_date', { ascending: false }),
    client.from('applications').select('*').order('created_at', { ascending: false }),
    client.from('application_payments').select('*').order('paid_at', { ascending: false }),
    client.from('application_status_history').select('*').order('changed_at', { ascending: true }),
    currentProfile.role === 'OWNER'
      ? client.from('audit_logs').select('*').order('timestamp', { ascending: false }).limit(500)
      : Promise.resolve({ data: [], error: null }),
    client.from('settings').select('*').limit(1).maybeSingle(),
  ]);

  const appPaymentsByApp = new Map<string, ApplicationPaymentLog[]>();
  for (const row of (appPayRes.data ?? []) as Record<string, unknown>[]) {
    const mapped = mapApplicationPayment(row);
    const list = appPaymentsByApp.get(mapped.applicationId) ?? [];
    list.push({
      id: mapped.id,
      amount: mapped.amount,
      method: mapped.method,
      paidBy: mapped.paidBy,
      collectedBy: mapped.collectedBy,
      receivedByName: mapped.receivedByName,
      paidAt: mapped.paidAt,
      postedToLedger: mapped.postedToLedger,
      note: mapped.note,
    });
    appPaymentsByApp.set(mapped.applicationId, list);
  }

  const appHistoryByApp = new Map<string, ApplicationStatusHistoryItem[]>();
  for (const row of (appHistRes.data ?? []) as Record<string, unknown>[]) {
    const mapped = mapApplicationHistory(row);
    const list = appHistoryByApp.get(mapped.applicationId) ?? [];
    list.push(mapped);
    appHistoryByApp.set(mapped.applicationId, list);
  }

  const applications: CustomerApplication[] = ((appsRes.data ?? []) as Record<string, unknown>[]).map((r) => {
    const id = String(r.id);
    const agreedAmount = num(r.agreed_amount);
    const paidAmount = num(r.paid_amount);
    const dueAmount = num(r.due_amount);
    return {
      id,
      applicationNumber: String(r.application_number ?? ''),
      customerId: String(r.customer_id),
      customerName: String(r.customer_name ?? ''),
      applicantPhone: r.applicant_phone ? String(r.applicant_phone) : undefined,
      serviceId: r.service_id ? String(r.service_id) : undefined,
      serviceName: String(r.service_name ?? ''),
      categoryLabel: r.category_label ? String(r.category_label) : undefined,
      assignedStaffId: String(r.assigned_staff_id),
      relatedInvoiceId: r.related_invoice_id ? String(r.related_invoice_id) : undefined,
      relatedInvoiceNumber: r.related_invoice_number ? String(r.related_invoice_number) : undefined,
      referenceNumber: r.reference_number ? String(r.reference_number) : undefined,
      submissionDate: String(r.submission_date ?? '').slice(0, 10),
      deadline: String(r.deadline ?? '').slice(0, 10),
      status: (r.status as ApplicationStatus) ?? 'New Request',
      agreedAmount,
      paidAmount,
      dueAmount,
      paymentStatus: (r.payment_status as ApplicationPaymentStatus) ?? 'Unpaid',
      govCharge: num(r.gov_charge),
      cardUsedId: r.card_used_id ? String(r.card_used_id) : undefined,
      cardHolderName: r.card_holder_name ? String(r.card_holder_name) : undefined,
      cardPaymentStatus: (r.card_payment_status as ApplicationCardPaymentStatus) ?? 'Not Required',
      cardPaidAt: r.card_paid_at ? String(r.card_paid_at) : undefined,
      cardPaidNote: r.card_paid_note ? String(r.card_paid_note) : undefined,
      paymentLogs: appPaymentsByApp.get(id) ?? [],
      notes: r.notes ? String(r.notes) : undefined,
      documents: Array.isArray(r.documents) ? r.documents.map(String) : [],
      history: appHistoryByApp.get(id) ?? [],
    };
  });

  const serviceCategories = ((categoriesRes.data ?? []) as Record<string, unknown>[]).map(mapServiceCategory);
  const categoryOrderMap = new Map<string, number>(
    serviceCategories.map((c) => [c.id, c.sortOrder])
  );
  const services = ((servicesRes.data ?? []) as Record<string, unknown>[])
    .map(mapService)
    .sort((a, b) => {
      const catDiff = (categoryOrderMap.get(a.categoryId) ?? 999) - (categoryOrderMap.get(b.categoryId) ?? 999);
      if (catDiff !== 0) return catDiff;
      const timeDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff;
      return a.nameEn.localeCompare(b.nameEn);
    });

  return {
    profiles: ((profilesRes.data ?? []) as Record<string, unknown>[]).map(mapProfile),
    staff: ((staffRes.data ?? []) as Record<string, unknown>[]).map(mapStaff),
    customers: ((customersRes.data ?? []) as Record<string, unknown>[]).map(mapCustomer),
    serviceCategories,
    services,
    invoices: ((invoicesRes.data ?? []) as Record<string, unknown>[]).map(mapInvoice),
    invoiceItems: ((invoiceItemsRes.data ?? []) as Record<string, unknown>[]).map(mapInvoiceItem),
    payments: ((paymentsRes.data ?? []) as Record<string, unknown>[]).map(mapPayment),
    paymentAllocations: ((allocsRes.data ?? []) as Record<string, unknown>[]).map(mapPaymentAllocation),
    cashAccounts: ((cashAccRes.data ?? []) as Record<string, unknown>[]).map(mapCashAccount),
    cashTransactions: ((cashTxRes.data ?? []) as Record<string, unknown>[]).map(mapCashTransaction),
    cashTransfers: ((cashTrfRes.data ?? []) as Record<string, unknown>[]).map(mapCashTransfer),
    staffCards: ((staffCardsRes.data ?? []) as Record<string, unknown>[]).map(mapStaffCard),
    onlinePayments: ((onlinePayRes.data ?? []) as Record<string, unknown>[]).map(mapOnlinePayment),
    cardSettlements: ((settlementsRes.data ?? []) as Record<string, unknown>[]).map(mapCardSettlement),
    incomes: ((incomeRes.data ?? []) as Record<string, unknown>[]).map(mapIncome),
    expenses: ((expensesRes.data ?? []) as Record<string, unknown>[]).map(mapExpense),
    bankAccounts: ((bankAccRes.data ?? []) as Record<string, unknown>[]).map(mapBankAccount),
    bankTransactions: ((bankTxRes.data ?? []) as Record<string, unknown>[]).map(mapBankTransaction),
    commissions: ((commissionsRes.data ?? []) as Record<string, unknown>[]).map(mapCommission),
    applications,
    auditLogs: ((auditRes.data ?? []) as Record<string, unknown>[]).map(mapAuditLog),
    settings: mapSettings((settingsRes.data as Record<string, unknown> | null) ?? null),
  };
}

/* ============================================================================
 * AUDIT HELPER (NON-ATOMIC DIRECT WRITES)
 * ============================================================================ */

export async function writeAuditRow(
  user: Profile,
  action: AuditLog['action'],
  recordType: string,
  recordId: string,
  oldValues: Record<string, unknown> | null,
  newValues: Record<string, unknown> | null
) {
  const client = requireClient();
  await client.from('audit_logs').insert({
    user_id: user.id,
    user_name: user.fullName,
    user_role: user.role,
    action,
    record_type: recordType,
    record_id: recordId,
    old_values: oldValues,
    new_values: newValues,
  });
}

/* ============================================================================
 * DIRECT TABLE & RPC MUTATIONS
 * ============================================================================ */

async function getNextCustomerSeqStart(): Promise<number> {
  const client = requireClient();
  const { data } = await client.from('customers').select('customer_code');
  let maxNum = 0;
  for (const row of data ?? []) {
    const code = String((row as { customer_code?: string }).customer_code ?? '');
    const m = code.match(/CUS-(\d+)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}

export async function insertCustomer(
  data: Omit<Customer, 'id' | 'customerCode' | 'createdAt'>
): Promise<string> {
  const client = requireClient();
  const nextSeq = await getNextCustomerSeqStart();
  const code = `CUS-${String(nextSeq).padStart(4, '0')}`;
  const { data: inserted, error } = await client
    .from('customers')
    .insert({
      customer_code: code,
      full_name: data.fullName.trim(),
      mobile: data.mobile.trim(),
      email: data.email?.trim() || null,
      qid_number: data.qidNumber?.trim() || null,
      notes: data.notes?.trim() || null,
      registration_date: data.registrationDate || new Date().toISOString().slice(0, 10),
    })
    .select('id')
    .single();
  if (error) throw error;
  return String((inserted as { id: string }).id);
}

export async function importCustomersBulk(
  rows: Array<Omit<Customer, 'id' | 'customerCode' | 'createdAt'>>
): Promise<number> {
  if (rows.length === 0) return 0;
  const client = requireClient();
  let nextSeq = await getNextCustomerSeqStart();
  const payload = rows.map((r) => {
    const code = `CUS-${String(nextSeq++).padStart(4, '0')}`;
    return {
      customer_code: code,
      full_name: r.fullName.trim(),
      mobile: r.mobile.trim(),
      email: r.email?.trim() || null,
      qid_number: r.qidNumber?.trim() || null,
      notes: r.notes?.trim() || null,
      registration_date: r.registrationDate || new Date().toISOString().slice(0, 10),
    };
  });
  const { error } = await client.from('customers').insert(payload);
  if (error) throw error;
  return payload.length;
}

export async function updateCustomerRow(id: string, data: Partial<Customer>): Promise<void> {
  const client = requireClient();
  const patch: Record<string, unknown> = {};
  if (data.fullName !== undefined) patch.full_name = data.fullName.trim();
  if (data.mobile !== undefined) patch.mobile = data.mobile.trim();
  if (data.email !== undefined) patch.email = data.email.trim() || null;
  if (data.qidNumber !== undefined) patch.qid_number = data.qidNumber.trim() || null;
  if (data.notes !== undefined) patch.notes = data.notes.trim() || null;
  const { error } = await client.from('customers').update(patch).eq('id', id);
  if (error) throw error;
}

export async function createStaffAtomicRpc(params: {
  profileId: string | null;
  data: Omit<StaffMember, 'id' | 'employeeCode' | 'createdAt'>;
  assignedPermissions?: string[];
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('create_staff_with_ledger_atomic', {
    p_profile_id: params.profileId,
    p_full_name: params.data.fullName,
    p_full_name_ar: params.data.fullNameAr || params.data.fullName,
    p_phone: params.data.phone,
    p_email: params.data.email.trim().toLowerCase(),
    p_qid_number: params.data.qidNumber || null,
    p_position: params.data.position || 'Typing Staff',
    p_position_ar: params.data.positionAr || 'موظف طباعة',
    p_role_code: params.data.role,
    p_joining_date: params.data.joiningDate || new Date().toISOString().slice(0, 10),
    p_compensation_type: params.data.compensationType,
    p_basic_salary: params.data.basicSalary,
    p_commission_rate: params.data.commissionRate,
    p_has_login_account: params.data.hasLoginAccount,
    p_assigned_permissions: params.assignedPermissions ?? [],
  });
  if (error) throw error;
  return String(data);
}

export async function createStaffWithLoginNoEmailRpc(params: {
  data: Omit<StaffMember, 'id' | 'employeeCode' | 'createdAt'>;
  password: string;
  assignedPermissions?: string[];
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('create_staff_with_login_atomic', {
    p_full_name: params.data.fullName,
    p_full_name_ar: params.data.fullNameAr || params.data.fullName,
    p_phone: params.data.phone,
    p_username_email: params.data.email.trim().toLowerCase(),
    p_password: params.password,
    p_qid_number: params.data.qidNumber || null,
    p_position: params.data.position || 'Typing Staff',
    p_position_ar: params.data.positionAr || 'موظف طباعة',
    p_role_code: params.data.role,
    p_joining_date: params.data.joiningDate || new Date().toISOString().slice(0, 10),
    p_compensation_type: params.data.compensationType,
    p_basic_salary: params.data.basicSalary,
    p_commission_rate: params.data.commissionRate,
    p_assigned_permissions: params.assignedPermissions ?? [],
  });
  if (error) throw error;
  return String(data);
}

export async function attachStaffLoginNoEmailRpc(params: {
  staffId: string;
  usernameEmail: string;
  password: string;
  assignedPermissions?: string[];
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('attach_staff_login_atomic', {
    p_staff_id: params.staffId,
    p_username_email: params.usernameEmail.trim().toLowerCase(),
    p_password: params.password,
    p_assigned_permissions: params.assignedPermissions ?? [],
  });
  if (error) throw error;
  return String(data);
}

export async function updateStaffRow(
  actor: Profile,
  id: string,
  existing: StaffMember,
  patch: Partial<StaffMember>,
  assignedPermissions?: string[],
  newProfileId?: string | null
): Promise<void> {
  const client = requireClient();
  const nextComp = patch.compensationType ?? existing.compensationType;
  const basicSalary = nextComp === 'COMMISSION_PERCENT' ? 0 : patch.basicSalary ?? existing.basicSalary;
  const commissionRate = nextComp === 'SALARY' ? 0 : patch.commissionRate ?? existing.commissionRate;

  const staffUpdate: Record<string, unknown> = {
    full_name: patch.fullName ?? existing.fullName,
    full_name_ar: patch.fullNameAr ?? existing.fullNameAr,
    phone: patch.phone ?? existing.phone,
    email: (patch.email ?? existing.email).trim().toLowerCase(),
    qid_number: (patch.qidNumber !== undefined ? patch.qidNumber : existing.qidNumber) || null,
    position: patch.position ?? existing.position,
    position_ar: patch.positionAr ?? existing.positionAr,
    role_code: patch.role ?? existing.role,
    compensation_type: nextComp,
    basic_salary: basicSalary,
    commission_rate: commissionRate,
    status: patch.status ?? existing.status,
    has_login_account: patch.hasLoginAccount ?? existing.hasLoginAccount,
  };

  const { error: staffErr } = await client.from('staff').update(staffUpdate).eq('id', id);
  if (staffErr) throw staffErr;

  if (newProfileId) {
    const { error: profInsErr } = await client.from('profiles').upsert({
      id: newProfileId,
      email: staffUpdate.email,
      full_name: staffUpdate.full_name,
      full_name_ar: staffUpdate.full_name_ar,
      role_code: staffUpdate.role_code,
      staff_id: id,
      assigned_permissions: assignedPermissions ?? [],
      is_active: staffUpdate.status === 'Active' && Boolean(staffUpdate.has_login_account),
    });
    if (profInsErr) throw profInsErr;
  } else {
    const profilePatch: Record<string, unknown> = {
      full_name: staffUpdate.full_name,
      full_name_ar: staffUpdate.full_name_ar,
      role_code: staffUpdate.role_code,
      is_active: staffUpdate.status === 'Active' && Boolean(staffUpdate.has_login_account),
    };
    if (assignedPermissions !== undefined) {
      profilePatch.assigned_permissions = assignedPermissions;
    }
    await client.from('profiles').update(profilePatch).eq('staff_id', id);
  }
  await writeAuditRow(actor, 'STAFF_UPDATED', 'staff', id, existing as unknown as Record<string, unknown>, staffUpdate);
}

export async function updateOwnEmailRow(
  actor: Profile,
  newEmail: string
): Promise<void> {
  const client = requireClient();
  const cleanEmail = newEmail.trim().toLowerCase();
  const { error: profErr } = await client
    .from('profiles')
    .update({ email: cleanEmail })
    .eq('id', actor.id);
  if (profErr) throw profErr;

  if (actor.staffId) {
    const { error: staffErr } = await client
      .from('staff')
      .update({ email: cleanEmail })
      .eq('id', actor.staffId);
    if (staffErr) throw staffErr;
  }

  await writeAuditRow(
    actor,
    'STAFF_UPDATED',
    'profiles',
    actor.id,
    { email: actor.email },
    { email: cleanEmail, event: 'EMAIL_CHANGED' }
  );
}

export async function insertServiceRow(
  actor: Profile,
  data: Omit<ServiceItem, 'id' | 'defaultPrice' | 'createdAt'>
): Promise<string> {
  const client = requireClient();
  const { data: inserted, error } = await client
    .from('services')
    .insert({
      category_id: data.categoryId,
      name_en: data.nameEn.trim(),
      name_ar: (data.nameAr || data.nameEn).trim(),
      government_fee: data.governmentFee,
      service_charge: data.serviceCharge,
      additional_charge: data.additionalCharge,
      staff_commission: data.staffCommission,
      description: data.description?.trim() || null,
      is_custom_one_time: Boolean(data.isCustomOneTime),
      is_active: data.isActive,
    })
    .select('id')
    .single();
  if (error) throw error;
  const id = String((inserted as { id: string }).id);
  await writeAuditRow(actor, 'SERVICE_UPDATED', 'services', id, null, {
    nameEn: data.nameEn,
    price: data.governmentFee + data.serviceCharge + data.additionalCharge,
  });
  return id;
}

export async function importDefaultQatarServicesBulk(
  actor: Profile,
  rows: Array<Omit<ServiceItem, 'id' | 'defaultPrice' | 'createdAt'>>
): Promise<number> {
  if (rows.length === 0) return 0;
  const client = requireClient();
  const baseMs = Date.now();
  const payload = rows.map((data, idx) => ({
    category_id: data.categoryId,
    name_en: data.nameEn.trim(),
    name_ar: (data.nameAr || data.nameEn).trim(),
    government_fee: data.governmentFee,
    service_charge: data.serviceCharge,
    additional_charge: data.additionalCharge,
    staff_commission: data.staffCommission,
    description: data.description?.trim() || null,
    is_custom_one_time: false,
    is_active: true,
    created_at: new Date(baseMs + idx * 1000).toISOString(),
  }));

  const { error } = await client.from('services').insert(payload);
  if (error) throw error;
  await writeAuditRow(actor, 'SERVICE_UPDATED', 'services', 'catalog-seed', null, {
    importedCount: payload.length,
  });
  return payload.length;
}

export async function updateServiceRow(
  actor: Profile,
  id: string,
  existing: ServiceItem,
  data: Partial<ServiceItem>
): Promise<void> {
  const client = requireClient();
  const patch: Record<string, unknown> = {};
  if (data.categoryId !== undefined) patch.category_id = data.categoryId;
  if (data.nameEn !== undefined) patch.name_en = data.nameEn.trim();
  if (data.nameAr !== undefined) patch.name_ar = data.nameAr.trim();
  if (data.governmentFee !== undefined) patch.government_fee = data.governmentFee;
  if (data.serviceCharge !== undefined) patch.service_charge = data.serviceCharge;
  if (data.additionalCharge !== undefined) patch.additional_charge = data.additionalCharge;
  if (data.staffCommission !== undefined) patch.staff_commission = data.staffCommission;
  if (data.description !== undefined) patch.description = data.description.trim() || null;
  if (data.isActive !== undefined) patch.is_active = data.isActive;

  const { error } = await client.from('services').update(patch).eq('id', id);
  if (error) throw error;
  await writeAuditRow(actor, 'SERVICE_UPDATED', 'services', id, { defaultPrice: existing.defaultPrice }, patch);
}

export async function deleteServiceRow(actor: Profile, id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('services').delete().eq('id', id);
  if (error) throw error;
  await writeAuditRow(actor, 'SERVICE_UPDATED', 'services', id, { deleted: false }, { deleted: true });
}

export async function createInvoiceAtomicRpc(payload: unknown): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('create_invoice_atomic', { p_payload: payload });
  if (error) throw error;
  return String(data);
}

export async function finalizeDraftInvoiceRpc(invoiceId: string, payments: unknown): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('finalize_draft_invoice_atomic', {
    p_invoice_id: invoiceId,
    p_payments: payments,
  });
  if (error) throw error;
}

export async function recordInvoicePaymentRpc(invoiceId: string, payment: unknown): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('record_invoice_payment_atomic', {
    p_invoice_id: invoiceId,
    p_payment: payment,
  });
  if (error) throw error;
  return String(data);
}

export async function refundInvoiceRpc(invoiceId: string, reason: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('refund_invoice_atomic', {
    p_invoice_id: invoiceId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function updateInvoiceAtomicRpc(params: {
  invoiceId: string;
  customerName: string;
  customerMobile: string;
  customerQid?: string;
  notes?: string;
  assignedStaffId?: string;
  items: Array<{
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
    commissionPerUnit: number;
    notes?: string;
  }>;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('update_invoice_atomic', {
    p_invoice_id: params.invoiceId,
    p_customer_name: params.customerName,
    p_customer_mobile: params.customerMobile,
    p_customer_qid: params.customerQid || null,
    p_notes: params.notes || null,
    p_items: params.items,
    p_assigned_staff_id: params.assignedStaffId || null,
  });
  if (error) throw error;
}

export async function deleteInvoiceAtomicRpc(invoiceId: string, reason: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('delete_invoice_atomic', {
    p_invoice_id: invoiceId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function postCashEntryRpc(params: {
  cashAccountId: string;
  direction: 'IN' | 'OUT';
  transactionType: string;
  amount: number;
  reason: string;
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('post_cash_entry_atomic', {
    p_cash_account_id: params.cashAccountId,
    p_direction: params.direction,
    p_transaction_type: params.transactionType,
    p_amount: params.amount,
    p_reason: params.reason,
  });
  if (error) throw error;
  return String(data);
}

export async function reverseCashTxRpc(txId: string, reason: string): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('reverse_cash_transaction_atomic', {
    p_tx_id: txId,
    p_reason: reason,
  });
  if (error) throw error;
  return String(data);
}

export async function requestCashTransferRpc(params: {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  reason: string;
  notes?: string;
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('request_cash_transfer_atomic', {
    p_from_account_id: params.fromAccountId,
    p_to_account_id: params.toAccountId,
    p_amount: params.amount,
    p_reason: params.reason,
    p_notes: params.notes || null,
  });
  if (error) throw error;
  return String(data);
}

export async function processCashTransferAction(
  actor: Profile,
  transfer: CashTransfer,
  action: 'Approve' | 'Reject' | 'Reverse'
): Promise<void> {
  const client = requireClient();
  if (action === 'Approve') {
    const { error } = await client.rpc('execute_cash_transfer_atomic', { p_transfer_id: transfer.id });
    if (error) throw error;
  } else if (action === 'Reverse') {
    const { error } = await client.rpc('reverse_cash_transfer_atomic', { p_transfer_id: transfer.id });
    if (error) throw error;
  } else {
    const { error } = await client
      .from('cash_transfers')
      .update({ status: 'Rejected', approved_by: actor.id })
      .eq('id', transfer.id);
    if (error) throw error;
    await writeAuditRow(
      actor,
      'APPROVAL_CHANGED',
      'cash_transfers',
      transfer.transferCode,
      { status: transfer.status },
      { status: 'Rejected' }
    );
  }
}

export async function insertStaffCardRow(
  actor: Profile,
  data: {
    cardOwner: string;
    assignedStaffId: string;
    bankName: QatarBankName;
    cardType: 'Debit' | 'Credit' | 'Prepaid';
    lastFourDigits: string;
    cardNickname: string;
    notes?: string;
  }
): Promise<string> {
  const client = requireClient();
  const { data: inserted, error } = await client
    .from('staff_cards')
    .insert({
      card_owner: data.cardOwner.trim(),
      assigned_staff_id: data.assignedStaffId,
      bank_name: data.bankName,
      card_type: data.cardType,
      last_four_digits: data.lastFourDigits.trim(),
      card_nickname: data.cardNickname.trim(),
      status: 'Active',
      notes: data.notes?.trim() || null,
    })
    .select('id')
    .single();
  if (error) throw error;
  const id = String((inserted as { id: string }).id);
  await writeAuditRow(actor, 'CARD_PAYMENT', 'staff_cards', id, null, {
    bankName: data.bankName,
    lastFourDigits: data.lastFourDigits,
    cardNickname: data.cardNickname,
  });
  return id;
}

export async function toggleStaffCardStatusRow(card: StaffCard): Promise<'Active' | 'Inactive'> {
  const client = requireClient();
  const nextStatus = card.status === 'Active' ? 'Inactive' : 'Active';
  const { error } = await client.from('staff_cards').update({ status: nextStatus }).eq('id', card.id);
  if (error) throw error;
  return nextStatus;
}

export async function insertOnlinePaymentRow(
  actor: Profile,
  card: StaffCard,
  data: {
    paymentReferenceNumber: string;
    invoiceId?: string;
    invoiceNumber?: string;
    customerName: string;
    assignedStaffId: string;
    staffCardId: string;
    serviceName: string;
    paymentAmount: number;
    paymentStatus: OnlinePaymentStatus;
    isReimbursableToStaff: boolean;
    notes?: string;
  }
): Promise<string> {
  const client = requireClient();
  const { data: inserted, error } = await client
    .from('online_payments')
    .insert({
      payment_reference_number: data.paymentReferenceNumber.trim(),
      invoice_id: data.invoiceId || null,
      invoice_number: data.invoiceNumber || null,
      customer_name: data.customerName.trim() || 'Walk-in Customer',
      assigned_staff_id: data.assignedStaffId,
      staff_card_id: card.id,
      card_owner: card.cardOwner,
      bank_name: card.bankName,
      last_four_digits: card.lastFourDigits,
      service_name: data.serviceName.trim(),
      payment_amount: data.paymentAmount,
      payment_date: new Date().toISOString(),
      payment_status: data.paymentStatus,
      is_reimbursable_to_staff: data.isReimbursableToStaff,
      is_reimbursed: false,
      notes: data.notes?.trim() || null,
      created_by: actor.id,
    })
    .select('id')
    .single();
  if (error) throw error;
  const id = String((inserted as { id: string }).id);
  await writeAuditRow(actor, 'CARD_PAYMENT', 'online_payments', data.paymentReferenceNumber, null, {
    amount: data.paymentAmount,
    cardLast4: card.lastFourDigits,
    status: data.paymentStatus,
  });
  return id;
}

export async function updateOnlinePaymentStatusRow(
  actor: Profile,
  existing: OnlinePayment,
  status: OnlinePaymentStatus
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('online_payments')
    .update({ payment_status: status })
    .eq('id', existing.id);
  if (error) throw error;
  await writeAuditRow(
    actor,
    'CARD_PAYMENT',
    'online_payments',
    existing.paymentReferenceNumber,
    { status: existing.paymentStatus },
    { status }
  );
}

export async function settleCardReimbursementsRpc(params: {
  staffId: string;
  onlinePaymentIds: string[];
  paidFromSource: 'OWNER_CASH' | 'BANK';
  bankAccountId?: string;
  notes?: string;
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('settle_card_reimbursements_atomic', {
    p_staff_id: params.staffId,
    p_online_payment_ids: params.onlinePaymentIds,
    p_paid_from_source: params.paidFromSource,
    p_bank_account_id: params.bankAccountId || null,
    p_notes: params.notes || null,
  });
  if (error) throw error;
  return String(data);
}

export async function recordIncomeRpc(params: {
  category: IncomeCategory;
  amount: number;
  receivedInto: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
  staffId?: string;
  bankAccountId?: string;
  description: string;
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('record_income_atomic', {
    p_category: params.category,
    p_amount: params.amount,
    p_received_into: params.receivedInto,
    p_staff_id: params.staffId || null,
    p_bank_account_id: params.bankAccountId || null,
    p_description: params.description,
  });
  if (error) throw error;
  return String(data);
}

export async function recordExpenseRpc(params: {
  category: ExpenseCategoryName;
  amount: number;
  paidFromAccount: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
  staffId?: string;
  bankAccountId?: string;
  paidTo: string;
  reason: string;
  receiptRef?: string;
}): Promise<{ ref: string; status: string }> {
  const client = requireClient();
  const { data, error } = await client.rpc('record_expense_atomic', {
    p_category: params.category,
    p_amount: params.amount,
    p_paid_from_account: params.paidFromAccount,
    p_staff_id: params.staffId || null,
    p_bank_account_id: params.bankAccountId || null,
    p_paid_to: params.paidTo,
    p_reason: params.reason,
    p_receipt_ref: params.receiptRef || null,
  });
  if (error) throw error;
  const res = data as { ref: string; status: string };
  return res;
}

export async function processExpenseApprovalRpc(
  expenseId: string,
  decision: 'Approved' | 'Rejected' | 'Reversed'
): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('process_expense_approval_atomic', {
    p_expense_id: expenseId,
    p_decision: decision,
  });
  if (error) throw error;
}

export async function insertBankAccountRow(
  actor: Profile,
  data: Omit<BankAccount, 'id' | 'currentBalance' | 'createdAt'>
): Promise<string> {
  const client = requireClient();
  const { data: inserted, error } = await client
    .from('bank_accounts')
    .insert({
      bank_name: data.bankName,
      account_name: data.accountName.trim(),
      account_type: data.accountType,
      last_four_digits: data.lastFourDigits.trim(),
      opening_balance: data.openingBalance,
      current_balance: data.openingBalance,
      status: data.status,
    })
    .select('id')
    .single();
  if (error) throw error;
  const id = String((inserted as { id: string }).id);
  await writeAuditRow(actor, 'BANK_TRANSACTION', 'bank_accounts', id, null, {
    bankName: data.bankName,
    accountName: data.accountName,
    openingBalance: data.openingBalance,
  });
  return id;
}

export async function recordBankTxRpc(params: {
  bankAccountId: string;
  transactionType: BankTransactionType;
  direction: 'IN' | 'OUT';
  amount: number;
  description: string;
  referenceNumber?: string;
}): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('record_bank_tx_atomic', {
    p_bank_account_id: params.bankAccountId,
    p_transaction_type: params.transactionType,
    p_direction: params.direction,
    p_amount: params.amount,
    p_description: params.description,
    p_reference_number: params.referenceNumber || null,
  });
  if (error) throw error;
  return String(data);
}

export async function toggleBankReconcileRow(tx: BankTransaction): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('bank_transactions')
    .update({ is_reconciled: !tx.isReconciled })
    .eq('id', tx.id);
  if (error) throw error;
}

export async function createApplicationRpc(payload: unknown): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('create_application_atomic', { p_payload: payload });
  if (error) throw error;
  return String(data);
}

export async function updateApplicationStatusRow(
  actor: Profile,
  app: CustomerApplication,
  status: ApplicationStatus,
  note?: string
): Promise<void> {
  const client = requireClient();
  const { error: updErr } = await client
    .from('applications')
    .update({ status })
    .eq('id', app.id);
  if (updErr) throw updErr;

  const { error: histErr } = await client.from('application_status_history').insert({
    application_id: app.id,
    status,
    changed_by: actor.id,
    changed_by_name: actor.fullName,
    note: note?.trim() || `Status updated to ${status}`,
  });
  if (histErr) throw histErr;

  await writeAuditRow(
    actor,
    'APPLICATION_UPDATED',
    'applications',
    app.applicationNumber,
    { status: app.status },
    { status, note }
  );
}

export async function recordApplicationPaymentRpc(params: {
  appId: string;
  amount: number;
  method: ApplicationPaymentMethod;
  paidBy: string;
  receivedByName?: string;
  postToLedger: boolean;
  bankAccountId?: string;
  note?: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('record_application_payment_atomic', {
    p_app_id: params.appId,
    p_amount: params.amount,
    p_method: params.method,
    p_paid_by: params.paidBy,
    p_post_to_ledger: params.postToLedger,
    p_bank_account_id: params.bankAccountId || null,
    p_note: params.note || null,
    p_received_by_name: params.receivedByName?.trim() || null,
  });
  if (error) throw error;
}

export async function updateApplicationCardSettlementRpc(params: {
  appId: string;
  govCharge: number;
  cardUsedId?: string;
  cardHolderName?: string;
  cardPaymentStatus: ApplicationCardPaymentStatus;
  cardPaidNote?: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('update_application_card_settlement', {
    p_app_id: params.appId,
    p_gov_charge: params.govCharge,
    p_card_used_id: params.cardUsedId || null,
    p_card_holder_name: params.cardHolderName || null,
    p_card_payment_status: params.cardPaymentStatus,
    p_card_paid_note: params.cardPaidNote || null,
  });
  if (error) throw error;
}

export async function updateApplicationAtomicRpc(
  appId: string,
  payload: unknown
): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('update_application_atomic', {
    p_app_id: appId,
    p_payload: payload,
  });
  if (error) throw error;
}

export async function deleteApplicationAtomicRpc(
  appId: string,
  reason: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('delete_application_atomic', {
    p_app_id: appId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function updateSettingsRow(
  actor: Profile,
  current: CenterSettings,
  patch: Partial<CenterSettings>
): Promise<void> {
  const client = requireClient();
  const merged = { ...current, ...patch };
  const dbPatch = {
    company_name_en: merged.companyNameEn,
    company_name_ar: merged.companyNameAr,
    cr_number: merged.crNumber,
    address_en: merged.addressEn,
    address_ar: merged.addressAr,
    phone: merged.phone,
    email: merged.email,
    currency: merged.currency,
    invoice_prefix: merged.invoicePrefix,
    tax_or_vat_enabled: merged.taxOrVatEnabled,
    default_cash_shortage_threshold: merged.defaultCashShortageThreshold,
    require_manager_approval_transfers: merged.requireManagerApprovalForTransfers,
    require_owner_approval_expenses_over: merged.requireOwnerApprovalForExpensesOver,
    thermal_header_note: merged.thermalHeaderNote,
    thermal_footer_note: merged.thermalFooterNote,
    last_backup_at: merged.lastBackupAt || null,
    updated_at: new Date().toISOString(),
  };

  if (current.id) {
    const { error } = await client.from('settings').update(dbPatch).eq('id', current.id);
    if (error) throw error;
  } else {
    const { data: existing } = await client.from('settings').select('id').limit(1).maybeSingle();
    if (existing) {
      const { error } = await client
        .from('settings')
        .update(dbPatch)
        .eq('id', String((existing as { id: string }).id));
      if (error) throw error;
    } else {
      const { error } = await client.from('settings').insert(dbPatch);
      if (error) throw error;
    }
  }
  await writeAuditRow(
    actor,
    'SETTINGS_UPDATED',
    'settings',
    'singleton',
    current as unknown as Record<string, unknown>,
    patch as Record<string, unknown>
  );
}
