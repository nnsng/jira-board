import { IconChevronDown, IconCheck, IconSearch } from "@tabler/icons-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

import { useFloatingMenu } from "../hooks/useFloatingMenu";
import { useAssignableUsers } from "../hooks/useIssueQueries";
import { cn } from "../lib/cn";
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
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setActiveIndex(0);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);
  const handleCloseWithoutFocus = useCallback(() => closeMenu(false), [closeMenu]);
  const handleEscape = useCallback(() => closeMenu(true), [closeMenu]);

  const menuStyle = useFloatingMenu({
    open,
    onClose: handleCloseWithoutFocus,
    onEscape: handleEscape,
    triggerRef: buttonRef,
    menuRef,
    containerRef,
    estimatedHeight: 230,
    matchTriggerWidth: true,
  });

  const { remoteUsers, loading } = useAssignableUsers({
    projectKey,
    query,
    enabled: open,
    debounceMs: 180,
  });
  const results = remoteUsers ?? [];

  const selectableUsers: (JiraUser | null)[] = [
    null,
    ...(currentUser &&
    (!query.trim() || currentUser.displayName.toLowerCase().includes(query.trim().toLowerCase()))
      ? [currentUser]
      : []),
    ...(!loading ? results.filter((u) => u.accountId !== currentUser?.accountId) : []),
  ];

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeEl =
      menuRef.current?.querySelectorAll<HTMLElement>("[role='option']")?.[activeIndex];
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  function handleKeyDown(e: ReactKeyboardEvent<HTMLElement>) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex(0);
        setOpen(true);
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (selectableUsers.length === 0) return;
      setActiveIndex((prev) =>
        e.key === "ArrowDown"
          ? (prev + 1) % selectableUsers.length
          : prev <= 0
            ? selectableUsers.length - 1
            : prev - 1,
      );
    } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < selectableUsers.length) {
      e.preventDefault();
      e.stopPropagation();
      onSelect(selectableUsers[activeIndex]);
      closeMenu(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
    }
  }

  const baseHeightClass =
    size === "sm" ? "h-8 px-3 text-sm font-medium" : "h-10 px-3 text-sm font-normal";
  const optionSizeClass = "text-sm";

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setActiveIndex(0);
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          "inline-flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-600",
          baseHeightClass,
          triggerClassName,
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center justify-center">
            <UserAvatar user={value} sizeClass="h-4 w-4" />
          </span>
          <span className="truncate leading-normal">
            {value ? value.displayName : "Unassigned"}
          </span>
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
            style={{
              position: "fixed",
              top: menuStyle.top,
              bottom: menuStyle.bottom,
              left: menuStyle.left,
              width: menuStyle.width,
            }}
            className="z-60 rounded-xl border border-black/8 bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] dark:border-white/10 dark:bg-[#2a2a2d]"
          >
            <div className="relative mb-1.5">
              <IconSearch
                size={14}
                stroke={1.65}
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-black/40 dark:text-white/40"
              />
              <input
                type="text"
                autoFocus
                placeholder="Search user"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleKeyDown}
                className="h-8 w-full rounded-lg border border-transparent bg-black/4 pr-2.5 pl-8 text-sm text-black/85 transition-colors outline-none placeholder:text-black/40 hover:bg-black/6 dark:bg-white/6 dark:text-white/90 dark:placeholder:text-white/40 dark:hover:bg-white/8"
              />
            </div>
            <ul role="listbox" className="max-h-65 space-y-0.5 overflow-y-auto">
              {selectableUsers.map((u, idx) => {
                const isSelected = u ? value?.accountId === u.accountId : !value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={u ? u.accountId : "__unassigned__"}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onSelect(u);
                      closeMenu(true);
                    }}
                    className={cn(
                      "flex h-8 cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 transition-colors",
                      optionSizeClass,
                      isSelected
                        ? "bg-blue-500/10 font-medium text-blue-700 dark:text-blue-300"
                        : isActive
                          ? "bg-black/5 text-black/85 dark:bg-white/7 dark:text-white/90"
                          : u
                            ? "text-black/80 hover:bg-black/5 dark:text-white/85 dark:hover:bg-white/7"
                            : "text-black/60 hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/7",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex shrink-0 items-center justify-center">
                        <UserAvatar user={u} sizeClass="h-4 w-4" />
                      </span>
                      <span className="truncate leading-normal">
                        {u ? u.displayName : "Unassigned"}
                      </span>
                    </span>
                    {isSelected && (
                      <IconCheck
                        size={14}
                        stroke={1.65}
                        className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400"
                      />
                    )}
                  </li>
                );
              })}
              {loading && (
                <li className={`px-2 py-1.5 ${optionSizeClass} text-slate-400`}>Searching...</li>
              )}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  );
}
