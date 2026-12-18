import {
  IconSearch,
  IconLayoutKanban,
  IconStack2,
  IconUserCheck,
  IconSettings,
  IconPlus,
  IconRefresh,
  IconLayoutSidebar,
  IconSun,
  IconCopy,
  IconArrowUpRight,
  IconUserPlus,
  IconFlag,
  IconCircleDot,
  IconFolder,
  IconArrowLeft,
  IconUserOff,
  IconKeyboard,
  IconCornerDownRight,
} from "@tabler/icons-react";
import { Command } from "cmdk";
import { useEffect, useMemo, useRef, useState } from "react";

import { sortStatusesForDropdown } from "../hooks/useIssueFilters";
import { useAssignableUsers, useIssueTransitions } from "../hooks/useIssueQueries";
import { formatShortcut, isModKey } from "../lib/platform";
import { openExternalUrl } from "../lib/tauri";
import type { ProjectConfig } from "../types/config";
import type {
  JiraIssue,
  JiraPriority,
  JiraStatus,
  JiraUser,
  PartialIssueFields,
} from "../types/jira";
import { isSubtaskIssue } from "./IssueCard";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import type { WorkspaceView } from "./Sidebar";
import { StatusBadge, StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { UserAvatar } from "./UserAvatar";

export type CommandPaletteMode = "root" | "status" | "priority" | "assignee";

interface CommandPaletteProps {
  open: boolean;
  initialMode?: CommandPaletteMode;
  onClose: () => void;
  issues: JiraIssue[];
  statuses: JiraStatus[];
  availablePriorities: JiraPriority[];
  availableAssignees: JiraUser[];
  currentUser?: JiraUser;
  projects: ProjectConfig[];
  activeProjectKey: string;
  jiraDomain: string;
  contextIssue?: JiraIssue | null;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
  onSwitchProject: (projectKey: string) => void;
  onOpenQuickCreate: () => void;
  onCreateSubtask?: (parentIssue: JiraIssue) => void;
  onRefresh: () => void;
  onToggleSidebar: () => void;
  onToggleTheme: () => void;
  onTransitionStatus: (issueKey: string, targetStatus: JiraStatus) => void;
  onUpdateIssue: (
    issueKey: string,
    fields: PartialIssueFields,
    optimisticPatch?: Partial<JiraIssue>,
  ) => void;
}

function extractDescriptionText(description: unknown): string {
  if (!description) return "";
  if (typeof description === "string") return description;
  try {
    return JSON.stringify(description);
  } catch {
    return "";
  }
}

function matchesQuery(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const lower = haystack.toLowerCase();
  return tokens.every((t) => lower.includes(t));
}

export function CommandPalette({
  open,
  initialMode = "root",
  onClose,
  issues,
  statuses,
  availablePriorities,
  availableAssignees,
  currentUser,
  projects,
  activeProjectKey,
  jiraDomain,
  contextIssue,
  onSelectIssue,
  onNavigate,
  onOpenSettings,
  onOpenShortcuts,
  onSwitchProject,
  onOpenQuickCreate,
  onCreateSubtask,
  onRefresh,
  onToggleSidebar,
  onToggleTheme,
  onTransitionStatus,
  onUpdateIssue,
}: CommandPaletteProps) {
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevInitialMode, setPrevInitialMode] = useState(initialMode);
  const [mode, setMode] = useState<CommandPaletteMode>(initialMode);
  const [query, setQuery] = useState("");
  const ctrlEnterRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (open !== prevOpen || initialMode !== prevInitialMode) {
    setPrevOpen(open);
    setPrevInitialMode(initialMode);
    if (open) {
      setMode(initialMode);
      setQuery("");
    }
  }

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
  }, [open]);

  const { data: transitions = [] } = useIssueTransitions(
    contextIssue?.key,
    open && mode === "status",
  );

  const { remoteUsers: remoteAssignees } = useAssignableUsers({
    projectKey: activeProjectKey,
    query,
    enabled: open && mode === "assignee",
    requireQuery: true,
    debounceMs: 150,
  });

  const tokens = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query]);

  const matchingIssues = useMemo(() => {
    if (mode !== "root") return [];
    const list =
      tokens.length === 0
        ? issues.slice(0, 6)
        : issues.filter((issue) => {
            const haystack = [
              issue.key,
              issue.summary,
              issue.assignee?.displayName ?? "",
              issue.epicKey ?? "",
              issue.epicSummary ?? "",
              extractDescriptionText(issue.description),
            ].join(" ");
            return matchesQuery(haystack, tokens);
          });
    return list.slice(0, 12);
  }, [mode, issues, tokens]);

  const assigneeOptions = useMemo(() => {
    const base = remoteAssignees ?? availableAssignees;
    const dedup = new Map<string, JiraUser>();
    if (currentUser) dedup.set(currentUser.accountId, currentUser);
    for (const u of base) dedup.set(u.accountId, u);
    const list = Array.from(dedup.values());
    if (tokens.length === 0) return list;
    return list.filter((u) => matchesQuery(u.displayName, tokens));
  }, [remoteAssignees, availableAssignees, currentUser, tokens]);

  const statusOptions = useMemo(() => {
    const list = sortStatusesForDropdown(
      transitions.length > 0 ? transitions.map((t) => t.to) : statuses,
      statuses,
    );
    if (tokens.length === 0) return list;
    return list.filter((s) => matchesQuery(s.name, tokens));
  }, [transitions, statuses, tokens]);

  const priorityOptions = useMemo(() => {
    if (tokens.length === 0) return availablePriorities;
    return availablePriorities.filter((p) => matchesQuery(p.name, tokens));
  }, [availablePriorities, tokens]);

  if (!open) return null;

  const placeholder =
    mode === "status" && contextIssue
      ? `Change status for ${contextIssue.key}`
      : mode === "priority" && contextIssue
        ? `Change priority for ${contextIssue.key}`
        : mode === "assignee" && contextIssue
          ? `Assign ${contextIssue.key} to`
          : "Search issues or commands";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-[14vh] backdrop-blur-xs select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Command
        shouldFilter={false}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            if (mode !== "root") {
              setMode("root");
              setQuery("");
            } else {
              onClose();
            }
            return;
          }
          if (e.key === "Backspace" && !query && mode !== "root") {
            setMode("root");
            return;
          }
          ctrlEnterRef.current = e.key === "Enter" && isModKey(e);
        }}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-black/8 bg-white shadow-2xl dark:border-white/10 dark:bg-[#232325]"
      >
        <div className="flex items-center gap-2 border-b border-black/6 px-3.5 dark:border-white/8">
          {mode !== "root" ? (
            <button
              type="button"
              onClick={() => {
                setMode("root");
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Back to commands"
              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <IconArrowLeft size={16} stroke={1.65} className="h-4 w-4" />
            </button>
          ) : (
            <IconSearch
              size={16}
              stroke={1.65}
              className="h-4 w-4 shrink-0 text-black/45 dark:text-white/45"
            />
          )}

          <Command.Input
            ref={inputRef}
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={placeholder}
            className="h-11 w-full bg-transparent text-sm text-slate-900 select-text placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          <kbd className="hidden items-center rounded-sm border border-transparent bg-black/6 px-1.5 py-0.5 font-mono text-xs font-medium text-black/55 sm:inline-flex dark:bg-white/10 dark:text-white/60">
            Esc
          </kbd>
        </div>

        <Command.List className="max-h-90 space-y-2 overflow-y-auto p-2 text-sm">
          <Command.Empty className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
            No matching issues or commands
          </Command.Empty>

          {mode === "root" && (
            <>
              {matchingIssues.length > 0 && (
                <Command.Group
                  heading={tokens.length > 0 ? "Matching Issues" : "Recent Issues"}
                  className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-slate-400"
                >
                  {matchingIssues.map((issue) => (
                    <Command.Item
                      key={issue.key}
                      value={`issue-${issue.key}`}
                      onSelect={() => {
                        const openInNewTab = ctrlEnterRef.current;
                        ctrlEnterRef.current = false;
                        onSelectIssue(issue.key, openInNewTab);
                        onClose();
                      }}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-slate-700 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:text-slate-200 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <IssueTypeIcon issueType={issue.issueType} />
                        <span className="shrink-0 font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                          {issue.key}
                        </span>
                        <span className="truncate font-medium">{issue.summary}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={issue.status} />
                        {issue.assignee && <UserAvatar user={issue.assignee} sizeClass="h-4 w-4" />}
                      </div>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {contextIssue && (
                <Command.Group
                  heading={`Current Issue (${contextIssue.key})`}
                  className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-slate-400"
                >
                  {matchesQuery("change status transition", tokens) && (
                    <PaletteActionItem
                      icon={
                        <IconCircleDot
                          size={14}
                          stroke={1.65}
                          className="h-3.5 w-3.5 text-slate-400"
                        />
                      }
                      label="Change Status..."
                      shortcut="S"
                      onSelect={() => {
                        setMode("status");
                        setQuery("");
                      }}
                    />
                  )}
                  {currentUser && matchesQuery("assign to me", tokens) && (
                    <PaletteActionItem
                      icon={
                        <IconUserPlus
                          size={14}
                          stroke={1.65}
                          className="h-3.5 w-3.5 text-slate-400"
                        />
                      }
                      label="Assign to me"
                      onSelect={() => {
                        onUpdateIssue(
                          contextIssue.key,
                          { assigneeId: currentUser.accountId },
                          { assignee: currentUser },
                        );
                        onClose();
                      }}
                    />
                  )}
                  {matchesQuery("change assignee assign user", tokens) && (
                    <PaletteActionItem
                      icon={
                        <IconUserCheck
                          size={14}
                          stroke={1.65}
                          className="h-3.5 w-3.5 text-slate-400"
                        />
                      }
                      label="Change Assignee..."
                      shortcut="A"
                      onSelect={() => {
                        setMode("assignee");
                        setQuery("");
                      }}
                    />
                  )}
                  {matchesQuery("change priority", tokens) && (
                    <PaletteActionItem
                      icon={
                        <IconFlag size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                      }
                      label="Change Priority..."
                      shortcut="P"
                      onSelect={() => {
                        setMode("priority");
                        setQuery("");
                      }}
                    />
                  )}
                  {onCreateSubtask &&
                    !isSubtaskIssue(contextIssue) &&
                    matchesQuery("create subtask add child", tokens) && (
                      <PaletteActionItem
                        icon={
                          <IconCornerDownRight
                            size={14}
                            stroke={1.65}
                            className="h-3.5 w-3.5 text-slate-400"
                          />
                        }
                        label={`Create Subtask for ${contextIssue.key}...`}
                        onSelect={() => {
                          onCreateSubtask(contextIssue);
                          onClose();
                        }}
                      />
                    )}
                  {matchesQuery("copy issue key", tokens) && (
                    <PaletteActionItem
                      icon={
                        <IconCopy size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                      }
                      label={`Copy Issue Key (${contextIssue.key})`}
                      onSelect={() => {
                        void navigator.clipboard?.writeText(contextIssue.key);
                        onClose();
                      }}
                    />
                  )}
                  {matchesQuery("open in jira browser", tokens) && (
                    <PaletteActionItem
                      icon={
                        <IconArrowUpRight
                          size={14}
                          stroke={1.65}
                          className="h-3.5 w-3.5 text-slate-400"
                        />
                      }
                      label="Open in Jira"
                      onSelect={() => {
                        void openExternalUrl(`https://${jiraDomain}/browse/${contextIssue.key}`);
                        onClose();
                      }}
                    />
                  )}
                </Command.Group>
              )}

              <Command.Group
                heading="Navigation & Actions"
                className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-slate-400"
              >
                {matchesQuery("go to board kanban", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconLayoutKanban
                        size={14}
                        stroke={1.65}
                        className="h-3.5 w-3.5 text-slate-400"
                      />
                    }
                    label="Go to Board"
                    onSelect={() => {
                      onNavigate("board");
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("go to sprint backlog", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconStack2 size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                    }
                    label="Go to Sprint & Backlog"
                    onSelect={() => {
                      onNavigate("sprint");
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("go to my issues list", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconUserCheck
                        size={14}
                        stroke={1.65}
                        className="h-3.5 w-3.5 text-slate-400"
                      />
                    }
                    label="Go to My Issues"
                    onSelect={() => {
                      onNavigate("my-issues");
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("create new issue", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconPlus size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                    }
                    label="Create New Issue"
                    shortcut="C"
                    onSelect={() => {
                      onClose();
                      onOpenQuickCreate();
                    }}
                  />
                )}
                {matchesQuery("refresh sync board", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconRefresh size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                    }
                    label="Refresh Board"
                    shortcut={formatShortcut("R")}
                    onSelect={() => {
                      onRefresh();
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("toggle sidebar", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconLayoutSidebar
                        size={14}
                        stroke={1.65}
                        className="h-3.5 w-3.5 text-slate-400"
                      />
                    }
                    label="Toggle Sidebar"
                    shortcut={formatShortcut("S")}
                    onSelect={() => {
                      onToggleSidebar();
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("toggle light dark theme", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconSun size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                    }
                    label="Toggle Light / Dark Theme"
                    onSelect={() => {
                      onToggleTheme();
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("open settings", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconSettings
                        size={14}
                        stroke={1.65}
                        className="h-3.5 w-3.5 text-slate-400"
                      />
                    }
                    label="Open Settings"
                    onSelect={() => {
                      onClose();
                      onOpenSettings();
                    }}
                  />
                )}
                {onOpenShortcuts && matchesQuery("keyboard shortcuts help ?", tokens) && (
                  <PaletteActionItem
                    icon={
                      <IconKeyboard
                        size={14}
                        stroke={1.65}
                        className="h-3.5 w-3.5 text-slate-400"
                      />
                    }
                    label="Keyboard Shortcuts"
                    shortcut="?"
                    onSelect={() => {
                      onClose();
                      onOpenShortcuts();
                    }}
                  />
                )}
                {projects.length > 1 &&
                  projects
                    .filter((p) => p.projectKey !== activeProjectKey)
                    .map(
                      (p, idx) =>
                        matchesQuery(`switch project ${p.projectKey} ${p.label ?? ""}`, tokens) && (
                          <PaletteActionItem
                            key={p.projectKey}
                            icon={
                              <IconFolder
                                size={14}
                                stroke={1.65}
                                className="h-3.5 w-3.5 text-brand-500"
                              />
                            }
                            label={`Switch Project: ${
                              p.label ? `${p.label} (${p.projectKey})` : p.projectKey
                            }`}
                            shortcut={idx < 9 ? formatShortcut(String(idx + 1)) : undefined}
                            onSelect={() => {
                              onSwitchProject(p.projectKey);
                              onClose();
                            }}
                          />
                        ),
                    )}
              </Command.Group>
            </>
          )}

          {mode === "status" && contextIssue && (
            <Command.Group
              heading={`Status for ${contextIssue.key}`}
              className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-slate-400"
            >
              {statusOptions.map((st) => (
                <Command.Item
                  key={st.id}
                  value={`status-${st.id}`}
                  onSelect={() => {
                    onTransitionStatus(contextIssue.key, st);
                    onClose();
                  }}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-slate-700 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:text-slate-200 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                >
                  <span className="flex items-center gap-2">
                    <StatusIcon status={st} />
                    <span className="font-medium">{formatStatusTitleCase(st.name)}</span>
                  </span>
                  {st.id === contextIssue.status.id && (
                    <span className="text-xs text-slate-400">Current</span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {mode === "priority" && contextIssue && (
            <Command.Group
              heading={`Priority for ${contextIssue.key}`}
              className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-slate-400"
            >
              {priorityOptions.map((p) => (
                <Command.Item
                  key={p.id}
                  value={`priority-${p.id}`}
                  onSelect={() => {
                    onUpdateIssue(contextIssue.key, { priorityName: p.name }, { priority: p });
                    onClose();
                  }}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-slate-700 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:text-slate-200 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                >
                  <span className="flex items-center gap-2">
                    <PriorityBadge priority={p} showLabel={false} />
                    <span className="font-medium">{p.name}</span>
                  </span>
                  {p.id === contextIssue.priority?.id && (
                    <span className="text-xs text-slate-400">Current</span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {mode === "assignee" && contextIssue && (
            <Command.Group
              heading={`Assignee for ${contextIssue.key}`}
              className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-slate-400"
            >
              {matchesQuery("unassigned", tokens) && (
                <Command.Item
                  value="assignee-unassigned"
                  onSelect={() => {
                    onUpdateIssue(contextIssue.key, { assigneeId: null }, { assignee: undefined });
                    onClose();
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-slate-600 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:text-slate-300 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                >
                  <IconUserOff size={16} stroke={1.65} className="h-4 w-4 text-slate-400" />
                  <span className="font-medium">Unassigned</span>
                </Command.Item>
              )}
              {assigneeOptions.map((u) => (
                <Command.Item
                  key={u.accountId}
                  value={`assignee-${u.accountId}`}
                  onSelect={() => {
                    onUpdateIssue(contextIssue.key, { assigneeId: u.accountId }, { assignee: u });
                    onClose();
                  }}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-slate-700 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:text-slate-200 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                >
                  <span className="flex items-center gap-2">
                    <UserAvatar user={u} sizeClass="h-4 w-4" />
                    <span className="font-medium">{u.displayName}</span>
                  </span>
                  {u.accountId === contextIssue.assignee?.accountId && (
                    <span className="text-xs text-slate-400">Current</span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>

        <div className="flex items-center justify-between border-t border-black/6 px-3.5 py-2 text-xs text-slate-400 dark:border-white/8">
          <span>
            <kbd className="font-mono">↑↓</kbd> navigate · <kbd className="font-mono">Enter</kbd>{" "}
            open · <kbd className="font-mono">{formatShortcut("Enter")}</kbd> new tab
          </span>
          <span>
            <kbd className="font-mono">{formatShortcut("K")}</kbd>
          </span>
        </div>
      </Command>
    </div>
  );
}

function PaletteActionItem({
  icon,
  label,
  shortcut,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      value={label}
      onSelect={onSelect}
      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-slate-700 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:text-slate-200 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
    >
      <span className="flex items-center gap-2">
        {icon}
        <span className="font-medium">{label}</span>
      </span>
      {shortcut && (
        <kbd className="rounded-sm border border-transparent bg-black/6 px-1.5 py-0.5 font-mono text-xs font-medium text-black/55 dark:bg-white/10 dark:text-white/60">
          {shortcut}
        </kbd>
      )}
    </Command.Item>
  );
}
