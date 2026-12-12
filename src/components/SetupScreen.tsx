import { useState, type FormEvent } from "react";
import { CheckCircle2, AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { parseAppError, saveConfig, testConnection } from "../lib/tauri";
import { WindowControls } from "./WindowControls";
import type { AppConfig, DeploymentType } from "../types/config";
import type { AppError, TestConnectionResult } from "../types/jira";

interface SetupScreenProps {
  onConfigured: (config: AppConfig) => void;
}

export function SetupScreen({ onConfigured }: SetupScreenProps) {
  const [jiraDomain, setJiraDomain] = useState("");
  const [deploymentType, setDeploymentType] = useState<DeploymentType>("cloud");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [projectKey, setProjectKey] = useState("");
  const [boardId, setBoardId] = useState("");

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(
    null,
  );
  const [error, setError] = useState<AppError | null>(null);

  function handleDomainChange(value: string) {
    setJiraDomain(value);
    const trimmed = value.trim().toLowerCase();
    if (trimmed.includes(".") && !trimmed.includes("atlassian.net")) {
      setDeploymentType("datacenter");
    } else if (trimmed.includes("atlassian.net")) {
      setDeploymentType("cloud");
    }
  }

  async function handleTestConnection() {
    setError(null);
    setTestResult(null);
    setTesting(true);
    try {
      const res = await testConnection(
        jiraDomain,
        email,
        apiToken,
        deploymentType,
      );
      setTestResult(res);
    } catch (err) {
      setError(parseAppError(err));
    } finally {
      setTesting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const normalizedKey = projectKey.trim().toUpperCase();
    if (!normalizedKey) {
      setError({
        kind: "JiraValidationError",
        message: "Project Key is required (e.g. PROJ).",
      });
      return;
    }

    const parsedBoardId = boardId.trim() ? Number(boardId.trim()) : undefined;
    if (boardId.trim() && Number.isNaN(parsedBoardId)) {
      setError({
        kind: "JiraValidationError",
        message: "Board ID must be a valid number.",
      });
      return;
    }

    const config: AppConfig = {
      jiraDomain: jiraDomain.trim(),
      deploymentType,
      email: email.trim(),
      projects: [
        {
          projectKey: normalizedKey,
          boardId: parsedBoardId,
        },
      ],
      activeProjectKey: normalizedKey,
      theme: "system",
    };

    setSaving(true);
    try {
      await saveConfig(config, apiToken);
      onConfigured(config);
    } catch (err) {
      setError(parseAppError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div
        data-tauri-drag-region
        className="h-12 px-4 flex items-center justify-between shrink-0"
      >
        <div
          data-tauri-drag-region
          className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          <img src="/jira-icon.svg" alt="" className="h-5 w-5" />
          <span>JiraBoard</span>
        </div>
        <WindowControls />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">
            Connect to Jira Cloud
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Your API token is stored securely in Windows Credential Manager and
            never written to disk.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="jira-domain"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Jira Domain
            </label>
            <input
              id="jira-domain"
              type="text"
              required
              placeholder="company.atlassian.net or jira.company.com"
              value={jiraDomain}
              onChange={(e) => handleDomainChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Jira Type
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeploymentType("cloud")}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  deploymentType === "cloud"
                    ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300"
                    : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                }`}
              >
                Jira Cloud (API Token)
              </button>
              <button
                type="button"
                onClick={() => setDeploymentType("datacenter")}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  deploymentType === "datacenter"
                    ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300"
                    : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                }`}
              >
                Data Center / Server (PAT)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="jira-email"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Email
            </label>
            <input
              id="jira-email"
              type="email"
              required
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="jira-token"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {deploymentType === "datacenter"
                ? "Personal Access Token (PAT)"
                : "Jira API Token"}
            </label>
            <input
              id="jira-token"
              type="password"
              required
              placeholder="ATATT3xFfGF0..."
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="project-key"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Project Key
              </label>
              <input
                id="project-key"
                type="text"
                required
                placeholder="PROJ"
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="board-id"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Board ID (optional)
              </label>
              <input
                id="board-id"
                type="text"
                inputMode="numeric"
                placeholder="e.g. 42"
                value={boardId}
                onChange={(e) => setBoardId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {testResult && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Connected as <strong>{testResult.displayName}</strong>
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-sm text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-medium">{error.kind}: </span>
                <span>{error.message}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 gap-3">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || !jiraDomain || !email || !apiToken}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {testing && <Loader2 className="h-4 w-4 animate-spin" />}
              Test Connection
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Save &amp; Connect
            </button>
          </div>
        </form>
      </div>
      </div>
    </div>
  );
}
