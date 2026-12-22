import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CenterSettings, DatabaseState } from '../types/database';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    supabaseAnonKey.length > 20 &&
    !supabaseUrl.includes('your-project')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Ephemeral non-persisting client used strictly by Owner/Manager/Admin when creating
 * a new staff login account via supabase.auth.signUp without displacing the active session.
 */
export function createEphemeralAuthClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export const DEFAULT_EMPTY_SETTINGS: CenterSettings = {
  companyNameEn: 'Dar Altamayuz for Printing, Translation & Design',
  companyNameAr: 'دار التميز للطباعة والترجمة والتصميم',
  crNumber: '236678',
  addressEn: 'Doha - Qatar',
  addressAr: 'الدوحة - قطر',
  phone: '+974 71441550',
  email: '',
  currency: 'QAR',
  invoicePrefix: 'INV-2026-',
  taxOrVatEnabled: false,
  defaultCashShortageThreshold: 5000,
  requireManagerApprovalForTransfers: true,
  requireOwnerApprovalForExpensesOver: 500,
  thermalHeaderNote: 'Printing, Translation, Design & PRO Services',
  thermalFooterNote: 'Thank you for your business · شكراً لتعاملكم معنا',
};

export function createEmptyDatabaseState(): DatabaseState {
  return {
    profiles: [],
    staff: [],
    customers: [],
    serviceCategories: [],
    services: [],
    invoices: [],
    invoiceItems: [],
    payments: [],
    paymentAllocations: [],
    cashAccounts: [],
    cashTransactions: [],
    cashTransfers: [],
    staffCards: [],
    onlinePayments: [],
    cardSettlements: [],
    incomes: [],
    expenses: [],
    bankAccounts: [],
    bankTransactions: [],
    commissions: [],
    applications: [],
    auditLogs: [],
    settings: { ...DEFAULT_EMPTY_SETTINGS },
  };
}

export async function testSupabaseConnection(): Promise<{
  ok: boolean;
  latencyMs?: number;
  error?: string;
}> {
  if (!supabase) {
    return {
      ok: false,
      error: 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables.',
    };
  }
  const start = performance.now();
  try {
    const { error } = await supabase.from('roles').select('code').limit(1);
    const latencyMs = Math.round(performance.now() - start);
    if (error) {
      return {
        ok: false,
        latencyMs,
        error: `${error.message} (Verify SQL migrations 001, 002, and 003 have been executed.)`,
      };
    }
    return { ok: true, latencyMs };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Supabase endpoint.',
    };
  }
}
