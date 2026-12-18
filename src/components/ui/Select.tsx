import { IconCheck, IconChevronDown, IconSearch, IconX } from "@tabler/icons-react";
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

import { useFloatingMenu } from "../../hooks/useFloatingMenu";
import { cn } from "../../lib/cn";

export interface SelectOption {
  value: string;
  label: string;
  icon?: ReactNode;
  keywords?: string;
  separatorBefore?: boolean;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  placeholderIcon?: ReactNode;
  ariaLabel?: string;
  size?: "sm" | "md";
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  showPlaceholderWhenEmpty?: boolean;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
}

export function Select({
  value,
  options,
  onChange,
  placeholder = "Select",
  placeholderIcon,
  ariaLabel,
  size = "sm",
  searchable = false,
  searchPlaceholder = "Search...",
  emptyMessage = "No matching options",
  showPlaceholderWhenEmpty = false,
  className = "",
  triggerClassName = "",
  menuClassName,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const filteredOptions = (() => {
    const q = searchQuery.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) || (opt.keywords?.toLowerCase().includes(q) ?? false),
    );
  })();

  const selected = options.find((o) => o.value === value);
  const selectedIndex = filteredOptions.findIndex((o) => o.value === value);

  function openMenu(initialIndex?: number) {
    if (options.length === 0) return;
    setSearchQuery("");
    setActiveIndex(initialIndex ?? (selectedIndex >= 0 ? selectedIndex : 0));
    setOpen(true);
  }

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setActiveIndex(-1);
    setSearchQuery("");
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
    estimatedHeight: Math.min(options.length * 36 + (searchable ? 52 : 12), 280),
    repositionKey: filteredOptions.length,
  });

  function commitOption(opt: SelectOption) {
    onChange(opt.value);
    closeMenu(true);
  }

  useEffect(() => {
    if (!open) return;
    if (searchable) {
      searchInputRef.current?.focus();
    } else {
      buttonRef.current?.focus();
    }
  }, [open, searchable]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeEl =
      menuRef.current?.querySelectorAll<HTMLElement>("[role='option']")?.[activeIndex];
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  function handleTriggerKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (options.length === 0) return;

    if (!open) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        openMenu(selectedIndex >= 0 ? selectedIndex : 0);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        openMenu(selectedIndex >= 0 ? selectedIndex : options.length - 1);
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        e.stopPropagation();
        if (filteredOptions.length === 0) return;
        setActiveIndex((prev) => (prev + 1) % filteredOptions.length);
        break;
      }
      case "ArrowUp": {
        e.preventDefault();
        e.stopPropagation();
        if (filteredOptions.length === 0) return;
        setActiveIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
        break;
      }
      case "Home": {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex(0);
        break;
      }
      case "End": {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex(filteredOptions.length - 1);
        break;
      }
      case "Enter":
      case " ": {
        if (activeIndex >= 0 && filteredOptions[activeIndex]) {
          e.preventDefault();
          e.stopPropagation();
          commitOption(filteredOptions[activeIndex]);
        }
        break;
      }
    }
  }

  const baseHeightClass =
    size === "sm" ? "h-8 px-3 text-sm font-medium" : "h-10 px-3 text-sm font-normal";
  const optionSizeClass = "text-sm";
  const activeOptionId =
    open && activeIndex >= 0 && filteredOptions[activeIndex]
      ? `${listboxId}-option-${activeIndex}`
      : undefined;

  const triggerIcon =
    showPlaceholderWhenEmpty && !value ? placeholderIcon : (selected?.icon ?? placeholderIcon);
  const triggerText =
    showPlaceholderWhenEmpty && !value ? placeholder : (selected?.label ?? placeholder);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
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
        className={cn(
          "inline-flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-600",
          baseHeightClass,
          triggerClassName,
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {triggerIcon && (
            <span className="inline-flex shrink-0 items-center justify-center">{triggerIcon}</span>
          )}
          <span className="truncate leading-normal">{triggerText}</span>
        </span>
        <IconChevronDown
          size={14}
          stroke={1.65}
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-black/45 transition-transform dark:text-white/45",
            open && "rotate-180",
          )}
        />
      </button>

      {open &&
        createPortal(
          <div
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
            className={cn(
              "z-60 flex flex-col overflow-hidden rounded-xl border border-black/8 bg-white shadow-[0_8px_24px_rgba(0,0,0,0.12)] dark:border-white/10 dark:bg-[#2a2a2d]",
              menuClassName,
            )}
          >
            {searchable && (
              <div className="border-b border-black/6 p-1.5 dark:border-white/8">
                <div className="relative flex items-center">
                  <IconSearch
                    size={13}
                    stroke={1.65}
                    className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-black/40 dark:text-white/40"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveIndex(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                        e.preventDefault();
                        e.stopPropagation();
                        if (filteredOptions.length === 0) return;
                        setActiveIndex((prev) =>
                          e.key === "ArrowDown"
                            ? (prev + 1) % filteredOptions.length
                            : prev <= 0
                              ? filteredOptions.length - 1
                              : prev - 1,
                        );
                      } else if (
                        e.key === "Enter" &&
                        activeIndex >= 0 &&
                        filteredOptions[activeIndex]
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        commitOption(filteredOptions[activeIndex]);
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        closeMenu(true);
                      }
                    }}
                    placeholder={searchPlaceholder}
                    className="h-7.5 w-full rounded-md bg-black/4 pr-7 pl-7.5 text-xs text-black/85 placeholder:text-black/40 focus:outline-none dark:bg-white/6 dark:text-white/90 dark:placeholder:text-white/40"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setSearchQuery("");
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-1.5 rounded p-0.5 text-black/40 hover:text-black/75 dark:text-white/40 dark:hover:text-white/80"
                    >
                      <IconX size={12} stroke={1.65} className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <ul className="max-h-65 space-y-0.5 overflow-y-auto p-1.5">
              {filteredOptions.length === 0 ? (
                <li className="px-2.5 py-2 text-center text-xs text-black/45 dark:text-white/45">
                  {emptyMessage}
                </li>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === activeIndex;
                  return (
                    <div key={opt.value}>
                      {opt.separatorBefore && (
                        <div className="my-1 border-t border-black/6 dark:border-white/8" />
                      )}
                      <li
                        id={`${listboxId}-option-${idx}`}
                        role="option"
                        aria-selected={isSelected}
                        title={opt.label}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => commitOption(opt)}
                        className={`flex h-8 items-center justify-between gap-2 rounded-md px-2.5 ${optionSizeClass} cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-blue-500/10 font-medium text-blue-700 dark:text-blue-300"
                            : isActive
                              ? "bg-black/5 text-black/85 dark:bg-white/7 dark:text-white/90"
                              : "text-black/80 hover:bg-black/5 dark:text-white/85 dark:hover:bg-white/7"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {opt.icon && (
                            <span className="inline-flex shrink-0 items-center justify-center">
                              {opt.icon}
                            </span>
                          )}
                          <span className="truncate leading-normal">{opt.label}</span>
                        </span>
                        {isSelected && (
                          <IconCheck
                            size={14}
                            stroke={1.65}
                            className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400"
                          />
                        )}
                      </li>
                    </div>
                  );
                })
              )}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  );
}
