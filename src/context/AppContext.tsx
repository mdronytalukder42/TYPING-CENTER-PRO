import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { QATAR_STANDARD_SERVICES } from '../data/qatarServicesCatalog';
import { getTranslation } from '../i18n/translations';
import {
  createEmptyDatabaseState,
  createEphemeralAuthClient,
  isSupabaseConfigured,
  supabase,
  testSupabaseConnection,
} from '../lib/supabase';
import {
  attachStaffLoginNoEmailRpc,
  bootstrapFirstOwnerRpc,
  checkOwnerAccountExists,
  createApplicationRpc,
  createInvoiceAtomicRpc,
  createStaffAtomicRpc,
  createStaffWithLoginNoEmailRpc,
  deleteApplicationAtomicRpc,
  deleteInvoiceAtomicRpc,
  deleteServiceRow,
  fetchFullDatabaseState,
  fetchUserProfile,
  finalizeDraftInvoiceRpc,
  importCustomersBulk,
  importDefaultQatarServicesBulk,
  insertBankAccountRow,
  insertCustomer,
  insertOnlinePaymentRow,
  insertServiceRow,
  insertStaffCardRow,
  postCashEntryRpc,
  processCashTransferAction,
  processExpenseApprovalRpc,
  recordApplicationPaymentRpc,
  recordBankTxRpc,
  recordExpenseRpc,
  recordIncomeRpc,
  recordInvoicePaymentRpc,
  refundInvoiceRpc,
  requestCashTransferRpc,
  reverseCashTxRpc,
  settleCardReimbursementsRpc,
  toggleBankReconcileRow,
  toggleStaffCardStatusRow,
  updateApplicationStatusRow,
  updateApplicationAtomicRpc,
  updateApplicationCardSettlementRpc,
  updateCustomerRow,
  updateInvoiceAtomicRpc,
  updateOnlinePaymentStatusRow,
  updateOwnEmailRow,
  updateServiceRow,
  updateSettingsRow,
  updateStaffRow,
  writeAuditRow,
} from '../services/supabaseDb';
import { formatDisplayLoginId, normalizeLoginId } from '../utils/authId';
import {
  ApplicationCardPaymentStatus,
  ApplicationPaymentMethod,
  ApplicationStatus,
  BankAccount,
  BankTransactionType,
  CenterSettings,
  Customer,
  DatabaseState,
  ExpenseCategoryName,
  IncomeCategory,
  Language,
  OnlinePaymentStatus,
  PaymentMethodType,
  Profile,
  QatarBankName,
  ServiceItem,
  StaffMember,
  UserRole,
} from '../types/database';

const LANG_KEY = 'typing_center_pro_lang_v1';

export interface PosLineInput {
  id: string;
  serviceId: string | null;
  categoryId: string;
  serviceNameEn: string;
  serviceNameAr: string;
  isCustomService: boolean;
  savePermanent?: boolean;
  quantity: number;
  governmentFee: number;
  serviceCharge: number;
  additionalCharge: number;
  discount: number;
  commissionPerUnit: number;
  notes?: string;
}

export interface PosPaymentSplitInput {
  method: PaymentMethodType;
  amount: number;
  bankAccountId?: string;
  staffCardId?: string;
  referenceNumber?: string;
}

export interface CreateInvoicePayload {
  customerId?: string;
  customerName?: string;
  customerMobile?: string;
  invoiceDate?: string;
  assignedStaffId: string;
  items: PosLineInput[];
  payments: PosPaymentSplitInput[];
  saveAsDraft?: boolean;
  notes?: string;
}

export interface UpdateInvoicePayload {
  invoiceId: string;
  customerName: string;
  customerMobile: string;
  customerQid?: string;
  notes?: string;
  assignedStaffId?: string;
  items: PosLineInput[];
}

export interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
  emailConfirmationNeeded?: boolean;
}

