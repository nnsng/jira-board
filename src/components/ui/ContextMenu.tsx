import {
  IconCopy,
  IconArrowUpRight,
  IconLink,
  IconRefresh,
  IconScissors,
  IconClipboard,
  IconCheckbox,
  IconSettings,
  IconAppWindow,
  IconCornerDownRight,
} from "@tabler/icons-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { formatShortcut } from "../../lib/platform";
import { openExternalUrl } from "../../lib/tauri";

export type ContextMenuEntry =
  | {
      type?: "item";
      id: string;
      label: string;
      icon?: ReactNode;
      shortcut?: string;
      disabled?: boolean;
      onSelect: () => void;
    }
  | {
      type: "separator";
      id: string;
    };

interface ContextMenuState {
  x: number;
  y: number;
  entries: ContextMenuEntry[];
}

interface ContextMenuProviderProps {
  jiraDomain: string;
  onOpenIssue: (issueKey: string, openInNewTab: boolean) => void;
  onCreateSubtask?: (issueKey: string) => void;
  canCreateSubtask?: (issueKey: string) => boolean;
  onRefresh?: () => void;
  onOpenSettings?: () => void;
  children: ReactNode;
}

function normalizeBrowseUrl(jiraDomain: string, issueKey: string): string {
  const host = jiraDomain
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  return `https://${host}/browse/${issueKey}`;
}

async function writeClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Ignore clipboard permission errors
  }
}

function replaceInputSelection(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  el.focus();
  const inserted =
    typeof document.execCommand === "function" && document.execCommand("insertText", false, text);
  if (inserted) return;

  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const nextValue = el.value.slice(0, start) + text + el.value.slice(end);
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(el, nextValue);
  el.setSelectionRange(start + text.length, start + text.length);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function getEditableTarget(
  target: EventTarget | null,
): HTMLInputElement | HTMLTextAreaElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest("input, textarea");
  if (
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement &&
      !["checkbox", "radio", "button", "submit", "reset", "file"].includes(el.type))
  ) {
    return el;
  }
  return null;
}

