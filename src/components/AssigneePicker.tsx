import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Search } from "lucide-react";
import { searchAssignableUsers } from "../lib/tauri";
import type { JiraUser } from "../types/jira";
import { UserAvatar } from "./UserAvatar";

interface AssigneePickerProps {
  projectKey: string;
  value?: JiraUser | null;
  currentUser?: JiraUser | null;
  onSelect: (user: JiraUser | null) => void;
  size?: "sm" | "md";
  triggerClassName?: string;
}

export function AssigneePicker({
  projectKey,
  value,
  currentUser,
  onSelect,
  size = "sm",
  triggerClassName = "",
}: AssigneePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<JiraUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: 200 });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    function updatePosition() {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedHeight = 230;
      const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;
      setMenuStyle({
        ...(openUpward
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
        width: rect.width,
      });
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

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

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      searchAssignableUsers(query, projectKey)
        .then((users) => {
          if (active) setResults(users);
        })
        .catch(() => {
          if (active) setResults([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query, projectKey]);

  const baseHeightClass =
    size === "sm"
      ? "h-8 px-3 text-sm font-medium"
      : "h-10 px-3 text-sm font-normal";
  const heightClass = /\bh-/.test(triggerClassName)
    ? baseHeightClass.replace(/\bh-\S+\s*/, "")
    : baseHeightClass;
  const optionSizeClass = "text-sm";

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 transition-colors ${heightClass} ${triggerClassName}`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="shrink-0 inline-flex items-center justify-center">
            <UserAvatar user={value} sizeClass="h-4 w-4" />
          </span>
          <span className="truncate leading-normal">
            {value ? value.displayName : "Unassigned"}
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
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: menuStyle.top,
              bottom: menuStyle.bottom,
              left: menuStyle.left,
              width: menuStyle.width,
            }}
            className="z-[60] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1.5 space-y-1.5"
          >
          <div className="relative">
            <Search className="h-3 w-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              placeholder="Search user"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 pl-6 pr-2 text-sm focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 transition-colors"
            />
          </div>
          <ul
            role="listbox"
            className="max-h-44 overflow-y-auto space-y-0.5"
          >
            <li
              role="option"
              aria-selected={!value}
              onClick={() => {
                onSelect(null);
                setOpen(false);
              }}
              className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 ${optionSizeClass} cursor-pointer transition-colors ${
                !value
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-medium"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="shrink-0 inline-flex items-center justify-center">
                  <UserAvatar user={null} sizeClass="h-4 w-4" />
                </span>
                <span className="truncate leading-normal">Unassigned</span>
              </span>
              {!value && <Check className="h-3.5 w-3.5 text-brand-500 shrink-0" />}
            </li>
            {currentUser &&
              (!query.trim() ||
                currentUser.displayName
                  .toLowerCase()
                  .includes(query.trim().toLowerCase())) && (
                <li
                  key={`current-${currentUser.accountId}`}
                  role="option"
                  aria-selected={value?.accountId === currentUser.accountId}
                  onClick={() => {
                    onSelect(currentUser);
                    setOpen(false);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 ${optionSizeClass} cursor-pointer transition-colors ${
                    value?.accountId === currentUser.accountId
                      ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-medium"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0 inline-flex items-center justify-center">
                      <UserAvatar user={currentUser} sizeClass="h-4 w-4" />
                    </span>
                    <span className="truncate leading-normal">
                      {currentUser.displayName}
                    </span>
                    <span className="text-xs text-slate-400 shrink-0">(Me)</span>
                  </span>
                  {value?.accountId === currentUser.accountId && (
                    <Check className="h-3.5 w-3.5 text-brand-500 shrink-0" />
                  )}
                </li>
              )}
            {loading && (
              <li className={`px-2 py-1.5 ${optionSizeClass} text-slate-400`}>
                Searching...
              </li>
            )}
            {!loading &&
              results
                .filter((u) => u.accountId !== currentUser?.accountId)
                .map((u) => {
                const isSelected = value?.accountId === u.accountId;
                return (
                  <li
                    key={u.accountId}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelect(u);
                      setOpen(false);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 ${optionSizeClass} cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-medium"
                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0 inline-flex items-center justify-center">
                        <UserAvatar user={u} sizeClass="h-4 w-4" />
                      </span>
                      <span className="truncate leading-normal">
                        {u.displayName}
                      </span>
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-brand-500 shrink-0" />
                    )}
                  </li>
                );
              })}
          </ul>
        </div>,
          document.body,
        )}
    </div>
  );
}
