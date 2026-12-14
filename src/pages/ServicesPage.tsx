import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, ListChecks, Plus, Trash2 } from 'lucide-react';
import { EmptyState, Modal, PageHeader, SearchInput, StatusLabel } from '../components/ui/Primitives';
import { useApp } from '../context/AppContext';
import { ServiceItem } from '../types/database';
import { exportToExcel, formatQAR } from '../utils/formatters';

export const ServicesPage: React.FC = () => {
  const {
    db,
    currentUser,
    t,
    lang,
    addService,
    updateService,
    deleteUnusedService,
    importDefaultQatarServices,
  } = useApp();
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [importingCatalog, setImportingCatalog] = useState(false);

  const [categoryId, setCategoryId] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [governmentFee, setGovernmentFee] = useState('0');
  const [serviceCharge, setServiceCharge] = useState('50');
  const [additionalCharge, setAdditionalCharge] = useState('0');
  const [staffCommission, setStaffCommission] = useState('5');
  const [description, setDescription] = useState('');

  const canManage =
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';

  useEffect(() => {
    if (!categoryId && db.serviceCategories.length > 0) {
      setCategoryId(db.serviceCategories[0].id);
    }
  }, [db.serviceCategories, categoryId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.services.filter((s) => {
      if (catFilter !== 'all' && s.categoryId !== catFilter) return false;
      if (!q) return true;
      return s.nameEn.toLowerCase().includes(q) || s.nameAr.includes(q);
    });
  }, [db.services, catFilter, search]);

  const openNew = () => {
    setEditing(null);
    setCategoryId(catFilter === 'all' ? (db.serviceCategories[0]?.id ?? '') : catFilter);
    setNameEn('');
    setNameAr('');
    setGovernmentFee('0');
    setServiceCharge('50');
    setAdditionalCharge('0');
    setStaffCommission('5');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (s: ServiceItem) => {
    setEditing(s);
    setCategoryId(s.categoryId);
    setNameEn(s.nameEn);
    setNameAr(s.nameAr);
    setGovernmentFee(String(s.governmentFee));
    setServiceCharge(String(s.serviceCharge));
    setAdditionalCharge(String(s.additionalCharge));
    setStaffCommission(String(s.staffCommission));
    setDescription(s.description ?? '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const payload = {
        categoryId,
        nameEn: nameEn.trim(),
        nameAr: nameAr.trim() || nameEn.trim(),
        governmentFee: Math.max(0, Number(governmentFee) || 0),
        serviceCharge: Math.max(0, Number(serviceCharge) || 0),
        additionalCharge: Math.max(0, Number(additionalCharge) || 0),
        staffCommission: Math.max(0, Number(staffCommission) || 0),
        description,
        isActive: editing ? editing.isActive : true,
      };
      const res = editing
        ? await updateService(editing.id, payload)
        : await addService(payload);
      if (res.ok) setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    exportToExcel(
      'services-catalog',
      'Services',
      filtered.map((s) => ({
        NameEN: s.nameEn,
        NameAR: s.nameAr,
        GovFee: s.governmentFee,
        ServiceCharge: s.serviceCharge,
        AdditionalCharge: s.additionalCharge,
        DefaultPrice: s.defaultPrice,
        StaffCommission: s.staffCommission,
        Status: s.isActive ? 'Active' : 'Inactive',
      }))
    );
  };

  const handleRestoreCatalog = async () => {
    if (importingCatalog) return;
    setImportingCatalog(true);
    try {
      await importDefaultQatarServices();
    } finally {
      setImportingCatalog(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.nav.services}
        subtitle={
          lang === 'ar'
            ? 'دليل خدمات مركز الطباعة الكامل مع الرسوم الحكومية وأتعاب الخدمة والعمولة'
            : 'Complete Qatar typing center catalog with separated government fees, service charges, and commissions'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <button
                type="button"
                disabled={importingCatalog}
                onClick={() => void handleRestoreCatalog()}
                className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#F7FAF7] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <ListChecks className="w-4 h-4" />
                <span>
                  {importingCatalog
                    ? (lang === 'ar' ? 'جاري التحميل...' : 'Loading...')
                    : (lang === 'ar' ? 'استعادة الخدمات القطرية' : 'Load Qatar Services')}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              className="px-3.5 py-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t.exportExcel}</span>
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openNew}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{t.add}</span>
              </button>
            )}
          </div>
        }
      />

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search services in English or Arabic..." />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
              catFilter === 'all' ? 'bg-[#16A34A] text-white' : 'bg-[#F7FAF7] text-[#4B5563]'
            }`}
          >
            {t.all} ({db.services.length})
          </button>
          {db.serviceCategories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                catFilter === c.id ? 'bg-[#16A34A] text-white' : 'bg-[#F7FAF7] text-[#4B5563]'
              }`}
            >
              {lang === 'ar' ? c.nameAr : c.nameEn}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 text-center space-y-3">
          <EmptyState title={t.noRecords} />
          {db.services.length === 0 && canManage && (
            <button
              type="button"
              disabled={importingCatalog}
              onClick={() => void handleRestoreCatalog()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <ListChecks className="w-4 h-4" />
              <span>
                {importingCatalog
                  ? (lang === 'ar' ? 'جاري تحميل قائمة الخدمات...' : 'Loading Qatar Service Catalog...')
                  : (lang === 'ar' ? 'تحميل قائمة خدمات قطر القياسية (54 خدمة)' : 'Load Standard Qatar Typing Services (54)')}
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7FAF7] text-xs text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="text-start px-3 py-3 w-12">#</th>
                <th className="text-start px-4 py-3">Service Name (EN / AR)</th>
                <th className="text-start px-4 py-3">Category</th>
                <th className="text-end px-4 py-3">Gov Fee</th>
                <th className="text-end px-4 py-3">Service Charge</th>
                <th className="text-end px-4 py-3">Default Price</th>
                <th className="text-end px-4 py-3">Commission</th>
                <th className="text-start px-4 py-3">{t.status}</th>
                {canManage && <th className="text-end px-4 py-3">{t.actions}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((s, idx) => {
                const cat = db.serviceCategories.find((c) => c.id === s.categoryId);
                return (
                  <tr key={s.id} className="hover:bg-[#F7FAF7]/60">
                    <td className="px-3 py-2.5 font-mono-num text-xs text-[#6B7280]">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#1F2937]">{s.nameEn}</div>
                      <div className="text-xs text-[#6B7280]" dir="rtl">{s.nameAr}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#4B5563]">{cat ? (lang === 'ar' ? cat.nameAr : cat.nameEn) : ''}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num">{formatQAR(s.governmentFee)}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num text-[#16A34A]">{formatQAR(s.serviceCharge)}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num font-bold">{formatQAR(s.defaultPrice)}</td>
                    <td className="px-4 py-2.5 text-end font-mono-num text-xs">{formatQAR(s.staffCommission)}</td>
                    <td className="px-4 py-2.5"><StatusLabel status={s.isActive ? 'Active' : 'Inactive'} /></td>
                    {canManage && (
                      <td className="px-4 py-2.5 text-end space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="px-2.5 py-1 text-xs font-semibold border border-[#E5E7EB] rounded-lg"
                        >
                          {t.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateService(s.id, { isActive: !s.isActive })}
                          className="px-2.5 py-1 text-xs font-semibold bg-[#F7FAF7] border border-[#E5E7EB] rounded-lg"
                        >
                          {s.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        {currentUser?.role === 'OWNER' && (
                          <button
                            type="button"
                            onClick={() => void deleteUnusedService(s.id)}
                            className="p-1.5 text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg"
                            title="Delete unused service"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Service' : 'Add Service'}>
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Category</label>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              {db.serviceCategories.map((c) => (
                <option key={c.id} value={c.id}>{lang === 'ar' ? c.nameAr : c.nameEn}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">English Name *</label>
            <input required value={nameEn} onChange={(e) => setNameEn(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Arabic Name</label>
            <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} dir="rtl" className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Gov Fee</label>
              <input type="number" min={0} value={governmentFee} onChange={(e) => setGovernmentFee(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Service Fee</label>
              <input type="number" min={0} value={serviceCharge} onChange={(e) => setServiceCharge(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Additional</label>
              <input type="number" min={0} value={additionalCharge} onChange={(e) => setAdditionalCharge(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Commission</label>
              <input type="number" min={0} value={staffCommission} onChange={(e) => setStaffCommission(e.target.value)} className="w-full px-2.5 py-2 text-sm border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg">{t.cancel}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg">{t.save}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
