import { useEffect, useMemo, useRef, useState } from "react";
import { sortStatusesForDropdown } from "../hooks/useIssueFilters";
import { Command } from "cmdk";
import {
  Search,
  Kanban,
  Layers,
  UserCheck,
  Settings,
  Plus,
  RefreshCw,
  PanelLeft,
  SunMoon,
  Copy,
  ExternalLink,
  UserPlus,
  Flag,
  CircleDot,
  FolderKanban,
  ArrowLeft,
  UserX,
  Keyboard,
  CornerDownRight,
} from "lucide-react";
import type { ProjectConfig } from "../types/config";
import type {
  JiraIssue,
  JiraStatus,
  JiraTransition,
  JiraUser,
  PartialIssueFields,
} from "../types/jira";
import { getIssueTransitions, searchAssignableUsers } from "../lib/tauri";
import type { WorkspaceView } from "./Sidebar";
import { isSubtaskIssue } from "./IssueCard";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { StatusBadge, StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { UserAvatar } from "./UserAvatar";

export type CommandPaletteMode = "root" | "status" | "priority" | "assignee";

interface CommandPaletteProps {
  open: boolean;
  initialMode?: CommandPaletteMode;
  onClose: () => void;
  issues: JiraIssue[];
  statuses: JiraStatus[];
  availablePriorities: { id: string; name: string }[];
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
  const [mode, setMode] = useState<CommandPaletteMode>(initialMode);
  const [query, setQuery] = useState("");
  const [transitions, setTransitions] = useState<JiraTransition[]>([]);
  const [remoteAssignees, setRemoteAssignees] = useState<JiraUser[] | null>(
    null,
  );
  const ctrlEnterRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setQuery("");
    setRemoteAssignees(null);
    inputRef.current?.focus();
  }, [open, initialMode]);

  useEffect(() => {
    if (!open || mode !== "status" || !contextIssue) {
      setTransitions([]);
      return;
    }
    let active = true;
    getIssueTransitions(contextIssue.key)
      .then((res) => {
        if (active) setTransitions(res);
      })
      .catch(() => {
        if (active) setTransitions([]);
      });
    return () => {
      active = false;
    };
  }, [open, mode, contextIssue]);

  useEffect(() => {
    if (!open || mode !== "assignee") return;
    const trimmed = query.trim();
    if (!trimmed) {
      setRemoteAssignees(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAssignableUsers(activeProjectKey, trimmed)
        .then((users) => {
          if (active) setRemoteAssignees(users);
        })
        .catch(() => {
          if (active) setRemoteAssignees(null);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, mode, query, activeProjectKey]);

  const tokens = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [query],
  );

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 pt-[14vh] px-4 select-none"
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
          ctrlEnterRef.current = e.key === "Enter" && e.ctrlKey;
        }}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 px-3.5">
          {mode !== "root" ? (
            <button
              type="button"
              onClick={() => {
                setMode("root");
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Back to commands"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
          )}

          <Command.Input
            ref={inputRef}
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={placeholder}
            className="h-11 w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none select-text"
          />

          <kbd className="hidden sm:inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Esc
          </kbd>
        </div>

        <Command.List className="max-h-[360px] overflow-y-auto p-2 text-sm space-y-2">
          <Command.Empty className="py-8 text-center text-xs text-slate-400">
            No matching issues or commands
          </Command.Empty>

          {mode === "root" && (
            <>
              {matchingIssues.length > 0 && (
                <Command.Group
                  heading={tokens.length > 0 ? "Matching Issues" : "Recent Issues"}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-400"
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
                      className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 cursor-pointer text-slate-700 dark:text-slate-200 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <IssueTypeIcon issueType={issue.issueType} />
                        <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                          {issue.key}
                        </span>
                        <span className="truncate font-medium">
                          {issue.summary}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={issue.status} />
                        {issue.assignee && (
                          <UserAvatar user={issue.assignee} sizeClass="h-4 w-4" />
                        )}
                      </div>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {contextIssue && (
                <Command.Group
                  heading={`Current Issue (${contextIssue.key})`}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-400"
                >
                  {matchesQuery("change status transition", tokens) && (
                    <PaletteActionItem
                      icon={<CircleDot className="h-3.5 w-3.5 text-slate-400" />}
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
                      icon={<UserPlus className="h-3.5 w-3.5 text-slate-400" />}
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
                      icon={<UserCheck className="h-3.5 w-3.5 text-slate-400" />}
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
                      icon={<Flag className="h-3.5 w-3.5 text-slate-400" />}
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
                        icon={<CornerDownRight className="h-3.5 w-3.5 text-slate-400" />}
                        label={`Create Subtask for ${contextIssue.key}...`}
                        onSelect={() => {
                          onCreateSubtask(contextIssue);
                          onClose();
                        }}
                      />
                    )}
                  {matchesQuery("copy issue key", tokens) && (
                    <PaletteActionItem
                      icon={<Copy className="h-3.5 w-3.5 text-slate-400" />}
                      label={`Copy Issue Key (${contextIssue.key})`}
                      onSelect={() => {
                        void navigator.clipboard?.writeText(contextIssue.key);
                        onClose();
                      }}
                    />
                  )}
                  {matchesQuery("open in jira browser", tokens) && (
                    <PaletteActionItem
                      icon={<ExternalLink className="h-3.5 w-3.5 text-slate-400" />}
                      label="Open in Jira"
                      onSelect={() => {
                        window.open(
                          `https://${jiraDomain}/browse/${contextIssue.key}`,
                          "_blank",
                          "noopener,noreferrer",
                        );
                        onClose();
                      }}
                    />
                  )}
                </Command.Group>
              )}

              <Command.Group
                heading="Navigation & Actions"
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-400"
              >
                {matchesQuery("go to board kanban", tokens) && (
                  <PaletteActionItem
                    icon={<Kanban className="h-3.5 w-3.5 text-slate-400" />}
                    label="Go to Board"
                    onSelect={() => {
                      onNavigate("board");
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("go to sprint backlog", tokens) && (
                  <PaletteActionItem
                    icon={<Layers className="h-3.5 w-3.5 text-slate-400" />}
                    label="Go to Sprint & Backlog"
                    onSelect={() => {
                      onNavigate("sprint");
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("go to my issues list", tokens) && (
                  <PaletteActionItem
                    icon={<UserCheck className="h-3.5 w-3.5 text-slate-400" />}
                    label="Go to My Issues"
                    onSelect={() => {
                      onNavigate("my-issues");
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("create new issue", tokens) && (
                  <PaletteActionItem
                    icon={<Plus className="h-3.5 w-3.5 text-slate-400" />}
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
                    icon={<RefreshCw className="h-3.5 w-3.5 text-slate-400" />}
                    label="Refresh Board"
                    shortcut="Ctrl+R"
                    onSelect={() => {
                      onRefresh();
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("toggle sidebar", tokens) && (
                  <PaletteActionItem
                    icon={<PanelLeft className="h-3.5 w-3.5 text-slate-400" />}
                    label="Toggle Sidebar"
                    shortcut="Ctrl+S"
                    onSelect={() => {
                      onToggleSidebar();
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("toggle light dark theme", tokens) && (
                  <PaletteActionItem
                    icon={<SunMoon className="h-3.5 w-3.5 text-slate-400" />}
                    label="Toggle Light / Dark Theme"
                    onSelect={() => {
                      onToggleTheme();
                      onClose();
                    }}
                  />
                )}
                {matchesQuery("open settings", tokens) && (
                  <PaletteActionItem
                    icon={<Settings className="h-3.5 w-3.5 text-slate-400" />}
                    label="Open Settings"
                    onSelect={() => {
                      onClose();
                      onOpenSettings();
                    }}
                  />
                )}
                {onOpenShortcuts &&
                  matchesQuery("keyboard shortcuts help ?", tokens) && (
                    <PaletteActionItem
                      icon={
                        <Keyboard className="h-3.5 w-3.5 text-slate-400" />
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
                        matchesQuery(
                          `switch project ${p.projectKey} ${p.label ?? ""}`,
                          tokens,
                        ) && (
                          <PaletteActionItem
                            key={p.projectKey}
                            icon={
                              <FolderKanban className="h-3.5 w-3.5 text-brand-500" />
                            }
                            label={`Switch Project: ${
                              p.label
                                ? `${p.label} (${p.projectKey})`
                                : p.projectKey
                            }`}
                            shortcut={
                              idx < 9 ? `Ctrl+${idx + 1}` : undefined
                            }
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
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-400"
            >
              {statusOptions.map((st) => (
                <Command.Item
                  key={st.id}
                  value={`status-${st.id}`}
                  onSelect={() => {
                    onTransitionStatus(contextIssue.key, st);
                    onClose();
                  }}
                  className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 cursor-pointer text-slate-700 dark:text-slate-200 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                >
                  <span className="flex items-center gap-2">
                    <StatusIcon status={st} />
                    <span className="font-medium">
                      {formatStatusTitleCase(st.name)}
                    </span>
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
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-400"
            >
              {priorityOptions.map((p) => (
                <Command.Item
                  key={p.id}
                  value={`priority-${p.id}`}
                  onSelect={() => {
                    onUpdateIssue(
                      contextIssue.key,
                      { priorityName: p.name },
                      { priority: p },
                    );
                    onClose();
                  }}
                  className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 cursor-pointer text-slate-700 dark:text-slate-200 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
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
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate-400"
            >
              {matchesQuery("unassigned", tokens) && (
                <Command.Item
                  value="assignee-unassigned"
                  onSelect={() => {
                    onUpdateIssue(
                      contextIssue.key,
                      { assigneeId: null },
                      { assignee: undefined },
                    );
                    onClose();
                  }}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 cursor-pointer text-slate-600 dark:text-slate-300 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                >
                  <UserX className="h-4 w-4 text-slate-400" />
                  <span className="font-medium">Unassigned</span>
                </Command.Item>
              )}
              {assigneeOptions.map((u) => (
                <Command.Item
                  key={u.accountId}
                  value={`assignee-${u.accountId}`}
                  onSelect={() => {
                    onUpdateIssue(
                      contextIssue.key,
                      { assigneeId: u.accountId },
                      { assignee: u },
                    );
                    onClose();
                  }}
                  className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 cursor-pointer text-slate-700 dark:text-slate-200 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
                >
                  <span className="flex items-center gap-2">
                    <UserAvatar user={u} sizeClass="h-4 w-4" />
                    <span className="font-medium">
                      {u.displayName}
                      {currentUser?.accountId === u.accountId ? " (Me)" : ""}
                    </span>
                  </span>
                  {u.accountId === contextIssue.assignee?.accountId && (
                    <span className="text-xs text-slate-400">Current</span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>

        <div className="border-t border-slate-100 dark:border-slate-800 px-3.5 py-2 flex items-center justify-between text-xs text-slate-400">
          <span>
            <kbd className="font-mono">↑↓</kbd> navigate ·{" "}
            <kbd className="font-mono">Enter</kbd> open ·{" "}
            <kbd className="font-mono">Ctrl+Enter</kbd> new tab
          </span>
          <span>
            <kbd className="font-mono">Ctrl+K</kbd>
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
      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 cursor-pointer text-slate-700 dark:text-slate-200 aria-selected:bg-brand-50 aria-selected:text-brand-700 dark:aria-selected:bg-brand-950/60 dark:aria-selected:text-brand-300"
    >
      <span className="flex items-center gap-2">
        {icon}
        <span className="font-medium">{label}</span>
      </span>
      {shortcut && (
        <kbd className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-mono text-slate-500 dark:text-slate-400">
          {shortcut}
        </kbd>
      )}
    </Command.Item>
  );
}
