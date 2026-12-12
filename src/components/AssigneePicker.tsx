import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check, Search } from "lucide-react";
import { searchAssignableUsers } from "../lib/tauri";
import type { JiraUser } from "../types/jira";
import { UserAvatar } from "./UserAvatar";

interface AssigneePickerProps {
  projectKey: string;
  value?: JiraUser | null;
  onSelect: (user: JiraUser | null) => void;
  size?: "sm" | "md";
}

export function AssigneePicker({
  projectKey,
  value,
  onSelect,
  size = "sm",
}: AssigneePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<JiraUser[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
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

  const heightClass = size === "sm" ? "h-7 px-2.5 text-xs" : "h-9 px-3 text-sm";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-colors ${heightClass}`}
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

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1.5 space-y-1.5">
          <div className="relative">
            <Search className="h-3 w-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              placeholder="Search user..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-6 pr-2 text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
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
              className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs cursor-pointer transition-colors ${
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
            {loading && (
              <li className="px-2 py-1.5 text-xs text-slate-400">
                Searching...
              </li>
            )}
            {!loading &&
              results.map((u) => {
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
                    className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs cursor-pointer transition-colors ${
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
        </div>
      )}
    </div>
  );
}
