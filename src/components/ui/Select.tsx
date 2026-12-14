import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  size?: "sm" | "md";
  className?: string;
  triggerClassName?: string;
}

export function Select({
  value,
  options,
  onChange,
  placeholder = "Select",
  ariaLabel,
  size = "sm",
  className = "",
  triggerClassName = "",
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    minWidth: number;
  }>({ top: 0, left: 0, minWidth: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => o.value === value);

  useLayoutEffect(() => {
    if (!open) return;
    function updatePosition() {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedHeight = Math.min(options.length * 36 + 12, 240);
      const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;
      setMenuStyle({
        ...(openUpward
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
        minWidth: rect.width,
      });
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const baseHeightClass =
    size === "sm"
      ? "h-8 px-3 text-sm font-medium"
      : "h-10 px-3 text-sm font-normal";
  const heightClass = /\bh-/.test(triggerClassName)
    ? baseHeightClass.replace(/\bh-\S+\s*/, "")
    : baseHeightClass;
  const optionSizeClass = "text-sm";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 transition-colors ${heightClass} ${triggerClassName}`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {selected?.icon && (
            <span className="shrink-0 inline-flex items-center justify-center">
              {selected.icon}
            </span>
          )}
          <span className="truncate leading-normal">
            {selected?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open &&
        createPortal(
          <ul
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              top: menuStyle.top,
              bottom: menuStyle.bottom,
              left: menuStyle.left,
              minWidth: menuStyle.minWidth,
            }}
            className="z-[60] max-w-xs max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1 space-y-0.5"
          >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 ${optionSizeClass} cursor-pointer transition-colors ${
                  isSelected
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-medium"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {opt.icon && (
                    <span className="shrink-0 inline-flex items-center justify-center">
                      {opt.icon}
                    </span>
                  )}
                  <span className="truncate leading-normal">{opt.label}</span>
                </span>
                {isSelected && (
                  <Check className="h-3.5 w-3.5 text-brand-500 shrink-0" />
                )}
              </li>
            );
          })}
          </ul>,
          document.body,
        )}
    </div>
  );
}
