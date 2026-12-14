import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  maxWidthClass = 'max-w-2xl',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-[10px] border border-white/[0.14] bg-[#14161C] shadow-2xl`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-white/[0.1] bg-[#14161C]/95 backdrop-blur-md px-6 py-4">
          <div className="min-w-0">
            <h2
              id="modal-title"
              className="font-display text-lg font-bold tracking-[-0.02em] text-white"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 font-mono text-xs text-[#8E96A5]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.1] text-[#8E96A5] transition-colors hover:border-white/25 hover:bg-[#1B1E26] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  isPending?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  isPending = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <p className="text-sm leading-relaxed text-[#8E96A5]">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={isPending}
          className="rounded-md border border-white/[0.12] bg-[#1B1E26] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.04em] text-[#F2F4F8] transition-colors hover:border-white/25 disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isPending}
          className={`rounded-md px-4 py-2 font-mono text-xs font-bold uppercase tracking-[0.04em] transition-opacity disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#14161C] ${
            variant === 'danger'
              ? 'bg-[#FF5A5A] text-black hover:opacity-90 focus-visible:ring-[#FF5A5A]'
              : 'bg-[#FF5A36] text-white hover:opacity-90 focus-visible:ring-[#FF5A36]'
          }`}
        >
          {isPending ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
