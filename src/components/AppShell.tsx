import { useState } from "react";
import {
  RefreshCw,
  Settings,
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useBootstrap } from "../hooks/useBootstrap";
import { saveConfig } from "../lib/tauri";
import type { AppConfig } from "../types/config";
import { SettingsModal } from "./SettingsModal";

interface AppShellProps {
  config: AppConfig;
  onConfigUpdated: (updated: AppConfig) => void;
}

export function AppShell({ config, onConfigUpdated }: AppShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { data, error, connectionState, refetch, isFetching } = useBootstrap(
    config.activeProjectKey,
  );

  async function handleSwitchProject(projectKey: string) {
    const updated: AppConfig = { ...config, activeProjectKey: projectKey };
    onConfigUpdated(updated);
    await saveConfig(updated);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="h-12 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-sm tracking-tight">
            JiraBoard
          </span>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          {config.projects.length > 1 ? (
            <select
              aria-label="Active Project"
              value={config.activeProjectKey}
              onChange={(e) => handleSwitchProject(e.target.value)}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-medium"
            >
              {config.projects.map((p) => (
                <option key={p.projectKey} value={p.projectKey}>
                  {p.label ? `${p.label} (${p.projectKey})` : p.projectKey}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium">
              {config.activeProjectKey}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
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

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Settings"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="border-b border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/60 px-4 py-2.5 flex items-center justify-between gap-4 text-sm text-amber-900 dark:text-amber-200"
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
                className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
              >
                Update API Token
              </button>
            )}
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-md border border-amber-400 dark:border-amber-700 px-2.5 py-1 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 p-6 max-w-5xl w-full mx-auto space-y-6">
        {data ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500">Authenticated User</div>
                <div className="mt-1 font-medium">
                  {data.currentUser.displayName}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500">Active Sprint</div>
                <div className="mt-1 font-medium">
                  {data.activeSprint ? data.activeSprint.name : "No active sprint"}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500">
                  Cached Issues ({config.activeProjectKey})
                </div>
                <div className="mt-1 font-medium">
                  {data.issues.length} issues · {data.statuses.length} statuses
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  Bootstrapped Issues (RAM Cache)
                </h2>
                <span className="text-xs text-slate-500">
                  Auto-sync every 45s
                </span>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.issues.slice(0, 20).map((issue) => (
                  <li
                    key={issue.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-slate-500 shrink-0">
                        {issue.key}
                      </span>
                      <span className="truncate">{issue.summary}</span>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium">
                      {issue.status.name}
                    </span>
                  </li>
                ))}
                {data.issues.length === 0 && (
                  <li className="px-4 py-6 text-center text-sm text-slate-500">
                    No open or active-sprint issues found for{" "}
                    {config.activeProjectKey}.
                  </li>
                )}
              </ul>
            </div>
          </>
        ) : (
          !error && (
            <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading {config.activeProjectKey} from Jira...
            </div>
          )
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          config={config}
          onClose={() => setSettingsOpen(false)}
          onSaved={onConfigUpdated}
        />
      )}
    </div>
  );
}
