import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  Loader2,
  Plus,
  Layers,
  Inbox,
  FolderKanban,
} from "lucide-react";
import { useBootstrap } from "../hooks/useBootstrap";
import {
  DEFAULT_FILTERS,
  useIssueFilters,
  type IssueFilters,
} from "../hooks/useIssueFilters";
import {
  useAddComment,
  useCreateIssue,
  useUpdateIssue,
} from "../hooks/useIssueMutations";
import { useTransitionIssue } from "../hooks/useTransitionIssue";
import { getIssue, saveConfig } from "../lib/tauri";
import type { AppConfig } from "../types/config";
import type { JiraIssue, JiraStatus, PartialIssueFields } from "../types/jira";
import { FilterBar } from "./FilterBar";
import { KanbanBoard } from "./KanbanBoard";
import { ListView } from "./ListView";
import { QuickCreateModal } from "./QuickCreateModal";
import { SettingsModal } from "./SettingsModal";
import { Sidebar, type WorkspaceView } from "./Sidebar";
import { SprintBacklogView } from "./SprintBacklogView";
import { TaskPanel, type TabDraft } from "./TaskPanel";
import { ToastContainer, type ToastMessage } from "./ToastContainer";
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
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>("board");
  const [filtersByView, setFiltersByView] = useState<FiltersByView>(() =>
    loadSavedFilters(config.activeProjectKey),
  );
  const [openTabKeys, setOpenTabKeys] = useState<string[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);
  const [fetchedIssuesByKey, setFetchedIssuesByKey] = useState<
    Record<string, JiraIssue>
  >({});
  const [draftsByKey, setDraftsByKey] = useState<Record<string, TabDraft>>({});
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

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

  const { data, error, connectionState, refetch, isFetching } = useBootstrap(
    config.activeProjectKey,
  );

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

  // Global shortcuts: Ctrl+S (toggle sidebar), Ctrl+W (close tab), Ctrl+Tab (cycle tabs), C / Ctrl+N (quick create), Escape, Ctrl+1..9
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
      if (e.key === "Escape") {
        if (quickCreateOpen) {
          setQuickCreateOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
      }

      if (
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        e.key.toLowerCase() === "c" &&
        !isTextInput(e.target)
      ) {
        e.preventDefault();
        setQuickCreateOpen(true);
        return;
      }

      if (!e.ctrlKey || e.altKey) return;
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
        setQuickCreateOpen(true);
        return;
      }
      if (e.key.toLowerCase() === "w" && activeTabKey) {
        e.preventDefault();
        handleCloseTab(activeTabKey);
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
    handleCloseTab,
    quickCreateOpen,
    settingsOpen,
  ]);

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
  );

  const selectedSprint =
    filters.sprintId && filters.sprintId !== "__backlog__"
      ? facets.sprints.find((s) => String(s.id) === filters.sprintId) ??
        data?.activeSprint
      : data?.activeSprint;

  function handleSelectIssue(issueKey: string, openInNewTab: boolean) {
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
  }

  const openIssues = openTabKeys
    .map(
      (key) =>
        allIssues.find((i) => i.key === key) ?? fetchedIssuesByKey[key],
    )
    .filter((i): i is NonNullable<typeof i> => Boolean(i));

  function handleMoveIssue(issueKey: string, targetStatus: JiraStatus) {
    transitionMutation.mutate({ issueKey, targetStatus });
  }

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

  return (
    <div className="h-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenSettings={() => setSettingsOpen(true)}
        projects={config.projects}
        activeProjectKey={config.activeProjectKey}
        onSwitchProject={handleSwitchProject}
        currentUser={data?.currentUser}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-12 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              title={
                data?.project?.name
                  ? `${config.activeProjectKey} — ${data.project.name}`
                  : config.activeProjectKey
              }
              className="inline-flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold tracking-wide text-brand-700 dark:border-brand-900 dark:bg-brand-950/60 dark:text-brand-300 max-w-[260px]"
            >
              <FolderKanban className="h-3.5 w-3.5 shrink-0" />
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

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setQuickCreateOpen(true)}
              title="Create Issue (C or Ctrl+N)"
              className="inline-flex items-center gap-1 rounded-md bg-brand-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-600"
            >
              <Plus className="h-3.5 w-3.5" />
              Create
            </button>

            <button
              type="button"
              data-testid="connection-indicator"
              onClick={() => refetch()}
              disabled={isFetching}
              title={
                connectionState === "disconnected"
                  ? "Disconnected — Click to retry"
                  : connectionState === "syncing"
                    ? "Syncing with Jira..."
                    : "Connected — Click to sync"
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-75 ${
                connectionState === "connected"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400"
                  : connectionState === "syncing"
                    ? "border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-400"
                    : "border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-400"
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
                onClick={() => refetch()}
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
              />

              {activeView === "board" && (
                <KanbanBoard
                  projectKey={config.activeProjectKey}
                  statuses={data.statuses}
                  issues={filteredIssues}
                  selectedIssueKey={activeTabKey}
                  onSelectIssue={handleSelectIssue}
                  onMoveIssue={handleMoveIssue}
                />
              )}

              {activeView === "my-issues" && (
                <ListView
                  projectKey={config.activeProjectKey}
                  issues={filteredIssues}
                  selectedIssueKey={activeTabKey}
                  hideAssignee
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
                  selectedIssueKey={activeTabKey}
                  onSelectIssue={handleSelectIssue}
                />
              )}
            </div>

            {openIssues.length > 0 && activeTabKey && (
              <TaskPanel
                projectKey={config.activeProjectKey}
                jiraDomain={config.jiraDomain}
                openIssues={openIssues}
                activeKey={activeTabKey}
                availablePriorities={facets.priorities}
                availableSprints={facets.sprints}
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

      {quickCreateOpen && (
        <QuickCreateModal
          projectKey={config.activeProjectKey}
          availablePriorities={facets.priorities}
          availableSprints={facets.sprints}
          onClose={() => setQuickCreateOpen(false)}
          onCreate={async (payload) => {
            await createIssueMutation.mutateAsync(payload);
          }}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
