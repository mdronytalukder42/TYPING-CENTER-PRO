import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader, StatCard } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { exportReportPDF, exportToExcel, formatQAR } from '../utils/formatters';

type ReportId =
  | 'daily_sales'
  | 'monthly_sales'
  | 'yearly_sales'
  | 'staff_sales'
  | 'service_sales'
  | 'payment_method'
  | 'cash_account'
  | 'card_usage'
  | 'staff_reimbursement'
  | 'income'
  | 'expense'
  | 'profit_loss'
  | 'customer_due'
  | 'bank'
  | 'cash_closing'
  | 'application';

const REPORT_LIST: { id: ReportId; label: string }[] = [
  { id: 'daily_sales', label: '1. Daily Sales Report' },
  { id: 'monthly_sales', label: '2. Monthly Sales Report' },
  { id: 'yearly_sales', label: '3. Yearly Sales Report' },
  { id: 'staff_sales', label: '4. Staff-wise Sales Report' },
  { id: 'service_sales', label: '5. Service-wise Sales Report' },
  { id: 'payment_method', label: '6. Payment Method Report' },
  { id: 'cash_account', label: '7. Cash Account Report' },
  { id: 'card_usage', label: '8. Card Usage Report' },
  { id: 'staff_reimbursement', label: '9. Staff Reimbursement Report' },
  { id: 'income', label: '10. Income Report' },
  { id: 'expense', label: '11. Expense Report' },
  { id: 'profit_loss', label: '12. Profit & Loss' },
  { id: 'customer_due', label: '13. Customer Due Report' },
  { id: 'bank', label: '14. Bank Report' },
  { id: 'cash_closing', label: '15. Cash Closing Report' },
  { id: 'application', label: '16. Application Report' },
];

