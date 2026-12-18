import { IconAlertCircle, IconX } from "@tabler/icons-react";

export interface ToastMessage {
  id: string;
  message: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div aria-live="polite" className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-white px-3.5 py-2.5 text-xs text-red-700 shadow-lg dark:border-red-900 dark:bg-slate-900 dark:text-red-300"
        >
          <IconAlertCircle size={16} stroke={1.65} className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-slate-400 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none dark:hover:text-slate-200"
          >
            <IconX size={14} stroke={1.65} className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
