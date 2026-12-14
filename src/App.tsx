import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AppProvider, useApp } from './context/AppContext';
import { AuditLogsPage, SettingsPage } from './pages/AuditAndSettingsPage';
import { ApplicationTrackingPage, BankAccountsPage } from './pages/BankAndApplicationsPage';
import { CashTransfersPage } from './pages/CashTransfersPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExpenseManagementPage, IncomeManagementPage } from './pages/IncomeAndExpensesPage';
import { LoginPage } from './pages/LoginPage';
import { PosPage } from './pages/PosPage';
import { FinancialReportsPage, StaffPerformancePage } from './pages/ReportsAndAnalyticsPage';
import { InvoicesPage, SalesManagementPage } from './pages/SalesAndInvoicesPages';
import { ServicesPage } from './pages/ServicesPage';
import { OnlinePaymentsPage, StaffCardsPage } from './pages/StaffCardsAndOnlinePage';
import { StaffCashPage } from './pages/StaffCashPage';
import { StaffManagementPage } from './pages/StaffManagementPage';

const ProtectedRoute: React.FC<{ moduleKey: string; children: React.ReactNode }> = ({
  moduleKey,
  children,
}) => {
  const { canAccess } = useApp();
  if (!canAccess(moduleKey)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { currentUser, authLoading, t } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7FAF7] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-10 h-10 rounded-xl bg-[#16A34A] text-white font-bold flex items-center justify-center animate-pulse mb-3">
          TC
        </div>
        <div className="text-sm font-bold text-[#14532D]">{t.appTitle}</div>
        <div className="text-xs text-[#6B7280] mt-1">Connecting to Supabase...</div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<ProtectedRoute moduleKey="dashboard"><DashboardPage /></ProtectedRoute>} />
        <Route path="/pos" element={<ProtectedRoute moduleKey="pos"><PosPage /></ProtectedRoute>} />
        <Route path="/sales" element={<ProtectedRoute moduleKey="sales"><SalesManagementPage /></ProtectedRoute>} />
        <Route path="/invoices" element={<ProtectedRoute moduleKey="invoices"><InvoicesPage /></ProtectedRoute>} />
        <Route path="/customers" element={<ProtectedRoute moduleKey="customers"><CustomersPage /></ProtectedRoute>} />
        <Route path="/staff" element={<ProtectedRoute moduleKey="staff"><StaffManagementPage /></ProtectedRoute>} />
        <Route path="/staff-cash" element={<ProtectedRoute moduleKey="staffCash"><StaffCashPage /></ProtectedRoute>} />
        <Route path="/staff-cards" element={<ProtectedRoute moduleKey="staffCards"><StaffCardsPage /></ProtectedRoute>} />
        <Route path="/online-payments" element={<ProtectedRoute moduleKey="onlinePayments"><OnlinePaymentsPage /></ProtectedRoute>} />
        <Route path="/cash-transfers" element={<ProtectedRoute moduleKey="cashTransfers"><CashTransfersPage /></ProtectedRoute>} />
        <Route path="/income" element={<ProtectedRoute moduleKey="income"><IncomeManagementPage /></ProtectedRoute>} />
        <Route path="/expenses" element={<ProtectedRoute moduleKey="expenses"><ExpenseManagementPage /></ProtectedRoute>} />
        <Route path="/services" element={<ProtectedRoute moduleKey="services"><ServicesPage /></ProtectedRoute>} />
        <Route path="/applications" element={<ProtectedRoute moduleKey="applications"><ApplicationTrackingPage /></ProtectedRoute>} />
        <Route path="/banks" element={<ProtectedRoute moduleKey="banks"><BankAccountsPage /></ProtectedRoute>} />
        <Route path="/reports" element={<ProtectedRoute moduleKey="reports"><FinancialReportsPage /></ProtectedRoute>} />
        <Route path="/performance" element={<ProtectedRoute moduleKey="performance"><StaffPerformancePage /></ProtectedRoute>} />
        <Route path="/audit-logs" element={<ProtectedRoute moduleKey="auditLogs"><AuditLogsPage /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute moduleKey="settings"><SettingsPage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
};

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AppProvider>
  );
}
