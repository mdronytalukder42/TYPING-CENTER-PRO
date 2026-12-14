import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
    <div>
      <h1 className="text-xl sm:text-2xl font-bold text-[#1F2937] tracking-tight text-balance">
        {title}
      </h1>
      {subtitle && <p className="text-sm text-[#6B7280] mt-0.5">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);

export const StatCard: React.FC<{
  label: string;
  value: string;
  subtext?: string;
  tone?: 'default' | 'green' | 'warning' | 'danger';
  onClick?: () => void;
}> = ({ label, value, subtext, tone = 'default', onClick }) => {
  const valueColor =
    tone === 'green'
      ? 'text-[#14532D]'
      : tone === 'warning'
      ? 'text-[#B45309]'
      : tone === 'danger'
      ? 'text-[#DC2626]'
      : 'text-[#1F2937]';

  const Container = onClick ? 'button' : 'div';
  return (
    <Container
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-start bg-white border border-[#E5E7EB] rounded-xl p-4 transition-colors ${
        onClick ? 'hover:border-[#16A34A] cursor-pointer' : ''
      }`}
    >
      <div className="text-xs font-medium text-[#6B7280] truncate">{label}</div>
      <div className={`text-xl font-bold mt-1.5 font-mono-num tabular-nums ${valueColor}`}>
        {value}
      </div>
      {subtext && <div className="text-xs text-[#6B7280] mt-1 truncate">{subtext}</div>}
    </Container>
  );
};

export const StatusLabel: React.FC<{
  status: string;
}> = ({ status }) => {
  const normalized = status.toLowerCase();
  let color = 'text-[#6B7280]';
  let Icon = Info;

  if (
    ['paid', 'completed', 'confirmed', 'approved', 'successful', 'active', 'posted', 'reconciled'].includes(
      normalized
    )
  ) {
    color = 'text-[#16A34A]';
    Icon = CheckCircle2;
  } else if (
    ['pending', 'partially paid', 'processing', 'submitted', 'new request', 'draft', 'finalized', 'accrued'].includes(
      normalized
    )
  ) {
    color = 'text-[#D97706]';
    Icon = Clock;
  } else if (['rejected', 'cancelled', 'failed', 'inactive', 'unpaid'].includes(normalized)) {
    color = 'text-[#DC2626]';
    Icon = XCircle;
  } else if (['refunded', 'reversed'].includes(normalized)) {
    color = 'text-[#DC2626]';
    Icon = RotateCcw;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, maxWidth = 'max-w-lg', children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-white border border-[#E5E7EB] rounded-xl shadow-lg overflow-hidden my-auto`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
          <h2 className="text-base font-bold text-[#1F2937]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F7FAF7] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 max-h-[82vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        <AlertTriangle
          className={`w-5 h-5 shrink-0 mt-0.5 ${danger ? 'text-[#DC2626]' : 'text-[#F59E0B]'}`}
        />
        <p className="text-sm text-[#4B5563] leading-relaxed">{message}</p>
      </div>
      <div className="flex items-center justify-end gap-2.5 mt-6">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-[#1F2937] bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F7FAF7]"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-medium text-white rounded-lg ${
            danger ? 'bg-[#DC2626] hover:bg-[#B91C1C]' : 'bg-[#16A34A] hover:bg-[#14532D]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="bg-white border border-[#E5E7EB] rounded-xl py-12 px-6 text-center">
    <p className="text-sm font-semibold text-[#1F2937]">{title}</p>
    {description && <p className="text-xs text-[#6B7280] mt-1 max-w-md mx-auto">{description}</p>}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const SearchInput: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder = 'Search...' }) => (
  <div className="relative flex-1 min-w-[200px]">
    <Search className="w-4 h-4 text-[#6B7280] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full ps-9 pe-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg text-[#1F2937] placeholder-[#9CA3AF] focus:outline-none focus:border-[#16A34A]"
    />
  </div>
);
