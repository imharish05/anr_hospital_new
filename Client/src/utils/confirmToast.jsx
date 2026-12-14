import React from 'react';
import toast from 'react-hot-toast';
import { Trash2, X } from 'lucide-react';

/**
 * Shows a clean interactive delete-confirmation toast instead of an inline
 * card prompt or browser window.confirm.
 */
export const confirmDeleteToast = ({
  id,
  title = 'Delete this item?',
  description = 'This action cannot be undone.',
  confirmText = 'Delete',
  cancelText = 'Keep',
  onConfirm,
}) => {
  const toastId = id || `confirm-delete-${Date.now()}`;

  return toast.custom(
    (t) => (
      <div
        role="alertdialog"
        aria-modal="false"
        aria-label={title}
        className={`max-w-sm w-full bg-white rounded-2xl border border-rose-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.25)] p-4 pointer-events-auto transition-all duration-200 ${
          t.visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-2 scale-95'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-slate-900 leading-snug">{title}</p>
            {description && (
              <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => toast.dismiss(t.id)}
            aria-label="Dismiss"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3.5 flex items-center gap-2 justify-end">
          <button
            type="button"
            onClick={() => toast.dismiss(t.id)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={async () => {
              toast.dismiss(t.id);
              if (typeof onConfirm === 'function') {
                await onConfirm();
              }
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            {confirmText}
          </button>
        </div>
      </div>
    ),
    {
      id: toastId,
      duration: 8000,
      position: 'top-center',
    }
  );
};
