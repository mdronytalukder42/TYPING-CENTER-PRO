import React, { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, Plus, Upload, User } from 'lucide-react';
import { EmptyState, Modal, PageHeader, SearchInput, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { Customer } from '../types/database';
import { exportToExcel, formatDateOnly, formatQAR, parseExcelOrCsvFile } from '../utils/formatters';

export const CustomersPage: React.FC = () => {
  const { db, t, lang, addCustomer, updateCustomer, importCustomers } = useApp();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [profileCustomer, setProfileCustomer] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [qidNumber, setQidNumber] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.customers.filter((c) => {
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        (c.qidNumber ?? '').includes(q)
      );
    });
  }, [db.customers, search]);

  const openAdd = () => {
    setEditing(null);
    setFullName('');
    setMobile('');
    setEmail('');
    setQidNumber('');
    setNotes('');
    setShowAdd(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setFullName(c.fullName);
    setMobile(c.mobile);
    setEmail(c.email ?? '');
    setQidNumber(c.qidNumber ?? '');
    setNotes(c.notes ?? '');
    setShowAdd(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = editing
      ? await updateCustomer(editing.id, { fullName, mobile, email, qidNumber, notes })
      : await addCustomer({
          fullName,
          mobile,
          email,
          qidNumber,
          notes,
          registrationDate: new Date().toISOString().slice(0, 10),
        });
    setSaving(false);
    if (res.ok) setShowAdd(false);
  };

  const getCustomerStats = (customerId: string) => {
    const invs = db.invoices.filter((i) => i.customerId === customerId && i.status !== 'Refunded');
    const due = invs.reduce((s, i) => s + i.dueAmount, 0);
    const totalBilled = invs.reduce((s, i) => s + i.totalAmount, 0);
    return { count: invs.length, due, totalBilled };
  };

  const handleExportExcel = () => {
    exportToExcel(
      `customers-${new Date().toISOString().slice(0, 10)}`,
      'Customers',
      filtered.map((c) => {
        const stats = getCustomerStats(c.id);
        return {
          CustomerCode: c.customerCode,
          FullName: c.fullName,
          Mobile: c.mobile,
          QID: c.qidNumber || '',
          Email: c.email || '',
          TotalBilledQAR: stats.totalBilled,
          DueBalanceQAR: stats.due,
          RegistrationDate: c.registrationDate,
          Notes: c.notes || '',
        };
      })
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    setImporting(true);
    try {
      const rows = await parseExcelOrCsvFile(file);
      const validRows = rows
        .map((r) => ({
          fullName: r.fullname || r.name || r.customername || '',
          mobile: r.mobile || r.phone || r.mobilenumber || '',
          email: r.email || '',
          qidNumber: r.qid || r.qidnumber || '',
          notes: r.notes || '',
          registrationDate: new Date().toISOString().slice(0, 10),
        }))
        .filter((r) => r.fullName && r.mobile);

      if (validRows.length === 0) {
        setImportError('No valid rows found. Include columns: Full Name, Mobile (optional: Email, QID, Notes).');
      } else {
        await importCustomers(validRows);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.customers}
        subtitle={
          lang === 'ar'
            ? 'ملفات العملاء، سجل الفواتير والمدفوعات، والأرصدة المستحقة'
            : 'Customer directory, invoice history, payment ledger, due balances, and Excel import/export'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={importing}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#F7FAF7] border border-[#E5E7EB] hover:border-[#16A34A] rounded-lg inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{importing ? '...' : t.importExcel}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filtered.length === 0}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{t.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t.add}</span>
            </button>
          </div>
        }
      />

      {importError && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#DC2626] rounded-xl">
          {importError}
        </div>
      )}

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by Name, Phone, QID, or Customer ID..." />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Customer ID</th>
                <th className="text-start px-4 py-3">Full Name</th>
                <th className="text-start px-4 py-3">Mobile</th>
                <th className="text-start px-4 py-3">QID</th>
                <th className="text-end px-4 py-3">Billed</th>
                <th className="text-end px-4 py-3">Due Balance</th>
                <th className="text-end px-4 py-3">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((c) => {
                const stats = getCustomerStats(c.id);
                return (
                  <tr key={c.id} className="hover:bg-[#F7FAF7]/60">
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{c.customerCode}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#1F2937]">{c.fullName}</div>
                      <div className="text-xs text-[#6B7280]">{c.email || '—'}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono-num text-xs">{c.mobile}</td>
                    <td className="px-4 py-2.5 font-mono-num text-xs">{c.qidNumber || '—'}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(stats.totalBilled)}</td>
                    <td className={`px-4 py-2.5 text-end font-mono-num font-bold ${stats.due > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                      {formatQAR(stats.due)}
                    </td>
                    <td className="px-4 py-2.5 text-end space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="px-2.5 py-1 text-xs font-semibold border border-[#E5E7EB] rounded-lg hover:bg-[#F7FAF7]"
                      >
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileCustomer(c)}
                        className="px-2.5 py-1 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] rounded-lg inline-flex items-center gap-1"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Profile</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title={editing ? 'Edit Customer' : 'Add New Customer'}>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Mobile *</label>
              <input required value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">QID (Optional)</label>
              <input value={qidNumber} onChange={(e) => setQidNumber(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.notes}</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">
              {saving ? '...' : t.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Profile Modal */}
      <Modal
        open={Boolean(profileCustomer)}
        onClose={() => setProfileCustomer(null)}
        title={profileCustomer ? `${profileCustomer.customerCode} · ${profileCustomer.fullName}` : ''}
        maxWidth="max-w-3xl"
      >
        {profileCustomer && (() => {
          const invs = db.invoices.filter((i) => i.customerId === profileCustomer.id);
          const pays = db.payments.filter((p) => p.customerId === profileCustomer.id);
          const apps = db.applications.filter((a) => a.customerId === profileCustomer.id);
          const due = invs.filter((i) => i.status !== 'Refunded').reduce((s, i) => s + i.dueAmount, 0);
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-[#F7FAF7] rounded-xl text-xs">
                <div><div className="text-[#6B7280]">Mobile</div><div className="font-mono-num font-semibold">{profileCustomer.mobile}</div></div>
                <div><div className="text-[#6B7280]">QID</div><div className="font-mono-num font-semibold">{profileCustomer.qidNumber || '—'}</div></div>
                <div><div className="text-[#6B7280]">Registered</div><div>{formatDateOnly(profileCustomer.registrationDate, lang)}</div></div>
                <div><div className="text-[#6B7280]">Due Balance</div><div className="font-mono-num font-bold text-[#DC2626]">{formatQAR(due)}</div></div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#1F2937] mb-2">Invoice History ({invs.length})</h4>
                <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F7FAF7] text-[#6B7280]">
                      <tr><th className="text-start px-3 py-2">Invoice</th><th className="text-end px-3 py-2">Total</th><th className="text-end px-3 py-2">Due</th><th className="text-start px-3 py-2">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {invs.map((i) => (
                        <tr key={i.id}>
                          <td className="px-3 py-2 font-mono-num font-semibold">{i.invoiceNumber}</td>
                          <td className="px-3 py-2 text-end font-mono-num">{formatQAR(i.totalAmount)}</td>
                          <td className="px-3 py-2 text-end font-mono-num">{formatQAR(i.dueAmount)}</td>
                          <td className="px-3 py-2"><StatusLabel status={i.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#1F2937] mb-2">Payment History ({pays.length})</h4>
                <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F7FAF7] text-[#6B7280]">
                      <tr><th className="text-start px-3 py-2">Ref</th><th className="text-start px-3 py-2">Method</th><th className="text-end px-3 py-2">Amount</th><th className="text-start px-3 py-2">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {pays.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2 font-mono-num">{p.referenceNumber}</td>
                          <td className="px-3 py-2">{p.paymentMethod}</td>
                          <td className="px-3 py-2 text-end font-mono-num">{formatQAR(p.amount)}</td>
                          <td className="px-3 py-2"><StatusLabel status={p.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#1F2937] mb-2">Application History ({apps.length})</h4>
                <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F7FAF7] text-[#6B7280]">
                      <tr><th className="text-start px-3 py-2">App #</th><th className="text-start px-3 py-2">Service</th><th className="text-start px-3 py-2">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {apps.map((a) => (
                        <tr key={a.id}>
                          <td className="px-3 py-2 font-mono-num">{a.applicationNumber}</td>
                          <td className="px-3 py-2">{a.serviceName}</td>
                          <td className="px-3 py-2"><StatusLabel status={a.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
