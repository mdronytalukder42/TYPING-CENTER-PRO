import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  MessageCircle,
  Plus,
  RefreshCw,
  Upload,
  UserCheck,
} from 'lucide-react';
import { EmptyState, Modal, PageHeader, SearchInput, StatusLabel } from '../components/ui/Primitives';
import { ROLE_MODULES, useApp } from '../context/AppContext';
import { CompensationType, StaffMember, UserRole } from '../types/database';
import {
  buildStaffAuthEmail,
  formatDisplayLoginId,
  generateRandomUsername,
  isInternalLoginId,
} from '../utils/authId';
import { exportToExcel, formatDateOnly, formatQAR, parseExcelOrCsvFile } from '../utils/formatters';

interface WhatsAppCredsState {
  fullName: string;
  phone: string;
  email: string;
  authEmail?: string;
  password: string;
  role: UserRole;
  emailConfirmationNeeded?: boolean;
}

function normalizeWhatsAppPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 8) digits = `974${digits}`;
  return digits;
}

function generateStaffPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const nums = '23456789';
  let out = 'Tcp@';
  for (let i = 0; i < 3; i++) out += chars[Math.floor(Math.random() * chars.length)];
  for (let i = 0; i < 3; i++) out += nums[Math.floor(Math.random() * nums.length)];
  return out;
}

