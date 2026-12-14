import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { Modal } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';

export const ChangePasswordModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { currentUser, changeMyPassword, t, lang } = useApp();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [localError, setLocalError] = useState('');
  const [saving, setSaving] = useState(false);

  const resetAndClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setLocalError('');
    setShowCurrent(false);
    setShowNew(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    if (newPassword.length < 6) {
      setLocalError(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.'
          : 'New password must be at least 6 characters.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError(
        lang === 'ar'
          ? 'كلمة المرور الجديدة وتأكيدها غير متطابقين.'
          : 'New password and confirmation do not match.'
      );
      return;
    }

    setSaving(true);
    const res = await changeMyPassword(currentPassword, newPassword);
    setSaving(false);
    if (res.ok) {
      resetAndClose();
    } else {
      setLocalError(res.message);
    }
  };

  return (
    <Modal open={open} onClose={resetAndClose} title={t.auth.changePassword} maxWidth="max-w-md">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="p-3 bg-[#F7FAF7] border border-[#E5E7EB] rounded-lg flex items-center gap-2.5 text-xs">
          <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
          <div className="min-w-0">
            <div className="font-bold text-[#14532D] truncate">
              {lang === 'ar' ? currentUser?.fullNameAr : currentUser?.fullName}
            </div>
            <div className="text-[#6B7280] font-mono-num truncate">
              {currentUser?.email} · {currentUser ? t.roles[currentUser.role] : ''}
            </div>
          </div>
        </div>

        {localError && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#DC2626]">
            {localError}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#374151] mb-1">
            {t.auth.currentPassword} *
          </label>
          <div className="relative">
            <input
              type={showCurrent ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 pe-10 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((p) => !p)}
              className="absolute inset-y-0 end-0 px-3 flex items-center text-[#6B7280] hover:text-[#1F2937]"
              aria-label="Toggle current password"
            >
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#374151] mb-1">
            {t.auth.newPassword} (min 6) *
          </label>
          <div className="relative">
            <input
              type={showNew ? 'text' : 'password'}
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 pe-10 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              className="absolute inset-y-0 end-0 px-3 flex items-center text-[#6B7280] hover:text-[#1F2937]"
              aria-label="Toggle new password"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#374151] mb-1">
            {t.auth.confirmPassword} *
          </label>
          <input
            type={showNew ? 'text' : 'password'}
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={resetAndClose}
            className="px-4 py-2 text-xs font-semibold border border-[#E5E7EB] rounded-lg hover:bg-[#F7FAF7]"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#14532D] rounded-lg inline-flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{saving ? '...' : t.auth.updatePassword}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
