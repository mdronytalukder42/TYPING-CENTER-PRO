import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  Building2,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';

export interface NavItemDef {
  key: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const SIDEBAR_MODULES: NavItemDef[] = [
  { key: 'dashboard', path: '/', icon: LayoutDashboard },
  { key: 'pos', path: '/pos', icon: ShoppingCart },
  { key: 'sales', path: '/sales', icon: TrendingUp },
  { key: 'invoices', path: '/invoices', icon: FileText },
  { key: 'customers', path: '/customers', icon: Users },
  { key: 'staff', path: '/staff', icon: UserCheck },
  { key: 'staffCash', path: '/staff-cash', icon: Wallet },
  { key: 'staffCards', path: '/staff-cards', icon: CreditCard },
  { key: 'onlinePayments', path: '/online-payments', icon: Globe },
  { key: 'cashTransfers', path: '/cash-transfers', icon: ArrowLeftRight },
  { key: 'income', path: '/income', icon: Receipt },
  { key: 'expenses', path: '/expenses', icon: TrendingDown },
  { key: 'services', path: '/services', icon: Briefcase },
  { key: 'applications', path: '/applications', icon: ClipboardList },
  { key: 'banks', path: '/banks', icon: Landmark },
  { key: 'reports', path: '/reports', icon: FileSpreadsheet },
  { key: 'performance', path: '/performance', icon: BarChart3 },
  { key: 'auditLogs', path: '/audit-logs', icon: History },
  { key: 'settings', path: '/settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    t,
    lang,
    toggleLang,
    signOut,
    canAccess,
    isSupabaseConfigured,
    connectionStatus,
    dataLoading,
    refreshData,
    toast,
    clearToast,
    passwordRecoveryMode,
    clearPasswordRecoveryMode,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const location = useLocation();

  const visibleModules = SIDEBAR_MODULES.filter((item) => canAccess(item.key));
  const currentModule =
    visibleModules.find((m) => m.path === location.pathname) ?? visibleModules[0];

  const renderSidebarLinks = (isMobile = false) => (
    <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
      {visibleModules.map((item) => {
        const Icon = item.icon;
        const label = t.nav[item.key as keyof typeof t.nav];
        return (
          <NavLink
            key={item.key}
            to={item.path}
            onClick={() => isMobile && setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#DCFCE7] text-[#14532D]'
                  : 'text-[#4B5563] hover:bg-[#F7FAF7] hover:text-[#1F2937]'
              }`
            }
            title={collapsed && !isMobile ? label : undefined}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#F7FAF7] text-[#1F2937]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-e border-[#E5E7EB] shrink-0 transition-[width] duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#E5E7EB]">
          {!collapsed ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <span className="font-bold text-sm text-[#14532D] truncate tracking-tight">
                {t.appTitle}
              </span>
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-[#16A34A] text-white flex items-center justify-center mx-auto">
              <Building2 className="w-4 h-4" />
            </div>
          )}
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F7FAF7] hover:text-[#1F2937]"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="mx-auto mt-2 p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F7FAF7] hover:text-[#1F2937]"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        {renderSidebarLinks(false)}

        <div className="p-3 border-t border-[#E5E7EB]">
          {!collapsed ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#1F2937] truncate">
                    {lang === 'ar' ? currentUser?.fullNameAr : currentUser?.fullName}
                  </div>
                  <div className="text-[11px] text-[#6B7280] truncate">
                    {currentUser ? t.roles[currentUser.role] : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPasswordModalOpen(true)}
                    className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#14532D] hover:bg-[#DCFCE7]"
                    title={t.auth.changePassword}
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={signOut}
                    className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                    title={t.signOut}
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(true)}
                className="w-full py-1.5 px-2.5 text-[11px] font-semibold text-[#14532D] bg-[#F7FAF7] hover:bg-[#DCFCE7] border border-[#E5E7EB] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>{t.auth.changePassword}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setPasswordModalOpen(true)}
                className="w-full flex justify-center p-1.5 rounded-lg text-[#6B7280] hover:text-[#14532D] hover:bg-[#DCFCE7]"
                title={t.auth.changePassword}
              >
                <KeyRound className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={signOut}
                className="w-full flex justify-center p-1.5 rounded-lg text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                title={t.signOut}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-e border-[#E5E7EB] z-10">
            <div className="h-16 flex items-center justify-between px-4 border-b border-[#E5E7EB]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#16A34A] text-white flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="font-bold text-sm text-[#14532D]">{t.appTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F7FAF7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarLinks(true)}
            <div className="p-3 border-t border-[#E5E7EB] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#1F2937] truncate">
                    {lang === 'ar' ? currentUser?.fullNameAr : currentUser?.fullName}
                  </div>
                  <div className="text-[11px] text-[#6B7280] truncate">
                    {currentUser ? t.roles[currentUser.role] : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                  title={t.signOut}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setPasswordModalOpen(true);
                }}
                className="w-full py-1.5 px-2.5 text-xs font-semibold text-[#14532D] bg-[#F7FAF7] hover:bg-[#DCFCE7] border border-[#E5E7EB] rounded-lg inline-flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>{t.auth.changePassword}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#4B5563] hover:bg-[#F7FAF7]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-[#14532D] whitespace-nowrap hidden sm:inline">
                {t.appTitle}
              </span>
              <span className="text-[#D1D5DB] hidden sm:inline">/</span>
              <span className="font-medium text-[#1F2937] truncate">
                {currentModule ? t.nav[currentModule.key as keyof typeof t.nav] : t.nav.dashboard}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Activity
                className={`w-3.5 h-3.5 ${
                  isSupabaseConfigured && connectionStatus.ok ? 'text-[#16A34A]' : 'text-[#F59E0B]'
                }`}
              />
              <span>{isSupabaseConfigured ? t.liveModeBanner : t.supabaseNotConfigured}</span>
            </span>

            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={dataLoading}
              className="p-1.5 rounded-lg text-[#4B5563] hover:bg-[#F7FAF7] hover:text-[#14532D] border border-[#E5E7EB]"
              title="Refresh Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin text-[#16A34A]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg text-[#14532D] bg-[#F7FAF7] hover:bg-[#DCFCE7] border border-[#E5E7EB] inline-flex items-center gap-1.5 text-xs font-semibold"
              title={t.auth.changePassword}
            >
              <KeyRound className="w-3.5 h-3.5 text-[#16A34A]" />
              <span className="hidden sm:inline">{t.auth.changePassword}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {t.language}
            </button>

            <button
              type="button"
              onClick={() => void signOut()}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
              title={t.signOut}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t.signOut}</span>
            </button>

            <NavLink
              to="/pos"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.pos}
            </NavLink>
          </div>
        </header>

        {/* Toast Feedback */}
        {toast && (
          <div className="fixed bottom-5 end-5 z-50 max-w-sm no-print">
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-md text-sm font-medium bg-white ${
                toast.type === 'error'
                  ? 'border-[#FCA5A5] text-[#DC2626]'
                  : 'border-[#BBF7D0] text-[#14532D]'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={clearToast}
                className="text-[#6B7280] hover:text-[#1F2937]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      <ChangePasswordModal
        open={passwordModalOpen || passwordRecoveryMode}
        initialForgotMode={passwordRecoveryMode}
        onClose={() => {
          setPasswordModalOpen(false);
          clearPasswordRecoveryMode();
        }}
      />
    </div>
  );
};
