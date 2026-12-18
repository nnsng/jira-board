import {
  IconAlertTriangle,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCircleCheck,
  IconColumns,
  IconFolder,
  IconInbox,
  IconLayoutRows,
  IconLayoutSidebar,
  IconLoader2,
  IconPlus,
  IconSearch,
  IconStack2,
  IconWifiOff,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { bootstrapBacklogQueryKey, useBootstrap } from "../hooks/useBootstrap";
import { useGlobalShortcuts } from "../hooks/useGlobalShortcuts";
import { issueDetailsQueryKey } from "../hooks/useIssueDetails";
import { DEFAULT_FILTERS, useIssueFilters, type IssueFilters } from "../hooks/useIssueFilters";
import { useCreateIssue, useUpdateIssue } from "../hooks/useIssueMutations";
import { useJiraAvatar } from "../hooks/useJiraAvatar";
import { usePersistedState } from "../hooks/usePersistedState";
import { useToastQueue } from "../hooks/useToastQueue";
import { useTransitionIssue } from "../hooks/useTransitionIssue";
import { formatShortcut, isMacOS } from "../lib/platform";
import { getIssue, saveConfig } from "../lib/tauri";
import type { AppConfig } from "../types/config";
import type { JiraIssue, JiraStatus, PartialIssueFields } from "../types/jira";
import { CommandPalette, type CommandPaletteMode } from "./CommandPalette";
import { FilterBar } from "./FilterBar";
import { isSubtaskIssue } from "./IssueCard";
import { KanbanBoard, buildStorySwimlanes, isLaneAllDone, type BoardGroupBy } from "./KanbanBoard";
import { LIST_GROUP_BY_OPTIONS, ListView, type ListGroupBy } from "./ListView";
import { QuickCreateModal } from "./QuickCreateModal";
import { SettingsModal } from "./SettingsModal";
import { ShortcutsModal } from "./ShortcutsModal";
import { Sidebar, type WorkspaceView } from "./Sidebar";
import { SprintBacklogView } from "./SprintBacklogView";
import { TaskPanel, type TabDraft } from "./TaskPanel";
import { ToastContainer } from "./ToastContainer";
import { Button } from "./ui/Button";
import { ContextMenuProvider } from "./ui/ContextMenu";
import { Select } from "./ui/Select";
import { WindowControls } from "./WindowControls";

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
      const parsed = JSON.parse(rawV2) as Partial<Record<WorkspaceView, Partial<IssueFilters>>>;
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
    issueType?: JiraIssue["issueType"];
  } | null>(null);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [cmdkMode, setCmdkMode] = useState<CommandPaletteMode>("root");
  const [sidebarCollapsed, setSidebarCollapsed] = usePersistedState(
    "jiraboard:sidebarCollapsed",
    false,
  );
  const [activeView, setActiveView] = useState<WorkspaceView>("board");
  const [visitedViews, setVisitedViews] = useState<Record<WorkspaceView, boolean>>({
    board: true,
    sprint: false,
    "my-issues": false,
  });
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const myIssuesWrapRef = useRef<HTMLDivElement>(null);
  const sprintWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container =
      activeView === "board"
        ? boardWrapRef.current
        : activeView === "my-issues"
          ? myIssuesWrapRef.current
          : sprintWrapRef.current;
    container?.querySelectorAll<HTMLElement>(".overflow-y-auto, .overflow-auto").forEach((el) => {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    });
  }, [activeView]);
  const handleSelectView = useCallback((view: WorkspaceView) => {
    setActiveView(view);
    setVisitedViews((prev) => (prev[view] ? prev : { ...prev, [view]: true }));
  }, []);
  const [filtersByView, setFiltersByView] = useState<FiltersByView>(() =>
    loadSavedFilters(config.activeProjectKey),
  );
  const [openTabKeys, setOpenTabKeys] = useState<string[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);
  const [isClosingPanel, setIsClosingPanel] = useState(false);
  const closePanelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [focusedIssueKey, setFocusedIssueKey] = useState<string | null>(null);
  const [fetchedIssuesByKey, setFetchedIssuesByKey] = useState<Record<string, JiraIssue>>({});
  const [draftsByKey, setDraftsByKey] = useState<Record<string, TabDraft>>({});
  const { toasts, pushErrorToast, dismissToast } = useToastQueue();
  const [boardGroupBy, setBoardGroupBy] = usePersistedState<BoardGroupBy>(
    `jiraboard:board:groupBy:${config.activeProjectKey}`,
    "story",
  );
  const [boardCollapsedLanes, setBoardCollapsedLanes] = usePersistedState<Record<string, boolean>>(
    `jiraboard:board:collapsedLanes:${config.activeProjectKey}`,
    {},
  );
  const [listGroupBy, setListGroupBy] = usePersistedState<ListGroupBy>(
    `jiraboard:my-issues:groupBy:${config.activeProjectKey}`,
    "status",
  );

  const filters = filtersByView[activeView];
  const setFilters = useCallback(
    (updater: IssueFilters | ((prev: IssueFilters) => IssueFilters)) => {
      setFiltersByView((prev) => {
        const current = prev[activeView];
        const next = typeof updater === "function" ? updater(current) : updater;
        return {
          ...prev,
          [activeView]: activeView === "my-issues" ? { ...next, myIssuesOnly: true } : next,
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
    true,
    filters.sprintId,
  );
  const projectAvatarUrl = useJiraAvatar(data?.project?.avatarUrl);

  const handleManualSync = useCallback(() => {
    void refetch();
    void queryClient.invalidateQueries({
      queryKey: bootstrapBacklogQueryKey(config.activeProjectKey),
    });
    void queryClient.invalidateQueries({
      queryKey: ["sprint-issues", config.activeProjectKey],
    });
    for (const key of openTabKeys) {
      void queryClient.invalidateQueries({
        queryKey: issueDetailsQueryKey(key),
      });
    }
  }, [refetch, openTabKeys, queryClient, config.activeProjectKey]);

  const transitionMutation = useTransitionIssue(config.activeProjectKey, pushErrorToast);
  const updateIssueMutation = useUpdateIssue(config.activeProjectKey, pushErrorToast);
  const createIssueMutation = useCreateIssue(config.activeProjectKey, pushErrorToast);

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

  const handleClosePanel = useCallback(() => {
    if (closePanelTimerRef.current) clearTimeout(closePanelTimerRef.current);
    setIsClosingPanel(true);
    closePanelTimerRef.current = setTimeout(() => {
      setOpenTabKeys([]);
      setActiveTabKey(null);
      setIsClosingPanel(false);
      closePanelTimerRef.current = null;
    }, 150);
  }, []);

  const handleCloseTab = useCallback(
    (issueKey: string) => {
      if (openTabKeys.length === 1 && openTabKeys[0] === issueKey) {
        handleClosePanel();
        return;
      }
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
    [activeTabKey, handleClosePanel, openTabKeys],
  );

  // Memoized: a new object each render would loop the render-time cachedIssuesByView update below.
  const effectiveFilters: IssueFilters = useMemo(
    () => (activeView === "my-issues" ? { ...filters, myIssuesOnly: true } : filters),
    [activeView, filters],
  );

  const allIssues = useMemo(() => data?.issues ?? [], [data?.issues]);
  const { facets, filteredIssues } = useIssueFilters(
    allIssues,
    effectiveFilters,
    data?.currentUser.accountId,
    data?.sprints,
    data?.statuses,
    data?.epics,
  );

  const [cachedIssuesByView, setCachedIssuesByView] = useState<
    Partial<Record<WorkspaceView, JiraIssue[]>>
  >({});
  if (cachedIssuesByView[activeView] !== filteredIssues) {
    setCachedIssuesByView((prev) => ({ ...prev, [activeView]: filteredIssues }));
  }
  const boardIssues =
    activeView === "board" ? filteredIssues : (cachedIssuesByView.board ?? filteredIssues);
  const myIssues =
    activeView === "my-issues"
      ? filteredIssues
      : (cachedIssuesByView["my-issues"] ?? filteredIssues);
  const sprintIssues =
    activeView === "sprint" ? filteredIssues : (cachedIssuesByView.sprint ?? filteredIssues);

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
    boardAllLaneIds.every((id) => boardCollapsedLanes[id] ?? boardAllDoneById.get(id) ?? false);

  const handleToggleAllBoardLanes = useCallback(() => {
    const next: Record<string, boolean> = {};
    const targetValue = !boardAllCollapsed;
    for (const id of boardAllLaneIds) next[id] = targetValue;
    setBoardCollapsedLanes(next);
  }, [boardAllCollapsed, boardAllLaneIds, setBoardCollapsedLanes]);

  const selectedSprint =
    filters.sprintId && filters.sprintId !== "__backlog__"
      ? (facets.sprints.find((s) => String(s.id) === filters.sprintId) ?? data?.activeSprint)
      : data?.activeSprint;

  const contextIssueKey = focusedIssueKey ?? activeTabKey;
  const contextIssue = contextIssueKey
    ? (allIssues.find((i) => i.key === contextIssueKey) ??
      fetchedIssuesByKey[contextIssueKey] ??
      null)
    : null;

  const handleToggleTheme = useCallback(async () => {
    const prefersDark =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const isCurrentlyDark = config.theme === "dark" || (config.theme === "system" && prefersDark);
    const nextTheme = isCurrentlyDark ? "light" : "dark";
    const updated: AppConfig = { ...config, theme: nextTheme };
    onConfigUpdated(updated);
    await saveConfig(updated);
  }, [config, onConfigUpdated]);

  const handleSelectIssue = useCallback(
    (issueKey: string, openInNewTab: boolean) => {
      if (closePanelTimerRef.current) {
        clearTimeout(closePanelTimerRef.current);
        closePanelTimerRef.current = null;
      }
      setIsClosingPanel(false);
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

      if (!allIssues.some((i) => i.key === issueKey) && !fetchedIssuesByKey[issueKey]) {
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

  const openIssues = useMemo(
    () =>
      openTabKeys
        .map((key) => allIssues.find((i) => i.key === key) ?? fetchedIssuesByKey[key])
        .filter((i): i is NonNullable<typeof i> => Boolean(i)),
    [openTabKeys, allIssues, fetchedIssuesByKey],
  );

  useGlobalShortcuts({
    projects: config.projects,
    statuses: data?.statuses,
    filteredIssues,
    openTabKeys,
    activeTabKey,
    focusedIssueKey,
    contextIssue,
    cmdkOpen,
    quickCreateOpen,
    settingsOpen,
    shortcutsOpen,
    setCmdkMode,
    setCmdkOpen,
    setQuickCreateParent,
    setQuickCreateOpen,
    setSettingsOpen,
    setShortcutsOpen,
    setFocusedIssueKey,
    setActiveTabKey,
    setSidebarCollapsed,
    onSelectView: handleSelectView,
    onSelectIssue: handleSelectIssue,
    onCloseTab: handleCloseTab,
    onMoveIssue: handleMoveIssue,
    onManualSync: handleManualSync,
    onSwitchProject: handleSwitchProject,
  });

  function handleUpdateDraft(issueKey: string, patch: Partial<TabDraft>) {
    setDraftsByKey((prev) => ({
      ...prev,
      [issueKey]: { ...prev[issueKey], ...patch },
    }));
  }

  const handleUpdateIssue = useCallback(
    (issueKey: string, fields: PartialIssueFields, optimisticPatch?: Partial<JiraIssue>) => {
      updateIssueMutation.mutate({ issueKey, fields, optimisticPatch });
    },
    [updateIssueMutation],
  );

  const mac = isMacOS();
  const tauri = isTauri();

  return (
    <ContextMenuProvider
      jiraDomain={config.jiraDomain}
      onOpenIssue={handleSelectIssue}
      canCreateSubtask={(issueKey) => {
        const found = allIssues.find((i) => i.key === issueKey) ?? fetchedIssuesByKey[issueKey];
        return !found || !isSubtaskIssue(found);
      }}
      onCreateSubtask={(issueKey) => {
        const found = allIssues.find((i) => i.key === issueKey) ?? fetchedIssuesByKey[issueKey];
        setQuickCreateParent({
          key: issueKey,
          summary: found?.summary,
          issueType: found?.issueType,
        });
        setQuickCreateOpen(true);
      }}
      onRefresh={handleManualSync}
      onOpenSettings={() => setSettingsOpen(true)}
    >
      <div
        style={{
          fontFamily: mac
            ? '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif'
            : '"Segoe UI Variable", "Segoe UI", sans-serif',
        }}
        className={`flex h-screen w-screen flex-col overflow-hidden text-black/90 dark:text-white/90 ${
          tauri && mac
            ? "bg-[#ececf0]/85 backdrop-blur-2xl dark:bg-[#19191b]/85"
            : "bg-[#ececf0] dark:bg-[#19191b]"
        }`}
      >
        {/* Full-Width Arc Top Bar */}
        <header
          data-tauri-drag-region
          className={`flex h-12 shrink-0 items-center justify-between gap-3 select-none ${mac ? "px-3" : "pr-3 pl-2"}`}
        >
          <div className={`flex min-w-0 items-center gap-2 ${mac ? "pl-18" : ""}`}>
            {mac ? (
              <button
                type="button"
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                title={
                  sidebarCollapsed
                    ? `Expand Sidebar (${formatShortcut("S")})`
                    : `Collapse Sidebar (${formatShortcut("S")})`
                }
                aria-label="Toggle Sidebar"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-black/55 transition-colors hover:bg-black/6 hover:text-black/85 dark:text-white/55 dark:hover:bg-white/8 dark:hover:text-white/85"
              >
                <IconLayoutSidebar size={16} stroke={1.65} className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex w-13 shrink-0 items-center justify-center">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed((prev) => !prev)}
                  title={
                    sidebarCollapsed
                      ? `Expand Sidebar (${formatShortcut("S")})`
                      : `Collapse Sidebar (${formatShortcut("S")})`
                  }
                  aria-label="Toggle Sidebar"
                  className="group relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-black/55 transition-colors hover:bg-black/6 hover:text-black/85 dark:text-white/55 dark:hover:bg-white/8 dark:hover:text-white/85"
                >
                  <img
                    src="/jira-icon.svg"
                    alt=""
                    className="h-5 w-5 transition-opacity duration-150 group-hover:opacity-0"
                  />
                  <IconLayoutSidebar
                    size={18}
                    stroke={1.65}
                    className="absolute h-4.5 w-4.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                  />
                </button>
              </div>
            )}

            <span
              title={
                data?.project?.name
                  ? `${config.activeProjectKey} — ${data.project.name}`
                  : config.activeProjectKey
              }
              className="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border border-transparent bg-black/5 px-3 text-sm font-medium whitespace-nowrap text-black/85 transition-colors dark:bg-white/6 dark:text-white/90"
            >
              {projectAvatarUrl ? (
                <img
                  src={projectAvatarUrl}
                  alt=""
                  className="h-4 w-4 shrink-0 rounded-sm object-cover"
                />
              ) : (
                <IconFolder
                  size={16}
                  stroke={1.65}
                  className="h-4 w-4 shrink-0 text-black/55 dark:text-white/55"
                />
              )}
              <span>
                {data?.project?.name
                  ? `${config.activeProjectKey} - ${data.project.name}`
                  : config.activeProjectKey}
              </span>
            </span>

            {data && (
              <Select
                ariaLabel="Select Sprint"
                value={filters.sprintId}
                onChange={(val) => {
                  setFilters((prev) => ({ ...prev, sprintId: val }));
                  if (val === "__backlog__") {
                    void queryClient.invalidateQueries({
                      queryKey: bootstrapBacklogQueryKey(config.activeProjectKey),
                    });
                  } else if (val === "") {
                    void refetch();
                    void queryClient.invalidateQueries({
                      queryKey: bootstrapBacklogQueryKey(config.activeProjectKey),
                    });
                  }
                }}
                className="max-w-60"
                triggerClassName="h-8 px-3 rounded-lg bg-black/5 hover:bg-black/8 dark:bg-white/6 dark:hover:bg-white/10 text-sm font-medium border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent text-black/85 dark:text-white/90 shadow-none"
                options={[
                  {
                    value: "",
                    label: "All Sprints",
                    icon: (
                      <IconStack2
                        size={16}
                        stroke={1.65}
                        className="h-4 w-4 text-black/55 dark:text-white/55"
                      />
                    ),
                  },
                  {
                    value: "__backlog__",
                    label: "Backlog (No Sprint)",
                    icon: (
                      <IconInbox
                        size={16}
                        stroke={1.65}
                        className="h-4 w-4 text-black/55 dark:text-white/55"
                      />
                    ),
                  },
                  ...facets.sprints.map((s) => ({
                    value: String(s.id),
                    label: s.name,
                    icon: (
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          s.state === "active" ? "bg-emerald-500" : "bg-black/30 dark:bg-white/30"
                        }`}
                      />
                    ),
                  })),
                ]}
              />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCmdkMode("root");
                setCmdkOpen(true);
              }}
              title={`Command Palette (${formatShortcut("K")})`}
              className="hidden h-8 cursor-pointer items-center gap-2 rounded-lg bg-black/5 px-3 text-sm text-black/65 transition-colors hover:bg-black/8 sm:flex dark:bg-white/6 dark:text-white/65 dark:hover:bg-white/10"
            >
              <IconSearch
                size={16}
                stroke={1.65}
                className="h-4 w-4 shrink-0 text-black/55 dark:text-white/55"
              />
              <span>Command</span>
              <kbd className="rounded-sm bg-black/6 px-1.5 py-px font-mono text-xs font-medium text-black/50 dark:bg-white/10 dark:text-white/50">
                {formatShortcut("K")}
              </kbd>
            </button>

            <Button
              variant="primary"
              size="sm"
              className="h-8 rounded-lg px-3 text-sm font-medium"
              onClick={() => {
                setQuickCreateParent(null);
                setQuickCreateOpen(true);
              }}
              title={`Create Issue (C or ${formatShortcut("N")})`}
            >
              <IconPlus size={16} stroke={1.65} className="h-4 w-4" />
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
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-3 text-sm font-medium transition-colors disabled:opacity-75 ${
                connectionState === "connected"
                  ? "bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/16 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                  : connectionState === "syncing"
                    ? "bg-brand-500/10 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
                    : "bg-red-500/10 text-red-600 hover:bg-red-500/15 dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25"
              }`}
            >
              {connectionState === "connected" && (
                <>
                  <IconCircleCheck size={16} stroke={1.65} className="h-4 w-4" />
                  <span>Connected</span>
                </>
              )}
              {connectionState === "syncing" && (
                <>
                  <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
                  <span>Syncing...</span>
                </>
              )}
              {connectionState === "disconnected" && (
                <>
                  <IconWifiOff size={16} stroke={1.65} className="h-4 w-4" />
                  <span>Disconnected · Retry</span>
                </>
              )}
            </button>

            <WindowControls />
          </div>
        </header>

        <div className="flex min-h-0 flex-1 gap-2 overflow-hidden px-2 pb-2">
          <Sidebar
            collapsed={sidebarCollapsed}
            activeView={activeView}
            onSelectView={handleSelectView}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            currentUser={data?.currentUser}
          />

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-[0_1px_4px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.05)] dark:bg-[#232325] dark:shadow-[0_2px_8px_rgba(0,0,0,0.35),0_0_0_1px_rgba(255,255,255,0.08)]">
            {error && (
              <div
                role="alert"
                className="flex shrink-0 items-center justify-between gap-4 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <div className="flex items-center gap-2">
                  <IconAlertTriangle size={16} stroke={1.65} className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>{error.kind}:</strong> {error.message}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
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
                    className="rounded-md border border-amber-400 px-2.5 py-1 font-medium hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            {data ? (
              <div className="relative flex min-h-0 flex-1 overflow-hidden">
                <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                  <FilterBar
                    view={activeView}
                    projectKey={config.activeProjectKey}
                    filters={effectiveFilters}
                    facets={facets}
                    currentUser={data.currentUser}
                    onChange={setFilters}
                    rightControls={
                      activeView === "board" ? (
                        <>
                          <span className="text-xs whitespace-nowrap text-black/45 dark:text-white/45">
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
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-black/55 transition-colors hover:bg-black/5 hover:text-black/85 dark:text-white/55 dark:hover:bg-white/8 dark:hover:text-white/85"
                            >
                              {boardAllCollapsed ? (
                                <>
                                  <IconArrowsMaximize
                                    size={14}
                                    stroke={1.65}
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>Expand all</span>
                                </>
                              ) : (
                                <>
                                  <IconArrowsMinimize
                                    size={14}
                                    stroke={1.65}
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>Collapse all</span>
                                </>
                              )}
                            </button>
                          )}

                          <Select
                            ariaLabel="Board view mode"
                            value={boardGroupBy}
                            onChange={(val) => setBoardGroupBy(val as BoardGroupBy)}
                            triggerClassName="h-8 px-3 rounded-lg bg-black/5 hover:bg-black/8 dark:bg-white/6 dark:hover:bg-white/10 text-sm font-medium border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent text-black/75 dark:text-white/75 shadow-none"
                            options={[
                              {
                                value: "story",
                                label: "By Story",
                                icon: (
                                  <IconLayoutRows
                                    size={14}
                                    stroke={1.65}
                                    className="h-3.5 w-3.5 text-black/45 dark:text-white/45"
                                  />
                                ),
                              },
                              {
                                value: "none",
                                label: "Flat",
                                icon: (
                                  <IconColumns
                                    size={14}
                                    stroke={1.65}
                                    className="h-3.5 w-3.5 text-black/45 dark:text-white/45"
                                  />
                                ),
                              },
                            ]}
                          />
                        </>
                      ) : activeView === "my-issues" ? (
                        <>
                          <span className="text-xs whitespace-nowrap text-black/45 dark:text-white/45">
                            {filteredIssues.length} issue
                            {filteredIssues.length === 1 ? "" : "s"}
                          </span>
                          <Select
                            ariaLabel="Group list by"
                            value={listGroupBy}
                            onChange={(val) => setListGroupBy(val as ListGroupBy)}
                            triggerClassName="h-8 px-3 rounded-lg bg-black/4 hover:bg-black/7 dark:bg-white/6 dark:hover:bg-white/10 text-sm font-medium border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent text-black/75 dark:text-white/75 shadow-none"
                            options={LIST_GROUP_BY_OPTIONS}
                          />
                        </>
                      ) : undefined
                    }
                  />

                  {visitedViews.board && (
                    <div
                      ref={boardWrapRef}
                      className={activeView === "board" ? "flex min-h-0 flex-1 flex-col" : "hidden"}
                    >
                      <KanbanBoard
                        projectKey={config.activeProjectKey}
                        statuses={data.statuses}
                        issues={boardIssues}
                        groupBy={boardGroupBy}
                        onGroupByChange={setBoardGroupBy}
                        collapsedLanes={boardCollapsedLanes}
                        onCollapsedLanesChange={setBoardCollapsedLanes}
                        hideToolbar
                        onSelectIssue={handleSelectIssue}
                        onMoveIssue={handleMoveIssue}
                      />
                    </div>
                  )}

                  {visitedViews["my-issues"] && (
                    <div
                      ref={myIssuesWrapRef}
                      className={
                        activeView === "my-issues" ? "flex min-h-0 flex-1 flex-col" : "hidden"
                      }
                    >
                      <ListView
                        projectKey={config.activeProjectKey}
                        issues={myIssues}
                        boardStatuses={data.statuses}
                        hideAssignee
                        groupBy={listGroupBy}
                        onGroupByChange={setListGroupBy}
                        hideToolbar
                        onSelectIssue={handleSelectIssue}
                      />
                    </div>
                  )}

                  {visitedViews.sprint && (
                    <div
                      ref={sprintWrapRef}
                      className={
                        activeView === "sprint" ? "flex min-h-0 flex-1 flex-col" : "hidden"
                      }
                    >
                      <SprintBacklogView
                        projectKey={config.activeProjectKey}
                        sprints={facets.sprints}
                        activeSprint={selectedSprint}
                        selectedSprintId={filters.sprintId}
                        issues={sprintIssues}
                        onSelectIssue={handleSelectIssue}
                      />
                    </div>
                  )}
                </div>

                {openIssues.length > 0 && activeTabKey && (
                  <TaskPanel
                    closing={isClosingPanel}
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
                    onClosePanel={handleClosePanel}
                    onOpenParent={(parentKey) => handleSelectIssue(parentKey, true)}
                    onTransitionStatus={handleMoveIssue}
                    onUpdateIssue={handleUpdateIssue}
                    onErrorToast={pushErrorToast}
                    onCreateSubtask={async (payload) => {
                      await createIssueMutation.mutateAsync(payload);
                    }}
                    onOpenCreateSubtaskModal={(parent) => {
                      setQuickCreateParent({
                        key: parent.key,
                        summary: parent.summary,
                        issueType: parent.issueType,
                      });
                      setQuickCreateOpen(true);
                    }}
                  />
                )}
              </div>
            ) : (
              !error && (
                <div className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-500">
                  <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
                  Loading {config.activeProjectKey} from Jira...
                </div>
              )
            )}
          </div>
        </div>

        {settingsOpen && (
          <SettingsModal
            config={config}
            onClose={() => setSettingsOpen(false)}
            onSaved={onConfigUpdated}
          />
        )}

        {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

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
          onNavigate={handleSelectView}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onSwitchProject={(key) => void handleSwitchProject(key)}
          onOpenQuickCreate={() => {
            setQuickCreateParent(null);
            setQuickCreateOpen(true);
          }}
          onCreateSubtask={(parent) => {
            setQuickCreateParent({
              key: parent.key,
              summary: parent.summary,
              issueType: parent.issueType,
            });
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