export interface ConnectionStatusState {
  checked: boolean;
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

export const ROLE_MODULES: Record<UserRole, string[]> = {
  OWNER: [
    'dashboard', 'pos', 'sales', 'invoices', 'customers', 'staff', 'staffCash',
    'staffCards', 'onlinePayments', 'cashTransfers', 'income', 'expenses',
    'services', 'applications', 'banks', 'reports', 'performance', 'auditLogs', 'settings',
  ],
  ADMIN: [
    'dashboard', 'pos', 'sales', 'invoices', 'customers', 'staff', 'staffCash',
    'staffCards', 'onlinePayments', 'cashTransfers', 'income', 'expenses',
    'services', 'applications', 'banks', 'reports', 'performance',
  ],
  MANAGER: [
    'dashboard', 'pos', 'sales', 'invoices', 'customers', 'staff', 'staffCash',
    'staffCards', 'onlinePayments', 'cashTransfers', 'income', 'expenses',
    'services', 'applications', 'banks', 'reports', 'performance',
  ],
  CASHIER: [
    'dashboard', 'pos', 'sales', 'invoices', 'customers', 'staffCash',
    'onlinePayments', 'cashTransfers', 'expenses', 'services', 'applications',
  ],
  STAFF: [
    'dashboard', 'pos', 'sales', 'invoices', 'customers', 'staffCash',
    'staffCards', 'onlinePayments', 'cashTransfers', 'expenses', 'services',
    'applications', 'reports',
  ],
};

interface AppContextValue {
  db: DatabaseState;
  currentUser: Profile | null;
  lang: Language;
  isRTL: boolean;
  t: ReturnType<typeof getTranslation>;
  isSupabaseConfigured: boolean;
  authLoading: boolean;
  dataLoading: boolean;
  ownerExists: boolean | null;
  needsOwnerBootstrap: boolean;
  pendingAuthEmail: string | null;
  connectionStatus: ConnectionStatusState;
  toast: { type: 'success' | 'error'; message: string } | null;
  clearToast: () => void;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  checkConnection: () => Promise<ConnectionStatusState>;
  refreshData: () => Promise<void>;
  signInWithCredentials: (
    email: string,
    password: string,
    portal: 'ADMIN' | 'STAFF'
  ) => Promise<ActionResult>;
  signUpFirstOwner: (params: {
    email: string;
    password: string;
    fullName: string;
    fullNameAr: string;
    phone: string;
    companyNameEn: string;
    companyNameAr: string;
  }) => Promise<ActionResult>;
  bootstrapFirstOwner: (params: {
    fullName: string;
    fullNameAr: string;
    phone: string;
    companyNameEn: string;
    companyNameAr: string;
  }) => Promise<ActionResult>;
  signOut: () => Promise<void>;
  passwordRecoveryMode: boolean;
  clearPasswordRecoveryMode: () => void;
  changeMyPassword: (currentPassword: string, newPassword: string) => Promise<ActionResult>;
  changeMyEmail: (newEmail: string, currentPassword: string) => Promise<ActionResult>;
  resetPasswordFromSession: (newPassword: string) => Promise<ActionResult>;
  sendPasswordResetEmail: (email: string) => Promise<ActionResult>;
  exportBackupJson: () => Promise<void>;
  canAccess: (moduleKey: string) => boolean;
  // Customers
  addCustomer: (data: Omit<Customer, 'id' | 'customerCode' | 'createdAt'>) => Promise<ActionResult>;
  updateCustomer: (id: string, data: Partial<Customer>) => Promise<ActionResult>;
  importCustomers: (
    rows: Array<Omit<Customer, 'id' | 'customerCode' | 'createdAt'>>
  ) => Promise<ActionResult>;
  // Staff
  addStaff: (
    data: Omit<StaffMember, 'id' | 'employeeCode' | 'createdAt'>,
    loginPassword?: string,
    assignedPermissions?: string[]
  ) => Promise<ActionResult>;
  updateStaff: (
    id: string,
    data: Partial<StaffMember>,
    loginPassword?: string,
    assignedPermissions?: string[]
  ) => Promise<ActionResult>;
  importStaff: (
    rows: Array<Omit<StaffMember, 'id' | 'employeeCode' | 'createdAt'>>
  ) => Promise<ActionResult>;
  // Services
  addService: (data: Omit<ServiceItem, 'id' | 'defaultPrice' | 'createdAt'>) => Promise<ActionResult>;
  updateService: (id: string, data: Partial<ServiceItem>) => Promise<ActionResult>;
  deleteUnusedService: (id: string) => Promise<ActionResult>;
  importDefaultQatarServices: () => Promise<ActionResult>;
  // POS & Invoices
  createInvoice: (payload: CreateInvoicePayload) => Promise<ActionResult>;
  finalizeDraftInvoice: (invoiceId: string, payments: PosPaymentSplitInput[]) => Promise<ActionResult>;
  recordInvoicePayment: (invoiceId: string, payment: PosPaymentSplitInput) => Promise<ActionResult>;
  updateInvoice: (payload: UpdateInvoicePayload) => Promise<ActionResult>;
  deleteInvoice: (invoiceId: string, reason?: string) => Promise<ActionResult>;
  refundInvoice: (invoiceId: string, reason: string) => Promise<ActionResult>;
  // Staff Cash
  recordCashEntry: (params: {
    cashAccountId: string;
    direction: 'IN' | 'OUT';
    transactionType: 'CASH_RECEIVED' | 'CASH_HANDOVER' | 'CASH_EXPENSE';
    amount: number;
    reason: string;
  }) => Promise<ActionResult>;
  reverseCashTransaction: (txId: string, reason: string) => Promise<ActionResult>;
  // Transfers
  requestCashTransfer: (params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    reason: string;
    notes?: string;
  }) => Promise<ActionResult>;
  processCashTransfer: (transferId: string, action: 'Approve' | 'Reject' | 'Reverse') => Promise<ActionResult>;
  // Staff Cards & Online Payments
  addStaffCard: (data: {
    cardOwner: string;
    assignedStaffId: string;
    bankName: QatarBankName;
    cardType: 'Debit' | 'Credit' | 'Prepaid';
    lastFourDigits: string;
    cardNickname: string;
    notes?: string;
  }) => Promise<ActionResult>;
  toggleStaffCardStatus: (cardId: string) => Promise<ActionResult>;
  recordOnlinePayment: (data: {
    paymentReferenceNumber: string;
    invoiceId?: string;
    customerName: string;
    assignedStaffId: string;
    staffCardId: string;
    serviceName: string;
    paymentAmount: number;
    paymentStatus: OnlinePaymentStatus;
    isReimbursableToStaff: boolean;
    notes?: string;
  }) => Promise<ActionResult>;
  updateOnlinePaymentStatus: (id: string, status: OnlinePaymentStatus) => Promise<ActionResult>;
  settleStaffCardReimbursements: (params: {
    staffId: string;
    onlinePaymentIds: string[];
    paidFromSource: 'OWNER_CASH' | 'BANK';
    bankAccountId?: string;
    notes?: string;
  }) => Promise<ActionResult>;
  // Income & Expenses
  recordIncome: (data: {
    category: IncomeCategory;
    amount: number;
    receivedInto: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
    staffId?: string;
    bankAccountId?: string;
    description: string;
  }) => Promise<ActionResult>;
  recordExpense: (data: {
    category: ExpenseCategoryName;
    amount: number;
    paidFromAccount: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
    staffId?: string;
    bankAccountId?: string;
    paidTo: string;
    reason: string;
    receiptRef?: string;
  }) => Promise<ActionResult>;
  processExpenseApproval: (
    expenseId: string,
    decision: 'Approved' | 'Rejected' | 'Reversed'
  ) => Promise<ActionResult>;
  // Banks
  addBankAccount: (data: Omit<BankAccount, 'id' | 'currentBalance' | 'createdAt'>) => Promise<ActionResult>;
  recordBankTransaction: (data: {
    bankAccountId: string;
    transactionType: BankTransactionType;
    direction: 'IN' | 'OUT';
    amount: number;
    description: string;
    referenceNumber?: string;
  }) => Promise<ActionResult>;
  toggleBankReconcile: (txId: string) => Promise<ActionResult>;
  // Applications
  createApplication: (data: {
    customerId?: string;
    customCustomerName?: string;
    applicantPhone?: string;
    serviceId?: string;
    serviceName: string;
    categoryLabel?: string;
    assignedStaffId: string;
    relatedInvoiceId?: string;
    referenceNumber?: string;
    deadline: string;
    status?: ApplicationStatus;
    agreedAmount: number;
    govCharge?: number;
    cardUsedId?: string;
    cardHolderName?: string;
    cardPaymentStatus?: ApplicationCardPaymentStatus;
    cardPaidNote?: string;
    initialPaidAmount?: number;
    initialPaymentMethod?: ApplicationPaymentMethod;
    paidByName?: string;
    receivedByName?: string;
    postToLedger?: boolean;
    bankAccountId?: string;
    notes?: string;
    documents?: string[];
  }) => Promise<ActionResult>;
  updateApplicationStatus: (
    appId: string,
    status: ApplicationStatus,
    note?: string
  ) => Promise<ActionResult>;
  updateApplication: (
    appId: string,
    data: {
      serviceName: string;
      categoryLabel?: string;
      customerName: string;
      applicantPhone?: string;
      assignedStaffId?: string;
      referenceNumber?: string;
      deadline: string;
      status: ApplicationStatus;
      agreedAmount: number;
      govCharge: number;
      cardUsedId?: string;
      cardHolderName?: string;
      cardPaymentStatus: ApplicationCardPaymentStatus;
      cardPaidNote?: string;
      documents?: string[];
      notes?: string;
    }
  ) => Promise<ActionResult>;
  deleteApplication: (appId: string, reason?: string) => Promise<ActionResult>;
  updateApplicationCardSettlement: (params: {
    appId: string;
    govCharge: number;
    cardUsedId?: string;
    cardHolderName?: string;
    cardPaymentStatus: ApplicationCardPaymentStatus;
    cardPaidNote?: string;
  }) => Promise<ActionResult>;
  recordApplicationPayment: (params: {
    appId: string;
    amount: number;
    method: ApplicationPaymentMethod;
    paidBy: string;
    receivedByName?: string;
    postToLedger: boolean;
    bankAccountId?: string;
    note?: string;
  }) => Promise<ActionResult>;
  // Settings
  updateSettings: (patch: Partial<CenterSettings>) => Promise<ActionResult>;
}

const AppContext = createContext<AppContextValue | null>(null);

function errMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return fallback;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<DatabaseState>(() => createEmptyDatabaseState());
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [ownerExists, setOwnerExists] = useState<boolean | null>(null);
  const [needsOwnerBootstrap, setNeedsOwnerBootstrap] = useState<boolean>(false);
  const [pendingAuthEmail, setPendingAuthEmail] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatusState>({
    checked: false,
    ok: false,
  });
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState<boolean>(false);
  const manualAuthInFlightRef = useRef(false);

  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  });

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore storage quota errors for language preference
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((type: 'success' | 'error', message: string): ActionResult => {
    setToast({ type, message });
    return { ok: type === 'success', message };
  }, []);

  const t = useMemo(() => getTranslation(lang), [lang]);

  const checkConnection = useCallback(async (): Promise<ConnectionStatusState> => {
    const res = await testSupabaseConnection();
    const status: ConnectionStatusState = {
      checked: true,
      ok: res.ok,
      latencyMs: res.latencyMs,
      error: res.error,
    };
    setConnectionStatus(status);
    return status;
  }, []);

  const loadWorkspaceForProfile = useCallback(async (profile: Profile) => {
    setDataLoading(true);
    try {
      const state = await fetchFullDatabaseState(profile);
      setDb(state);
    } finally {
      setDataLoading(false);
    }
  }, []);

  const syncAuthSession = useCallback(
    async (userId: string | null, userEmail: string | null) => {
      if (!isSupabaseConfigured || !supabase) {
        setAuthLoading(false);
        return;
      }

      if (!userId) {
        setCurrentUser(null);
        setNeedsOwnerBootstrap(false);
        setPendingAuthEmail(null);
        setDb(createEmptyDatabaseState());
        try {
          const exists = await checkOwnerAccountExists();
          setOwnerExists(exists);
        } catch {
          setOwnerExists(null);
        }
        setAuthLoading(false);
        return;
      }

      try {
        const profile = await fetchUserProfile(userId);
        if (profile) {
          if (!profile.isActive) {
            await supabase.auth.signOut();
            setCurrentUser(null);
            setNeedsOwnerBootstrap(false);
            setPendingAuthEmail(null);
            setDb(createEmptyDatabaseState());
            notify('error', 'Your account has been deactivated by Admin/Owner.');
          } else {
            let activeProfile = profile;
            if (
              userEmail &&
              userEmail.trim().toLowerCase() !== profile.email.trim().toLowerCase()
            ) {
              const syncedEmail = userEmail.trim().toLowerCase();
              try {
                await updateOwnEmailRow(profile, syncedEmail);
                activeProfile = { ...profile, email: syncedEmail };
              } catch {
                activeProfile = { ...profile, email: syncedEmail };
              }
            }
            setCurrentUser(activeProfile);
            setNeedsOwnerBootstrap(false);
            setPendingAuthEmail(null);
            setOwnerExists(true);
            await loadWorkspaceForProfile(activeProfile);
          }
        } else {
          const exists = await checkOwnerAccountExists();
          setOwnerExists(exists);
          setCurrentUser(null);
          if (!exists) {
            setNeedsOwnerBootstrap(true);
            setPendingAuthEmail(userEmail);
          } else {
            await supabase.auth.signOut();
            setNeedsOwnerBootstrap(false);
            setPendingAuthEmail(null);
            notify(
              'error',
              'No staff profile is linked to this login yet. Ask Owner/Manager to create your profile.'
            );
          }
        }
      } catch (err) {
        notify('error', errMessage(err, 'Unable to load workspace from Supabase.'));
      } finally {
        setAuthLoading(false);
      }
    },
    [loadWorkspaceForProfile, notify]
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setConnectionStatus({
        checked: true,
        ok: false,
        error: 'VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is not configured.',
      });
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    (async () => {
      await checkConnection();
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      await syncAuthSession(data.session?.user?.id ?? null, data.session?.user?.email ?? null);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      }
      if (manualAuthInFlightRef.current) return;
      syncAuthSession(session?.user?.id ?? null, session?.user?.email ?? null);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [checkConnection, syncAuthSession]);

  const refreshData = useCallback(async () => {
    if (!currentUser || !isSupabaseConfigured) return;
    await loadWorkspaceForProfile(currentUser);
  }, [currentUser, loadWorkspaceForProfile]);

  const signInWithCredentials = async (
    email: string,
    password: string,
    portal: 'ADMIN' | 'STAFF'
  ): Promise<ActionResult> => {
    if (!isSupabaseConfigured || !supabase) {
      return notify('error', 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
    }
    const rawInput = email.trim().toLowerCase();
    if (!rawInput || !password) {
      return notify('error', 'Username/email and password are required.');
    }

    let cleanEmail = rawInput;
    if (!rawInput.includes('@')) {
      const slug = rawInput.replace(/[^a-z0-9._-]/g, '');
      if (!slug) {
        return notify('error', 'Enter a valid username or email address.');
      }
      let resolved: string | null = null;
      try {
        const { data: rpcEmail, error: rpcErr } = await supabase.rpc('resolve_login_email', {
          p_identifier: slug,
        });
        if (!rpcErr && typeof rpcEmail === 'string' && rpcEmail.includes('@')) {
          resolved = rpcEmail.trim().toLowerCase();
        }
      } catch {
        // Fallback if migration 004_username_login.sql has not been executed yet
      }
      cleanEmail = resolved ?? normalizeLoginId(slug);
    }

    manualAuthInFlightRef.current = true;
    setAuthLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error || !data.user) {
        setAuthLoading(false);
        return notify('error', error?.message ?? 'Invalid username/email or password.');
      }

      const profile = await fetchUserProfile(data.user.id);
      if (!profile) {
        const exists = await checkOwnerAccountExists();
        setOwnerExists(exists);
        if (!exists) {
          setNeedsOwnerBootstrap(true);
          setPendingAuthEmail(data.user.email ?? cleanEmail);
          setAuthLoading(false);
          return notify('success', 'Authenticated. Complete initial Owner setup to initialize the database.');
        }
        await supabase.auth.signOut();
        setAuthLoading(false);
        return notify('error', 'No staff profile is linked to this account. Ask Owner to assign access.');
      }

      if (!profile.isActive) {
        await supabase.auth.signOut();
        setAuthLoading(false);
        return notify('error', 'This account is inactive.');
      }

      const isAdminPortalRole =
        profile.role === 'OWNER' ||
        profile.role === 'ADMIN' ||
        profile.role === 'MANAGER' ||
        profile.role === 'CASHIER';

      if (portal === 'ADMIN' && !isAdminPortalRole) {
        await supabase.auth.signOut();
        setAuthLoading(false);
        return notify('error', 'This is a Staff account. Please switch to the Staff Login portal.');
      }
      if (portal === 'STAFF' && isAdminPortalRole) {
        await supabase.auth.signOut();
        setAuthLoading(false);
        return notify('error', 'This is an Admin/Owner/Manager account. Please use the Admin Login portal.');
      }

      setCurrentUser(profile);
      setNeedsOwnerBootstrap(false);
      await loadWorkspaceForProfile(profile);
      setAuthLoading(false);
      return notify('success', `Signed in as ${profile.fullName} (${profile.role})`);
    } catch (err) {
      setAuthLoading(false);
      return notify('error', errMessage(err, 'Authentication failed.'));
    } finally {
      manualAuthInFlightRef.current = false;
    }
  };

  const signUpFirstOwner = async (params: {
    email: string;
    password: string;
    fullName: string;
    fullNameAr: string;
    phone: string;
    companyNameEn: string;
    companyNameAr: string;
  }): Promise<ActionResult> => {
    if (!isSupabaseConfigured || !supabase) {
      return notify('error', 'Supabase is not configured.');
    }
    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanEmail || params.password.length < 6) {
      return notify('error', 'Valid email and password (minimum 6 characters) are required.');
    }
    if (!params.fullName.trim() || !params.phone.trim()) {
      return notify('error', 'Owner full name and mobile phone are required.');
    }
    try {
      const exists = await checkOwnerAccountExists();
      if (exists) {
        setOwnerExists(true);
        return notify('error', 'An Owner account already exists in this database. Please sign in.');
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: params.password,
        options: { data: { full_name: params.fullName.trim() } },
      });
      if (error || !data.user) {
        return notify('error', error?.message ?? 'Unable to create Auth user.');
      }

      if (!data.session) {
        setPendingAuthEmail(cleanEmail);
        return notify(
          'success',
          'Owner Auth user created. Confirm your email address in your inbox, then sign in to finish setup.'
        );
      }

      await bootstrapFirstOwnerRpc({
        fullName: params.fullName,
        fullNameAr: params.fullNameAr,
        phone: params.phone,
        companyNameEn: params.companyNameEn,
        companyNameAr: params.companyNameAr,
      });

      const profile = await fetchUserProfile(data.user.id);
      if (profile) {
        setCurrentUser(profile);
        setOwnerExists(true);
        setNeedsOwnerBootstrap(false);
        await loadWorkspaceForProfile(profile);
      }
      return notify('success', 'Owner account created and database initialized.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to initialize Owner account.'));
    }
  };

  const bootstrapFirstOwner = async (params: {
    fullName: string;
    fullNameAr: string;
    phone: string;
    companyNameEn: string;
    companyNameAr: string;
  }): Promise<ActionResult> => {
    if (!supabase) return notify('error', 'Supabase is not configured.');
    if (!params.fullName.trim() || !params.phone.trim()) {
      return notify('error', 'Owner full name and phone are required.');
    }
    try {
      await bootstrapFirstOwnerRpc(params);
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        const profile = await fetchUserProfile(data.user.id);
        if (profile) {
          setCurrentUser(profile);
          setNeedsOwnerBootstrap(false);
          setOwnerExists(true);
          await loadWorkspaceForProfile(profile);
        }
      }
      return notify('success', 'Workspace initialized with your Owner profile and Main Cash Safe.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to complete Owner setup.'));
    }
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setCurrentUser(null);
    setNeedsOwnerBootstrap(false);
    setPendingAuthEmail(null);
    setDb(createEmptyDatabaseState());
  };

  const changeMyPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<ActionResult> => {
    if (!supabase || !currentUser) {
      return notify('error', 'You must be signed in to change your password.');
    }
    if (!currentPassword) {
      return notify('error', 'Enter your current password.');
    }
    if (newPassword.length < 6) {
      return notify('error', 'New password must be at least 6 characters.');
    }
    if (currentPassword === newPassword) {
      return notify('error', 'New password must be different from your current password.');
    }

    try {
      const verifier = createEphemeralAuthClient();
      if (!verifier) return notify('error', 'Supabase is not configured.');
      const { data: verifyData, error: verifyErr } = await verifier.auth.signInWithPassword({
        email: currentUser.email,
        password: currentPassword,
      });
      if (verifyErr || !verifyData.session) {
        return notify('error', 'Current password is incorrect.');
      }

      manualAuthInFlightRef.current = true;
      try {
        await supabase.auth.setSession({
          access_token: verifyData.session.access_token,
          refresh_token: verifyData.session.refresh_token,
        });
        const { error: updateErr } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (updateErr) {
          return notify('error', updateErr.message);
        }
      } finally {
        manualAuthInFlightRef.current = false;
      }

      try {
        await writeAuditRow(
          currentUser,
          'STAFF_UPDATED',
          'profiles',
          currentUser.id,
          null,
          { event: 'SELF_PASSWORD_CHANGED' }
        );
      } catch {
        // non-fatal audit write
      }
      return notify('success', 'Your password has been updated successfully.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update password.'));
    }
  };

  const changeMyEmail = async (
    newEmail: string,
    currentPassword: string
  ): Promise<ActionResult> => {
    if (!supabase || !currentUser || !isSupabaseConfigured) {
      return notify('error', 'You must be signed in to change your email.');
    }
    const cleanNewEmail = newEmail.trim().toLowerCase();
    if (!cleanNewEmail || !cleanNewEmail.includes('@') || !cleanNewEmail.includes('.')) {
      return notify('error', 'Please enter a valid email address.');
    }
    if (cleanNewEmail === currentUser.email.trim().toLowerCase()) {
      return notify('error', 'New email must be different from your current email.');
    }
    if (!currentPassword) {
      return notify('error', 'Enter your current password to confirm this change.');
    }

    try {
      const verifier = createEphemeralAuthClient();
      if (!verifier) return notify('error', 'Supabase is not configured.');
      const { data: verifyData, error: verifyErr } = await verifier.auth.signInWithPassword({
        email: currentUser.email,
        password: currentPassword,
      });
      if (verifyErr || !verifyData.session) {
        return notify('error', 'Current password is incorrect.');
      }

      let updatedUserData: { email?: string; new_email?: string } | null = null;
      manualAuthInFlightRef.current = true;
      try {
        await supabase.auth.setSession({
          access_token: verifyData.session.access_token,
          refresh_token: verifyData.session.refresh_token,
        });
        const { data, error: updateErr } = await supabase.auth.updateUser({
          email: cleanNewEmail,
        });
        if (updateErr) {
          return notify('error', updateErr.message);
        }
        updatedUserData = data.user;
      } finally {
        manualAuthInFlightRef.current = false;
      }

      const pendingNewEmail = updatedUserData?.new_email?.trim().toLowerCase();
      const confirmedEmail = updatedUserData?.email?.trim().toLowerCase();
      if (pendingNewEmail && pendingNewEmail !== confirmedEmail) {
        return {
          ...notify(
            'success',
            `Confirmation link sent to ${cleanNewEmail}. Click it to complete the email change.`
          ),
          emailConfirmationNeeded: true,
        };
      }

      await updateOwnEmailRow(currentUser, cleanNewEmail);
      const updatedUser = { ...currentUser, email: cleanNewEmail };
      setCurrentUser(updatedUser);
      await loadWorkspaceForProfile(updatedUser);
      return {
        ...notify('success', `Login email updated to ${cleanNewEmail}.`),
        emailConfirmationNeeded: false,
      };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update email address.'));
    }
  };

  const resetPasswordFromSession = async (newPassword: string): Promise<ActionResult> => {
    if (!currentUser || !supabase || !isSupabaseConfigured) {
      return notify('error', 'Authentication required.');
    }
    if (newPassword.length < 6) {
      return notify('error', 'New password must be at least 6 characters.');
    }
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) {
        return notify('error', updateErr.message);
      }
      try {
        await writeAuditRow(
          currentUser,
          'STAFF_UPDATED',
          'profiles',
          currentUser.id,
          null,
          { event: passwordRecoveryMode ? 'PASSWORD_RECOVERY_COMPLETED' : 'SELF_PASSWORD_RESET_SESSION' }
        );
      } catch {
        // non-fatal audit write
      }
      setPasswordRecoveryMode(false);
      return notify('success', 'New password saved successfully!');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to reset password.'));
    }
  };

  const sendPasswordResetEmail = async (email: string): Promise<ActionResult> => {
    if (!supabase || !isSupabaseConfigured) {
      return notify('error', 'Supabase is not configured.');
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return notify('error', 'Enter a valid email address.');
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin,
      });
      if (error) return notify('error', error.message);
      return notify('success', `Password reset link sent to ${cleanEmail} (if registered with a real inbox).`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to send reset link.'));
    }
  };

  const exportBackupJson = async () => {
    if (!currentUser) return;
    const now = new Date().toISOString();
    try {
      if (currentUser.role === 'OWNER') {
        await updateSettingsRow(currentUser, db.settings, { lastBackupAt: now });
      }
      const snapshot = { ...db, settings: { ...db.settings, lastBackupAt: now } };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `typing-center-pro-backup-${now.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      await refreshData();
      notify('success', 'Full accounting backup JSON exported.');
    } catch (err) {
      notify('error', errMessage(err, 'Failed to export backup.'));
    }
  };

  const canAccess = (moduleKey: string): boolean => {
    if (!currentUser) return false;
    if (
      currentUser.role === 'ADMIN' &&
      currentUser.assignedPermissions &&
      currentUser.assignedPermissions.length > 0
    ) {
      return moduleKey === 'dashboard' || currentUser.assignedPermissions.includes(moduleKey);
    }
    return ROLE_MODULES[currentUser.role].includes(moduleKey);
  };

  const isOpsUser =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const addCustomer = async (
    data: Omit<Customer, 'id' | 'customerCode' | 'createdAt'>
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Authentication required.');
    if (!data.fullName.trim() || !data.mobile.trim()) {
      return notify('error', 'Customer full name and mobile number are required.');
    }
    try {
      const id = await insertCustomer(data);
      await refreshData();
      return { ...notify('success', `Customer ${data.fullName.trim()} saved to Supabase.`), id };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to save customer.'));
    }
  };

  const updateCustomer = async (id: string, data: Partial<Customer>): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Authentication required.');
    try {
      await updateCustomerRow(id, data);
      await refreshData();
      return notify('success', 'Customer updated.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update customer.'));
    }
  };

  const importCustomers = async (
    rows: Array<Omit<Customer, 'id' | 'customerCode' | 'createdAt'>>
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Authentication required.');
    if (rows.length === 0) return notify('error', 'No valid customer rows to import.');
    try {
      const count = await importCustomersBulk(rows);
      await refreshData();
      return notify('success', `Imported ${count} customers into Supabase.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Customer Excel import failed.'));
    }
  };

  const addStaff = async (
    data: Omit<StaffMember, 'id' | 'employeeCode' | 'createdAt'>,
    loginPassword?: string,
    assignedPermissions?: string[]
  ): Promise<ActionResult> => {
    if (!isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can add staff.');
    }
    if (!data.fullName.trim() || !data.email.trim() || !data.phone.trim()) {
      return notify('error', 'Name, phone, and login username are required.');
    }
    const cleanEmail = normalizeLoginId(data.email);
    if (!cleanEmail) {
      return notify('error', 'Enter a valid username (letters/numbers) or email.');
    }
    const displayId = formatDisplayLoginId(cleanEmail).toLowerCase();
    if (
      db.staff.some(
        (s) =>
          s.email.toLowerCase() === cleanEmail ||
          formatDisplayLoginId(s.email).toLowerCase() === displayId
      )
    ) {
      return notify(
        'error',
        `A staff account with login ID "${formatDisplayLoginId(cleanEmail)}" already exists.`
      );
    }
    if (data.hasLoginAccount && (!loginPassword || loginPassword.length < 6)) {
      return notify('error', 'Login password must be at least 6 characters.');
    }

    try {
      let staffId: string;
      if (data.hasLoginAccount && loginPassword) {
        try {
          staffId = await createStaffWithLoginNoEmailRpc({
            data: { ...data, email: cleanEmail },
            password: loginPassword,
            assignedPermissions: assignedPermissions ?? [],
          });
        } catch (rpcErr) {
          const msg = errMessage(rpcErr, '');
          if (
            msg.includes('Could not find the function') ||
            msg.includes('create_staff_with_login_atomic') ||
            msg.includes('PGRST202')
          ) {
            return notify(
              'error',
              'One-time setup required: run supabase/migrations/004_username_login.sql in Supabase SQL Editor to create unlimited username-only staff accounts without any email.'
            );
          }
          throw rpcErr;
        }
      } else {
        staffId = await createStaffAtomicRpc({
          profileId: null,
          data: { ...data, email: cleanEmail },
          assignedPermissions: assignedPermissions ?? [],
        });
      }
      await refreshData();
      return {
        ...notify(
          'success',
          `Staff "${data.fullName}" created (Login ID: ${formatDisplayLoginId(cleanEmail)}).`
        ),
        id: staffId,
        emailConfirmationNeeded: false,
      };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to add staff member.'));
    }
  };

  const updateStaff = async (
    id: string,
    data: Partial<StaffMember>,
    loginPassword?: string,
    assignedPermissions?: string[]
  ): Promise<ActionResult> => {
    if (!currentUser || !isOpsUser) {
      return notify('error', 'Insufficient permissions to edit staff.');
    }
    const existing = db.staff.find((s) => s.id === id);
    if (!existing) return notify('error', 'Staff not found.');

    const existingProfile = db.profiles.find((p) => p.staffId === id);

    try {
      const normalizedEmail = data.email ? normalizeLoginId(data.email) : existing.email;
      if (data.hasLoginAccount && !existingProfile && loginPassword) {
        if (loginPassword.length < 6) {
          return notify('error', 'Login password must be at least 6 characters.');
        }
        try {
          await attachStaffLoginNoEmailRpc({
            staffId: id,
            usernameEmail: normalizedEmail,
            password: loginPassword,
            assignedPermissions: assignedPermissions ?? [],
          });
        } catch (rpcErr) {
          const msg = errMessage(rpcErr, '');
          if (
            msg.includes('Could not find the function') ||
            msg.includes('attach_staff_login_atomic') ||
            msg.includes('PGRST202')
          ) {
            return notify(
              'error',
              'One-time setup required: run supabase/migrations/004_username_login.sql in Supabase SQL Editor to enable zero-email username login.'
            );
          }
          throw rpcErr;
        }
      }

      await updateStaffRow(
        currentUser,
        id,
        existing,
        { ...data, ...(data.email ? { email: normalizedEmail } : {}) },
        assignedPermissions,
        null
      );
      await refreshData();
      return {
        ...notify('success', 'Staff profile updated.'),
        id,
        emailConfirmationNeeded: false,
      };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update staff profile.'));
    }
  };

  const importStaff = async (
    rows: Array<Omit<StaffMember, 'id' | 'employeeCode' | 'createdAt'>>
  ): Promise<ActionResult> => {
    if (!currentUser || !isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can import staff.');
    }
    if (rows.length === 0) return notify('error', 'No valid staff rows to import.');

    let imported = 0;
    const errors: string[] = [];
    for (const row of rows) {
      const cleanEmail = normalizeLoginId(row.email);
      if (!cleanEmail || db.staff.some((s) => s.email.toLowerCase() === cleanEmail)) {
        errors.push(`${formatDisplayLoginId(cleanEmail || row.email)} (duplicate/invalid)`);
        continue;
      }
      try {
        await createStaffAtomicRpc({
          profileId: null,
          data: {
            ...row,
            email: cleanEmail,
            hasLoginAccount: false,
          },
          assignedPermissions: [],
        });
        imported++;
      } catch (err) {
        errors.push(`${cleanEmail}: ${errMessage(err, 'error')}`);
      }
    }
    await refreshData();
    if (imported === 0) {
      return notify('error', `Import failed: ${errors.slice(0, 3).join('; ')}`);
    }
    return notify(
      'success',
      errors.length > 0
        ? `Imported ${imported} staff (${errors.length} skipped: ${errors.slice(0, 2).join(', ')})`
        : `Imported ${imported} staff members with cash ledgers.`
    );
  };

  const addService = async (
    data: Omit<ServiceItem, 'id' | 'defaultPrice' | 'createdAt'>
  ): Promise<ActionResult> => {
    if (!currentUser || !isOpsUser) {
      return notify('error', 'Owner, Admin, or Manager permission required.');
    }
    if (!data.nameEn.trim()) return notify('error', 'English service name is required.');
    if (!data.categoryId) return notify('error', 'Select a service category.');
    try {
      const id = await insertServiceRow(currentUser, data);
      await refreshData();
      return { ...notify('success', `Service "${data.nameEn}" added to catalog.`), id };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to add service.'));
    }
  };

  const updateService = async (id: string, data: Partial<ServiceItem>): Promise<ActionResult> => {
    if (!currentUser || !isOpsUser) {
      return notify('error', 'Owner, Admin, or Manager permission required.');
    }
    const existing = db.services.find((s) => s.id === id);
    if (!existing) return notify('error', 'Service not found.');
    try {
      await updateServiceRow(currentUser, id, existing, data);
      await refreshData();
      return notify('success', 'Service updated.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update service.'));
    }
  };

  const deleteUnusedService = async (id: string): Promise<ActionResult> => {
    if (!currentUser || currentUser.role !== 'OWNER') {
      return notify('error', 'Only Owner can delete unused services.');
    }
    const used = db.invoiceItems.some((item) => item.serviceId === id);
    if (used) {
      return notify(
        'error',
        'Cannot delete a service referenced by historical invoices. Deactivate it instead.'
      );
    }
    try {
      await deleteServiceRow(currentUser, id);
      await refreshData();
      return notify('success', 'Unused service deleted.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to delete service.'));
    }
  };

  const importDefaultQatarServices = async (): Promise<ActionResult> => {
    if (!currentUser || !isOpsUser) {
      return notify('error', 'Owner, Admin, or Manager permission required.');
    }
    const categoryByCode = new Map(
      db.serviceCategories.map((c) => [c.code.toUpperCase(), c.id])
    );
    const existingNames = new Set(
      db.services.map((s) => s.nameEn.trim().toLowerCase())
    );

    const rowsToInsert = QATAR_STANDARD_SERVICES.slice()
      .sort((a, b) => a.serial - b.serial)
      .filter((item) => !existingNames.has(item.nameEn.trim().toLowerCase()))
      .map((item) => {
        const categoryId =
          categoryByCode.get(item.categoryCode.toUpperCase()) ??
          db.serviceCategories[0]?.id ??
          '';
        return {
          categoryId,
          nameEn: item.nameEn,
          nameAr: item.nameAr,
          governmentFee: item.governmentFee,
          serviceCharge: item.serviceCharge,
          additionalCharge: item.additionalCharge,
          staffCommission: item.staffCommission,
          description: item.description,
          isActive: true,
        };
      })
      .filter((row) => Boolean(row.categoryId));

    if (rowsToInsert.length === 0) {
      return notify('success', 'All standard Qatar typing center services are already loaded.');
    }

    try {
      const count = await importDefaultQatarServicesBulk(currentUser, rowsToInsert);
      await refreshData();
      return notify('success', `Loaded ${count} Qatar typing center services in serial order.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to load standard services.'));
    }
  };

  const createInvoice = async (payload: CreateInvoicePayload): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (!payload.assignedStaffId) return notify('error', 'Select assigned staff.');
    if (payload.items.length === 0) return notify('error', 'Add at least one service to the invoice.');

    try {
      const invoiceId = await createInvoiceAtomicRpc(payload);
      await refreshData();
      return {
        ...notify(
          'success',
          payload.saveAsDraft ? 'Draft invoice saved.' : 'Invoice posted to Supabase.'
        ),
        id: invoiceId,
      };
    } catch (err) {
      const msg = errMessage(err, 'Failed to create invoice.');
      if (!payload.customerId && /customer not found/i.test(msg)) {
        return notify(
          'error',
          'Run SQL migration 009_pos_optional_customer_and_date.sql in Supabase SQL Editor to enable optional / walk-in customer invoices.'
        );
      }
      return notify('error', msg);
    }
  };

  const finalizeDraftInvoice = async (
    invoiceId: string,
    payments: PosPaymentSplitInput[]
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    try {
      await finalizeDraftInvoiceRpc(invoiceId, payments);
      await refreshData();
      return notify('success', 'Draft invoice finalized and posted.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to finalize draft invoice.'));
    }
  };

  const recordInvoicePayment = async (
    invoiceId: string,
    payment: PosPaymentSplitInput
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    try {
      const ref = await recordInvoicePaymentRpc(invoiceId, payment);
      await refreshData();
      return notify('success', `Payment ${ref} recorded.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to record payment.'));
    }
  };

  const updateInvoice = async (payload: UpdateInvoicePayload): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (!payload.items.length) return notify('error', 'At least one service item is required.');
    try {
      await updateInvoiceAtomicRpc({
        invoiceId: payload.invoiceId,
        customerName: payload.customerName.trim(),
        customerMobile: payload.customerMobile.trim(),
        customerQid: payload.customerQid?.trim() || undefined,
        notes: payload.notes?.trim() || undefined,
        assignedStaffId: payload.assignedStaffId || undefined,
        items: payload.items.map((it) => ({
          serviceId: it.serviceId,
          categoryId: it.categoryId,
          serviceNameEn: it.serviceNameEn.trim(),
          serviceNameAr: it.serviceNameAr.trim() || it.serviceNameEn.trim(),
          isCustomService: it.isCustomService,
          quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
          governmentFee: Math.max(0, Number(it.governmentFee) || 0),
          serviceCharge: Math.max(0, Number(it.serviceCharge) || 0),
          additionalCharge: Math.max(0, Number(it.additionalCharge) || 0),
          discount: Math.max(0, Number(it.discount) || 0),
          commissionPerUnit: Math.max(0, Number(it.commissionPerUnit) || 0),
          notes: it.notes?.trim() || undefined,
        })),
      });
      await refreshData();
      return notify('success', 'Invoice updated successfully.');
    } catch (err) {
      const msg = errMessage(err, 'Failed to update invoice.');
      if (msg.includes('update_invoice_atomic') || msg.includes('PGRST202')) {
        return notify(
          'error',
          'Run supabase/migrations/007_invoice_edit_delete.sql once in Supabase SQL Editor first.'
        );
      }
      return notify('error', msg);
    }
  };

  const deleteInvoice = async (invoiceId: string, reason = 'Deleted from Sales Management'): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    try {
      await deleteInvoiceAtomicRpc(invoiceId, reason);
      await refreshData();
      return notify('success', 'Invoice deleted and payments reversed in ledger.');
    } catch (err) {
      const msg = errMessage(err, 'Failed to delete invoice.');
      if (msg.includes('delete_invoice_atomic') || msg.includes('PGRST202')) {
        return notify(
          'error',
          'Run supabase/migrations/007_invoice_edit_delete.sql once in Supabase SQL Editor first.'
        );
      }
      return notify('error', msg);
    }
  };

  const refundInvoice = async (invoiceId: string, reason: string): Promise<ActionResult> => {
    if (!isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can authorize an invoice refund.');
    }
    if (!reason.trim()) return notify('error', 'Refund reason is mandatory.');
    try {
      await refundInvoiceRpc(invoiceId, reason);
      await refreshData();
      return notify('success', 'Invoice refunded and all ledger balances reversed.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to refund invoice.'));
    }
  };

  const recordCashEntry = async (params: {
    cashAccountId: string;
    direction: 'IN' | 'OUT';
    transactionType: 'CASH_RECEIVED' | 'CASH_HANDOVER' | 'CASH_EXPENSE';
    amount: number;
    reason: string;
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (!params.cashAccountId) return notify('error', 'Select a cash account.');
    if (params.amount <= 0) return notify('error', 'Amount must be greater than zero.');
    if (!params.reason.trim()) return notify('error', 'Reason is mandatory.');

    try {
      const ref = await postCashEntryRpc(params);
      await refreshData();
      return notify('success', `Cash entry ${ref} posted.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to post cash entry.'));
    }
  };

  const reverseCashTransaction = async (txId: string, reason: string): Promise<ActionResult> => {
    if (!isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can post cash reversals.');
    }
    try {
      const ref = await reverseCashTxRpc(txId, reason);
      await refreshData();
      return notify('success', `Reversal entry ${ref} posted.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to reverse transaction.'));
    }
  };

  const requestCashTransfer = async (params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    reason: string;
    notes?: string;
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (!params.fromAccountId || !params.toAccountId) {
      return notify('error', 'Select both source and destination accounts.');
    }
    if (params.fromAccountId === params.toAccountId) {
      return notify('error', 'Source and destination accounts cannot be identical.');
    }
    if (params.amount <= 0) return notify('error', 'Transfer amount must be positive.');
    if (!params.reason.trim()) return notify('error', 'Reason for cash transfer is required.');

    try {
      const id = await requestCashTransferRpc(params);
      await refreshData();
      return { ...notify('success', 'Cash transfer recorded.'), id };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to process cash transfer.'));
    }
  };

  const processCashTransfer = async (
    transferId: string,
    action: 'Approve' | 'Reject' | 'Reverse'
  ): Promise<ActionResult> => {
    if (!currentUser || !isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can process cash transfer approvals.');
    }
    const transfer = db.cashTransfers.find((tr) => tr.id === transferId);
    if (!transfer) return notify('error', 'Transfer not found.');
    try {
      await processCashTransferAction(currentUser, transfer, action);
      await refreshData();
      return notify('success', `Transfer ${transfer.transferCode} ${action.toLowerCase()}d.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update transfer.'));
    }
  };

  const addStaffCard = async (data: {
    cardOwner: string;
    assignedStaffId: string;
    bankName: QatarBankName;
    cardType: 'Debit' | 'Credit' | 'Prepaid';
    lastFourDigits: string;
    cardNickname: string;
    notes?: string;
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (!/^\d{4}$/.test(data.lastFourDigits.trim())) {
      return notify('error', 'Security Rule: Enter strictly the last 4 digits only.');
    }
    if (!data.cardNickname.trim() || !data.cardOwner.trim()) {
      return notify('error', 'Card owner and card nickname are required.');
    }
    try {
      const id = await insertStaffCardRow(currentUser, data);
      await refreshData();
      return { ...notify('success', `Card ${data.cardNickname} (**** ${data.lastFourDigits}) added.`), id };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to register card.'));
    }
  };

  const toggleStaffCardStatus = async (cardId: string): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    const card = db.staffCards.find((c) => c.id === cardId);
    if (!card) return notify('error', 'Card not found.');
    try {
      const nextStatus = await toggleStaffCardStatusRow(card);
      await refreshData();
      return notify('success', `Card status set to ${nextStatus}.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update card status.'));
    }
  };

  const recordOnlinePayment = async (data: {
    paymentReferenceNumber: string;
    invoiceId?: string;
    customerName: string;
    assignedStaffId: string;
    staffCardId: string;
    serviceName: string;
    paymentAmount: number;
    paymentStatus: OnlinePaymentStatus;
    isReimbursableToStaff: boolean;
    notes?: string;
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (!data.paymentReferenceNumber.trim()) {
      return notify('error', 'Payment reference number is mandatory.');
    }
    if (data.paymentAmount <= 0) return notify('error', 'Payment amount must be positive.');
    const card = db.staffCards.find((c) => c.id === data.staffCardId);
    if (!card) return notify('error', 'Select a valid registered staff card.');
    const inv = data.invoiceId ? db.invoices.find((i) => i.id === data.invoiceId) : undefined;
    try {
      const id = await insertOnlinePaymentRow(currentUser, card, {
        ...data,
        invoiceNumber: inv?.invoiceNumber,
      });
      await refreshData();
      return { ...notify('success', `Online payment ${data.paymentReferenceNumber} recorded.`), id };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to record online payment.'));
    }
  };

  const updateOnlinePaymentStatus = async (
    id: string,
    status: OnlinePaymentStatus
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    const existing = db.onlinePayments.find((o) => o.id === id);
    if (!existing) return notify('error', 'Online payment record not found.');
    try {
      await updateOnlinePaymentStatusRow(currentUser, existing, status);
      await refreshData();
      return notify('success', `Online payment ${existing.paymentReferenceNumber} marked ${status}.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update online payment status.'));
    }
  };

  const settleStaffCardReimbursements = async (params: {
    staffId: string;
    onlinePaymentIds: string[];
    paidFromSource: 'OWNER_CASH' | 'BANK';
    bankAccountId?: string;
    notes?: string;
  }): Promise<ActionResult> => {
    if (!isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can settle card reimbursements.');
    }
    if (params.onlinePaymentIds.length === 0) {
      return notify('error', 'Select at least one unpaid online transaction to settle.');
    }
    try {
      const ref = await settleCardReimbursementsRpc(params);
      await refreshData();
      return notify('success', `Reimbursement settlement ${ref} completed.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to settle card reimbursements.'));
    }
  };

  const recordIncome = async (data: {
    category: IncomeCategory;
    amount: number;
    receivedInto: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
    staffId?: string;
    bankAccountId?: string;
    description: string;
  }): Promise<ActionResult> => {
    if (!isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can record manual income.');
    }
    if (data.amount <= 0) return notify('error', 'Income amount must be greater than zero.');
    if (!data.description.trim()) return notify('error', 'Description is required.');
    try {
      const ref = await recordIncomeRpc(data);
      await refreshData();
      return notify('success', `Income ${ref} recorded.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to record income.'));
    }
  };

  const recordExpense = async (data: {
    category: ExpenseCategoryName;
    amount: number;
    paidFromAccount: 'OWNER_CASH' | 'STAFF_CASH' | 'BANK';
    staffId?: string;
    bankAccountId?: string;
    paidTo: string;
    reason: string;
    receiptRef?: string;
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (data.amount <= 0) return notify('error', 'Expense amount must be positive.');
    if (!data.paidTo.trim() || !data.reason.trim()) {
      return notify('error', 'Paid To and Reason are mandatory.');
    }
    try {
      const res = await recordExpenseRpc(data);
      await refreshData();
      return notify(
        'success',
        res.status === 'Pending'
          ? `Expense ${res.ref} submitted for Owner/Manager approval.`
          : `Expense ${res.ref} approved and posted.`
      );
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to record expense.'));
    }
  };

  const processExpenseApproval = async (
    expenseId: string,
    decision: 'Approved' | 'Rejected' | 'Reversed'
  ): Promise<ActionResult> => {
    if (!isOpsUser) {
      return notify('error', 'Only Owner, Admin, or Manager can approve or reverse expenses.');
    }
    try {
      await processExpenseApprovalRpc(expenseId, decision);
      await refreshData();
      return notify('success', `Expense ${decision.toLowerCase()}.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to process expense approval.'));
    }
  };

  const addBankAccount = async (
    data: Omit<BankAccount, 'id' | 'currentBalance' | 'createdAt'>
  ): Promise<ActionResult> => {
    if (!currentUser || !isOpsUser) {
      return notify('error', 'Owner, Admin, or Manager permission required.');
    }
    if (!/^\d{4}$/.test(data.lastFourDigits.trim())) {
      return notify('error', 'Enter strictly the last 4 digits of the bank account.');
    }
    try {
      const id = await insertBankAccountRow(currentUser, data);
      await refreshData();
      return { ...notify('success', `Bank account ${data.accountName} added.`), id };
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to add bank account.'));
    }
  };

  const recordBankTransaction = async (data: {
    bankAccountId: string;
    transactionType: BankTransactionType;
    direction: 'IN' | 'OUT';
    amount: number;
    description: string;
    referenceNumber?: string;
  }): Promise<ActionResult> => {
    if (!isOpsUser) {
      return notify('error', 'Owner, Admin, or Manager permission required.');
    }
    if (data.amount <= 0) return notify('error', 'Amount must be positive.');
    try {
      const ref = await recordBankTxRpc(data);
      await refreshData();
      return notify('success', `Bank transaction ${ref} posted.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to post bank transaction.'));
    }
  };

  const toggleBankReconcile = async (txId: string): Promise<ActionResult> => {
    if (!isOpsUser) return notify('error', 'Permission denied.');
    const tx = db.bankTransactions.find((b) => b.id === txId);
    if (!tx) return notify('error', 'Transaction not found.');
    try {
      await toggleBankReconcileRow(tx);
      await refreshData();
      return notify('success', 'Bank reconciliation status updated.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update reconciliation.'));
    }
  };

  const createApplication = async (data: {
    customerId?: string;
    customCustomerName?: string;
    applicantPhone?: string;
    serviceId?: string;
    serviceName: string;
    categoryLabel?: string;
    assignedStaffId: string;
    relatedInvoiceId?: string;
    referenceNumber?: string;
    deadline: string;
    status?: ApplicationStatus;
    agreedAmount: number;
    govCharge?: number;
    cardUsedId?: string;
    cardHolderName?: string;
    cardPaymentStatus?: ApplicationCardPaymentStatus;
    cardPaidNote?: string;
    initialPaidAmount?: number;
    initialPaymentMethod?: ApplicationPaymentMethod;
    paidByName?: string;
    receivedByName?: string;
    postToLedger?: boolean;
    bankAccountId?: string;
    notes?: string;
    documents?: string[];
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (!data.serviceName.trim()) return notify('error', 'Service / Application name is required.');
    if (!data.customerId && !data.customCustomerName?.trim()) {
      return notify('error', 'Select an existing customer or enter a client name.');
    }
    if (!data.assignedStaffId) return notify('error', 'Select an assigned staff member.');
    try {
      const id = await createApplicationRpc(data);
      await refreshData();
      return { ...notify('success', 'Application recorded in Supabase.'), id };
    } catch (err) {
      const msg = errMessage(err, 'Failed to create application.');
      if (
        msg.includes('application_payments_method_check') ||
        msg.includes('received_by_name') ||
        msg.includes('Invalid payment method')
      ) {
        return notify(
          'error',
          'Run supabase/migrations/006_fawran_owner_flow.sql once in Supabase SQL Editor first.'
        );
      }
      return notify('error', msg);
    }
  };

  const updateApplicationStatus = async (
    appId: string,
    status: ApplicationStatus,
    note?: string
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    const existing = db.applications.find((a) => a.id === appId);
    if (!existing) return notify('error', 'Application not found.');
    try {
      await updateApplicationStatusRow(currentUser, existing, status, note);
      await refreshData();
      return notify('success', `Application ${existing.applicationNumber} marked ${status}.`);
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update application status.'));
    }
  };

  const updateApplication = async (
    appId: string,
    data: {
      serviceName: string;
      categoryLabel?: string;
      customerName: string;
      applicantPhone?: string;
      assignedStaffId?: string;
      referenceNumber?: string;
      deadline: string;
      status: ApplicationStatus;
      agreedAmount: number;
      govCharge: number;
      cardUsedId?: string;
      cardHolderName?: string;
      cardPaymentStatus: ApplicationCardPaymentStatus;
      cardPaidNote?: string;
      documents?: string[];
      notes?: string;
    }
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    const existing = db.applications.find((a) => a.id === appId);
    if (!existing) return notify('error', 'Application not found.');
    try {
      await updateApplicationAtomicRpc(appId, data);
      await refreshData();
      return notify('success', `Application ${existing.applicationNumber} updated.`);
    } catch (err) {
      const msg = errMessage(err, 'Failed to update application.');
      if (msg.includes('update_application_atomic') || msg.includes('PGRST202')) {
        return notify(
          'error',
          'Run supabase/migrations/008_application_edit_delete.sql once in Supabase SQL Editor first.'
        );
      }
      return notify('error', msg);
    }
  };

  const deleteApplication = async (
    appId: string,
    reason = 'Deleted from Application Tracking'
  ): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    const existing = db.applications.find((a) => a.id === appId);
    if (!existing) return notify('error', 'Application not found.');
    try {
      await deleteApplicationAtomicRpc(appId, reason);
      await refreshData();
      return notify('success', `Application ${existing.applicationNumber} deleted.`);
    } catch (err) {
      const msg = errMessage(err, 'Failed to delete application.');
      if (msg.includes('delete_application_atomic') || msg.includes('PGRST202')) {
        return notify(
          'error',
          'Run supabase/migrations/008_application_edit_delete.sql once in Supabase SQL Editor first.'
        );
      }
      return notify('error', msg);
    }
  };

  const updateApplicationCardSettlement = async (params: {
    appId: string;
    govCharge: number;
    cardUsedId?: string;
    cardHolderName?: string;
    cardPaymentStatus: ApplicationCardPaymentStatus;
    cardPaidNote?: string;
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    const existing = db.applications.find((a) => a.id === params.appId);
    if (!existing) return notify('error', 'Application not found.');
    try {
      await updateApplicationCardSettlementRpc(params);
      await refreshData();
      return notify(
        'success',
        `Card settlement updated (${params.cardPaymentStatus}) for ${existing.applicationNumber}.`
      );
    } catch (err) {
      const msg = errMessage(err, 'Failed to update card settlement.');
      if (msg.includes('update_application_card_settlement') || msg.includes('PGRST202')) {
        return notify(
          'error',
          'Run supabase/migrations/005_application_card_gov_fee.sql once in Supabase SQL Editor first.'
        );
      }
      return notify('error', msg);
    }
  };

  const recordApplicationPayment = async (params: {
    appId: string;
    amount: number;
    method: ApplicationPaymentMethod;
    paidBy: string;
    receivedByName?: string;
    postToLedger: boolean;
    bankAccountId?: string;
    note?: string;
  }): Promise<ActionResult> => {
    if (!currentUser) return notify('error', 'Not authenticated.');
    if (params.amount <= 0) return notify('error', 'Payment amount must be greater than zero.');
    try {
      await recordApplicationPaymentRpc(params);
      await refreshData();
      return notify('success', `Payment QAR ${params.amount.toFixed(2)} recorded.`);
    } catch (err) {
      const msg = errMessage(err, 'Failed to record application payment.');
      if (
        msg.includes('p_received_by_name') ||
        msg.includes('application_payments_method_check') ||
        msg.includes('received_by_name') ||
        msg.includes('PGRST202')
      ) {
        return notify(
          'error',
          'Run supabase/migrations/006_fawran_owner_flow.sql once in Supabase SQL Editor first.'
        );
      }
      return notify('error', msg);
    }
  };

  const updateSettings = async (patch: Partial<CenterSettings>): Promise<ActionResult> => {
    if (!currentUser || currentUser.role !== 'OWNER') {
      return notify('error', 'Only Owner can modify core center settings.');
    }
    try {
      await updateSettingsRow(currentUser, db.settings, patch);
      await refreshData();
      return notify('success', 'System settings updated.');
    } catch (err) {
      return notify('error', errMessage(err, 'Failed to update settings.'));
    }
  };

  const value: AppContextValue = {
    db,
    currentUser,
    lang,
    isRTL: lang === 'ar',
    t,
    isSupabaseConfigured,
    authLoading,
    dataLoading,
    ownerExists,
    needsOwnerBootstrap,
    pendingAuthEmail,
    connectionStatus,
    toast,
    clearToast: () => setToast(null),
    setLang: (next) => setLangState(next),
    toggleLang: () => setLangState((prev) => (prev === 'en' ? 'ar' : 'en')),
    checkConnection,
    refreshData,
    signInWithCredentials,
    signUpFirstOwner,
    bootstrapFirstOwner,
    signOut,
    passwordRecoveryMode,
    clearPasswordRecoveryMode: () => setPasswordRecoveryMode(false),
    changeMyPassword,
    changeMyEmail,
    resetPasswordFromSession,
    sendPasswordResetEmail,
    exportBackupJson,
    canAccess,
    addCustomer,
    updateCustomer,
    importCustomers,
    addStaff,
    updateStaff,
    importStaff,
    addService,
    updateService,
    deleteUnusedService,
    importDefaultQatarServices,
    createInvoice,
    finalizeDraftInvoice,
    recordInvoicePayment,
    updateInvoice,
    deleteInvoice,
    refundInvoice,
    recordCashEntry,
    reverseCashTransaction,
    requestCashTransfer,
    processCashTransfer,
    addStaffCard,
    toggleStaffCardStatus,
    recordOnlinePayment,
    updateOnlinePaymentStatus,
    settleStaffCardReimbursements,
    recordIncome,
    recordExpense,
    processExpenseApproval,
    addBankAccount,
    recordBankTransaction,
    toggleBankReconcile,
    createApplication,
    updateApplicationStatus,
    updateApplication,
    deleteApplication,
    updateApplicationCardSettlement,
    recordApplicationPayment,
    updateSettings,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
