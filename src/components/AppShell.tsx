import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  Loader2,
  Plus,
  Layers,
  Inbox,
  FolderKanban,
  Search,
  ChevronsDownUp,
  ChevronsUpDown,
  Rows3,
  CircleDot,
  Flag,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  bootstrapBacklogQueryKey,
  bootstrapQueryKey,
  useBootstrap,
} from "../hooks/useBootstrap";
import { issueDetailsQueryKey } from "../hooks/useIssueDetails";
import { useIssueFilters, DEFAULT_FILTERS, type IssueFilters } from "../hooks/useIssueFilters";
import {
  useAddComment,
  useAddWorklog,
  useCreateIssue,
  useDeleteComment,
  useDeleteWorklog,
  useUpdateComment,
  useUpdateIssue,
  useUpdateWorklog,
} from "../hooks/useIssueMutations";
import { useTransitionIssue } from "../hooks/useTransitionIssue";
import { useJiraAvatar } from "../hooks/useJiraAvatar";
import { usePersistedState } from "../hooks/usePersistedState";
import { getIssue, saveConfig } from "../lib/tauri";
import type { AppConfig } from "../types/config";
import type {
  BootstrapData,
  JiraIssue,
  JiraStatus,
  PartialIssueFields,
  WorklogPayload,
} from "../types/jira";
import { FilterBar } from "./FilterBar";
import { isSubtaskIssue } from "./IssueCard";
import {
  KanbanBoard,
  buildStorySwimlanes,
  isLaneAllDone,
  sortStatusesByWorkflow,
  type BoardGroupBy,
} from "./KanbanBoard";
import {
  CommandPalette,
  type CommandPaletteMode,
} from "./CommandPalette";
import { ListView, type ListGroupBy } from "./ListView";
import { QuickCreateModal } from "./QuickCreateModal";
import { SettingsModal } from "./SettingsModal";
import { ShortcutsModal } from "./ShortcutsModal";
import { Sidebar, type WorkspaceView } from "./Sidebar";
import { SprintBacklogView } from "./SprintBacklogView";
import { TaskPanel, type TabDraft } from "./TaskPanel";
import { ToastContainer, type ToastMessage } from "./ToastContainer";
import { Button } from "./ui/Button";
import { ContextMenuProvider } from "./ui/ContextMenu";
import { WindowControls } from "./WindowControls";
import { Select } from "./ui/Select";

interface AppShellProps {
  config: AppConfig;
  onConfigUpdated: (updated: AppConfig) => void;
}

type FiltersByView = Record<WorkspaceView, IssueFilters>;

function defaultFiltersByView(): FiltersByView {
  return {
    board: { ...DEFAULT_FILTERS },
    "my-issues": { ...DEFAULT_FILTERS, myIssuesOnly: true },
    sprint: { ...DEFAULT_FILTERS },
  };
}

function loadSavedFilters(projectKey: string): FiltersByView {
  const defaults = defaultFiltersByView();
  try {
    const rawV2 = localStorage.getItem(`jiraboard:filters:v2:${projectKey}`);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<
        Record<WorkspaceView, Partial<IssueFilters>>
      >;
      return {
        board: { ...defaults.board, ...parsed.board },
        "my-issues": {
          ...defaults["my-issues"],
          ...parsed["my-issues"],
          myIssuesOnly: true,
        },
        sprint: { ...defaults.sprint, ...parsed.sprint },
      };
    }
    return defaults;
  } catch {
    return defaults;
  }
}

