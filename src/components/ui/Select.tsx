import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { useFloatingMenu } from "../../hooks/useFloatingMenu";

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
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value);
  const selectedIndex = options.findIndex((o) => o.value === value);

  function openMenu(initialIndex?: number) {
    if (options.length === 0) return;
    setActiveIndex(
      initialIndex ?? (selectedIndex >= 0 ? selectedIndex : 0),
    );
    setOpen(true);
  }

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setActiveIndex(-1);
    if (restoreFocus) {
      buttonRef.current?.focus();
    }
  }, []);

  const handleCloseWithoutFocus = useCallback(() => closeMenu(false), [closeMenu]);
  const handleEscape = useCallback(() => closeMenu(true), [closeMenu]);

  const menuStyle = useFloatingMenu({
    open,
    onClose: handleCloseWithoutFocus,
    onEscape: handleEscape,
    closeOnTab: true,
    triggerRef: buttonRef,
    menuRef,
    containerRef,
    estimatedHeight: Math.min(options.length * 36 + 12, 240),
    repositionKey: options.length,
  });

  function commitOption(opt: SelectOption) {
    onChange(opt.value);
    closeMenu(true);
  }

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeEl = menuRef.current?.children[activeIndex] as
      | HTMLElement
      | undefined;
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  function handleTriggerKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (options.length === 0) return;

    if (!open) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        openMenu(selectedIndex >= 0 ? selectedIndex : 0);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        openMenu(selectedIndex >= 0 ? selectedIndex : options.length - 1);
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % options.length);
        break;
      }
      case "ArrowUp": {
        e.preventDefault();
        setActiveIndex((prev) =>
          prev <= 0 ? options.length - 1 : prev - 1,
        );
        break;
      }
      case "Home": {
        e.preventDefault();
        setActiveIndex(0);
        break;
      }
      case "End": {
        e.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      }
      case "Enter":
      case " ": {
        if (activeIndex >= 0 && options[activeIndex]) {
          e.preventDefault();
          commitOption(options[activeIndex]);
        }
        break;
      }
    }
  }

  const baseHeightClass =
    size === "sm"
      ? "h-8 px-3 text-sm font-medium"
      : "h-10 px-3 text-sm font-normal";
  const heightClass = /\bh-/.test(triggerClassName)
    ? baseHeightClass.replace(/\bh-\S+\s*/, "")
    : baseHeightClass;
  const optionSizeClass = "text-sm";
  const activeOptionId =
    open && activeIndex >= 0 && options[activeIndex]
      ? `${listboxId}-option-${activeIndex}`
      : undefined;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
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
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              top: menuStyle.top,
              bottom: menuStyle.bottom,
              left: menuStyle.left,
              minWidth: menuStyle.minWidth,
              maxWidth: menuStyle.maxWidth,
            }}
            className="z-[60] max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1 space-y-0.5"
          >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIndex;
            return (
              <li
                key={opt.value}
                id={`${listboxId}-option-${idx}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => commitOption(opt)}
                className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 ${optionSizeClass} cursor-pointer transition-colors ${
                  isSelected
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-medium"
                    : isActive
                      ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100"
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
