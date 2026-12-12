import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useBootstrap } from "../hooks/useBootstrap";
import {
  DEFAULT_FILTERS,
  useIssueFilters,
  type IssueFilters,
} from "../hooks/useIssueFilters";
import { useTransitionIssue } from "../hooks/useTransitionIssue";
import { saveConfig } from "../lib/tauri";
import type { AppConfig } from "../types/config";
import type { JiraStatus } from "../types/jira";
import { FilterBar } from "./FilterBar";
import { KanbanBoard } from "./KanbanBoard";
import { ListView } from "./ListView";
import { SettingsModal } from "./SettingsModal";
import { Sidebar, type WorkspaceView } from "./Sidebar";
import { SprintBacklogView } from "./SprintBacklogView";
import { TaskPanel } from "./TaskPanel";
import { ToastContainer, type ToastMessage } from "./ToastContainer";

interface AppShellProps {
  config: AppConfig;
  onConfigUpdated: (updated: AppConfig) => void;
}

export function AppShell({ config, onConfigUpdated }: AppShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>("board");
  const [filters, setFilters] = useState<IssueFilters>(DEFAULT_FILTERS);
  const [openTabKeys, setOpenTabKeys] = useState<string[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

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

  const handleSwitchProject = useCallback(
    async (projectKey: string) => {
      if (projectKey === config.activeProjectKey) return;
      const updated: AppConfig = { ...config, activeProjectKey: projectKey };
      onConfigUpdated(updated);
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

  // Global shortcuts: Ctrl+S (toggle sidebar), Ctrl+W (close tab), Ctrl+Tab (cycle tabs), Ctrl+1..9 (switch project)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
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
  }

  const openIssues = openTabKeys
    .map((key) => allIssues.find((i) => i.key === key))
    .filter((i): i is NonNullable<typeof i> => Boolean(i));

  function handleMoveIssue(issueKey: string, targetStatus: JiraStatus) {
    transitionMutation.mutate({ issueKey, targetStatus });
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
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-12 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold">
              {config.activeProjectKey}
            </span>
            {data && (
              <select
                aria-label="Select Sprint"
                value={filters.sprintId}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, sprintId: e.target.value }))
                }
                className="max-w-xs truncate rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Sprints</option>
                <option value="__backlog__">Backlog (No Sprint)</option>
                {facets.sprints.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                    {s.state === "active" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {data && (
              <span className="text-xs text-slate-500 hidden sm:inline">
                {data.currentUser.displayName}
              </span>
            )}

            <div
              data-testid="connection-indicator"
              className="flex items-center gap-1.5 text-xs"
            >
              {connectionState === "connected" && (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Connected
                  </span>
                </>
              )}
              {connectionState === "syncing" && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                  <span className="text-blue-600 dark:text-blue-400">
                    Syncing...
                  </span>
                </>
              )}
              {connectionState === "disconnected" && (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-red-500" />
                  <span className="text-red-600 dark:text-red-400">
                    Disconnected
                  </span>
                  <button
                    type="button"
                    onClick={() => refetch()}
                    className="ml-1 rounded border border-red-300 dark:border-red-800 px-1.5 py-0.5 text-xs hover:bg-red-50 dark:hover:bg-red-950"
                  >
                    Retry
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              title="Refresh"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
              />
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
                filters={effectiveFilters}
                facets={facets}
                onChange={setFilters}
                hideMyIssuesToggle={activeView === "my-issues"}
                totalCount={allIssues.length}
                filteredCount={filteredIssues.length}
              />

              {activeView === "board" && (
                <KanbanBoard
                  statuses={data.statuses}
                  issues={filteredIssues}
                  selectedIssueKey={activeTabKey}
                  onSelectIssue={handleSelectIssue}
                  onMoveIssue={handleMoveIssue}
                />
              )}

              {(activeView === "list" || activeView === "my-issues") && (
                <ListView
                  issues={filteredIssues}
                  selectedIssueKey={activeTabKey}
                  onSelectIssue={handleSelectIssue}
                />
              )}

              {activeView === "sprint" && (
                <SprintBacklogView
                  activeSprint={selectedSprint}
                  issues={filteredIssues}
                  selectedIssueKey={activeTabKey}
                  onSelectIssue={handleSelectIssue}
                />
              )}
            </div>

            {openIssues.length > 0 && activeTabKey && (
              <TaskPanel
                jiraDomain={config.jiraDomain}
                openIssues={openIssues}
                activeKey={activeTabKey}
                onSelectTab={setActiveTabKey}
                onCloseTab={handleCloseTab}
                onClosePanel={() => {
                  setOpenTabKeys([]);
                  setActiveTabKey(null);
                }}
                onOpenParent={(parentKey) => handleSelectIssue(parentKey, true)}
                onTransitionStatus={handleMoveIssue}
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

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
