import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useApp, type ToastVariant } from '../../context/MemberContext.tsx';

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; icon: typeof CheckCircle2; iconColor: string }
> = {
  success: {
    container: 'border-[#10B981]/40 bg-[#14161C] text-[#F2F4F8]',
    icon: CheckCircle2,
    iconColor: 'text-[#10B981]',
  },
  error: {
    container: 'border-[#FF5A5A]/40 bg-[#14161C] text-[#F2F4F8]',
    icon: AlertCircle,
    iconColor: 'text-[#FF5A5A]',
  },
  warning: {
    container: 'border-[#FFD027]/40 bg-[#14161C] text-[#F2F4F8]',
    icon: AlertTriangle,
    iconColor: 'text-[#FFD027]',
  },
  info: {
    container: 'border-[#00F0FF]/40 bg-[#14161C] text-[#F2F4F8]',
    icon: Info,
    iconColor: 'text-[#00F0FF]',
  },
};

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-3 rounded-[10px] border px-4 py-3 shadow-2xl transition-all ${style.container}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} />
            <p className="flex-1 text-xs font-medium leading-snug">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[#8E96A5] transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
