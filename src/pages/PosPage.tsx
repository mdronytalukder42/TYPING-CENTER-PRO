import React, { useEffect, useMemo, useState } from 'react';
import { ListChecks, Plus, Trash2, UserPlus, Wrench } from 'lucide-react';
import { InvoiceDocumentModal } from '../components/invoices/InvoiceDocumentModal';
import { Modal, PageHeader, SearchInput } from '../components/ui/Primitives';
import { PosLineInput, PosPaymentSplitInput, useApp } from '../context/AppContext';
import { Invoice, PaymentMethodType } from '../types/database';
import { formatQAR } from '../utils/formatters';

const getTodayLocalDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const PosPage: React.FC = () => {
  const { db, currentUser, t, lang, createInvoice, addCustomer, importDefaultQatarServices } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [serviceSearch, setServiceSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customCustomerName, setCustomCustomerName] = useState('');
  const [customCustomerMobile, setCustomCustomerMobile] = useState('');
  const [invoiceDate, setInvoiceDate] = useState<string>(() => getTodayLocalDate());
  const [assignedStaffId, setAssignedStaffId] = useState(currentUser?.staffId ?? '');
  const [cart, setCart] = useState<PosLineInput[]>([]);
  const [autoFillFull, setAutoFillFull] = useState(true);
  const [paymentRows, setPaymentRows] = useState<PosPaymentSplitInput[]>([
    { method: 'Cash', amount: 0 },
  ]);
  const [notes, setNotes] = useState('');
  const [createdInvoice, setCreatedInvoice] = useState<Invoice | null>(null);
  const [pendingCreatedInvoiceId, setPendingCreatedInvoiceId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Quick Add Customer Modal
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [custName, setCustName] = useState('');
  const [custMobile, setCustMobile] = useState('');
  const [custQid, setCustQid] = useState('');

  // Custom OTHER Service Modal
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customCatId, setCustomCatId] = useState('');
  const [customNameEn, setCustomNameEn] = useState('');
  const [customNameAr, setCustomNameAr] = useState('');
  const [customGovFee, setCustomGovFee] = useState('0');
  const [customSvcFee, setCustomSvcFee] = useState('50');
  const [customAddlFee, setCustomAddlFee] = useState('0');
  const [customDiscount, setCustomDiscount] = useState('0');
  const [customNotes, setCustomNotes] = useState('');
  const [customSavePerm, setCustomSavePerm] = useState(false);

  const todayDateStr = getTodayLocalDate();
  const isCustomDate = invoiceDate !== todayDateStr;

  useEffect(() => {
    if (currentUser?.staffId) {
      setAssignedStaffId(currentUser.staffId);
    } else if (!assignedStaffId && db.staff.length > 0) {
      const firstActive = db.staff.find((s) => s.status === 'Active') ?? db.staff[0];
      setAssignedStaffId(firstActive.id);
    }
  }, [currentUser?.staffId, db.staff, assignedStaffId]);

  useEffect(() => {
    if (!customCatId && db.serviceCategories.length > 0) {
      setCustomCatId(db.serviceCategories[0].id);
    }
  }, [db.serviceCategories, customCatId]);

  useEffect(() => {
    if (!pendingCreatedInvoiceId) return;
    const found = db.invoices.find((i) => i.id === pendingCreatedInvoiceId);
    if (found) {
      setCreatedInvoice(found);
      setPendingCreatedInvoiceId(null);
    }
  }, [db.invoices, pendingCreatedInvoiceId]);

  const visibleServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return db.services.filter((s) => {
      if (!s.isActive) return false;
      if (selectedCategory !== 'all' && s.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return s.nameEn.toLowerCase().includes(q) || s.nameAr.includes(q);
    });
  }, [db.services, selectedCategory, serviceSearch]);

  const addCatalogService = (serviceId: string) => {
    const srv = db.services.find((s) => s.id === serviceId);
    if (!srv) return;
    setCart((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        serviceId: srv.id,
        categoryId: srv.categoryId,
        serviceNameEn: srv.nameEn,
        serviceNameAr: srv.nameAr,
        isCustomService: false,
        quantity: 1,
        governmentFee: srv.governmentFee,
        serviceCharge: srv.serviceCharge,
        additionalCharge: srv.additionalCharge,
        discount: 0,
        commissionPerUnit: srv.staffCommission,
      },
    ]);
  };

  const handleAddCustomService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customNameEn.trim()) return;
    setCart((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        serviceId: null,
        categoryId: customCatId,
        serviceNameEn: customNameEn.trim(),
        serviceNameAr: customNameAr.trim() || customNameEn.trim(),
        isCustomService: true,
        savePermanent: customSavePerm && currentUser?.role === 'OWNER',
        quantity: 1,
        governmentFee: Math.max(0, Number(customGovFee) || 0),
        serviceCharge: Math.max(0, Number(customSvcFee) || 0),
        additionalCharge: Math.max(0, Number(customAddlFee) || 0),
        discount: Math.max(0, Number(customDiscount) || 0),
        commissionPerUnit: 5,
        notes: customNotes,
      },
    ]);
    setShowCustomModal(false);
    setCustomNameEn('');
    setCustomNameAr('');
    setCustomGovFee('0');
    setCustomSvcFee('50');
    setCustomAddlFee('0');
    setCustomDiscount('0');
    setCustomNotes('');
    setCustomSavePerm(false);
  };

  const totals = useMemo(() => {
    let gov = 0;
    let svc = 0;
    let addl = 0;
    let disc = 0;
    cart.forEach((line) => {
      gov += line.governmentFee * line.quantity;
      svc += line.serviceCharge * line.quantity;
      addl += line.additionalCharge * line.quantity;
      disc += line.discount;
    });
    const grandTotal = Math.max(0, gov + svc + addl - disc);
    const paidTotal = paymentRows.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const dueTotal = Math.max(0, grandTotal - paidTotal);
    return { gov, svc, addl, disc, grandTotal, paidTotal, dueTotal };
  }, [cart, paymentRows]);

  useEffect(() => {
    if (!autoFillFull || paymentRows.length !== 1) return;
    const target = Number(totals.grandTotal.toFixed(2));
    if (paymentRows[0].amount !== target) {
      setPaymentRows((prev) =>
        prev.length === 1 ? [{ ...prev[0], amount: target }] : prev
      );
    }
  }, [autoFillFull, totals.grandTotal, paymentRows]);

  const fillFullPayment = () => {
    setAutoFillFull(true);
    setPaymentRows([
      {
        method: paymentRows[0]?.method ?? 'Cash',
        amount: Number(totals.grandTotal.toFixed(2)),
        bankAccountId: paymentRows[0]?.bankAccountId ?? db.bankAccounts[0]?.id,
        staffCardId: paymentRows[0]?.staffCardId ?? db.staffCards[0]?.id,
        referenceNumber: paymentRows[0]?.referenceNumber,
      },
    ]);
  };

  const setUnpaidDue = () => {
    setAutoFillFull(false);
    setPaymentRows([{ method: paymentRows[0]?.method ?? 'Cash', amount: 0 }]);
  };

  const handleSubmitInvoice = async (saveAsDraft: boolean) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await createInvoice({
        customerId: customerId || undefined,
        customerName: customerId ? undefined : customCustomerName.trim() || undefined,
        customerMobile: customerId ? undefined : customCustomerMobile.trim() || undefined,
        invoiceDate: invoiceDate || todayDateStr,
        assignedStaffId,
        items: cart,
        payments: paymentRows,
        saveAsDraft,
        notes,
      });
      if (res.ok && res.id) {
        setCart([]);
        setAutoFillFull(true);
        setPaymentRows([{ method: 'Cash', amount: 0 }]);
        setNotes('');
        if (!customerId) {
          setCustomCustomerName('');
          setCustomCustomerMobile('');
        }
        setPendingCreatedInvoiceId(res.id);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await addCustomer({
        fullName: custName,
        mobile: custMobile,
        qidNumber: custQid,
        registrationDate: new Date().toISOString().slice(0, 10),
      });
      if (res.ok && res.id) {
        setCustomerId(res.id);
        setShowNewCustomer(false);
        setCustName('');
        setCustMobile('');
        setCustQid('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.pos.title}
        subtitle={t.pos.govFeeNotice}
        actions={
          <button
            type="button"
            onClick={() => {
              setCustomCatId(
                selectedCategory === 'all' ? (db.serviceCategories[0]?.id ?? '') : selectedCategory
              );
              setShowCustomModal(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
          >
            <Wrench className="w-4 h-4" />
            <span>{t.pos.customOtherService}</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Service Catalog Picker */}
        <div className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-4">
          <SearchInput
            value={serviceSearch}
            onChange={setServiceSearch}
            placeholder={lang === 'ar' ? 'ابحث عن خدمة...' : 'Search services (Visa, QID, WPS, Typing...)'}
          />

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg ${
                selectedCategory === 'all' ? 'bg-[#16A34A] text-white' : 'bg-[#F7FAF7] text-[#4B5563]'
              }`}
            >
              {t.all}
            </button>
            {db.serviceCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg ${
                  selectedCategory === cat.id ? 'bg-[#16A34A] text-white' : 'bg-[#F7FAF7] text-[#4B5563]'
                }`}
              >
                {lang === 'ar' ? cat.nameAr : cat.nameEn}
              </button>
            ))}
          </div>

          <div className="max-h-[480px] overflow-y-auto divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-xl">
            {visibleServices.length === 0 && (
              <div className="px-4 py-6 text-center space-y-2.5 bg-[#F9FAFB]">
                <div className="text-xs font-medium text-[#6B7280]">
                  {db.services.length === 0
                    ? (lang === 'ar'
                        ? 'دليل الخدمات فارغ حالياً في قاعدة البيانات.'
                        : 'No catalog services added yet.')
                    : (lang === 'ar'
                        ? 'لا توجد خدمات مطابقة للبحث.'
                        : 'No services match this category or search.')}
                </div>
                {db.services.length === 0 &&
                  (currentUser?.role === 'OWNER' ||
                    currentUser?.role === 'ADMIN' ||
                    currentUser?.role === 'MANAGER') && (
                    <button
                      type="button"
                      disabled={loadingCatalog}
                      onClick={async () => {
                        setLoadingCatalog(true);
                        try {
                          await importDefaultQatarServices();
                        } finally {
                          setLoadingCatalog(false);
                        }
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>
                        {loadingCatalog
                          ? (lang === 'ar' ? 'جاري التحميل...' : 'Loading Services...')
                          : (lang === 'ar'
                              ? 'تحميل خدمات قطر القياسية (54)'
                              : 'Load Standard Qatar Services (54)')}
                      </span>
                    </button>
                  )}
              </div>
            )}

            {visibleServices.map((srv, idx) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => addCatalogService(srv.id)}
                className="w-full text-start px-3.5 py-2.5 hover:bg-[#F7FAF7] flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0 flex items-start gap-2.5">
                  <span className="font-mono-num text-[11px] font-bold text-[#16A34A] bg-[#F7FAF7] border border-[#DCFCE7] rounded px-1.5 py-0.5 shrink-0 mt-0.5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1F2937] truncate">
                      {lang === 'ar' ? srv.nameAr : srv.nameEn}
                    </div>
                    <div className="text-[11px] text-[#6B7280] font-mono-num">
                      Gov: {srv.governmentFee} · Svc: {srv.serviceCharge} QAR
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-[#14532D] shrink-0">
                  + {formatQAR(srv.defaultPrice)}
                </span>
              </button>
            ))}

            {/* Mandatory OTHER option inside every category */}
            <button
              type="button"
              onClick={() => {
                setCustomCatId(
                  selectedCategory === 'all' ? (db.serviceCategories[0]?.id ?? '') : selectedCategory
                );
                setShowCustomModal(true);
              }}
              className="w-full text-start px-3.5 py-3 bg-[#DCFCE7]/50 hover:bg-[#DCFCE7] flex items-center justify-between text-xs font-bold text-[#14532D]"
            >
              <span>+ {t.pos.customOtherService}</span>
              <span>{lang === 'ar' ? 'إدخال مخصص' : 'Custom Form'}</span>
            </button>
          </div>
        </div>

        {/* Right: Invoice Builder & Multi-Method Settlement */}
        <div className="xl:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-5">
          {/* Customer (Optional), Assigned Staff & Invoice Date */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#374151]">
                    {t.pos.selectCustomer}{' '}
                    <span className="font-normal text-[#6B7280]">({lang === 'ar' ? 'اختياري' : 'Optional'})</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomer(true)}
                    className="text-xs font-semibold text-[#16A34A] hover:underline inline-flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{t.pos.quickAddCustomer}</span>
                  </button>
                </div>
                <select
                  value={customerId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCustomerId(next);
                    if (next) {
                      setCustomCustomerName('');
                      setCustomCustomerMobile('');
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="">
                    {lang === 'ar'
                      ? '-- عميل مباشر / كتابة الاسم أدناه --'
                      : '-- Walk-in / Type Name Below (Optional) --'}
                  </option>
                  {db.customers
                    .filter((c) => c.customerCode !== 'CUS-WALKIN')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customerCode} · {c.fullName}
                        {c.mobile ? ` (${c.mobile})` : ''}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  {t.pos.assignedStaff}
                </label>
                <select
                  value={assignedStaffId}
                  onChange={(e) => setAssignedStaffId(e.target.value)}
                  disabled={currentUser?.role === 'STAFF'}
                  className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white disabled:bg-[#F9FAFB]"
                >
                  {db.staff
                    .filter((s) => s.status === 'Active')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.employeeCode} · {lang === 'ar' ? s.fullNameAr : s.fullName}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3 bg-[#F7FAF7] border border-[#E5E7EB] rounded-xl">
              {!customerId ? (
                <>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                      {lang === 'ar' ? 'اسم العميل (اختياري)' : 'Customer Name (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={customCustomerName}
                      onChange={(e) => setCustomCustomerName(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'اتركه فارغاً لعميل مباشر'
                          : 'Leave blank for Walk-in Customer'
                      }
                      className="w-full px-3 py-1.5 text-sm border border-[#E5E7EB] rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                      {lang === 'ar' ? 'رقم الجوال (اختياري)' : 'Mobile (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={customCustomerMobile}
                      onChange={(e) => setCustomCustomerMobile(e.target.value)}
                      placeholder="+974 ..."
                      className="w-full px-3 py-1.5 text-sm border border-[#E5E7EB] rounded-lg bg-white font-mono-num"
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-8 text-xs text-[#4B5563] py-1.5">
                  {lang === 'ar' ? 'عميل محفوظ:' : 'Saved customer selected:'}{' '}
                  <span className="font-semibold text-[#14532D]">
                    {db.customers.find((c) => c.id === customerId)?.fullName}
                  </span>
                </div>
              )}

              <div className="sm:col-span-4">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-[#374151]">
                    {lang === 'ar' ? 'تاريخ الفاتورة' : 'Invoice Date'}
                    {!isCustomDate && (
                      <span className="ms-1 font-normal text-[#16A34A]">
                        ({lang === 'ar' ? 'تلقائي' : 'Auto'})
                      </span>
                    )}
                  </label>
                  {isCustomDate && (
                    <button
                      type="button"
                      onClick={() => setInvoiceDate(todayDateStr)}
                      className="text-[11px] font-semibold text-[#16A34A] hover:underline"
                    >
                      {lang === 'ar' ? 'اليوم' : 'Today'}
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value || todayDateStr)}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#E5E7EB] rounded-lg bg-white font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          {cart.length === 0 ? (
            <div className="py-10 px-4 text-center border border-dashed border-[#D1D5DB] rounded-xl text-sm text-[#6B7280]">
              {t.pos.cartEmpty}
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#E5E7EB] rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-[#F7FAF7] text-[#6B7280] border-b border-[#E5E7EB]">
                  <tr>
                    <th className="text-start px-3 py-2">Service</th>
                    <th className="text-center px-2 py-2">{t.pos.quantity}</th>
                    <th className="text-end px-2 py-2">{t.pos.govFee}</th>
                    <th className="text-end px-2 py-2">{t.pos.serviceCharge}</th>
                    <th className="text-end px-2 py-2">{t.pos.additionalCharge}</th>
                    <th className="text-end px-2 py-2">{t.pos.discount}</th>
                    <th className="text-end px-2 py-2">{t.pos.lineTotal}</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {cart.map((line) => {
                    const lineTotal = Math.max(
                      0,
                      (line.governmentFee + line.serviceCharge + line.additionalCharge) * line.quantity -
                        line.discount
                    );
                    const updateLine = (patch: Partial<PosLineInput>) =>
                      setCart((prev) => prev.map((x) => (x.id === line.id ? { ...x, ...patch } : x)));
                    return (
                      <tr key={line.id}>
                        <td className="px-3 py-2 font-semibold text-[#1F2937] max-w-[160px] truncate">
                          {lang === 'ar' ? line.serviceNameAr : line.serviceNameEn}
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <input
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) => updateLine({ quantity: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-12 px-1.5 py-1 text-center border border-[#E5E7EB] rounded font-mono-num"
                          />
                        </td>
                        <td className="px-1 py-1.5 text-end">
                          <input
                            type="number"
                            min={0}
                            value={line.governmentFee}
                            onChange={(e) => updateLine({ governmentFee: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-16 px-1.5 py-1 text-end border border-[#E5E7EB] rounded font-mono-num"
                          />
                        </td>
                        <td className="px-1 py-1.5 text-end">
                          <input
                            type="number"
                            min={0}
                            value={line.serviceCharge}
                            onChange={(e) => updateLine({ serviceCharge: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-16 px-1.5 py-1 text-end border border-[#E5E7EB] rounded font-mono-num"
                          />
                        </td>
                        <td className="px-1 py-1.5 text-end">
                          <input
                            type="number"
                            min={0}
                            value={line.additionalCharge}
                            onChange={(e) => updateLine({ additionalCharge: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-14 px-1.5 py-1 text-end border border-[#E5E7EB] rounded font-mono-num"
                          />
                        </td>
                        <td className="px-1 py-1.5 text-end">
                          <input
                            type="number"
                            min={0}
                            value={line.discount}
                            onChange={(e) => updateLine({ discount: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-14 px-1.5 py-1 text-end border border-[#E5E7EB] rounded font-mono-num text-[#DC2626]"
                          />
                        </td>
                        <td className="px-2 py-2 text-end font-mono-num font-bold text-[#14532D]">
                          {lineTotal.toFixed(2)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => setCart((prev) => prev.filter((x) => x.id !== line.id))}
                            className="text-[#6B7280] hover:text-[#DC2626]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Totals Separation Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-[#F7FAF7] rounded-xl text-xs">
            <div>
              <div className="text-[#6B7280]">{t.pos.govFee}</div>
              <div className="font-mono-num font-bold text-[#1F2937] mt-0.5">{formatQAR(totals.gov)}</div>
            </div>
            <div>
              <div className="text-[#6B7280]">Earned Service Revenue</div>
              <div className="font-mono-num font-bold text-[#16A34A] mt-0.5">
                {formatQAR(Math.max(0, totals.svc + totals.addl - totals.disc))}
              </div>
            </div>
            <div>
              <div className="text-[#6B7280]">{t.pos.discount}</div>
              <div className="font-mono-num font-bold text-[#DC2626] mt-0.5">{formatQAR(totals.disc)}</div>
            </div>
            <div>
              <div className="text-[#6B7280]">Invoice Total</div>
              <div className="font-mono-num text-base font-bold text-[#14532D] mt-0.5">
                {formatQAR(totals.grandTotal)}
              </div>
            </div>
          </div>

          {/* Multi-Payment Split */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#1F2937]">{t.pos.paymentSplit}</span>
                {totals.grandTotal > 0 && totals.dueTotal <= 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#14532D]">
                    {lang === 'ar' ? 'مدفوع تلقائياً' : 'Direct PAID'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fillFullPayment}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                    autoFillFull
                      ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]'
                      : 'bg-white border-[#E5E7EB] text-[#16A34A] hover:bg-[#F7FAF7]'
                  }`}
                >
                  {lang === 'ar' ? 'دفع كامل' : 'Full Paid'} ({formatQAR(totals.grandTotal)})
                </button>
                <button
                  type="button"
                  onClick={setUnpaidDue}
                  className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#E5E7EB] text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg"
                >
                  {lang === 'ar' ? 'آجل / غير مدفوع' : 'Unpaid / Due'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoFillFull(false);
                    setPaymentRows((prev) => [...prev, { method: 'Cash', amount: 0 }]);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold bg-[#F7FAF7] border border-[#E5E7EB] rounded-lg inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>{t.pos.addPaymentRow}</span>
                </button>
              </div>
            </div>

            {paymentRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <select
                  value={row.method}
                  onChange={(e) =>
                    setPaymentRows((prev) =>
                      prev.map((r, i) =>
                        i === idx
                          ? {
                              ...r,
                              method: e.target.value as PaymentMethodType,
                              bankAccountId: db.bankAccounts[0]?.id,
                              staffCardId: db.staffCards[0]?.id,
                            }
                          : r
                      )
                    )
                  }
                  className="sm:col-span-4 px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="Cash">Cash (Staff Cash Ledger)</option>
                  <option value="Card">POS Card (Bank Settlement)</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Online Staff Card">Online Staff Card</option>
                </select>

                {(row.method === 'Bank Transfer' || row.method === 'Card') && (
                  <select
                    value={row.bankAccountId || ''}
                    onChange={(e) =>
                      setPaymentRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, bankAccountId: e.target.value } : r))
                      )
                    }
                    className="sm:col-span-4 px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    {db.bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} (•••• {b.lastFourDigits})
                      </option>
                    ))}
                  </select>
                )}

                {row.method === 'Online Staff Card' && (
                  <select
                    value={row.staffCardId || ''}
                    onChange={(e) =>
                      setPaymentRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, staffCardId: e.target.value } : r))
                      )
                    }
                    className="sm:col-span-4 px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    {db.staffCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.cardNickname} (•••• {c.lastFourDigits})
                      </option>
                    ))}
                  </select>
                )}

                {row.method === 'Cash' && (
                  <input
                    type="text"
                    placeholder="Optional Ref #"
                    value={row.referenceNumber || ''}
                    onChange={(e) =>
                      setPaymentRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, referenceNumber: e.target.value } : r))
                      )
                    }
                    className="sm:col-span-4 px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg"
                  />
                )}

                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={row.amount}
                  onChange={(e) => {
                    setAutoFillFull(false);
                    const nextVal = Math.max(0, Number(e.target.value) || 0);
                    setPaymentRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, amount: nextVal } : r))
                    );
                  }}
                  className="sm:col-span-3 px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg font-mono-num text-end"
                />

                {paymentRows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPaymentRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 text-[#6B7280] hover:text-[#DC2626] flex justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}

            <div className="flex justify-between text-xs pt-2 border-t border-[#E5E7EB]">
              <span className="text-[#16A34A] font-semibold font-mono-num">
                {t.pos.paidNow}: {formatQAR(totals.paidTotal)}
              </span>
              <span className="text-[#DC2626] font-semibold font-mono-num">
                {t.pos.dueBalance}: {formatQAR(totals.dueTotal)}
              </span>
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Invoice notes (application ref, QID tracking, delivery instructions)..."
            className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
          />

          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              disabled={cart.length === 0 || submitting || !assignedStaffId}
              onClick={() => void handleSubmitInvoice(true)}
              className="px-4 py-2.5 text-xs font-semibold text-[#1F2937] bg-white border border-[#E5E7EB] hover:bg-[#F7FAF7] rounded-lg disabled:opacity-50"
            >
              {t.pos.saveDraft}
            </button>
            <button
              type="button"
              disabled={cart.length === 0 || submitting || !assignedStaffId}
              onClick={() => void handleSubmitInvoice(false)}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg disabled:opacity-50"
            >
              {totals.grandTotal > 0 && totals.dueTotal <= 0
                ? (lang === 'ar' ? 'إصدار الفاتورة (مدفوع)' : 'Post Invoice & Mark PAID')
                : t.pos.finalizeInvoice}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Add Customer Modal */}
      <Modal open={showNewCustomer} onClose={() => setShowNewCustomer(false)} title={t.pos.quickAddCustomer}>
        <form onSubmit={handleCreateQuickCustomer} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <input required value={custName} onChange={(e) => setCustName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Mobile *</label>
            <input required value={custMobile} onChange={(e) => setCustMobile(e.target.value)} placeholder="+974 5xxx xxxx" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">QID (Optional)</label>
            <input value={custQid} onChange={(e) => setCustQid(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewCustomer(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">
              {t.cancel}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">
              {t.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Custom OTHER Service Modal */}
      <Modal open={showCustomModal} onClose={() => setShowCustomModal(false)} title={t.pos.customServiceTitle}>
        <form onSubmit={handleAddCustomService} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{t.pos.selectCategory}</label>
            <select value={customCatId} onChange={(e) => setCustomCatId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              {db.serviceCategories.map((c) => (
                <option key={c.id} value={c.id}>{lang === 'ar' ? c.nameAr : c.nameEn}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.pos.customNameEn} *</label>
            <input required value={customNameEn} onChange={(e) => setCustomNameEn(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.pos.customNameAr}</label>
            <input value={customNameAr} onChange={(e) => setCustomNameAr(e.target.value)} dir="rtl" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1">{t.pos.govFee}</label>
              <input type="number" min={0} value={customGovFee} onChange={(e) => setCustomGovFee(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t.pos.serviceCharge}</label>
              <input type="number" min={0} value={customSvcFee} onChange={(e) => setCustomSvcFee(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t.pos.additionalCharge}</label>
              <input type="number" min={0} value={customAddlFee} onChange={(e) => setCustomAddlFee(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t.pos.discount}</label>
              <input type="number" min={0} value={customDiscount} onChange={(e) => setCustomDiscount(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.notes}</label>
            <input value={customNotes} onChange={(e) => setCustomNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>

          <div className="p-3 bg-[#F7FAF7] rounded-lg space-y-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="saveOpt" checked={!customSavePerm} onChange={() => setCustomSavePerm(false)} />
              <span>{t.pos.useOnceOnly}</span>
            </label>
            <label className={`flex items-center gap-2 ${currentUser?.role === 'OWNER' ? 'cursor-pointer' : 'opacity-50'}`}>
              <input
                type="radio"
                name="saveOpt"
                disabled={currentUser?.role !== 'OWNER'}
                checked={customSavePerm}
                onChange={() => setCustomSavePerm(true)}
              />
              <span>{t.pos.savePermanent}</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCustomModal(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">
              {t.cancel}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">
              Add to Invoice
            </button>
          </div>
        </form>
      </Modal>

      <InvoiceDocumentModal invoice={createdInvoice} onClose={() => setCreatedInvoice(null)} />
    </div>
  );
};
