import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Mail, ShieldCheck } from 'lucide-react';
import { Modal } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';

export const ChangeEmailModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { currentUser, changeMyEmail, t, lang } = useApp();
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [localSuccess, setLocalSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setNewEmail('');
      setCurrentPassword('');
      setLocalError('');
      setLocalSuccess('');
      setShowPassword(false);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');

    const cleaned = newEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) {
      setLocalError(
        lang === 'ar'
          ? 'يرجى إدخال بريد إلكتروني صحيح (مثل owner@gmail.com).'
          : 'Please enter a valid email address (e.g. owner@gmail.com).'
      );
      return;
    }
    if (cleaned === (currentUser?.email ?? '').toLowerCase()) {
      setLocalError(
        lang === 'ar'
          ? 'البريد الإلكتروني الجديد مطابق للبريد الحالي.'
          : 'New email address must be different from your current email.'
      );
      return;
    }
    if (!currentPassword) {
      setLocalError(
        lang === 'ar'
          ? 'يرجى إدخال كلمة المرور الحالية للتأكيد.'
          : 'Enter your current password to confirm this change.'
      );
      return;
    }

    setSaving(true);
    const res = await changeMyEmail(cleaned, currentPassword);
    setSaving(false);

    if (res.ok) {
      setLocalSuccess(res.message);
      setCurrentPassword('');
      if (!res.emailConfirmationNeeded) {
        onClose();
      }
    } else {
      setLocalError(res.message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.auth.changeEmail}
      maxWidth="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="p-3 bg-[#F7FAF7] border border-[#E5E7EB] rounded-lg flex items-center gap-2.5 text-xs">
          <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
          <div className="min-w-0">
            <div className="font-bold text-[#14532D] truncate">
              {lang === 'ar' ? 'البريد الإلكتروني الحالي' : 'Current Login Email'}
            </div>
            <div className="text-[#6B7280] font-mono-num truncate">
              {currentUser?.email}
            </div>
          </div>
        </div>

        {localError && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#DC2626]">
            {localError}
          </div>
        )}

        {localSuccess && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-medium text-[#14532D]">
            {localSuccess}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#374151] mb-1">
            {t.auth.newEmail} *
          </label>
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="new-owner@gmail.com"
            className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#374151] mb-1">
            {t.auth.currentPassword} *
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 pe-10 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="absolute inset-y-0 end-0 px-3 flex items-center text-[#6B7280] hover:text-[#1F2937]"
              aria-label="Toggle password"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-[#6B7280] leading-relaxed">
          {lang === 'ar'
            ? 'إذا كان تأكيد البريد الإلكتروني مفعّلاً في Supabase، سيتم إرسال رابط تأكيد إلى البريد الجديد قبل التغيير النهائي.'
            : 'If Supabase email confirmation is enabled, a confirmation link will be sent to your new inbox before login switches over.'}
        </p>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg hover:bg-[#F7FAF7]"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{saving ? '...' : t.auth.updateEmail}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
