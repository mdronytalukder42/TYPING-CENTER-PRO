import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { PageHeader, StatCard, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { formatDateTime, formatQAR, isSameDay } from '../utils/formatters';

const CHART_COLORS = ['#16A34A', '#14532D', '#22C55E', '#86EFAC', '#F59E0B', '#6B7280'];

export const DashboardPage: React.FC = () => {
  const { db, currentUser, t, lang } = useApp();
  const navigate = useNavigate();

  if (!currentUser) return null;

  if (currentUser.role === 'STAFF') {
    return <StaffPersonalDashboard onNavigate={navigate} />;
  }

  return <OwnerBusinessDashboard onNavigate={navigate} />;
};

const OwnerBusinessDashboard: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => {
  const { db, t, lang } = useApp();
  const todayStr = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const activeInvoices = db.invoices.filter((i) => i.status !== 'Refunded' && i.status !== 'Cancelled');
    const todayInvoices = activeInvoices.filter((i) => isSameDay(i.invoiceDate, todayStr));

    const todaySales = todayInvoices.reduce((s, i) => s + i.totalAmount, 0);
    const todayServiceRevenue = todayInvoices.reduce(
      (s, i) => s + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount),
      0
    );
    const govFeesCollected = activeInvoices.reduce((s, i) => s + i.subtotalGovFee, 0);
    const totalServiceRevenue = activeInvoices.reduce(
      (s, i) => s + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount),
      0
    );

    const todayExpenses = db.expenses
      .filter((e) => e.approvalStatus === 'Approved' && isSameDay(e.expenseDate, todayStr))
      .reduce((s, e) => s + e.amount, 0);

    const totalApprovedExpenses = db.expenses
      .filter((e) => e.approvalStatus === 'Approved')
      .reduce((s, e) => s + e.amount, 0);

    const extraIncomes = db.incomes
      .filter((inc) => inc.status === 'Posted' && !inc.relatedInvoiceId)
      .reduce((s, inc) => s + inc.amount, 0);

    const activeApplications = db.applications.filter(
      (a) => a.status !== 'Cancelled' && a.status !== 'Rejected'
    );
    const standaloneApps = activeApplications.filter((a) => !a.relatedInvoiceId);
    const visaProfit = standaloneApps.reduce(
      (s, a) => s + (a.agreedAmount - (a.govCharge ?? 0)),
      0
    );
    const visaProfitPaid = standaloneApps
      .filter((a) => a.paymentStatus === 'Paid')
      .reduce((s, a) => s + (a.agreedAmount - (a.govCharge ?? 0)), 0);

    // Rule M: Profit is earned service revenue + extra income + standalone Visa/application profit - approved operating expenses
    const estimatedNetProfit = totalServiceRevenue + extraIncomes + visaProfit - totalApprovedExpenses;

    const totalCashInHand = db.cashAccounts.reduce((s, c) => s + c.currentBalance, 0);
    const staffCashOutstanding = db.cashAccounts
      .filter((c) => c.ownerType === 'STAFF')
      .reduce((s, c) => s + c.currentBalance, 0);
    const totalBankBalance = db.bankAccounts.reduce((s, b) => s + b.currentBalance, 0);
    const customerDue = activeInvoices.reduce((s, i) => s + i.dueAmount, 0);

    const staffCardReimbursementDue = db.onlinePayments
      .filter((o) => o.isReimbursableToStaff && !o.isReimbursed && o.paymentStatus === 'Successful')
      .reduce((s, o) => s + o.paymentAmount, 0);

    const totalOnlinePayments = db.onlinePayments
      .filter((o) => o.paymentStatus === 'Successful')
      .reduce((s, o) => s + o.paymentAmount, 0);

    const pendingApplications = activeApplications.filter((a) =>
      ['New Request', 'Processing', 'Submitted'].includes(a.status)
    ).length;

    return {
      todaySales,
      todayServiceRevenue,
      govFeesCollected,
      todayExpenses,
      estimatedNetProfit,
      visaProfit,
      visaProfitPaid,
      visaAppCount: standaloneApps.length,
      totalCashInHand,
      totalBankBalance,
      customerDue,
      staffCashOutstanding,
      staffCardReimbursementDue,
      totalOnlinePayments,
      totalInvoices: activeInvoices.length,
      pendingApplications,
    };
  }, [db, todayStr]);

  // Charts derived strictly from actual records
  const dailySalesData = useMemo(() => {
    const map = new Map<string, { day: string; sales: number; revenue: number; govFee: number }>();
    db.invoices
      .filter((i) => i.status !== 'Refunded' && i.status !== 'Cancelled')
      .forEach((inv) => {
        const day = inv.invoiceDate.slice(0, 10);
        const cur = map.get(day) ?? { day, sales: 0, revenue: 0, govFee: 0 };
        cur.sales += inv.totalAmount;
        cur.govFee += inv.subtotalGovFee;
        cur.revenue += Math.max(0, inv.subtotalServiceCharge + inv.subtotalAdditionalCharge - inv.totalDiscount);
        map.set(day, cur);
      });
    return Array.from(map.values()).sort((a, b) => a.day.localeCompare(b.day));
  }, [db.invoices]);

  const monthlyRevenueData = useMemo(() => {
    const map = new Map<string, { month: string; serviceRevenue: number; expenses: number }>();
    db.invoices
      .filter((i) => i.status !== 'Refunded' && i.status !== 'Cancelled')
      .forEach((inv) => {
        const m = inv.invoiceDate.slice(0, 7);
        const cur = map.get(m) ?? { month: m, serviceRevenue: 0, expenses: 0 };
        cur.serviceRevenue += Math.max(0, inv.subtotalServiceCharge + inv.subtotalAdditionalCharge - inv.totalDiscount);
        map.set(m, cur);
      });
    db.expenses
      .filter((e) => e.approvalStatus === 'Approved')
      .forEach((exp) => {
        const m = exp.expenseDate.slice(0, 7);
        const cur = map.get(m) ?? { month: m, serviceRevenue: 0, expenses: 0 };
        cur.expenses += exp.amount;
        map.set(m, cur);
      });
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [db.invoices, db.expenses]);

  const expenseChartData = useMemo(() => {
    const map = new Map<string, number>();
    db.expenses
      .filter((e) => e.approvalStatus === 'Approved')
      .forEach((e) => map.set(e.category, (map.get(e.category) ?? 0) + e.amount));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [db.expenses]);

  const staffPerfData = useMemo(() => {
    return db.staff
      .filter((s) => s.status === 'Active')
      .map((s) => {
        const invs = db.invoices.filter(
          (i) => i.assignedStaffId === s.id && i.status !== 'Refunded' && i.status !== 'Cancelled'
        );
        const sales = invs.reduce((acc, i) => acc + i.totalAmount, 0);
        const revenue = invs.reduce(
          (acc, i) => acc + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount),
          0
        );
        return {
          name: s.fullName.split(' ')[0],
          fullName: lang === 'ar' ? s.fullNameAr : s.fullName,
          sales,
          revenue,
          count: invs.length,
        };
      })
      .sort((a, b) => b.sales - a.sales);
  }, [db.staff, db.invoices, lang]);

  const paymentMethodData = useMemo(() => {
    const map = new Map<string, number>();
    db.payments
      .filter((p) => p.status === 'Completed')
      .forEach((p) => map.set(p.paymentMethod, (map.get(p.paymentMethod) ?? 0) + p.amount));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [db.payments]);

  const categoryBreakdownData = useMemo(() => {
    const activeInvoiceIds = new Set(
      db.invoices
        .filter((i) => i.status !== 'Refunded' && i.status !== 'Cancelled')
        .map((i) => i.id)
    );
    const map = new Map<string, number>();
    db.invoiceItems.forEach((item) => {
      if (!activeInvoiceIds.has(item.invoiceId)) return;
      const cat = db.serviceCategories.find((c) => c.id === item.categoryId);
      const label = cat ? (lang === 'ar' ? cat.nameAr : cat.nameEn) : 'Other';
      map.set(label, (map.get(label) ?? 0) + item.lineTotal);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [db.invoices, db.invoiceItems, db.serviceCategories, lang]);

  const pendingTransfers = db.cashTransfers.filter((tr) => tr.status === 'Pending');
  const pendingExpenses = db.expenses.filter((ex) => ex.approvalStatus === 'Pending');
  const dueInvoices = db.invoices.filter(
    (inv) => inv.dueAmount > 0 && inv.status !== 'Refunded' && inv.status !== 'Cancelled'
  );
  const highCashAlerts = db.cashAccounts.filter(
    (ca) => ca.ownerType === 'STAFF' && ca.currentBalance > db.settings.defaultCashShortageThreshold
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.nav.dashboard}
        subtitle={
          lang === 'ar'
            ? 'نظرة مالية وتشغيلية شاملة محسوبة مباشرة من السجلات المحاسبية'
            : 'Real-time financial & operational metrics calculated strictly from posted ledger records'
        }
        actions={
          <button
            type="button"
            onClick={() => onNavigate('/pos')}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg"
          >
            + {t.nav.pos}
          </button>
        }
      />

      {/* 13 Executive KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
        <StatCard label={t.kpi.todaySales} value={formatQAR(metrics.todaySales)} tone="green" onClick={() => onNavigate('/sales')} />
        <StatCard label={t.kpi.todayServiceRevenue} value={formatQAR(metrics.todayServiceRevenue)} tone="green" />
        <StatCard label={t.kpi.govFeesCollected} value={formatQAR(metrics.govFeesCollected)} />
        <StatCard label={t.kpi.todayExpenses} value={formatQAR(metrics.todayExpenses)} tone="warning" onClick={() => onNavigate('/expenses')} />
        <StatCard
          label={t.kpi.estimatedNetProfit}
          value={formatQAR(metrics.estimatedNetProfit)}
          tone={metrics.estimatedNetProfit >= 0 ? 'green' : 'danger'}
          subtext={
            lang === 'ar'
              ? 'الإيراد + أرباح التأشيرات − المصروفات'
              : 'Service Rev + Visa Profit − Expenses'
          }
        />
        <StatCard
          label={t.kpi.visaProfit}
          value={formatQAR(metrics.visaProfit)}
          tone={metrics.visaProfit >= 0 ? 'green' : 'danger'}
          subtext={
            lang === 'ar'
              ? `مدفوع: ${formatQAR(metrics.visaProfitPaid)} · ${metrics.visaAppCount} معاملات`
              : `Paid: ${formatQAR(metrics.visaProfitPaid)} · ${metrics.visaAppCount} apps`
          }
          onClick={() => onNavigate('/applications')}
        />
        <StatCard label={t.kpi.totalCashInHand} value={formatQAR(metrics.totalCashInHand)} onClick={() => onNavigate('/staff-cash')} />
        <StatCard label={t.kpi.totalBankBalance} value={formatQAR(metrics.totalBankBalance)} onClick={() => onNavigate('/banks')} />
        <StatCard
          label={t.kpi.customerDue}
          value={formatQAR(metrics.customerDue)}
          tone={metrics.customerDue > 0 ? 'danger' : 'default'}
          onClick={() => onNavigate('/invoices')}
        />
        <StatCard label={t.kpi.staffCashOutstanding} value={formatQAR(metrics.staffCashOutstanding)} onClick={() => onNavigate('/staff-cash')} />
        <StatCard
          label={t.kpi.staffCardReimbursementDue}
          value={formatQAR(metrics.staffCardReimbursementDue)}
          tone={metrics.staffCardReimbursementDue > 0 ? 'warning' : 'default'}
          onClick={() => onNavigate('/staff-cards')}
        />
        <StatCard label={t.kpi.totalOnlinePayments} value={formatQAR(metrics.totalOnlinePayments)} onClick={() => onNavigate('/online-payments')} />
        <StatCard label={t.kpi.totalInvoices} value={String(metrics.totalInvoices)} onClick={() => onNavigate('/invoices')} />
        <StatCard label={t.kpi.pendingApplications} value={String(metrics.pendingApplications)} onClick={() => onNavigate('/applications')} />
      </div>

      {/* Empty / First-Time Onboarding Helper */}
      {(db.services.length === 0 || db.customers.length === 0 || db.invoices.length === 0) && (
        <div className="bg-white border border-[#BBF7D0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[#14532D]">
              {lang === 'ar' ? 'قاعدة البيانات جاهزة للبدء' : 'Fresh Workspace Ready'}
            </div>
            <p className="text-xs text-[#4B5563] mt-0.5">
              {lang === 'ar'
                ? 'أضف الخدمات والموظفين والعملاء والحسابات البنكية أو قم باستيرادها عبر ملف Excel للبدء.'
                : 'Add or import your Services, Staff, Customers, and Bank Accounts to start issuing live invoices.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button type="button" onClick={() => onNavigate('/services')} className="px-3 py-1.5 text-xs font-semibold bg-[#DCFCE7] text-[#14532D] rounded-lg">+ Services ({db.services.length})</button>
            <button type="button" onClick={() => onNavigate('/staff')} className="px-3 py-1.5 text-xs font-semibold bg-[#DCFCE7] text-[#14532D] rounded-lg">+ Staff ({db.staff.length})</button>
            <button type="button" onClick={() => onNavigate('/customers')} className="px-3 py-1.5 text-xs font-semibold bg-[#DCFCE7] text-[#14532D] rounded-lg">+ Customers ({db.customers.length})</button>
            <button type="button" onClick={() => onNavigate('/banks')} className="px-3 py-1.5 text-xs font-semibold bg-[#DCFCE7] text-[#14532D] rounded-lg">+ Banks ({db.bankAccounts.length})</button>
          </div>
        </div>
      )}

      {/* Operational Alerts Row */}
      {(pendingTransfers.length > 0 || pendingExpenses.length > 0 || dueInvoices.length > 0 || highCashAlerts.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(pendingTransfers.length > 0 || pendingExpenses.length > 0) && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold text-[#1F2937]">
                  {lang === 'ar' ? 'موافقات معلقة' : 'Pending Approvals'}
                </h3>
                <span className="text-xs font-semibold text-[#D97706] font-mono-num">
                  {pendingTransfers.length + pendingExpenses.length}
                </span>
              </div>
              <div className="space-y-2 text-xs text-[#4B5563]">
                {pendingTransfers.map((tr) => (
                  <div key={tr.id} className="flex items-center justify-between py-1 border-b border-[#F3F4F6] last:border-0">
                    <span>Transfer {tr.transferCode}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/cash-transfers')}
                      className="font-semibold text-[#16A34A] hover:underline font-mono-num"
                    >
                      {formatQAR(tr.amount)} →
                    </button>
                  </div>
                ))}
                {pendingExpenses.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between py-1 border-b border-[#F3F4F6] last:border-0">
                    <span>Expense {ex.referenceNumber}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/expenses')}
                      className="font-semibold text-[#16A34A] hover:underline font-mono-num"
                    >
                      {formatQAR(ex.amount)} →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {dueInvoices.length > 0 && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold text-[#1F2937]">
                  {lang === 'ar' ? 'تنبيهات ذمم العملاء' : 'Pending Payment Alerts'}
                </h3>
                <span className="text-xs font-semibold text-[#DC2626] font-mono-num">{dueInvoices.length}</span>
              </div>
              <div className="space-y-2 text-xs text-[#4B5563]">
                {dueInvoices.slice(0, 4).map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between py-1 border-b border-[#F3F4F6] last:border-0">
                    <span className="truncate">{inv.invoiceNumber} · {inv.customerName}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/invoices')}
                      className="font-semibold text-[#DC2626] hover:underline font-mono-num shrink-0"
                    >
                      {formatQAR(inv.dueAmount)}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-[#1F2937]">
                {lang === 'ar' ? 'مراقبة حدود النقد والعهد' : 'Cash Control & Shortage Alerts'}
              </h3>
              <AlertTriangle className="w-4 h-4 text-[#16A34A]" />
            </div>
            {highCashAlerts.length === 0 ? (
              <p className="text-xs text-[#6B7280]">
                {lang === 'ar'
                  ? 'جميع أرصدة عهد الموظفين ضمن الحد المسموح ولا يوجد عجز نقدي.'
                  : 'All staff cash balances are healthy and within configured handover thresholds.'}
              </p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {highCashAlerts.map((ca) => (
                  <div key={ca.id} className="flex justify-between text-[#B45309]">
                    <span>{ca.accountName}</span>
                    <span className="font-mono-num font-semibold">{formatQAR(ca.currentBalance)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6 Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#1F2937] mb-4">
            {lang === 'ar' ? 'المبيعات اليومية والرسوم الحكومية' : 'Daily Sales vs. Earned Revenue'}
          </h3>
          {dailySalesData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#6B7280] bg-[#F7FAF7] rounded-lg border border-dashed border-[#E5E7EB]">
              {t.noDataChart}
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySalesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip />
                  <Bar dataKey="sales" name="Total Sales (QAR)" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="revenue" name="Service Revenue (QAR)" fill="#14532D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#1F2937] mb-4">
            {lang === 'ar' ? 'الإيرادات الشهرية مقابل المصروفات' : 'Monthly Revenue vs. Expenses'}
          </h3>
          {monthlyRevenueData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#6B7280] bg-[#F7FAF7] rounded-lg border border-dashed border-[#E5E7EB]">
              {t.noDataChart}
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyRevenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="serviceRevenue" name="Service Revenue" stroke="#16A34A" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#DC2626" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#1F2937] mb-4">
            {lang === 'ar' ? 'أداء مبيعات الموظفين' : 'Staff Performance Chart'}
          </h3>
          {staffPerfData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#6B7280] bg-[#F7FAF7] rounded-lg border border-dashed border-[#E5E7EB]">
              {t.noDataChart}
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={staffPerfData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip />
                  <Bar dataKey="sales" name="Total Sales (QAR)" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="revenue" name="Service Revenue (QAR)" fill="#86EFAC" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#1F2937] mb-4">
            {lang === 'ar' ? 'توزيع المصروفات' : 'Expense Breakdown'}
          </h3>
          {expenseChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#6B7280] bg-[#F7FAF7] rounded-lg border border-dashed border-[#E5E7EB]">
              {t.noDataChart}
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={expenseChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip />
                  <Bar dataKey="value" name="QAR" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#1F2937] mb-4">
            {lang === 'ar' ? 'توزيع طرق الدفع' : 'Payment Method Breakdown'}
          </h3>
          {paymentMethodData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#6B7280] bg-[#F7FAF7] rounded-lg border border-dashed border-[#E5E7EB]">
              {t.noDataChart}
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={paymentMethodData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                    {paymentMethodData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#1F2937] mb-4">
            {lang === 'ar' ? 'توزيع فئات الخدمات' : 'Service Category Breakdown'}
          </h3>
          {categoryBreakdownData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#6B7280] bg-[#F7FAF7] rounded-lg border border-dashed border-[#E5E7EB]">
              {t.noDataChart}
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryBreakdownData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                    {categoryBreakdownData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Tables: Recent Invoices, Recent Cash Transactions, Staff Ranking */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1F2937]">
              {lang === 'ar' ? 'أحدث الفواتير' : 'Recent Invoices'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('/invoices')}
              className="text-xs font-semibold text-[#16A34A] hover:underline inline-flex items-center gap-1"
            >
              <span>{t.view}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5 font-semibold">Invoice #</th>
                  <th className="text-start px-4 py-2.5 font-semibold">Customer</th>
                  <th className="text-end px-4 py-2.5 font-semibold">Total</th>
                  <th className="text-end px-4 py-2.5 font-semibold">Due</th>
                  <th className="text-start px-4 py-2.5 font-semibold">{t.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {db.invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-xs text-[#6B7280]">
                      {t.noDataChart}
                    </td>
                  </tr>
                ) : (
                  db.invoices.slice(0, 6).map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#F7FAF7]/60">
                      <td className="px-4 py-2.5 font-mono-num font-semibold text-[#14532D]">{inv.invoiceNumber}</td>
                      <td className="px-4 py-2.5 text-[#1F2937]">{inv.customerName}</td>
                      <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(inv.totalAmount)}</td>
                      <td className="px-4 py-2.5 text-end font-mono-num text-[#DC2626]">{formatQAR(inv.dueAmount)}</td>
                      <td className="px-4 py-2.5"><StatusLabel status={inv.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1F2937]">
              {lang === 'ar' ? 'ترتيب مبيعات الموظفين' : 'Staff Sales Ranking'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('/performance')}
              className="text-xs font-semibold text-[#16A34A] hover:underline"
            >
              {t.view}
            </button>
          </div>
          <div className="divide-y divide-[#E5E7EB]">
            {staffPerfData.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#6B7280]">{t.noDataChart}</div>
            ) : (
              staffPerfData.map((row, index) => (
                <div key={row.fullName} className="px-4 py-3 flex items-center justify-between text-sm">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1F2937] truncate">
                      {index + 1}. {row.fullName}
                    </div>
                    <div className="text-xs text-[#6B7280] font-mono-num">
                      {row.count} invoices · Rev {formatQAR(row.revenue)}
                    </div>
                  </div>
                  <div className="font-mono-num font-bold text-[#14532D] shrink-0">
                    {formatQAR(row.sales)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Cash Transactions */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#1F2937]">
            {lang === 'ar' ? 'أحدث الحركات المالية' : 'Recent Ledger Transactions'}
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('/staff-cash')}
            className="text-xs font-semibold text-[#16A34A] hover:underline"
          >
            {t.view}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-2.5 font-semibold">{t.reference}</th>
                <th className="text-start px-4 py-2.5 font-semibold">{t.date}</th>
                <th className="text-start px-4 py-2.5 font-semibold">Type</th>
                <th className="text-start px-4 py-2.5 font-semibold">Reason</th>
                <th className="text-end px-4 py-2.5 font-semibold">{t.amount}</th>
                <th className="text-end px-4 py-2.5 font-semibold">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {db.cashTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-xs text-[#6B7280]">
                    {t.noDataChart}
                  </td>
                </tr>
              ) : (
                db.cashTransactions.slice(0, 7).map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F7FAF7]/60">
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{tx.referenceNumber}</td>
                    <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(tx.transactionDate, lang)}</td>
                    <td className="px-4 py-2.5 text-xs text-[#1F2937]">{tx.transactionType}</td>
                    <td className="px-4 py-2.5 text-xs text-[#4B5563] max-w-xs truncate">{tx.reason}</td>
                    <td
                      className={`px-4 py-2.5 text-end font-mono-num font-semibold ${
                        tx.direction === 'IN' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {tx.direction === 'IN' ? '+' : '-'} {formatQAR(tx.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(tx.balanceAfter)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const StaffPersonalDashboard: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => {
  const { db, currentUser, t, lang } = useApp();
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'month'>('all');
  const [activeTab, setActiveTab] = useState<
    'cash' | 'customers' | 'online' | 'cards' | 'handovers' | 'expenses' | 'settlements'
  >('cash');

  const staffId = currentUser?.staffId;
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);

  const matchDate = (iso: string) => {
    if (dateFilter === 'today') return isSameDay(iso, todayStr);
    if (dateFilter === 'month') return iso.slice(0, 7) === monthStr;
    return true;
  };

  const myCashAccount = db.cashAccounts.find((c) => c.staffId === staffId);
  const myCashTxs = db.cashTransactions.filter(
    (tx) => tx.staffId === staffId && matchDate(tx.transactionDate)
  );
  const myPayments = db.payments.filter(
    (p) => p.collectedByStaffId === staffId && matchDate(p.paymentDate)
  );
  const myOnlinePayments = db.onlinePayments.filter(
    (o) => o.assignedStaffId === staffId && matchDate(o.paymentDate)
  );
  const myCards = db.staffCards.filter((c) => c.assignedStaffId === staffId);
  const myHandovers = db.cashTransfers.filter(
    (tr) =>
      (tr.fromAccountId === myCashAccount?.id || tr.toAccountId === myCashAccount?.id) &&
      matchDate(tr.transferDate)
  );
  const myExpenses = db.expenses.filter(
    (e) => e.staffId === staffId && matchDate(e.expenseDate)
  );
  const myPendingSettlements = db.onlinePayments.filter(
    (o) =>
      o.assignedStaffId === staffId &&
      o.isReimbursableToStaff &&
      !o.isReimbursed &&
      o.paymentStatus === 'Successful'
  );

  const cancelledInvoiceIds = useMemo(
    () =>
      new Set(
        db.invoices
          .filter((i) => i.status === 'Cancelled' || i.status === 'Refunded')
          .map((i) => i.id)
      ),
    [db.invoices]
  );

  const myGrossCashSales = myCashTxs
    .filter(
      (tx) =>
        tx.transactionType === 'CASH_SALES' &&
        tx.status === 'Posted' &&
        !(tx.relatedInvoiceId && cancelledInvoiceIds.has(tx.relatedInvoiceId))
    )
    .reduce((s, tx) => s + tx.amount, 0);
  const myInvoiceCashRefunds = myCashTxs
    .filter(
      (tx) =>
        tx.transactionType === 'CASH_REFUND' &&
        tx.status === 'Posted' &&
        !tx.referenceNumber.startsWith('APP-DEL-') &&
        !(tx.relatedInvoiceId && cancelledInvoiceIds.has(tx.relatedInvoiceId))
    )
    .reduce((s, tx) => s + tx.amount, 0);
  const myCashSales = Math.max(0, myGrossCashSales - myInvoiceCashRefunds);
  const myTotalOnline = myOnlinePayments
    .filter((o) => o.paymentStatus === 'Successful')
    .reduce((s, o) => s + o.paymentAmount, 0);
  const myExpensesTotal = myExpenses
    .filter((e) => e.approvalStatus === 'Approved')
    .reduce((s, e) => s + e.amount, 0);
  const myCashSubmitted = myHandovers
    .filter((tr) => tr.fromAccountId === myCashAccount?.id && tr.status === 'Completed')
    .reduce((s, tr) => s + tr.amount, 0);
  const myPendingSettlementAmount = myPendingSettlements.reduce((s, o) => s + o.paymentAmount, 0);
  const myGrossDueCollection = myCashTxs
    .filter(
      (tx) =>
        tx.transactionType === 'CASH_RECEIVED' &&
        tx.status === 'Posted' &&
        !(tx.relatedInvoiceId && cancelledInvoiceIds.has(tx.relatedInvoiceId))
    )
    .reduce((s, tx) => s + tx.amount, 0);
  const myAppCashRefunds = myCashTxs
    .filter(
      (tx) =>
        tx.transactionType === 'CASH_REFUND' &&
        tx.status === 'Posted' &&
        tx.referenceNumber.startsWith('APP-DEL-')
    )
    .reduce((s, tx) => s + tx.amount, 0);
  const myDueCollection = Math.max(0, myGrossDueCollection - myAppCashRefunds);
  const myVisaApps = db.applications.filter(
    (a) =>
      a.assignedStaffId === staffId &&
      a.status !== 'Cancelled' &&
      a.status !== 'Rejected' &&
      !a.relatedInvoiceId &&
      matchDate(a.submissionDate)
  );
  const myVisaProfit = myVisaApps.reduce(
    (s, a) => s + (a.agreedAmount - (a.govCharge ?? 0)),
    0
  );
  const myVisaProfitPaid = myVisaApps
    .filter((a) => a.paymentStatus === 'Paid')
    .reduce((s, a) => s + (a.agreedAmount - (a.govCharge ?? 0)), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${lang === 'ar' ? 'لوحة الموظف الشخصية' : 'Personal Staff Dashboard'} · ${
          lang === 'ar' ? currentUser?.fullNameAr : currentUser?.fullName
        }`}
        subtitle={
          lang === 'ar'
            ? 'تعرض بياناتك المالية الشخصية فقط — العهدة النقدية والمبيعات والبطاقات والتسويات'
            : 'Strictly isolated personal ledger showing only your cash, customer collections, cards, and settlements'
        }
        actions={
          <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
            {(['all', 'today', 'month'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setDateFilter(f)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  dateFilter === f
                    ? 'bg-[#16A34A] text-white'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                {f === 'all' ? t.all : f === 'today' ? 'Today' : 'This Month'}
              </button>
            ))}
          </div>
        }
      />

      {/* 9 Personal KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <StatCard label={t.staffKpi.myCashInHand} value={formatQAR(myCashAccount?.currentBalance ?? 0)} tone="green" />
        <StatCard
          label={t.staffKpi.myVisaProfit}
          value={formatQAR(myVisaProfit)}
          tone={myVisaProfit >= 0 ? 'green' : 'danger'}
          subtext={
            lang === 'ar'
              ? `مدفوع: ${formatQAR(myVisaProfitPaid)} · ${myVisaApps.length} معاملات`
              : `Paid: ${formatQAR(myVisaProfitPaid)} · ${myVisaApps.length} apps`
          }
          onClick={() => onNavigate('/applications')}
        />
        <StatCard label={t.staffKpi.myTotalCashSales} value={formatQAR(myCashSales)} />
        <StatCard label={t.staffKpi.myOnlinePayments} value={formatQAR(myTotalOnline)} />
        <StatCard label={t.staffKpi.myCardUsage} value={`${myCards.length} Cards · ${formatQAR(myTotalOnline)}`} />
        <StatCard label={t.staffKpi.myExpenses} value={formatQAR(myExpensesTotal)} tone="warning" />
        <StatCard label={t.staffKpi.myCashSubmitted} value={formatQAR(myCashSubmitted)} />
        <StatCard label={t.staffKpi.myPendingSettlement} value={formatQAR(myPendingSettlementAmount)} tone={myPendingSettlementAmount > 0 ? 'warning' : 'default'} />
        <StatCard label={t.staffKpi.myCustomerDueCollection} value={formatQAR(myDueCollection)} />
      </div>

      {/* 7 Personal Transaction Tabs */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E7EB] flex flex-wrap gap-1.5">
          {(
            [
              ['cash', '1. My Cash Transactions'],
              ['customers', '2. My Customer Payments'],
              ['online', '3. My Online Payments'],
              ['cards', '4. My Card Usage'],
              ['handovers', '5. My Cash Handovers'],
              ['expenses', '6. My Expenses'],
              ['settlements', '7. My Pending Settlements'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === key
                  ? 'bg-[#DCFCE7] text-[#14532D]'
                  : 'text-[#6B7280] hover:bg-[#F7FAF7] hover:text-[#1F2937]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {activeTab === 'cash' && (
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5">Ref</th>
                  <th className="text-start px-4 py-2.5">Date</th>
                  <th className="text-start px-4 py-2.5">Type</th>
                  <th className="text-start px-4 py-2.5">Reason</th>
                  <th className="text-end px-4 py-2.5">Amount</th>
                  <th className="text-end px-4 py-2.5">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {myCashTxs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{tx.referenceNumber}</td>
                    <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(tx.transactionDate, lang)}</td>
                    <td className="px-4 py-2.5 text-xs">{tx.transactionType}</td>
                    <td className="px-4 py-2.5 text-xs text-[#4B5563]">{tx.reason}</td>
                    <td className={`px-4 py-2.5 text-end font-mono-num font-semibold ${tx.direction === 'IN' ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {tx.direction === 'IN' ? '+' : '-'} {formatQAR(tx.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(tx.balanceAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'customers' && (
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5">Ref</th>
                  <th className="text-start px-4 py-2.5">Customer</th>
                  <th className="text-start px-4 py-2.5">Method</th>
                  <th className="text-start px-4 py-2.5">Date</th>
                  <th className="text-end px-4 py-2.5">Amount</th>
                  <th className="text-start px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {myPayments.map((p) => {
                  const cust = db.customers.find((c) => c.id === p.customerId);
                  const isRefunded = p.status !== 'Completed';
                  return (
                    <tr key={p.id} className={isRefunded ? 'opacity-65' : undefined}>
                      <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{p.referenceNumber}</td>
                      <td className="px-4 py-2.5">{cust?.fullName ?? 'Customer'}</td>
                      <td className="px-4 py-2.5 text-xs">{p.paymentMethod}</td>
                      <td className="px-4 py-2.5 text-xs text-[#6B7280]">{formatDateTime(p.paymentDate, lang)}</td>
                      <td
                        className={`px-4 py-2.5 text-end font-mono-num font-semibold ${
                          isRefunded ? 'text-[#DC2626] line-through' : 'text-[#16A34A]'
                        }`}
                      >
                        {formatQAR(p.amount)}
                      </td>
                      <td className="px-4 py-2.5"><StatusLabel status={p.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeTab === 'online' && (
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5">Ref</th>
                  <th className="text-start px-4 py-2.5">Customer</th>
                  <th className="text-start px-4 py-2.5">Service</th>
                  <th className="text-start px-4 py-2.5">Card</th>
                  <th className="text-end px-4 py-2.5">Amount</th>
                  <th className="text-start px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {myOnlinePayments.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{o.paymentReferenceNumber}</td>
                    <td className="px-4 py-2.5">{o.customerName}</td>
                    <td className="px-4 py-2.5 text-xs">{o.serviceName}</td>
                    <td className="px-4 py-2.5 text-xs font-mono-num">•••• {o.lastFourDigits}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-semibold">{formatQAR(o.paymentAmount)}</td>
                    <td className="px-4 py-2.5"><StatusLabel status={o.paymentStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'cards' && (
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5">Nickname</th>
                  <th className="text-start px-4 py-2.5">Bank</th>
                  <th className="text-start px-4 py-2.5">Type</th>
                  <th className="text-start px-4 py-2.5">Last 4 Digits</th>
                  <th className="text-end px-4 py-2.5">Total Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {myCards.map((c) => {
                  const total = myOnlinePayments
                    .filter((o) => o.staffCardId === c.id && o.paymentStatus === 'Successful')
                    .reduce((s, o) => s + o.paymentAmount, 0);
                  return (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-semibold">{c.cardNickname}</td>
                      <td className="px-4 py-2.5 text-xs">{c.bankName}</td>
                      <td className="px-4 py-2.5 text-xs">{c.cardType}</td>
                      <td className="px-4 py-2.5 font-mono-num">•••• {c.lastFourDigits}</td>
                      <td className="px-4 py-2.5 text-end font-mono-num font-semibold">{formatQAR(total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeTab === 'handovers' && (
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5">Code</th>
                  <th className="text-start px-4 py-2.5">Reason</th>
                  <th className="text-end px-4 py-2.5">Amount</th>
                  <th className="text-start px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {myHandovers.map((tr) => (
                  <tr key={tr.id}>
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{tr.transferCode}</td>
                    <td className="px-4 py-2.5 text-xs">{tr.reason}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-semibold">{formatQAR(tr.amount)}</td>
                    <td className="px-4 py-2.5"><StatusLabel status={tr.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'expenses' && (
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5">Ref</th>
                  <th className="text-start px-4 py-2.5">Category</th>
                  <th className="text-start px-4 py-2.5">Paid To</th>
                  <th className="text-end px-4 py-2.5">Amount</th>
                  <th className="text-start px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {myExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{e.referenceNumber}</td>
                    <td className="px-4 py-2.5">{e.category}</td>
                    <td className="px-4 py-2.5 text-xs">{e.paidTo}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-semibold">{formatQAR(e.amount)}</td>
                    <td className="px-4 py-2.5"><StatusLabel status={e.approvalStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'settlements' && (
            <table className="w-full text-sm">
              <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="text-start px-4 py-2.5">Payment Ref</th>
                  <th className="text-start px-4 py-2.5">Customer / Service</th>
                  <th className="text-start px-4 py-2.5">Card</th>
                  <th className="text-end px-4 py-2.5">Owed to Me</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {myPendingSettlements.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{o.paymentReferenceNumber}</td>
                    <td className="px-4 py-2.5 text-xs">{o.customerName} · {o.serviceName}</td>
                    <td className="px-4 py-2.5 font-mono-num text-xs">•••• {o.lastFourDigits}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-bold text-[#D97706]">{formatQAR(o.paymentAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