export function AppShell({ config, onConfigUpdated }: AppShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateParent, setQuickCreateParent] = useState<{
    key: string;
    summary?: string;
  } | null>(null);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [cmdkMode, setCmdkMode] = useState<CommandPaletteMode>("root");
  const [sidebarCollapsed, setSidebarCollapsed] = usePersistedState(
    "jiraboard:sidebarCollapsed",
    false,
  );
  const [activeView, setActiveView] = useState<WorkspaceView>("board");
  const [filtersByView, setFiltersByView] = useState<FiltersByView>(() =>
    loadSavedFilters(config.activeProjectKey),
  );
  const [openTabKeys, setOpenTabKeys] = useState<string[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);
  const [focusedIssueKey, setFocusedIssueKey] = useState<string | null>(null);
  const [fetchedIssuesByKey, setFetchedIssuesByKey] = useState<
    Record<string, JiraIssue>
  >({});
  const [draftsByKey, setDraftsByKey] = useState<Record<string, TabDraft>>({});
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [boardGroupBy, setBoardGroupBy] = usePersistedState<BoardGroupBy>(
    `jiraboard:board:groupBy:${config.activeProjectKey}`,
    "story",
  );
  const [boardCollapsedLanes, setBoardCollapsedLanes] = usePersistedState<
    Record<string, boolean>
  >(`jiraboard:board:collapsedLanes:${config.activeProjectKey}`, {});
  const [listGroupBy, setListGroupBy] = usePersistedState<ListGroupBy>(
    `jiraboard:my-issues:groupBy:${config.activeProjectKey}`,
    "status",
  );

  const filters = filtersByView[activeView];
  const setFilters = useCallback(
    (
      updater: IssueFilters | ((prev: IssueFilters) => IssueFilters),
    ) => {
      setFiltersByView((prev) => {
        const current = prev[activeView];
        const next =
          typeof updater === "function" ? updater(current) : updater;
        return {
          ...prev,
          [activeView]:
            activeView === "my-issues" ? { ...next, myIssuesOnly: true } : next,
        };
      });
    },
    [activeView],
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        `jiraboard:filters:v2:${config.activeProjectKey}`,
        JSON.stringify(filtersByView),
      );
    } catch {
      // Ignore storage quota / test environment errors
    }
  }, [config.activeProjectKey, filtersByView]);

  const queryClient = useQueryClient();
  const { data, error, connectionState, refetch, isFetching } = useBootstrap(
    config.activeProjectKey,
  );
  const projectAvatarUrl = useJiraAvatar(data?.project?.avatarUrl);
  const projectAvatars = Object.fromEntries(
    config.projects.map((p) => [
      p.projectKey,
      p.projectKey === config.activeProjectKey
        ? data?.project?.avatarUrl
        : queryClient.getQueryData<BootstrapData>(
            bootstrapQueryKey(p.projectKey),
          )?.project?.avatarUrl,
    ]),
  );

  const handleManualSync = useCallback(() => {
    void refetch();
    void queryClient.invalidateQueries({
      queryKey: bootstrapBacklogQueryKey(config.activeProjectKey),
    });
    for (const key of openTabKeys) {
      void queryClient.invalidateQueries({
        queryKey: issueDetailsQueryKey(key),
      });
    }
  }, [refetch, openTabKeys, queryClient, config.activeProjectKey]);

  const pushErrorToast = useCallback((message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const transitionMutation = useTransitionIssue(
    config.activeProjectKey,
    pushErrorToast,
  );
  const updateIssueMutation = useUpdateIssue(
    config.activeProjectKey,
    pushErrorToast,
  );
  const addCommentMutation = useAddComment(
    activeTabKey ?? "",
    pushErrorToast,
  );
  const updateCommentMutation = useUpdateComment(
    activeTabKey ?? "",
    pushErrorToast,
  );
  const deleteCommentMutation = useDeleteComment(
    activeTabKey ?? "",
    pushErrorToast,
  );
  const addWorklogMutation = useAddWorklog(
    activeTabKey ?? "",
    pushErrorToast,
  );
  const updateWorklogMutation = useUpdateWorklog(
    activeTabKey ?? "",
    pushErrorToast,
  );
  const deleteWorklogMutation = useDeleteWorklog(
    activeTabKey ?? "",
    pushErrorToast,
  );
  const createIssueMutation = useCreateIssue(
    config.activeProjectKey,
    pushErrorToast,
  );

  const handleSwitchProject = useCallback(
    async (projectKey: string) => {
      if (projectKey === config.activeProjectKey) return;
      const updated: AppConfig = { ...config, activeProjectKey: projectKey };
      onConfigUpdated(updated);
      setFiltersByView(loadSavedFilters(projectKey));
      setOpenTabKeys([]);
      setActiveTabKey(null);
      await saveConfig(updated);
    },
    [config, onConfigUpdated],
  );

  const handleCloseTab = useCallback(
    (issueKey: string) => {
      setOpenTabKeys((prev) => {
        const idx = prev.indexOf(issueKey);
        if (idx === -1) return prev;
        const next = prev.filter((k) => k !== issueKey);
        if (activeTabKey === issueKey) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabKey(fallback);
        }
        return next;
      });
    },
    [activeTabKey],
  );

  const effectiveFilters: IssueFilters =
    activeView === "my-issues"
      ? { ...filters, myIssuesOnly: true }
      : filters;

  const allIssues = data?.issues ?? [];
  const { facets, filteredIssues } = useIssueFilters(
    allIssues,
    effectiveFilters,
    data?.currentUser.accountId,
    data?.sprints,
    data?.statuses,
    data?.epics,
  );

  const { swimlanes: boardSwimlanes, standalone: boardStandalone } = useMemo(
    () => buildStorySwimlanes(filteredIssues),
    [filteredIssues],
  );

  const boardAllLaneIds = useMemo(() => {
    const ids = boardSwimlanes.map((l) => l.id);
    if (boardStandalone.length > 0) ids.push("__other__");
    return ids;
  }, [boardSwimlanes, boardStandalone.length]);

  const boardAllDoneById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const lane of boardSwimlanes) {
      map.set(lane.id, isLaneAllDone(lane));
    }
    return map;
  }, [boardSwimlanes]);

  const boardAllCollapsed =
    boardAllLaneIds.length > 0 &&
    boardAllLaneIds.every(
      (id) => boardCollapsedLanes[id] ?? (boardAllDoneById.get(id) ?? false),
    );

  const handleToggleAllBoardLanes = useCallback(() => {
    const next: Record<string, boolean> = {};
    const targetValue = !boardAllCollapsed;
    for (const id of boardAllLaneIds) next[id] = targetValue;
    setBoardCollapsedLanes(next);
  }, [boardAllCollapsed, boardAllLaneIds, setBoardCollapsedLanes]);

  const selectedSprint =
    filters.sprintId && filters.sprintId !== "__backlog__"
      ? facets.sprints.find((s) => String(s.id) === filters.sprintId) ??
        data?.activeSprint
      : data?.activeSprint;

  const contextIssueKey = focusedIssueKey ?? activeTabKey;
  const contextIssue = contextIssueKey
    ? allIssues.find((i) => i.key === contextIssueKey) ??
      fetchedIssuesByKey[contextIssueKey] ??
      null
    : null;

  const handleToggleTheme = useCallback(async () => {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const isCurrentlyDark =
      config.theme === "dark" || (config.theme === "system" && prefersDark);
    const nextTheme = isCurrentlyDark ? "light" : "dark";
    const updated: AppConfig = { ...config, theme: nextTheme };
    onConfigUpdated(updated);
    await saveConfig(updated);
  }, [config, onConfigUpdated]);

  const handleSelectIssue = useCallback(
    (issueKey: string, openInNewTab: boolean) => {
      setFocusedIssueKey(issueKey);
      setOpenTabKeys((prev) => {
        if (prev.includes(issueKey)) {
          return prev;
        }
        if (openInNewTab || prev.length === 0 || !activeTabKey) {
          return [...prev, issueKey];
        }
        return prev.map((k) => (k === activeTabKey ? issueKey : k));
      });
      setActiveTabKey(issueKey);

      if (
        !allIssues.some((i) => i.key === issueKey) &&
        !fetchedIssuesByKey[issueKey]
      ) {
        void getIssue(issueKey)
          .then((issue) => {
            setFetchedIssuesByKey((prev) => ({ ...prev, [issueKey]: issue }));
          })
          .catch(() => {
            pushErrorToast(`Could not load issue ${issueKey}`);
          });
      }
    },
    [activeTabKey, allIssues, fetchedIssuesByKey, pushErrorToast],
  );

  const handleMoveIssue = useCallback(
    (issueKey: string, targetStatus: JiraStatus) => {
      transitionMutation.mutate({ issueKey, targetStatus });
    },
    [transitionMutation],
  );

  const openIssues = openTabKeys
    .map(
      (key) =>
        allIssues.find((i) => i.key === key) ?? fetchedIssuesByKey[key],
    )
    .filter((i): i is NonNullable<typeof i> => Boolean(i));

  // Global shortcuts: Ctrl+K, C/Ctrl+N, Ctrl+S, Ctrl+W, Ctrl+Tab, ↑/↓, Enter, [/], A/P/S, Ctrl+Enter, Ctrl+1..9, Escape
  useEffect(() => {
    function isTextInput(target: EventTarget | null): boolean {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el.isContentEditable
      );
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdkMode("root");
        setCmdkOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape") {
        if (cmdkOpen) {
          setCmdkOpen(false);
          return;
        }
        if (quickCreateOpen) {
          setQuickCreateOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (focusedIssueKey) {
          setFocusedIssueKey(null);
          return;
        }
      }

      if (cmdkOpen || quickCreateOpen || settingsOpen || shortcutsOpen) return;

      const typing = isTextInput(e.target);

      if (!e.ctrlKey && !e.altKey && !e.metaKey && !typing) {
        if (e.key === "?") {
          e.preventDefault();
          setShortcutsOpen(true);
          return;
        }
        const lower = e.key.toLowerCase();
        if (lower === "c") {
          e.preventDefault();
          setQuickCreateParent(null);
          setQuickCreateOpen(true);
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          if (filteredIssues.length === 0) return;
          e.preventDefault();
          const currentKey = focusedIssueKey ?? activeTabKey;
          const idx = currentKey
            ? filteredIssues.findIndex((i) => i.key === currentKey)
            : -1;
          const nextIdx =
            e.key === "ArrowDown"
              ? idx < 0
                ? 0
                : Math.min(idx + 1, filteredIssues.length - 1)
              : idx < 0
                ? filteredIssues.length - 1
                : Math.max(idx - 1, 0);
          setFocusedIssueKey(filteredIssues[nextIdx].key);
          return;
        }
        if (e.key === "Enter" && focusedIssueKey) {
          const el = e.target as HTMLElement | null;
          if (el && (el.tagName === "BUTTON" || el.tagName === "A")) return;
          e.preventDefault();
          handleSelectIssue(focusedIssueKey, false);
          return;
        }
        if ((e.key === "[" || e.key === "]") && contextIssue && data?.statuses) {
          const ordered = sortStatusesByWorkflow(data.statuses);
          const curIdx = ordered.findIndex(
            (s) => s.id === contextIssue.status.id,
          );
          if (curIdx !== -1) {
            const nextIdx = e.key === "]" ? curIdx + 1 : curIdx - 1;
            const targetStatus = ordered[nextIdx];
            if (targetStatus) {
              e.preventDefault();
              handleMoveIssue(contextIssue.key, targetStatus);
            }
          }
          return;
        }
        if (contextIssue && (lower === "s" || lower === "p" || lower === "a")) {
          e.preventDefault();
          setCmdkMode(
            lower === "s" ? "status" : lower === "p" ? "priority" : "assignee",
          );
          setCmdkOpen(true);
          return;
        }
      }

      if (!e.ctrlKey || e.altKey) return;
      if (e.key === "Enter" && !e.shiftKey && !typing && contextIssue && data?.statuses) {
        const doneStatus = data.statuses.find(
          (s) => s.statusCategory.toLowerCase() === "done",
        );
        if (doneStatus && doneStatus.id !== contextIssue.status.id) {
          e.preventDefault();
          handleMoveIssue(contextIssue.key, doneStatus);
        }
        return;
      }
      if (e.key === "Tab" && openTabKeys.length > 1 && activeTabKey) {
        e.preventDefault();
        const idx = openTabKeys.indexOf(activeTabKey);
        const delta = e.shiftKey ? -1 : 1;
        const nextIdx = (idx + delta + openTabKeys.length) % openTabKeys.length;
        setActiveTabKey(openTabKeys[nextIdx]);
        return;
      }
      if (e.shiftKey) return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setQuickCreateParent(null);
        setQuickCreateOpen(true);
        return;
      }
      if (e.key.toLowerCase() === "w" && activeTabKey) {
        e.preventDefault();
        handleCloseTab(activeTabKey);
        return;
      }
      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        handleManualSync();
        return;
      }
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
        return;
      }
      if (/^[1-9]$/.test(e.key) && config.projects.length > 1) {
        const idx = Number(e.key) - 1;
        const target = config.projects[idx];
        if (target) {
          e.preventDefault();
          void handleSwitchProject(target.projectKey);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    config.projects,
    handleSwitchProject,
    openTabKeys,
    activeTabKey,
    focusedIssueKey,
    contextIssue,
    filteredIssues,
    data?.statuses,
    handleCloseTab,
    handleSelectIssue,
    handleMoveIssue,
    handleManualSync,
    cmdkOpen,
    quickCreateOpen,
    settingsOpen,
    shortcutsOpen,
  ]);

  function handleUpdateDraft(issueKey: string, patch: Partial<TabDraft>) {
    setDraftsByKey((prev) => ({
      ...prev,
      [issueKey]: { ...prev[issueKey], ...patch },
    }));
  }

  function handleUpdateIssue(
    issueKey: string,
    fields: PartialIssueFields,
    optimisticPatch?: Partial<JiraIssue>,
  ) {
    updateIssueMutation.mutate({ issueKey, fields, optimisticPatch });
  }

  async function handleAddComment(_issueKey: string, bodyAdf: unknown) {
    await addCommentMutation.mutateAsync(bodyAdf);
  }

  async function handleUpdateComment(
    _issueKey: string,
    commentId: string,
    bodyAdf: unknown,
  ) {
    await updateCommentMutation.mutateAsync({ commentId, bodyAdf });
  }

  async function handleDeleteComment(_issueKey: string, commentId: string) {
    await deleteCommentMutation.mutateAsync(commentId);
  }

  async function handleAddWorklog(_issueKey: string, payload: WorklogPayload) {
    await addWorklogMutation.mutateAsync(payload);
  }

  async function handleUpdateWorklog(
    _issueKey: string,
    worklogId: string,
    payload: WorklogPayload,
  ) {
    await updateWorklogMutation.mutateAsync({ worklogId, payload });
  }

  async function handleDeleteWorklog(_issueKey: string, worklogId: string) {
    await deleteWorklogMutation.mutateAsync(worklogId);
  }

  return (
    <ContextMenuProvider
      jiraDomain={config.jiraDomain}
      onOpenIssue={handleSelectIssue}
      canCreateSubtask={(issueKey) => {
        const found =
          allIssues.find((i) => i.key === issueKey) ??
          fetchedIssuesByKey[issueKey];
        return !found || !isSubtaskIssue(found);
      }}
      onCreateSubtask={(issueKey) => {
        const found =
          allIssues.find((i) => i.key === issueKey) ??
          fetchedIssuesByKey[issueKey];
        setQuickCreateParent({ key: issueKey, summary: found?.summary });
        setQuickCreateOpen(true);
      }}
      onRefresh={handleManualSync}
      onOpenSettings={() => setSettingsOpen(true)}
    >
      <div className="h-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        projects={config.projects}
        activeProjectKey={config.activeProjectKey}
        projectAvatars={projectAvatars}
        onSwitchProject={handleSwitchProject}
        currentUser={data?.currentUser}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header
          data-tauri-drag-region
          className="h-12 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              title={
                data?.project?.name
                  ? `${config.activeProjectKey} — ${data.project.name}`
                  : config.activeProjectKey
              }
              className="h-8 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 max-w-[260px]"
            >
              {projectAvatarUrl ? (
                <img
                  src={projectAvatarUrl}
                  alt=""
                  className="h-4 w-4 shrink-0 rounded-sm object-cover"
                />
              ) : (
                <FolderKanban className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">
                {data?.project?.name ?? config.activeProjectKey}
              </span>
            </span>
            {data && (
              <Select
                ariaLabel="Select Sprint"
                value={filters.sprintId}
                onChange={(val) =>
                  setFilters((prev) => ({ ...prev, sprintId: val }))
                }
                className="max-w-[240px]"
                options={[
                  {
                    value: "",
                    label: "All Sprints",
                    icon: <Layers className="h-3.5 w-3.5 text-slate-400" />,
                  },
                  {
                    value: "__backlog__",
                    label: "Backlog (No Sprint)",
                    icon: <Inbox className="h-3.5 w-3.5 text-slate-400" />,
                  },
                  ...facets.sprints.map((s) => ({
                    value: String(s.id),
                    label: s.name,
                    icon: (
                      <span
                        className={`h-2 w-2 rounded-full inline-block ${
                          s.state === "active"
                            ? "bg-emerald-500"
                            : "bg-slate-400"
                        }`}
                      />
                    ),
                  })),
                ]}
              />
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCmdkMode("root");
                setCmdkOpen(true);
              }}
              title="Command Palette (Ctrl+K)"
              className="hidden sm:inline-flex h-8 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-1 text-sm font-medium text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer transition-colors"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Command</span>
              <kbd className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs font-mono">
                Ctrl+K
              </kbd>
            </button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setQuickCreateParent(null);
                setQuickCreateOpen(true);
              }}
              title="Create Issue (C or Ctrl+N)"
            >
              <Plus className="h-3.5 w-3.5" />
              Create
            </Button>

            <button
              type="button"
              data-testid="connection-indicator"
              onClick={handleManualSync}
              disabled={isFetching}
              title={
                connectionState === "disconnected"
                  ? "Disconnected — Click to retry"
                  : connectionState === "syncing"
                    ? "Syncing with Jira..."
                    : "Connected — Click to sync"
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors disabled:opacity-75 ${
                connectionState === "connected"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400 dark:hover:bg-emerald-900/40"
                  : connectionState === "syncing"
                    ? "border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-400"
                    : "border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-400 dark:hover:bg-red-900/40"
              }`}
            >
              {connectionState === "connected" && (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Connected</span>
                </>
              )}
              {connectionState === "syncing" && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Syncing...</span>
                </>
              )}
              {connectionState === "disconnected" && (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Disconnected · Retry</span>
                </>
              )}
            </button>

            <WindowControls />
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="shrink-0 border-b border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/60 px-4 py-2 flex items-center justify-between gap-4 text-xs text-amber-900 dark:text-amber-200"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>{error.kind}:</strong> {error.message}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {error.kind === "AuthError" && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="rounded-md bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700"
                >
                  Update API Token
                </button>
              )}
              <button
                type="button"
                onClick={handleManualSync}
                className="rounded-md border border-amber-400 dark:border-amber-700 px-2.5 py-1 font-medium hover:bg-amber-100 dark:hover:bg-amber-900"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {data ? (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
              <FilterBar
                view={activeView}
                filters={effectiveFilters}
                facets={facets}
                currentUser={data.currentUser}
                onChange={setFilters}
                rightControls={
                  activeView === "board" ? (
                    <>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {boardGroupBy === "story"
                          ? `${boardSwimlanes.length} stories${
                              boardStandalone.length > 0
                                ? ` · ${boardStandalone.length} standalone`
                                : ""
                            }`
                          : `${filteredIssues.length} issues`}
                      </span>

                      {boardGroupBy === "story" && boardAllLaneIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleToggleAllBoardLanes}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {boardAllCollapsed ? (
                            <>
                              <ChevronsUpDown className="h-3.5 w-3.5" />
                              <span>Expand all</span>
                            </>
                          ) : (
                            <>
                              <ChevronsDownUp className="h-3.5 w-3.5" />
                              <span>Collapse all</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        aria-pressed={boardGroupBy === "story"}
                        onClick={() =>
                          setBoardGroupBy(
                            boardGroupBy === "story" ? "none" : "story",
                          )
                        }
                        title={
                          boardGroupBy === "story"
                            ? "Grouped by Story — click for Flat view"
                            : "Flat view — click to group by Story"
                        }
                        className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium cursor-pointer transition-colors shrink-0 ${
                          boardGroupBy === "story"
                            ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
                        }`}
                      >
                        <Rows3 className="h-3.5 w-3.5 shrink-0" />
                        <span>By Story</span>
                      </button>
                    </>
                  ) : activeView === "my-issues" ? (
                    <>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {filteredIssues.length} issue
                        {filteredIssues.length === 1 ? "" : "s"}
                      </span>
                      <Select
                        ariaLabel="Group list by"
                        value={listGroupBy}
                        onChange={(val) => setListGroupBy(val as ListGroupBy)}
                        triggerClassName="h-8 rounded-lg border-slate-200 dark:border-slate-700"
                        options={[
                          {
                            value: "status",
                            label: "Status",
                            icon: (
                              <CircleDot className="h-3.5 w-3.5 text-slate-400" />
                            ),
                          },
                          {
                            value: "priority",
                            label: "Priority",
                            icon: (
                              <Flag className="h-3.5 w-3.5 text-slate-400" />
                            ),
                          },
                          {
                            value: "sprint",
                            label: "Sprint",
                            icon: (
                              <Layers className="h-3.5 w-3.5 text-slate-400" />
                            ),
                          },
                        ]}
                      />
                    </>
                  ) : undefined
                }
              />

              {activeView === "board" && (
                <KanbanBoard
                  projectKey={config.activeProjectKey}
                  statuses={data.statuses}
                  issues={filteredIssues}
                  selectedIssueKey={focusedIssueKey ?? activeTabKey}
                  groupBy={boardGroupBy}
                  onGroupByChange={setBoardGroupBy}
                  collapsedLanes={boardCollapsedLanes}
                  onCollapsedLanesChange={setBoardCollapsedLanes}
                  hideToolbar
                  onSelectIssue={handleSelectIssue}
                  onMoveIssue={handleMoveIssue}
                />
              )}

              {activeView === "my-issues" && (
                <ListView
                  projectKey={config.activeProjectKey}
                  issues={filteredIssues}
                  selectedIssueKey={focusedIssueKey ?? activeTabKey}
                  hideAssignee
                  groupBy={listGroupBy}
                  onGroupByChange={setListGroupBy}
                  hideToolbar
                  onSelectIssue={handleSelectIssue}
                />
              )}

              {activeView === "sprint" && (
                <SprintBacklogView
                  projectKey={config.activeProjectKey}
                  sprints={facets.sprints}
                  activeSprint={selectedSprint}
                  selectedSprintId={filters.sprintId}
                  issues={filteredIssues}
                  selectedIssueKey={focusedIssueKey ?? activeTabKey}
                  onSelectIssue={handleSelectIssue}
                />
              )}
            </div>

            {openIssues.length > 0 && activeTabKey && (
              <TaskPanel
                projectKey={config.activeProjectKey}
                jiraDomain={config.jiraDomain}
                openIssues={openIssues}
                allIssues={allIssues}
                activeKey={activeTabKey}
                boardStatuses={data.statuses}
                availablePriorities={facets.priorities}
                availableSprints={facets.sprints}
                availableEpics={facets.epics}
                currentUser={data.currentUser}
                draftsByKey={draftsByKey}
                onUpdateDraft={handleUpdateDraft}
                onSelectTab={setActiveTabKey}
                onCloseTab={handleCloseTab}
                onClosePanel={() => {
                  setOpenTabKeys([]);
                  setActiveTabKey(null);
                }}
                onOpenParent={(parentKey) => handleSelectIssue(parentKey, true)}
                onTransitionStatus={handleMoveIssue}
                onUpdateIssue={handleUpdateIssue}
                onAddComment={handleAddComment}
                onUpdateComment={handleUpdateComment}
                onDeleteComment={handleDeleteComment}
                onAddWorklog={handleAddWorklog}
                onUpdateWorklog={handleUpdateWorklog}
                onDeleteWorklog={handleDeleteWorklog}
                onCreateSubtask={async (payload) => {
                  await createIssueMutation.mutateAsync(payload);
                }}
                onOpenCreateSubtaskModal={(parent) => {
                  setQuickCreateParent({
                    key: parent.key,
                    summary: parent.summary,
                  });
                  setQuickCreateOpen(true);
                }}
              />
            )}
          </div>
        ) : (
          !error && (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading {config.activeProjectKey} from Jira...
            </div>
          )
        )}
      </div>

      {settingsOpen && (
        <SettingsModal
          config={config}
          onClose={() => setSettingsOpen(false)}
          onSaved={onConfigUpdated}
        />
      )}

      {shortcutsOpen && (
        <ShortcutsModal onClose={() => setShortcutsOpen(false)} />
      )}

      {quickCreateOpen && (
        <QuickCreateModal
          projectKey={config.activeProjectKey}
          availablePriorities={facets.priorities}
          availableSprints={facets.sprints}
          availableEpics={facets.epics}
          currentUser={data?.currentUser}
          parentIssue={quickCreateParent}
          onClose={() => {
            setQuickCreateOpen(false);
            setQuickCreateParent(null);
          }}
          onCreate={async (payload) => {
            await createIssueMutation.mutateAsync(payload);
          }}
        />
      )}

      <CommandPalette
        open={cmdkOpen}
        initialMode={cmdkMode}
        onClose={() => setCmdkOpen(false)}
        issues={allIssues}
        statuses={data?.statuses ?? []}
        availablePriorities={facets.priorities}
        availableAssignees={facets.assignees}
        currentUser={data?.currentUser}
        projects={config.projects}
        activeProjectKey={config.activeProjectKey}
        jiraDomain={config.jiraDomain}
        contextIssue={contextIssue}
        onSelectIssue={handleSelectIssue}
        onNavigate={setActiveView}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onSwitchProject={(key) => void handleSwitchProject(key)}
        onOpenQuickCreate={() => {
          setQuickCreateParent(null);
          setQuickCreateOpen(true);
        }}
        onCreateSubtask={(parent) => {
          setQuickCreateParent({ key: parent.key, summary: parent.summary });
          setQuickCreateOpen(true);
        }}
        onRefresh={handleManualSync}
        onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
        onToggleTheme={() => void handleToggleTheme()}
        onTransitionStatus={handleMoveIssue}
        onUpdateIssue={handleUpdateIssue}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </ContextMenuProvider>
  );
}
