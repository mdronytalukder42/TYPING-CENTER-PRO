import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Database, Download, KeyRound, Mail, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { ChangeEmailModal } from '../components/auth/ChangeEmailModal';
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal';
import { EmptyState, PageHeader, SearchInput } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { formatDateTime } from '../utils/formatters';

export const AuditLogsPage: React.FC = () => {
  const { db, t, lang } = useApp();
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.auditLogs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        log.userName.toLowerCase().includes(q) ||
        log.recordId.toLowerCase().includes(q) ||
        log.recordType.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q)
      );
    });
  }, [db.auditLogs, actionFilter, search]);

  const actions = Array.from(new Set(db.auditLogs.map((l) => l.action)));

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.auditLogs}
        subtitle="Immutable activity trail recording invoice, cash, card, transfer, expense, and approval changes"
      />

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search user, record ID, action..." />
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">{t.all} Actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Timestamp</th>
                <th className="text-start px-4 py-3">User &amp; Role</th>
                <th className="text-start px-4 py-3">Action</th>
                <th className="text-start px-4 py-3">Record</th>
                <th className="text-start px-4 py-3">Old Values</th>
                <th className="text-start px-4 py-3">New Values</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[#F7FAF7]/60">
                  <td className="px-4 py-2.5 text-xs text-[#6B7280] whitespace-nowrap">{formatDateTime(log.timestamp, lang)}</td>
                  <td className="px-4 py-2.5 text-xs">
                    <div className="font-semibold text-[#1F2937]">{log.userName}</div>
                    <div className="text-[#16A34A]">{log.userRole}</div>
                  </td>
                  <td className="px-4 py-2.5 font-mono-num text-xs font-bold text-[#14532D]">{log.action}</td>
                  <td className="px-4 py-2.5 font-mono-num text-xs">{log.recordType} · {log.recordId}</td>
                  <td className="px-4 py-2.5 font-mono-num text-[11px] text-[#6B7280] max-w-[200px] truncate">
                    {log.oldValues ? JSON.stringify(log.oldValues) : '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono-num text-[11px] text-[#1F2937] max-w-[240px] truncate">
                    {log.newValues ? JSON.stringify(log.newValues) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { db, currentUser, t, isSupabaseConfigured, connectionStatus, checkConnection, updateSettings, exportBackupJson } = useApp();
  const [form, setForm] = useState(db.settings);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);

  useEffect(() => {
    setForm(db.settings);
  }, [db.settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await updateSettings(form);
    setSaving(false);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    await checkConnection();
    setTesting(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.nav.settings}
        subtitle="Business profile, approval thresholds, Supabase connectivity diagnostics, and backup controls"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form onSubmit={handleSave} className="lg:col-span-2 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#14532D]">Center Configuration &amp; Financial Rules</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Company Name (EN)</label>
              <input value={form.companyNameEn} onChange={(e) => setForm({ ...form, companyNameEn: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Company Name (AR)</label>
              <input value={form.companyNameAr} dir="rtl" onChange={(e) => setForm({ ...form, companyNameAr: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">CR Number</label>
              <input value={form.crNumber} onChange={(e) => setForm({ ...form, crNumber: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Company Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="info@typingcenter.qa" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Address (EN)</label>
              <input value={form.addressEn} onChange={(e) => setForm({ ...form, addressEn: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Invoice Prefix</label>
              <input value={form.invoicePrefix} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Staff Cash Alert Threshold (QAR)</label>
              <input type="number" value={form.defaultCashShortageThreshold} onChange={(e) => setForm({ ...form, defaultCashShortageThreshold: Number(e.target.value) || 0 })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Expense Approval Required Over (QAR)</label>
              <input type="number" value={form.requireOwnerApprovalForExpensesOver} onChange={(e) => setForm({ ...form, requireOwnerApprovalForExpensesOver: Number(e.target.value) || 0 })} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.requireManagerApprovalForTransfers}
              onChange={(e) => setForm({ ...form, requireManagerApprovalForTransfers: e.target.checked })}
            />
            <span>Require Owner/Manager approval before finalizing staff cash transfers</span>
          </label>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg"
            >
              {saving ? '...' : `${t.save} Settings`}
            </button>
          </div>
        </form>

        <div className="space-y-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#14532D]">
              <Database className="w-4 h-4" />
              <span>Supabase PostgreSQL Connection</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {isSupabaseConfigured && connectionStatus.ok ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span className="font-semibold text-[#14532D]">
                    Connected {connectionStatus.latencyMs ? `(${connectionStatus.latencyMs}ms)` : ''}
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
                  <span className="font-semibold text-[#DC2626]">
                    {connectionStatus.error || 'Not Connected'}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing}
              className="w-full py-2 px-3 text-xs font-semibold text-[#14532D] bg-[#F7FAF7] border border-[#E5E7EB] hover:border-[#16A34A] rounded-lg inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
              <span>{t.testConnection}</span>
            </button>
            <div className="text-xs text-[#6B7280] flex items-center gap-1.5 pt-1">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
              <span>Row Level Security active. Full card #, CVV, PIN &amp; OTP blocked.</span>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#14532D]">My Account &amp; Security</h3>
            <p className="text-xs text-[#6B7280] font-mono-num truncate">
              {currentUser?.email}
            </p>
            {currentUser?.role === 'OWNER' && (
              <button
                type="button"
                onClick={() => setEmailOpen(true)}
                className="w-full py-2 px-3 text-xs font-semibold text-[#14532D] bg-[#F7FAF7] border border-[#E5E7EB] hover:border-[#16A34A] rounded-lg inline-flex items-center justify-center gap-1.5"
              >
                <Mail className="w-4 h-4 text-[#16A34A]" />
                <span>{t.auth.changeEmail}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPwOpen(true)}
              className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center justify-center gap-1.5"
            >
              <KeyRound className="w-4 h-4" />
              <span>{t.auth.changePassword}</span>
            </button>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#1F2937]">Backup &amp; Export</h3>
            <p className="text-xs text-[#6B7280]">
              Last backup: <span className="font-mono-num">{db.settings.lastBackupAt?.slice(0, 16).replace('T', ' ') ?? 'Never'}</span>
            </p>
            <button
              type="button"
              onClick={() => void exportBackupJson()}
              className="w-full py-2 px-3 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Download Full JSON Backup</span>
            </button>
          </div>
        </div>
      </div>

      <ChangeEmailModal open={emailOpen} onClose={() => setEmailOpen(false)} />
      <ChangePasswordModal open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  );
};