export const StaffManagementPage: React.FC = () => {
  const { db, currentUser, t, lang, addStaff, updateStaff, importStaff } = useApp();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [profileStaff, setProfileStaff] = useState<StaffMember | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [fullNameAr, setFullNameAr] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [qidNumber, setQidNumber] = useState('');
  const [position, setPosition] = useState('Typing & PRO Officer');
  const [positionAr, setPositionAr] = useState('موظف طباعة ومندوب');
  const [role, setRole] = useState<UserRole>('STAFF');
  const [assignedPermissions, setAssignedPermissions] = useState<string[]>(ROLE_MODULES.ADMIN);
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().slice(0, 10));
  const [compensationType, setCompensationType] = useState<CompensationType>('SALARY_PLUS_COMMISSION');
  const [basicSalary, setBasicSalary] = useState('4500');
  const [commissionRate, setCommissionRate] = useState('10');
  const [hasLoginAccount, setHasLoginAccount] = useState(true);
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [autoSendWhatsApp, setAutoSendWhatsApp] = useState(true);
  const [whatsAppModal, setWhatsAppModal] = useState<WhatsAppCredsState | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const canManage =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.staff.filter((s) => {
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        s.phone.includes(q) ||
        s.email.toLowerCase().includes(q)
      );
    });
  }, [db.staff, search]);

  const formatCompMode = (s: StaffMember) => {
    if (s.compensationType === 'SALARY') {
      return lang === 'ar' ? 'راتب ثابت' : 'Salary Only';
    }
    if (s.compensationType === 'COMMISSION_PERCENT') {
      return lang === 'ar' ? `نسبة ${s.commissionRate}%` : `Commission ${s.commissionRate}%`;
    }
    return lang === 'ar'
      ? `راتب + ${s.commissionRate}%`
      : `Salary + ${s.commissionRate}%`;
  };

  const openAdd = () => {
    setEditing(null);
    setFullName('');
    setFullNameAr('');
    setPhone('+974 ');
    setEmail(generateRandomUsername('', db.staff.map((s) => s.email)));
    setQidNumber('');
    setPosition('Typing & PRO Officer');
    setPositionAr('موظف طباعة ومندوب');
    setRole('STAFF');
    setAssignedPermissions(ROLE_MODULES.ADMIN);
    setJoiningDate(new Date().toISOString().slice(0, 10));
    setCompensationType('SALARY_PLUS_COMMISSION');
    setBasicSalary('4500');
    setCommissionRate('10');
    setHasLoginAccount(true);
    setLoginPassword(generateStaffPassword());
    setShowPassword(true);
    setAutoSendWhatsApp(true);
    setModalOpen(true);
  };

  const openEdit = (s: StaffMember) => {
    const linkedProfile = db.profiles.find((p) => p.staffId === s.id);
    setEditing(s);
    setFullName(s.fullName);
    setFullNameAr(s.fullNameAr);
    setPhone(s.phone);
    setEmail(formatDisplayLoginId(s.email));
    setQidNumber(s.qidNumber ?? '');
    setPosition(s.position);
    setPositionAr(s.positionAr);
    setRole(s.role);
    setAssignedPermissions(
      linkedProfile?.assignedPermissions?.length
        ? linkedProfile.assignedPermissions
        : ROLE_MODULES.ADMIN
    );
    setJoiningDate(s.joiningDate);
    setCompensationType(s.compensationType ?? 'SALARY');
    setBasicSalary(String(s.basicSalary));
    setCommissionRate(String(s.commissionRate));
    setHasLoginAccount(s.hasLoginAccount);
    setLoginPassword('');
    setShowPassword(true);
    setAutoSendWhatsApp(true);
    setModalOpen(true);
  };

  const toggleAdminPerm = (key: string) => {
    setAssignedPermissions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const buildWhatsAppMessage = (creds: WhatsAppCredsState) => {
    const portalLabel =
      creds.role === 'STAFF' ? t.staffPortalLogin : t.adminPortalLogin;
    const loginUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const lines = [
      `*${db.settings.companyNameEn || 'TYPING CENTER PRO'}*`,
      `Assalamu Alaikum ${creds.fullName},`,
      `Your staff account has been created.`,
      ``,
      `Login Portal: ${portalLabel}`,
      `Login URL: ${loginUrl}`,
      `Login Username / ID: ${formatDisplayLoginId(creds.email)}`,
    ];
    if (creds.authEmail && creds.authEmail !== formatDisplayLoginId(creds.email)) {
      lines.push(`Direct Login Email: ${creds.authEmail}`);
    }
    if (creds.password) {
      lines.push(`Password: ${creds.password}`);
    }
    lines.push(
      ``,
      `You can sign in and change your password anytime from the "Change Password" button in the menu.`
    );
    return lines.join('\n');
  };

  const openWhatsAppCredentialsModal = (creds: WhatsAppCredsState) => {
    setCopiedMsg(false);
    setWhatsAppModal(creds);
    const msg = buildWhatsAppMessage(creds);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(msg).then(() => setCopiedMsg(true)).catch(() => {});
    }
  };

  const editingHasProfile = editing
    ? db.profiles.some((p) => p.staffId === editing.id)
    : false;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const salaryNum =
      compensationType === 'COMMISSION_PERCENT' ? 0 : Math.max(0, Number(basicSalary) || 0);
    const commNum =
      compensationType === 'SALARY'
        ? 0
        : Math.max(0, Math.min(100, Number(commissionRate) || 0));

    const cleanEmail = buildStaffAuthEmail(email, currentUser?.email);
    const displayLoginId = formatDisplayLoginId(cleanEmail || email);
    const cleanPhone = phone.trim();
    const cleanPassword = loginPassword.trim();

    const payload = {
      fullName: fullName.trim(),
      fullNameAr: fullNameAr.trim() || fullName.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      qidNumber: qidNumber.trim(),
      position: position.trim(),
      positionAr: positionAr.trim() || position.trim(),
      role,
      joiningDate,
      compensationType,
      basicSalary: salaryNum,
      commissionRate: commNum,
      status: editing ? editing.status : ('Active' as const),
      hasLoginAccount,
    };

    const perms = role === 'ADMIN' ? assignedPermissions : undefined;
    const res = editing
      ? await updateStaff(editing.id, payload, cleanPassword || undefined, perms)
      : await addStaff(payload, cleanPassword || undefined, perms);

    setSaving(false);
    if (res.ok) {
      setModalOpen(false);
      if (hasLoginAccount && cleanPassword && autoSendWhatsApp) {
        openWhatsAppCredentialsModal({
          fullName: payload.fullName,
          phone: cleanPhone,
          email: displayLoginId,
          authEmail: isInternalLoginId(cleanEmail) ? cleanEmail : undefined,
          password: cleanPassword,
          role,
          emailConfirmationNeeded: res.emailConfirmationNeeded,
        });
      }
    }
  };

  const handleExportExcel = () => {
    exportToExcel(
      `staff-directory-${new Date().toISOString().slice(0, 10)}`,
      'Staff',
      filtered.map((s) => {
        const cashAcc = db.cashAccounts.find((c) => c.staffId === s.id);
        return {
          EmployeeCode: s.employeeCode,
          FullName: s.fullName,
          FullNameAr: s.fullNameAr,
          Phone: s.phone,
          Email: s.email,
          QID: s.qidNumber || '',
          Position: s.position,
          Role: s.role,
          CompensationType: s.compensationType,
          BasicSalaryQAR: s.basicSalary,
          CommissionRate: s.commissionRate,
          CashBalanceQAR: cashAcc?.currentBalance ?? 0,
          Status: s.status,
          JoiningDate: s.joiningDate,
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
        .map((r) => {
          const rawRole = (r.role || 'STAFF').toUpperCase();
          const parsedRole: UserRole =
            rawRole === 'ADMIN' || rawRole === 'MANAGER' || rawRole === 'CASHIER' || rawRole === 'STAFF'
              ? (rawRole as UserRole)
              : 'STAFF';
          const rawComp = (r.compensationtype || r.workmode || 'SALARY').toUpperCase();
          const parsedComp: CompensationType =
            rawComp === 'COMMISSION_PERCENT' || rawComp === 'SALARY_PLUS_COMMISSION'
              ? (rawComp as CompensationType)
              : 'SALARY';
          return {
            fullName: r.fullname || r.name || '',
            fullNameAr: r.fullnamear || r.fullname || r.name || '',
            phone: r.phone || r.mobile || '',
            email: r.email || '',
            qidNumber: r.qid || r.qidnumber || '',
            position: r.position || 'Typing Staff',
            positionAr: r.positionar || 'موظف طباعة',
            role: parsedRole,
            joiningDate: r.joiningdate || new Date().toISOString().slice(0, 10),
            compensationType: parsedComp,
            basicSalary: Number(r.basicsalary || r.salary || 0) || 0,
            commissionRate: Number(r.commissionrate || r.commission || 0) || 0,
            status: 'Active' as const,
            hasLoginAccount: false,
          };
        })
        .filter((r) => r.fullName && r.phone && r.email);

      if (validRows.length === 0) {
        setImportError('No valid staff rows found. Required columns: Full Name, Phone, Email.');
      } else {
        await importStaff(validRows);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.staff}
        subtitle={
          lang === 'ar'
            ? 'إضافة الموظفين وتحديد نظام العمل (راتب ثابت / نسبة % / راتب + نسبة) وإنشاء حساب الدخول'
            : 'Add staff with work & compensation mode (Fixed Salary, Commission %, or Hybrid), permissions, and Excel import/export'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <>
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
              </>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filtered.length === 0}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{t.exportExcel}</span>
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openAdd}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff</span>
              </button>
            )}
          </div>
        }
      />

      {importError && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#DC2626] rounded-xl">
          {importError}
        </div>
      )}

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by Employee ID, name, phone, email..." />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t.noRecords} />
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-4 py-3">Emp ID</th>
                <th className="text-start px-4 py-3">Employee</th>
                <th className="text-start px-4 py-3">Position / Role</th>
                <th className="text-start px-4 py-3">{t.compensationType}</th>
                <th className="text-end px-4 py-3">Salary</th>
                <th className="text-end px-4 py-3">Comm. %</th>
                <th className="text-end px-4 py-3">Cash Balance</th>
                <th className="text-start px-4 py-3">{t.status}</th>
                <th className="text-end px-4 py-3">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((s) => {
                const cashAcc = db.cashAccounts.find((c) => c.staffId === s.id);
                return (
                  <tr key={s.id} className="hover:bg-[#F7FAF7]/60">
                    <td className="px-4 py-2.5 font-mono-num text-xs font-semibold text-[#14532D]">{s.employeeCode}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#1F2937]">{lang === 'ar' ? s.fullNameAr : s.fullName}</div>
                      <div className="text-xs text-[#6B7280] font-mono-num">
                        {s.phone} · {formatDisplayLoginId(s.email)}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <div className="font-medium text-[#1F2937]">{lang === 'ar' ? s.positionAr : s.position}</div>
                      <div className="text-[#16A34A] font-semibold">{t.roles[s.role]}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-[#14532D]">
                      {formatCompMode(s)}
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono-num">
                      {s.compensationType === 'COMMISSION_PERCENT' ? '—' : formatQAR(s.basicSalary)}
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono-num">
                      {s.compensationType === 'SALARY' ? '—' : `${s.commissionRate}%`}
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-bold text-[#14532D]">
                      {formatQAR(cashAcc?.currentBalance ?? 0)}
                    </td>
                    <td className="px-4 py-2.5"><StatusLabel status={s.status} /></td>
                    <td className="px-4 py-2.5 text-end space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setProfileStaff(s)}
                        className="px-2.5 py-1 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] rounded-lg inline-flex items-center gap-1"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Profile</span>
                      </button>
                      {s.hasLoginAccount && (
                        <button
                          type="button"
                          onClick={() =>
                            openWhatsAppCredentialsModal({
                              fullName: s.fullName,
                              phone: s.phone,
                              email: formatDisplayLoginId(s.email),
                              authEmail: isInternalLoginId(s.email) ? s.email : undefined,
                              password: '',
                              role: s.role,
                            })
                          }
                          className="px-2.5 py-1 text-xs font-semibold text-[#16A34A] bg-[#F7FAF7] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded-lg inline-flex items-center gap-1"
                          title="Send login info via WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="px-2.5 py-1 text-xs font-semibold border border-[#E5E7EB] rounded-lg"
                          >
                            {t.edit}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void updateStaff(s.id, { status: s.status === 'Active' ? 'Inactive' : 'Active' })
                            }
                            className="px-2.5 py-1 text-xs font-semibold bg-[#F7FAF7] border border-[#E5E7EB] rounded-lg"
                          >
                            {s.status === 'Active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Staff Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Staff & Compensation Mode' : 'Add New Staff & Set Work Mode'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name (EN) *</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name (AR)</label>
              <input value={fullNameAr} onChange={(e) => setFullNameAr(e.target.value)} dir="rtl" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Phone / WhatsApp *</label>
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+974 5512 3456" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold">{t.auth.loginUsername} *</label>
                {!editing && (
                  <button
                    type="button"
                    onClick={() =>
                      setEmail(
                        generateRandomUsername(
                          fullName,
                          db.staff.map((s) => s.email)
                        )
                      )
                    }
                    className="text-[11px] font-semibold text-[#16A34A] hover:text-[#14532D] inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{t.auth.randomUsername}</span>
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. rony4821"
                className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num disabled:bg-[#F3F4F6]"
              />
              {!editing && (
                <p className="text-[10px] text-[#6B7280] mt-1">
                  {lang === 'ar'
                    ? 'يمكن للموظف تسجيل الدخول بهذا الاسم المختصر مباشرة بدون بريد إلكتروني.'
                    : 'No real email needed — staff signs in using this username/ID directly.'}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">QID Number</label>
              <input value={qidNumber} onChange={(e) => setQidNumber(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Position (EN)</label>
              <input value={position} onChange={(e) => setPosition(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">System Role</label>
              <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
                <option value="STAFF">Staff (Personal Portal)</option>
                <option value="CASHIER">Cashier (POS &amp; Cash)</option>
                <option value="MANAGER">Manager (Admin Portal)</option>
                <option value="ADMIN">Admin (Custom Permissions)</option>
                {currentUser?.role === 'OWNER' && <option value="OWNER">Owner</option>}
              </select>
            </div>
          </div>

          {role === 'ADMIN' && (
            <div className="p-3 bg-[#F7FAF7] border border-[#E5E7EB] rounded-xl space-y-2">
              <div className="text-xs font-bold text-[#14532D]">Admin Assigned Modules</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                {ROLE_MODULES.OWNER.filter((m) => m !== 'auditLogs' && m !== 'settings').map((modKey) => (
                  <label key={modKey} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignedPermissions.includes(modKey)}
                      onChange={() => toggleAdminPerm(modKey)}
                    />
                    <span className="truncate">{t.nav[modKey as keyof typeof t.nav]}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Work & Compensation Mode Selector */}
          <div className="p-3.5 bg-[#F7FAF7] border border-[#E5E7EB] rounded-xl space-y-3">
            <div className="text-xs font-bold text-[#14532D]">{t.compensationType}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ['SALARY', t.compSalaryOnly, 'Monthly fixed pay only'],
                  ['COMMISSION_PERCENT', t.compCommissionOnly, 'Percentage (%) per service'],
                  ['SALARY_PLUS_COMMISSION', t.compSalaryPlusComm, 'Monthly salary + % bonus'],
                ] as const
              ).map(([mode, title, desc]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCompensationType(mode)}
                  className={`text-start p-2.5 rounded-lg border transition-colors ${
                    compensationType === mode
                      ? 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D]'
                      : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:border-[#16A34A]'
                  }`}
                >
                  <div className="text-xs font-bold">{title}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">{desc}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {compensationType !== 'COMMISSION_PERCENT' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Basic Salary (QAR / Month) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={basicSalary}
                    onChange={(e) => setBasicSalary(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              )}

              {compensationType !== 'SALARY' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Commission Percentage (%) *</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step="0.5"
                    required
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Joining Date</label>
                <input
                  type="date"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Login Account & Password Section */}
          <div className="p-3.5 border border-[#E5E7EB] rounded-xl space-y-3">
            <label className="flex items-center gap-2 text-xs font-bold text-[#1F2937] cursor-pointer">
              <input
                type="checkbox"
                checked={hasLoginAccount}
                onChange={(e) => setHasLoginAccount(e.target.checked)}
              />
              <span>Enable Login Account for this Staff / Manager</span>
            </label>
            {hasLoginAccount && (!editing || !editingHasProfile) && (
              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#374151]">
                      <span className="inline-flex items-center gap-1">
                        <KeyRound className="w-3.5 h-3.5 text-[#16A34A]" />
                        <span>Set Login Password (min 6 characters) *</span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginPassword(generateStaffPassword());
                        setShowPassword(true);
                      }}
                      className="text-[11px] font-semibold text-[#16A34A] hover:text-[#14532D] inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{t.auth.generatePassword}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Create login password for staff..."
                      className="w-full px-3 py-2 pe-10 text-sm border border-[#E5E7EB] rounded-lg font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute inset-y-0 end-0 px-3 flex items-center text-[#6B7280] hover:text-[#1F2937]"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#14532D] font-semibold cursor-pointer bg-[#DCFCE7]/60 px-3 py-2 rounded-lg border border-[#BBF7D0]">
                  <input
                    type="checkbox"
                    checked={autoSendWhatsApp}
                    onChange={(e) => setAutoSendWhatsApp(e.target.checked)}
                  />
                  <MessageCircle className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Auto-prepare &amp; send Username + Password to Staff WhatsApp after saving</span>
                </label>
              </div>
            )}
            {editing && editingHasProfile && (
              <p className="text-[11px] text-[#6B7280]">
                Login credentials are stored in Supabase Auth. Staff &amp; Admin can update their own password anytime via &ldquo;Change Password&rdquo; in the top/sidebar menu.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">
              {t.cancel}
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5">
              {hasLoginAccount && (!editing || !editingHasProfile) && autoSendWhatsApp && (
                <MessageCircle className="w-3.5 h-3.5" />
              )}
              <span>
                {saving
                  ? '...'
                  : hasLoginAccount && (!editing || !editingHasProfile) && autoSendWhatsApp
                  ? 'Save & Send to WhatsApp'
                  : t.save}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Auto WhatsApp Credentials Modal */}
      <Modal
        open={Boolean(whatsAppModal)}
        onClose={() => setWhatsAppModal(null)}
        title={t.auth.credentialsReady}
        maxWidth="max-w-lg"
      >
        {whatsAppModal && (() => {
          const message = buildWhatsAppMessage(whatsAppModal);
          const waDigits = normalizeWhatsAppPhone(whatsAppModal.phone);
          const waUrl = waDigits
            ? `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`
            : `https://wa.me/?text=${encodeURIComponent(message)}`;

          return (
            <div className="space-y-4 text-sm">
              {whatsAppModal.emailConfirmationNeeded && (
                <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl flex items-start gap-2.5 text-xs text-[#92400E]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Supabase &ldquo;Confirm Email&rdquo; is Active</div>
                    <p className="mt-0.5">
                      If this staff uses a non-real email (like <code className="font-mono-num">{whatsAppModal.email}</code>), turn OFF <strong>Confirm email</strong> in Supabase Dashboard → Authentication → Providers → Email so they can log in right away.
                    </p>
                  </div>
                </div>
              )}

              <div className="p-3.5 bg-[#F7FAF7] border border-[#E5E7EB] rounded-xl space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Staff Member</span>
                  <span className="font-bold text-[#1F2937]">{whatsAppModal.fullName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">WhatsApp Number</span>
                  <span className="font-mono-num font-semibold text-[#14532D]">{whatsAppModal.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Login ID / Email</span>
                  <span className="font-mono-num font-bold">{whatsAppModal.email}</span>
                </div>
                {whatsAppModal.password && (
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Password</span>
                    <span className="font-mono-num font-bold text-[#16A34A]">{whatsAppModal.password}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  WhatsApp Message Preview
                </label>
                <pre className="p-3 bg-white border border-[#E5E7EB] rounded-xl text-xs whitespace-pre-wrap font-sans text-[#1F2937] max-h-48 overflow-y-auto">
                  {message}
                </pre>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(message).then(() => setCopiedMsg(true)).catch(() => {});
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#F7FAF7] border border-[#E5E7EB] hover:border-[#16A34A] rounded-lg inline-flex items-center gap-1.5"
                >
                  {copiedMsg ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedMsg ? t.auth.copied : t.auth.copyCredentials}</span>
                </button>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t.auth.sendWhatsApp}</span>
                </a>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Staff Profile Modal */}
      <Modal
        open={Boolean(profileStaff)}
        onClose={() => setProfileStaff(null)}
        title={profileStaff ? `${profileStaff.employeeCode} · ${profileStaff.fullName}` : ''}
        maxWidth="max-w-3xl"
      >
        {profileStaff && (() => {
          const cashAcc = db.cashAccounts.find((c) => c.staffId === profileStaff.id);
          const cards = db.staffCards.filter((c) => c.assignedStaffId === profileStaff.id);
          const invs = db.invoices.filter((i) => i.assignedStaffId === profileStaff.id && i.status !== 'Refunded');
          const totalSales = invs.reduce((s, i) => s + i.totalAmount, 0);
          const earnedRev = invs.reduce(
            (s, i) => s + Math.max(0, i.subtotalServiceCharge + i.subtotalAdditionalCharge - i.totalDiscount),
            0
          );
          const comm = db.commissions
            .filter((c) => c.staffId === profileStaff.id && c.status !== 'Reversed')
            .reduce((s, c) => s + c.amount, 0);
          const estimatedPayout =
            (profileStaff.compensationType === 'COMMISSION_PERCENT' ? 0 : profileStaff.basicSalary) + comm;

          return (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-[#F7FAF7] rounded-xl text-xs">
                <div><div className="text-[#6B7280]">Work Mode</div><div className="font-bold text-[#14532D]">{formatCompMode(profileStaff)}</div></div>
                <div><div className="text-[#6B7280]">Cash Account</div><div className="font-mono-num font-bold text-[#14532D]">{formatQAR(cashAcc?.currentBalance ?? 0)}</div></div>
                <div><div className="text-[#6B7280]">Total Sales</div><div className="font-mono-num font-bold">{formatQAR(totalSales)}</div></div>
                <div><div className="text-[#6B7280]">Est. Monthly Payout</div><div className="font-mono-num font-bold text-[#16A34A]">{formatQAR(estimatedPayout)}</div></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-[#E5E7EB] rounded-xl p-3.5">
                  <h4 className="text-xs font-bold mb-2">Registered Cards ({cards.length})</h4>
                  {cards.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">No personal cards registered.</p>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {cards.map((c) => (
                        <div key={c.id} className="flex justify-between">
                          <span>{c.cardNickname} ({c.bankName})</span>
                          <span className="font-mono-num font-semibold">•••• {c.lastFourDigits}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-[#E5E7EB] rounded-xl p-3.5">
                  <h4 className="text-xs font-bold mb-2">Compensation &amp; Monthly Summary</h4>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between"><span className="text-[#6B7280]">Joined</span><span>{formatDateOnly(profileStaff.joiningDate, lang)}</span></div>
                    <div className="flex justify-between"><span className="text-[#6B7280]">Earned Service Revenue</span><span className="font-mono-num font-semibold text-[#16A34A]">{formatQAR(earnedRev)}</span></div>
                    <div className="flex justify-between"><span className="text-[#6B7280]">Base Salary</span><span className="font-mono-num">{formatQAR(profileStaff.basicSalary)}</span></div>
                    <div className="flex justify-between"><span className="text-[#6B7280]">Accrued Commission</span><span className="font-mono-num font-semibold">{formatQAR(comm)}</span></div>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold mb-2">Sales History ({invs.length})</h4>
                <div className="border border-[#E5E7EB] rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F7FAF7] text-[#6B7280]">
                      <tr><th className="text-start px-3 py-2">Invoice #</th><th className="text-start px-3 py-2">Customer</th><th className="text-end px-3 py-2">Total</th><th className="text-start px-3 py-2">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {invs.map((i) => (
                        <tr key={i.id}>
                          <td className="px-3 py-2 font-mono-num font-semibold">{i.invoiceNumber}</td>
                          <td className="px-3 py-2">{i.customerName}</td>
                          <td className="px-3 py-2 text-end font-mono-num">{formatQAR(i.totalAmount)}</td>
                          <td className="px-3 py-2"><StatusLabel status={i.status} /></td>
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
