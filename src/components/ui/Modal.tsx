import { IconX } from "@tabler/icons-react";
import { useEffect, type ReactNode } from "react";

import { cn } from "../../lib/cn";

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-xs select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          "w-full overflow-hidden rounded-xl border border-black/8 bg-white shadow-2xl dark:border-white/10 dark:bg-[#232325]",
          maxWidthClass,
        )}
      >
        <header className="flex items-center justify-between gap-4 border-b border-black/6 px-4 py-3 dark:border-white/8">
          <div className="flex min-w-0 items-center gap-2">
            {icon}
            <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel ?? `Close ${title}`}
            className="shrink-0 cursor-pointer rounded-md p-1 text-black/50 transition-colors hover:bg-black/5 hover:text-black/85 focus-visible:ring-2 focus-visible:ring-brand-500/25 focus-visible:outline-none dark:text-white/50 dark:hover:bg-white/8 dark:hover:text-white/90"
          >
            <IconX size={16} stroke={1.65} className="h-4 w-4" />
          </button>
        </header>

        {children}
      </div>
    </div>
  );
}
