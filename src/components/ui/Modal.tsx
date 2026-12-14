import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps {
  title: string;
  icon?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  maxWidthClass?: string;
  closeOnEscape?: boolean;
  children: ReactNode;
}

export function Modal({
  title,
  icon,
  onClose,
  closeLabel,
  maxWidthClass = "max-w-lg",
  closeOnEscape = true,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!closeOnEscape) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeOnEscape, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/55 p-4 select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl dark:shadow-black/50`}
      >
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            {icon}
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel ?? `Close ${title}`}
            className="rounded-md p-1 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {children}
      </div>
    </div>
  );
}
