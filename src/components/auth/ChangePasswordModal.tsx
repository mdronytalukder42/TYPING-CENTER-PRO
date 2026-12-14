import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { Modal } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';

export const ChangePasswordModal: React.FC<{
  open: boolean;
  onClose: () => void;
  initialForgotMode?: boolean;
}> = ({ open, onClose, initialForgotMode = false }) => {
  const {
    currentUser,
    changeMyPassword,
    resetPasswordFromSession,
    sendPasswordResetEmail,
    t,
    lang,
  } = useApp();
  const [forgotMode, setForgotMode] = useState(initialForgotMode);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [localError, setLocalError] = useState('');
  const [localSuccess, setLocalSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  useEffect(() => {
    if (open) {
      setForgotMode(initialForgotMode);
      setLocalError('');
      setLocalSuccess('');
    }
  }, [open, initialForgotMode]);

  const resetAndClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setLocalError('');
    setLocalSuccess('');
    setShowCurrent(false);
    setShowNew(false);
    setForgotMode(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');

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
    const res = forgotMode
      ? await resetPasswordFromSession(newPassword)
      : await changeMyPassword(currentPassword, newPassword);
    setSaving(false);

    if (res.ok) {
      resetAndClose();
    } else {
      setLocalError(res.message);
    }
  };

  const handleSendResetLink = async () => {
    if (!currentUser?.email) return;
    setLocalError('');
    setLocalSuccess('');
    setSendingEmail(true);
    const res = await sendPasswordResetEmail(currentUser.email);
    setSendingEmail(false);
    if (res.ok) {
      setLocalSuccess(res.message);
    } else {
      setLocalError(res.message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={forgotMode ? (lang === 'ar' ? 'إعادة تعيين كلمة المرور' : 'Reset Forgotten Password') : t.auth.changePassword}
      maxWidth="max-w-md"
    >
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

        {localSuccess && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-medium text-[#14532D]">
            {localSuccess}
          </div>
        )}

        {forgotMode ? (
          <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg space-y-2.5 text-xs text-[#14532D]">
            <div className="font-semibold">
              {lang === 'ar'
                ? 'أنت مسجل الدخول حالياً — يمكنك تعيين كلمة مرور جديدة مباشرة أو إرسال رابط عبر البريد.'
                : 'You are currently signed in — set a new password directly below without entering the old password, or send a reset link to your email.'}
            </div>
            {currentUser?.email && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={() => void handleSendResetLink()}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#BBF7D0] text-[#14532D] hover:bg-[#DCFCE7] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Mail className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>
                    {sendingEmail
                      ? '...'
                      : (lang === 'ar' ? 'إرسال رابط إلى البريد' : `Email Reset Link`)}
                  </span>
                </button>
                {!initialForgotMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setLocalError('');
                      setLocalSuccess('');
                    }}
                    className="px-2.5 py-1.5 text-xs font-semibold text-[#4B5563] hover:text-[#1F2937] inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'الرجوع لكلمة المرور الحالية' : 'Use Current Password'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[#374151]">
                {t.auth.currentPassword} *
              </label>
              <button
                type="button"
                onClick={() => {
                  setForgotMode(true);
                  setCurrentPassword('');
                  setLocalError('');
                  setLocalSuccess('');
                }}
                className="text-xs font-semibold text-[#16A34A] hover:underline"
              >
                {t.auth.forgotPassword}
              </button>
            </div>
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
        )}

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
          <div className="relative">
            <input
              type={showNew ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 pe-10 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#16A34A]"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              className="absolute inset-y-0 end-0 px-3 flex items-center text-[#6B7280] hover:text-[#1F2937]"
              aria-label="Toggle confirm password"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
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
            <span>
              {saving
                ? '...'
                : forgotMode
                  ? (lang === 'ar' ? 'حفظ كلمة المرور الجديدة' : 'Save New Password')
                  : t.auth.updatePassword}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