export function ContextMenuProvider({
  jiraDomain,
  onOpenIssue,
  onCreateSubtask,
  canCreateSubtask,
  onRefresh,
  onOpenSettings,
  children,
}: ContextMenuProviderProps) {
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => {
    setMenu(null);
    setActiveIndex(-1);
  }, []);

  const buildEntries = useCallback(
    (target: EventTarget | null): ContextMenuEntry[] => {
      const editable = getEditableTarget(target);
      if (editable) {
        const start = editable.selectionStart ?? 0;
        const end = editable.selectionEnd ?? 0;
        const hasSelection = end > start;
        const selectedText = hasSelection ? editable.value.slice(start, end) : "";
        const isReadOnly = editable.readOnly || editable.disabled;

        return [
          {
            id: "cut",
            label: "Cut",
            icon: <IconScissors size={14} stroke={1.65} className="h-3.5 w-3.5" />,
            shortcut: formatShortcut("X"),
            disabled: !hasSelection || isReadOnly,
            onSelect: () => {
              void writeClipboard(selectedText);
              replaceInputSelection(editable, "");
            },
          },
          {
            id: "copy",
            label: "Copy",
            icon: <IconCopy size={14} stroke={1.65} className="h-3.5 w-3.5" />,
            shortcut: formatShortcut("C"),
            disabled: !hasSelection,
            onSelect: () => {
              void writeClipboard(selectedText);
            },
          },
          {
            id: "paste",
            label: "Paste",
            icon: <IconClipboard size={14} stroke={1.65} className="h-3.5 w-3.5" />,
            shortcut: formatShortcut("V"),
            disabled: isReadOnly,
            onSelect: () => {
              void navigator.clipboard
                ?.readText()
                .then((text) => {
                  if (text) replaceInputSelection(editable, text);
                })
                .catch(() => {});
            },
          },
          { type: "separator", id: "sep-edit" },
          {
            id: "select-all",
            label: "Select All",
            icon: <IconCheckbox size={14} stroke={1.65} className="h-3.5 w-3.5" />,
            shortcut: formatShortcut("A"),
            disabled: editable.value.length === 0,
            onSelect: () => {
              editable.focus();
              editable.select();
            },
          },
        ];
      }

      const selectionText = window.getSelection()?.toString().trim() ?? "";
      if (selectionText) {
        return [
          {
            id: "copy-selection",
            label: "Copy",
            icon: <IconCopy size={14} stroke={1.65} className="h-3.5 w-3.5" />,
            shortcut: formatShortcut("C"),
            onSelect: () => {
              void writeClipboard(selectionText);
            },
          },
        ];
      }

      if (target instanceof Element) {
        const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
        if (anchor && /^https?:\/\//i.test(anchor.href)) {
          const href = anchor.href;
          return [
            {
              id: "open-link",
              label: "Open Link",
              icon: <IconArrowUpRight size={14} stroke={1.65} className="h-3.5 w-3.5" />,
              onSelect: () => {
                void openExternalUrl(href);
              },
            },
            {
              id: "copy-link",
              label: "Copy Link",
              icon: <IconLink size={14} stroke={1.65} className="h-3.5 w-3.5" />,
              onSelect: () => {
                void writeClipboard(href);
              },
            },
          ];
        }

        const issueEl = target.closest("[data-issue-key]");
        const issueKey = issueEl?.getAttribute("data-issue-key");
        if (issueKey) {
          const browseUrl = normalizeBrowseUrl(jiraDomain, issueKey);
          return [
            {
              id: "open-issue-tab",
              label: "Open in New Tab",
              icon: <IconAppWindow size={14} stroke={1.65} className="h-3.5 w-3.5" />,
              onSelect: () => onOpenIssue(issueKey, true),
            },
            ...(onCreateSubtask && (!canCreateSubtask || canCreateSubtask(issueKey))
              ? [
                  {
                    id: "create-subtask",
                    label: "Create Subtask",
                    icon: <IconCornerDownRight size={14} stroke={1.65} className="h-3.5 w-3.5" />,
                    onSelect: () => onCreateSubtask(issueKey),
                  },
                ]
              : []),
            { type: "separator", id: "sep-issue-1" },
            {
              id: "copy-key",
              label: "Copy Issue Key",
              icon: <IconCopy size={14} stroke={1.65} className="h-3.5 w-3.5" />,
              onSelect: () => {
                void writeClipboard(issueKey);
              },
            },
            {
              id: "copy-jira-link",
              label: "Copy Jira Link",
              icon: <IconLink size={14} stroke={1.65} className="h-3.5 w-3.5" />,
              onSelect: () => {
                void writeClipboard(browseUrl);
              },
            },
            { type: "separator", id: "sep-issue-2" },
            {
              id: "open-in-jira",
              label: "Open in Jira",
              icon: <IconArrowUpRight size={14} stroke={1.65} className="h-3.5 w-3.5" />,
              onSelect: () => {
                void openExternalUrl(browseUrl);
              },
            },
          ];
        }
      }

      const appEntries: ContextMenuEntry[] = [];
      if (onRefresh) {
        appEntries.push({
          id: "refresh-board",
          label: "Refresh Board",
          icon: <IconRefresh size={14} stroke={1.65} className="h-3.5 w-3.5" />,
          onSelect: onRefresh,
        });
      }
      if (onOpenSettings) {
        if (appEntries.length > 0) {
          appEntries.push({ type: "separator", id: "sep-app" });
        }
        appEntries.push({
          id: "open-settings",
          label: "Settings",
          icon: <IconSettings size={14} stroke={1.65} className="h-3.5 w-3.5" />,
          onSelect: onOpenSettings,
        });
      }
      return appEntries;
    },
    [jiraDomain, onOpenIssue, onCreateSubtask, canCreateSubtask, onOpenSettings, onRefresh],
  );

  useEffect(() => {
    function handleContextMenu(e: MouseEvent) {
      e.preventDefault();
      const entries = buildEntries(e.target);
      if (entries.length === 0) {
        closeMenu();
        return;
      }
      setMenu({ x: e.clientX, y: e.clientY, entries });
      setPosition({ left: e.clientX, top: e.clientY });
      setActiveIndex(-1);
    }

    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [buildEntries, closeMenu]);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(menu.x, window.innerWidth - rect.width - pad));
    const top = Math.max(pad, Math.min(menu.y, window.innerHeight - rect.height - pad));
    setPosition({ left, top });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;

    function handlePointerDown(e: PointerEvent) {
      if (menuRef.current && e.target instanceof Node && !menuRef.current.contains(e.target)) {
        closeMenu();
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (!menu) return;
      const selectableIndices = menu.entries
        .map((entry, idx) => (entry.type !== "separator" && !entry.disabled ? idx : -1))
        .filter((idx) => idx !== -1);

      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (selectableIndices.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        const pos = selectableIndices.indexOf(activeIndex);
        const next =
          pos === -1 || pos === selectableIndices.length - 1
            ? selectableIndices[0]
            : selectableIndices[pos + 1];
        setActiveIndex(next);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const pos = selectableIndices.indexOf(activeIndex);
        const prev =
          pos <= 0 ? selectableIndices[selectableIndices.length - 1] : selectableIndices[pos - 1];
        setActiveIndex(prev);
      } else if (e.key === "Enter" && activeIndex !== -1) {
        e.preventDefault();
        const item = menu.entries[activeIndex];
        if (item && item.type !== "separator" && !item.disabled) {
          closeMenu();
          item.onSelect();
        }
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("blur", closeMenu);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("blur", closeMenu);
    };
  }, [activeIndex, closeMenu, menu]);

  return (
    <>
      {children}
      {menu &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ left: `${position.left}px`, top: `${position.top}px` }}
            className="fixed z-[9990] min-w-[210px] rounded-lg border border-slate-200 bg-white py-1.5 shadow-xl shadow-slate-950/15 select-none dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/50"
          >
            {menu.entries.map((entry, idx) => {
              if (entry.type === "separator") {
                return (
                  <div
                    key={entry.id}
                    role="separator"
                    className="my-1 border-t border-slate-100 dark:border-slate-800"
                  />
                );
              }
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="menuitem"
                  disabled={entry.disabled}
                  onMouseEnter={() => {
                    if (!entry.disabled) setActiveIndex(idx);
                  }}
                  onClick={() => {
                    if (entry.disabled) return;
                    closeMenu();
                    entry.onSelect();
                  }}
                  className={`flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-sm transition-colors ${
                    entry.disabled
                      ? "cursor-not-allowed text-slate-400 dark:text-slate-600"
                      : isHighlighted
                        ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                        : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {entry.icon && (
                      <span className="shrink-0 text-slate-500 dark:text-slate-400">
                        {entry.icon}
                      </span>
                    )}
                    <span>{entry.label}</span>
                  </span>
                  {entry.shortcut && (
                    <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                      {entry.shortcut}
                    </span>
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
