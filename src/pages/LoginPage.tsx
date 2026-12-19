import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const LoginPage: React.FC = () => {
  const {
    signInWithCredentials,
    signUpFirstOwner,
    bootstrapFirstOwner,
    sendPasswordResetEmail,
    signOut,
    isSupabaseConfigured,
    ownerExists,
    needsOwnerBootstrap,
    pendingAuthEmail,
    connectionStatus,
    checkConnection,
    t,
    lang,
    toggleLang,
    toast,
  } = useApp();

  const [portal, setPortal] = useState<'ADMIN' | 'STAFF'>('ADMIN');
  const [setupMode, setSetupMode] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  // First Owner Bootstrap State
  const [ownerName, setOwnerName] = useState('');
  const [ownerNameAr, setOwnerNameAr] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [companyEn, setCompanyEn] = useState('TYPING CENTER PRO');
  const [companyAr, setCompanyAr] = useState('مركز الطباعة المحترف');

  const switchPortal = (next: 'ADMIN' | 'STAFF') => {
    setPortal(next);
    setSetupMode(false);
    setResetMode(false);
    setPassword('');
    setLocalError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLoading(true);
    const res = await signInWithCredentials(email, password, portal);
    setLoading(false);
    if (!res.ok) setLocalError(res.message);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLoading(true);
    const res = await sendPasswordResetEmail(email);
    setLoading(false);
    if (res.ok) setResetMode(false);
    else setLocalError(res.message);
  };

  const handleCreateFirstOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLoading(true);
    const res = await signUpFirstOwner({
      email,
      password,
      fullName: ownerName,
      fullNameAr: ownerNameAr,
      phone: ownerPhone,
      companyNameEn: companyEn,
      companyNameAr: companyAr,
    });
    setLoading(false);
    if (res.ok) setSetupMode(false);
    else setLocalError(res.message);
  };

  const handleCompleteBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLoading(true);
    const res = await bootstrapFirstOwner({
      fullName: ownerName,
      fullNameAr: ownerNameAr,
      phone: ownerPhone,
      companyNameEn: companyEn,
      companyNameAr: companyAr || 'مركز الطباعة المحترف',
    });
    setLoading(false);
    if (!res.ok) setLocalError(res.message);
  };

  return (
    <div className="min-h-screen bg-[#F7FAF7] flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-4xl flex justify-end mb-4">
        <button
          type="button"
          onClick={toggleLang}
          className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-white border border-[#E5E7EB] hover:border-[#16A34A] rounded-lg"
        >
          {t.language}
        </button>
      </div>

      <div className="w-full max-w-4xl bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Brand Panel */}
        <div className="lg:col-span-5 bg-[#14532D] text-white p-8 flex flex-col justify-between">
          <div>
            <div className="w-11 h-11 rounded-xl bg-[#16A34A] flex items-center justify-center mb-6">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-balance">{t.appTitle}</h1>
            <p className="text-sm text-[#DCFCE7] mt-2 leading-relaxed">{t.appSubtitle}</p>

            <div className="mt-8 space-y-3 text-xs text-[#DCFCE7]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                <span>
                  {lang === 'ar'
                    ? 'نظام محاسبي متكامل مرتبط مباشرة بقاعدة بيانات Supabase PostgreSQL وصلاحيات RLS.'
                    : 'Production PostgreSQL accounting backed by Supabase Auth and strict Row Level Security.'}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                <span>
                  {lang === 'ar'
                    ? 'بوابة دخول مستقلة للإدارة (المالك / المشرف / المدير) وبوابة خاصة بالموظفين.'
                    : 'Dedicated login portals for Owner / Admin / Manager and individual Staff accounts.'}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                <span>
                  {lang === 'ar'
                    ? 'فصل الرسوم الحكومية عن إيرادات الخدمة وصناديق عهد الموظفين.'
                    : 'Strict separation of government fees, earned revenue, and staff cash ledgers.'}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/15 mt-8 text-xs text-[#BBF7D0] flex items-center gap-2">
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isSupabaseConfigured
                ? connectionStatus.ok
                  ? `${t.liveModeBanner}${connectionStatus.latencyMs ? ` (${connectionStatus.latencyMs}ms)` : ''}`
                  : 'Supabase Configured · Verifying Schema'
                : t.supabaseNotConfigured}
            </span>
          </div>
        </div>

        {/* Auth / Setup Panel */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
          {!isSupabaseConfigured ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-xs leading-relaxed">
                  <div className="font-bold text-sm">Supabase Connection Required</div>
                  <p>
                    Demo data has been removed. To sign in and store real records, configure your Supabase
                    project environment variables and run the SQL migrations:
                  </p>
                  <ol className="list-decimal ps-4 space-y-1 font-medium">
                    <li>
                      Set <code className="font-mono-num">VITE_SUPABASE_URL</code> and{' '}
                      <code className="font-mono-num">VITE_SUPABASE_ANON_KEY</code> in{' '}
                      <code className="font-mono-num">.env</code>.
                    </li>
                    <li>
                      Run <code className="font-mono-num">supabase/migrations/001_schema.sql</code>,{' '}
                      <code className="font-mono-num">002_rls_and_functions.sql</code>, and{' '}
                      <code className="font-mono-num">003_seed.sql</code> in Supabase SQL Editor.
                    </li>
                    <li>Reload this page to verify the connection and register your first Owner account.</li>
                  </ol>
                </div>
              </div>
            </div>
          ) : needsOwnerBootstrap ? (
            <form onSubmit={handleCompleteBootstrap} className="space-y-3.5">
              <div className="flex items-center gap-2 text-[#14532D]">
                <UserPlus className="w-5 h-5 text-[#16A34A]" />
                <h2 className="text-base font-bold">Initialize Typing Center &amp; Owner Profile</h2>
              </div>
              <p className="text-xs text-[#6B7280]">
                Signed in as <span className="font-semibold text-[#1F2937]">{pendingAuthEmail}</span>. No Owner
                exists in this database yet — complete this one-time setup to create your Owner profile and Main
                Cash Safe.
              </p>

              {(localError || toast) && (
                <div
                  className={`px-4 py-2.5 rounded-lg text-xs font-medium border ${
                    localError || toast?.type === 'error'
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                      : 'bg-[#DCFCE7] border-[#BBF7D0] text-[#14532D]'
                  }`}
                >
                  {localError || toast?.message}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Owner Full Name (EN) *</label>
                  <input
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Owner Name (AR)</label>
                  <input
                    dir="rtl"
                    value={ownerNameAr}
                    onChange={(e) => setOwnerNameAr(e.target.value)}
                    placeholder="الاسم بالعربية"
                    className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Mobile Phone *</label>
                  <input
                    required
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+974 ..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Center Name (EN)</label>
                  <input
                    value={companyEn}
                    onChange={(e) => setCompanyEn(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Center Name (AR)</label>
                  <input
                    dir="rtl"
                    value={companyAr}
                    onChange={(e) => setCompanyAr(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="px-3.5 py-2 text-xs font-semibold text-[#6B7280] hover:text-[#1F2937]"
                >
                  {t.signOut}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg"
                >
                  {loading ? '...' : 'Complete Owner Setup'}
                </button>
              </div>
            </form>
          ) : (
            <>
              {connectionStatus.checked && !connectionStatus.ok && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#DC2626] flex items-start justify-between gap-2">
                  <span>{connectionStatus.error}</span>
                  <button
                    type="button"
                    onClick={() => void checkConnection()}
                    className="underline font-semibold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {connectionStatus.checked && connectionStatus.ok && (
                <div className="px-3.5 py-2 rounded-lg bg-[#DCFCE7] border border-[#BBF7D0] text-[#14532D] text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>{t.liveModeBanner}</span>
                </div>
              )}

              {/* Portal Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#F7FAF7] border border-[#E5E7EB] rounded-xl">
                <button
                  type="button"
                  onClick={() => switchPortal('ADMIN')}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                    portal === 'ADMIN'
                      ? 'bg-[#16A34A] text-white'
                      : 'text-[#4B5563] hover:text-[#1F2937]'
                  }`}
                >
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.adminPortalLogin}</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchPortal('STAFF')}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                    portal === 'STAFF'
                      ? 'bg-[#16A34A] text-white'
                      : 'text-[#4B5563] hover:text-[#1F2937]'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.staffPortalLogin}</span>
                </button>
              </div>

              {(localError || toast) && (
                <div
                  className={`px-4 py-2.5 rounded-lg text-xs font-medium border ${
                    localError || toast?.type === 'error'
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                      : 'bg-[#DCFCE7] border-[#BBF7D0] text-[#14532D]'
                  }`}
                >
                  {localError || toast?.message}
                </div>
              )}

              {resetMode ? (
                <form onSubmit={handleResetPassword} className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#14532D] inline-flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#16A34A]" />
                      <span>{t.auth.forgotPassword}</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setResetMode(false)}
                      className="text-xs text-[#6B7280] hover:text-[#1F2937]"
                    >
                      {t.auth.backToLogin}
                    </button>
                  </div>
                  <p className="text-xs text-[#6B7280] leading-relaxed">
                    {lang === 'ar'
                      ? 'أدخل بريدك الإلكتروني الحقيقي لاستلام رابط إعادة تعيين كلمة المرور. إذا كنت تستخدم بريداً داخلياً (مثل @1234.com)، سجل الدخول واستخدم خيار تغيير كلمة المرور من القائمة.'
                      : 'Enter your registered email to receive a reset link. If your account uses an internal login ID without a real inbox (e.g. @1234.com), sign in and use Change Password inside your dashboard.'}
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">{t.email}</label>
                    <input
                      type="text"
                      inputMode="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@yourcompany.qa"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg transition-colors"
                  >
                    {loading ? '...' : t.auth.sendResetEmail}
                  </button>
                </form>
              ) : !setupMode ? (
                <form onSubmit={handleLogin} className="space-y-3.5">
                  <div>
                    <h2 className="text-base font-bold text-[#1F2937]">
                      {portal === 'ADMIN' ? t.adminPortalLogin : t.staffPortalLogin}
                    </h2>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {portal === 'ADMIN'
                        ? lang === 'ar'
                          ? 'سجل الدخول بالبريد الإلكتروني أو اسم المستخدم.'
                          : 'Sign in with your Owner, Admin, Manager, or Cashier email or username.'
                        : lang === 'ar'
                        ? 'سجل الدخول باسم المستخدم الذي أنشأه المدير (بدون بريد إلكتروني).'
                        : 'Sign in with the login username/ID and password given by Owner/Admin.'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      {portal === 'ADMIN'
                        ? lang === 'ar'
                          ? 'البريد الإلكتروني / اسم المستخدم'
                          : 'Email / Username'
                        : t.auth.loginUsername}
                    </label>
                    <input
                      type="text"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={portal === 'ADMIN' ? 'owner@gmail.com or admin' : 'e.g. rony4821'}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[#374151]">{t.password}</label>
                      <button
                        type="button"
                        onClick={() => setResetMode(true)}
                        className="text-[11px] font-semibold text-[#16A34A] hover:text-[#14532D]"
                      >
                        {t.auth.forgotPassword}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 pe-10 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute inset-y-0 end-0 px-3 flex items-center text-[#6B7280] hover:text-[#1F2937]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{loading ? '...' : t.signIn}</span>
                  </button>

                  {ownerExists === false && portal === 'ADMIN' && (
                    <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#6B7280]">
                        Already created an Auth user (e.g. admin@1234.com)? Sign in above to link it, or:
                      </span>
                      <button
                        type="button"
                        onClick={() => setSetupMode(true)}
                        className="text-xs font-bold text-[#16A34A] hover:text-[#14532D] shrink-0"
                      >
                        Create First Owner
                      </button>
                    </div>
                  )}
                </form>
              ) : (
                <form onSubmit={handleCreateFirstOwner} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#14532D]">Create First Owner Account</h2>
                    <button
                      type="button"
                      onClick={() => setSetupMode(false)}
                      className="text-xs text-[#6B7280] hover:text-[#1F2937]"
                    >
                      Back to Sign In
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Owner Full Name (EN) *</label>
                      <input
                        required
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Mobile Phone *</label>
                      <input
                        required
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        placeholder="+974 ..."
                        className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Owner Email *</label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Password (min 6 chars) *</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Center Name (EN)</label>
                      <input
                        value={companyEn}
                        onChange={(e) => setCompanyEn(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Center Name (AR)</label>
                      <input
                        dir="rtl"
                        value={companyAr}
                        onChange={(e) => setCompanyAr(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg"
                  >
                    {loading ? '...' : 'Register Owner & Initialize Database'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