export const FinancialReportsPage: React.FC = () => {
  const { db, currentUser, t } = useApp();
  const isStaffOnly = currentUser?.role === 'STAFF';
  const [activeReport, setActiveReport] = useState<ReportId>('daily_sales');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [staffFilter, setStaffFilter] = useState(isStaffOnly ? currentUser?.staffId ?? 'all' : 'all');
  const [methodFilter, setMethodFilter] = useState('all');

  const inDateRange = (iso: string) => {
    const day = iso.slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);

    if (datePreset === 'today') return day === today;
    if (datePreset === 'yesterday') return day === yesterday;
    if (datePreset === 'week') return day >= weekAgo && day <= today;
    if (datePreset === 'month') return day.slice(0, 7) === monthPrefix;
    if (datePreset === 'custom') {
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
    }
    return true;
  };

  const reportData = useMemo((): { headers: string[]; rows: (string | number)[][] } => {
    const activeInvoices = db.invoices.filter(
      (i) =>
        i.status !== 'Refunded' &&
        i.status !== 'Cancelled' &&
        inDateRange(i.invoiceDate) &&
        (staffFilter === 'all' || i.assignedStaffId === staffFilter)
    );

    switch (activeReport) {
      case 'daily_sales':
      case 'monthly_sales':
      case 'yearly_sales': {
        const sliceLen = activeReport === 'daily_sales' ? 10 : activeReport === 'monthly_sales' ? 7 : 4;
        const map = new Map<string, { count: number; gov: number; rev: number; total: number; paid: number; due: number }>();
        activeInvoices.forEach((i) => {
          const k = i.invoiceDate.slice(0, sliceLen);
          const cur = map.get(k) ?? { count: 0, gov: 0, rev: 0, total: 0, paid: 0, due: 0 };
          cur.count += 1;
          cur.gov += i.subtotalGovFee;
          cur.rev += Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount);
          cur.total += i.totalAmount;
          cur.paid += i.paidAmount;
          cur.due += i.dueAmount;
          map.set(k, cur);
        });
        return {
          headers: ['Period', 'Invoices', 'Gov Fees (QAR)', 'Service Revenue (QAR)', 'Total Billed (QAR)', 'Collected (QAR)', 'Due (QAR)'],
          rows: Array.from(map.entries()).map(([k, v]) => [k, v.count, v.gov.toFixed(2), v.rev.toFixed(2), v.total.toFixed(2), v.paid.toFixed(2), v.due.toFixed(2)]),
        };
      }

      case 'staff_sales': {
        const list = db.staff.filter((s) => staffFilter === 'all' || s.id === staffFilter);
        return {
          headers: ['Emp ID', 'Staff Name', 'Invoices', 'Gov Fees (QAR)', 'Service Revenue (QAR)', 'Total Sales (QAR)'],
          rows: list.map((s) => {
            const invs = activeInvoices.filter((i) => i.assignedStaffId === s.id);
            const gov = invs.reduce((a, i) => a + i.subtotalGovFee, 0);
            const rev = invs.reduce((a, i) => a + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount), 0);
            const tot = invs.reduce((a, i) => a + i.totalAmount, 0);
            return [s.employeeCode, s.fullName, invs.length, gov.toFixed(2), rev.toFixed(2), tot.toFixed(2)];
          }),
        };
      }

      case 'service_sales': {
        const invIds = new Set(activeInvoices.map((i) => i.id));
        const map = new Map<string, { qty: number; gov: number; rev: number; total: number }>();
        db.invoiceItems
          .filter((it) => invIds.has(it.invoiceId))
          .forEach((it) => {
            const cur = map.get(it.serviceNameEn) ?? { qty: 0, gov: 0, rev: 0, total: 0 };
            cur.qty += it.quantity;
            cur.gov += it.governmentFee * it.quantity;
            cur.rev += Math.max(0, (it.serviceCharge + it.additionalCharge) * it.quantity - it.discount);
            cur.total += it.lineTotal;
            map.set(it.serviceNameEn, cur);
          });
        return {
          headers: ['Service Name', 'Qty', 'Gov Fees (QAR)', 'Service Revenue (QAR)', 'Total (QAR)'],
          rows: Array.from(map.entries()).map(([k, v]) => [k, v.qty, v.gov.toFixed(2), v.rev.toFixed(2), v.total.toFixed(2)]),
        };
      }

      case 'payment_method': {
        const pays = db.payments.filter(
          (p) =>
            p.status === 'Completed' &&
            inDateRange(p.paymentDate) &&
            (staffFilter === 'all' || p.collectedByStaffId === staffFilter) &&
            (methodFilter === 'all' || p.paymentMethod === methodFilter)
        );
        const map = new Map<string, { count: number; amount: number }>();
        pays.forEach((p) => {
          const cur = map.get(p.paymentMethod) ?? { count: 0, amount: 0 };
          cur.count += 1;
          cur.amount += p.amount;
          map.set(p.paymentMethod, cur);
        });
        return {
          headers: ['Payment Method', 'Transactions', 'Total Collected (QAR)'],
          rows: Array.from(map.entries()).map(([k, v]) => [k, v.count, v.amount.toFixed(2)]),
        };
      }

      case 'cash_account':
      case 'cash_closing': {
        const accounts = db.cashAccounts.filter(
          (c) => !isStaffOnly || c.staffId === currentUser?.staffId
        );
        return {
          headers: ['Account Name', 'Type', 'Opening (QAR)', 'Inflows (QAR)', 'Outflows (QAR)', 'Closing Balance (QAR)'],
          rows: accounts.map((ca) => {
            const txs = db.cashTransactions.filter((t) => t.cashAccountId === ca.id && inDateRange(t.transactionDate));
            const inflows = txs.filter((t) => t.direction === 'IN').reduce((s, t) => s + t.amount, 0);
            const outflows = txs.filter((t) => t.direction === 'OUT').reduce((s, t) => s + t.amount, 0);
            return [ca.accountName, ca.ownerType, ca.openingBalance.toFixed(2), inflows.toFixed(2), outflows.toFixed(2), ca.currentBalance.toFixed(2)];
          }),
        };
      }

      case 'card_usage': {
        const cards = db.staffCards.filter((c) => !isStaffOnly || c.assignedStaffId === currentUser?.staffId);
        return {
          headers: ['Card Nickname', 'Bank', 'Last 4', 'Transactions', 'Total Paid (QAR)'],
          rows: cards.map((c) => {
            const txns = db.onlinePayments.filter((o) => o.staffCardId === c.id && o.paymentStatus === 'Successful' && inDateRange(o.paymentDate));
            const tot = txns.reduce((s, o) => s + o.paymentAmount, 0);
            return [c.cardNickname, c.bankName, `•••• ${c.lastFourDigits}`, txns.length, tot.toFixed(2)];
          }),
        };
      }

      case 'staff_reimbursement': {
        const list = db.onlinePayments.filter(
          (o) =>
            o.isReimbursableToStaff &&
            o.paymentStatus === 'Successful' &&
            inDateRange(o.paymentDate) &&
            (staffFilter === 'all' || o.assignedStaffId === staffFilter)
        );
        return {
          headers: ['Payment Ref', 'Staff', 'Card', 'Service', 'Amount (QAR)', 'Settlement Status'],
          rows: list.map((o) => [
            o.paymentReferenceNumber,
            o.cardOwner,
            `•••• ${o.lastFourDigits}`,
            o.serviceName,
            o.paymentAmount.toFixed(2),
            o.isReimbursed ? 'Reimbursed' : 'Due to Staff',
          ]),
        };
      }

      case 'income': {
        const list = db.incomes.filter((i) => i.status === 'Posted' && inDateRange(i.incomeDate));
        return {
          headers: ['Reference', 'Date', 'Category', 'Description', 'Amount (QAR)'],
          rows: list.map((i) => [i.referenceNumber, i.incomeDate.slice(0, 10), i.category, i.description, i.amount.toFixed(2)]),
        };
      }

      case 'expense': {
        const list = db.expenses.filter((e) => e.approvalStatus === 'Approved' && inDateRange(e.expenseDate));
        return {
          headers: ['Reference', 'Date', 'Category', 'Paid To', 'Source', 'Amount (QAR)'],
          rows: list.map((e) => [e.referenceNumber, e.expenseDate.slice(0, 10), e.category, e.paidTo, e.paidFromAccount, e.amount.toFixed(2)]),
        };
      }

      case 'profit_loss': {
        const earnedService = activeInvoices.reduce(
          (s, i) => s + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount),
          0
        );
        const otherIncome = db.incomes
          .filter((i) => i.status === 'Posted' && !i.relatedInvoiceId && inDateRange(i.incomeDate))
          .reduce((s, i) => s + i.amount, 0);
        const expenses = db.expenses
          .filter((e) => e.approvalStatus === 'Approved' && inDateRange(e.expenseDate))
          .reduce((s, e) => s + e.amount, 0);
        const govPassThrough = activeInvoices.reduce((s, i) => s + i.subtotalGovFee, 0);
        const netProfit = earnedService + otherIncome - expenses;
        return {
          headers: ['Profit & Loss Line Item', 'Notes', 'Amount (QAR)'],
          rows: [
            ['Earned Service & Typing Revenue', 'Excludes government fees', earnedService.toFixed(2)],
            ['Other Non-Invoice Income', 'Direct income ledger entries', otherIncome.toFixed(2)],
            ['Total Operating Income', 'Service Revenue + Other Income', (earnedService + otherIncome).toFixed(2)],
            ['Approved Operating Expenses', 'Rent, stationery, courier, utilities, etc.', `-${expenses.toFixed(2)}`],
            ['Estimated Net Profit', 'Operating Income − Operating Expenses', netProfit.toFixed(2)],
            ['Memo: Government Fees Collected', 'Pass-through liability (excluded from profit)', govPassThrough.toFixed(2)],
          ],
        };
      }

      case 'customer_due': {
        const dueInvs = db.invoices.filter((i) => i.dueAmount > 0 && i.status !== 'Refunded');
        return {
          headers: ['Invoice #', 'Customer', 'Mobile', 'Total (QAR)', 'Paid (QAR)', 'Due (QAR)'],
          rows: dueInvs.map((i) => [i.invoiceNumber, i.customerName, i.customerMobile, i.totalAmount.toFixed(2), i.paidAmount.toFixed(2), i.dueAmount.toFixed(2)]),
        };
      }

      case 'bank': {
        return {
          headers: ['Bank Name', 'Account Title', 'Type', 'Last 4', 'Opening (QAR)', 'Current Balance (QAR)'],
          rows: db.bankAccounts.map((b) => [b.bankName, b.accountName, b.accountType, `•••• ${b.lastFourDigits}`, b.openingBalance.toFixed(2), b.currentBalance.toFixed(2)]),
        };
      }

      case 'application': {
        const apps = db.applications.filter(
          (a) => staffFilter === 'all' || a.assignedStaffId === staffFilter
        );
        return {
          headers: ['App #', 'Customer', 'Service', 'Portal Ref', 'Agreed (QAR)', 'Paid (QAR)', 'Due (QAR)', 'Pay Status', 'Deadline', 'App Status'],
          rows: apps.map((a) => [
            a.applicationNumber,
            a.customerName,
            a.serviceName,
            a.referenceNumber || '—',
            a.agreedAmount.toFixed(2),
            a.paidAmount.toFixed(2),
            a.dueAmount.toFixed(2),
            a.paymentStatus,
            a.deadline,
            a.status,
          ]),
        };
      }
    }
  }, [db, activeReport, datePreset, fromDate, toDate, staffFilter, methodFilter, isStaffOnly, currentUser]);

  const activeTitle = REPORT_LIST.find((r) => r.id === activeReport)?.label ?? 'Report';

  const handleExportPdf = () => {
    exportReportPDF(
      activeTitle,
      `Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · Filter: ${datePreset}`,
      reportData.headers,
      reportData.rows,
      `report-${activeReport}`
    );
  };

  const handleExportExcel = () => {
    const excelRows = reportData.rows.map((r) => {
      const obj: Record<string, unknown> = {};
      reportData.headers.forEach((h, idx) => {
        obj[h] = r[idx];
      });
      return obj;
    });
    exportToExcel(`report-${activeReport}`, activeReport, excelRows);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.reports}
        subtitle="16 commercial accounting & operational reports calculated strictly from ledger records"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>{t.downloadPdf}</span>
            </button>
          </div>
        }
      />

      {/* Report Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
        {REPORT_LIST.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setActiveReport(r.id)}
            className={`text-start px-3 py-2 text-xs font-semibold rounded-lg border transition-colors truncate ${
              activeReport === r.id
                ? 'bg-[#16A34A] text-white border-[#16A34A]'
                : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#16A34A]'
            }`}
            title={r.label}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap items-center gap-3">
        <select
          value={datePreset}
          onChange={(e) => setDatePreset(e.target.value as typeof datePreset)}
          className="px-3 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">All Dates</option>
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="week">This Week</option>
          <option value="month">This Month</option>
          <option value="custom">Custom Date Range</option>
        </select>

        {datePreset === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg" />
            <span>to</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg" />
          </div>
        )}

        {!isStaffOnly && (
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg bg-white"
          >
            <option value="all">All Staff</option>
            {db.staff.map((s) => (<option key={s.id} value={s.id}>{s.fullName}</option>))}
          </select>
        )}

        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="px-3 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">All Payment Methods</option>
          <option value="Cash">Cash</option>
          <option value="Card">Card</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="Online Staff Card">Online Staff Card</option>
        </select>
      </div>

      {/* Report Table */}
      <div id="printable-report-area" className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#14532D]">{activeTitle}</h3>
          <span className="text-xs text-[#6B7280] font-mono-num">{reportData.rows.length} rows</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h} className="text-start px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.headers.length} className="px-4 py-8 text-center text-xs text-[#6B7280]">
                    {t.noRecords}
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F7FAF7]/60">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2.5 text-xs font-mono-num">
                        {String(cell)}
                      </td>
                    ))}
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

export const StaffPerformancePage: React.FC = () => {
  const { db, t, lang } = useApp();

  const perfRows = useMemo(() => {
    return db.staff.map((s) => {
      const invs = db.invoices.filter((i) => i.assignedStaffId === s.id && i.status !== 'Refunded');
      const totalSales = invs.reduce((acc, i) => acc + i.totalAmount, 0);
      const govFees = invs.reduce((acc, i) => acc + i.subtotalGovFee, 0);
      const earnedRev = invs.reduce(
        (acc, i) => acc + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount),
        0
      );
      const commissions = db.commissions
        .filter((c) => c.staffId === s.id && c.status !== 'Reversed')
        .reduce((acc, c) => acc + c.amount, 0);
      const cashAcc = db.cashAccounts.find((c) => c.staffId === s.id);
      return {
        id: s.id,
        code: s.employeeCode,
        name: lang === 'ar' ? s.fullNameAr : s.fullName,
        invoicesCount: invs.length,
        totalSales,
        govFees,
        earnedRev,
        commissions,
        cashHeld: cashAcc?.currentBalance ?? 0,
      };
    });
  }, [db, lang]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.performance}
        subtitle="Staff productivity, earned service revenue, accrued commissions, and cash accountability"
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard
          label="Top Revenue Contributor"
          value={[...perfRows].sort((a, b) => b.earnedRev - a.earnedRev)[0]?.name ?? '—'}
          tone="green"
        />
        <StatCard
          label="Total Accrued Commissions"
          value={formatQAR(perfRows.reduce((s, r) => s + r.commissions, 0))}
        />
        <StatCard
          label="Total Staff Earned Revenue"
          value={formatQAR(perfRows.reduce((s, r) => s + r.earnedRev, 0))}
          tone="green"
        />
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
        <h3 className="text-sm font-bold mb-4">Sales vs. Earned Service Revenue by Staff</h3>
        {perfRows.length === 0 ? (
          <div className="h-72 flex items-center justify-center text-xs text-[#6B7280] bg-[#F7FAF7] rounded-lg border border-dashed border-[#E5E7EB]">
            {t.noDataChart}
          </div>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={perfRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#6B7280' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                <Tooltip />
                <Bar dataKey="totalSales" name="Total Sales (QAR)" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="earnedRev" name="Service Revenue (QAR)" fill="#14532D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
            <tr>
              <th className="text-start px-4 py-3">Emp ID</th>
              <th className="text-start px-4 py-3">Staff Name</th>
              <th className="text-end px-4 py-3">Invoices</th>
              <th className="text-end px-4 py-3">Gov Fees</th>
              <th className="text-end px-4 py-3">Service Revenue</th>
              <th className="text-end px-4 py-3">Total Sales</th>
              <th className="text-end px-4 py-3">Commissions</th>
              <th className="text-end px-4 py-3">Cash Held</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {perfRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-xs text-[#6B7280]">
                  {t.noRecords}
                </td>
              </tr>
            ) : (
              perfRows.map((r) => (
                <tr key={r.id} className="hover:bg-[#F7FAF7]/60">
                  <td className="px-4 py-2.5 font-mono-num text-xs font-semibold">{r.code}</td>
                  <td className="px-4 py-2.5 font-semibold">{r.name}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num">{r.invoicesCount}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(r.govFees)}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num text-[#16A34A] font-semibold">{formatQAR(r.earnedRev)}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num font-bold">{formatQAR(r.totalSales)}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(r.commissions)}</td>
                  <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(r.cashHeld)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
