import { useState, type FormEvent } from "react";
import {
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cloud,
  Server,
  Monitor,
  Sun,
  Moon,
  Settings,
} from "lucide-react";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";
import { parseAppError, saveConfig, testConnection } from "../lib/tauri";
import type { AppConfig, DeploymentType, ProjectConfig, ThemeMode } from "../types/config";
import type { AppError, TestConnectionResult } from "../types/jira";
import { Select } from "./ui/Select";

interface SettingsModalProps {
  config: AppConfig;
  onClose: () => void;
  onSaved: (updated: AppConfig) => void;
}

export function SettingsModal({ config, onClose, onSaved }: SettingsModalProps) {
  const [jiraDomain, setJiraDomain] = useState(config.jiraDomain);
  const [deploymentType, setDeploymentType] = useState<DeploymentType>(
    config.deploymentType ?? "cloud",
  );
  const [email, setEmail] = useState(config.email);
  const [apiToken, setApiToken] = useState("");
  const [projects, setProjects] = useState<ProjectConfig[]>(config.projects);
  const [activeProjectKey, setActiveProjectKey] = useState(
    config.activeProjectKey,
  );
  const [theme, setTheme] = useState<ThemeMode>(config.theme);

  const [newProjectKey, setNewProjectKey] = useState("");
  const [newBoardId, setNewBoardId] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(
    null,
  );
  const [error, setError] = useState<AppError | null>(null);

  function handleAddProject() {
    const key = newProjectKey.trim().toUpperCase();
    if (!key) return;
    if (projects.some((p) => p.projectKey === key)) return;
    const boardId = newBoardId.trim() ? Number(newBoardId.trim()) : undefined;
    const next = [
      ...projects,
      { projectKey: key, boardId: Number.isNaN(boardId) ? undefined : boardId },
    ];
    setProjects(next);
    if (!activeProjectKey) setActiveProjectKey(key);
    setNewProjectKey("");
    setNewBoardId("");
  }

  function handleRemoveProject(key: string) {
    if (projects.length <= 1) return;
    const next = projects.filter((p) => p.projectKey !== key);
    setProjects(next);
    if (activeProjectKey === key) {
      setActiveProjectKey(next[0].projectKey);
    }
  }

  async function handleTestToken() {
    if (!apiToken.trim()) return;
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

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const updated: AppConfig = {
      jiraDomain: jiraDomain.trim(),
      deploymentType,
      email: email.trim(),
      projects,
      activeProjectKey,
      theme,
    };

    setSaving(true);
    try {
      await saveConfig(updated, apiToken.trim() ? apiToken : undefined);
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(parseAppError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Settings"
      icon={<Settings className="h-4 w-4 text-brand-500 shrink-0" />}
      onClose={onClose}
      closeLabel="Close settings"
    >
      <form
        onSubmit={handleSave}
        className="max-h-[75vh] overflow-y-auto p-4 space-y-4"
      >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Jira Domain
              </label>
              <Input
                type="text"
                required
                value={jiraDomain}
                onChange={(e) => setJiraDomain(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Email
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Update API Token (leave blank to keep existing)
            </label>
            <div className="flex gap-2">
              <Input
                type="password"
                placeholder="Enter new API token"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                className="flex-1"
              />
              <button
                type="button"
                onClick={handleTestToken}
                disabled={testing || !apiToken.trim()}
                className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {testing ? "Testing..." : "Test"}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Projects
            </label>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {projects.map((p) => (
                <div
                  key={p.projectKey}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-sm"
                >
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="active-project"
                      checked={activeProjectKey === p.projectKey}
                      onChange={() => setActiveProjectKey(p.projectKey)}
                      className="accent-brand-500"
                    />
                    <span className="font-medium">{p.projectKey}</span>
                    {p.boardId && (
                      <span className="text-xs text-slate-500">
                        Board #{p.boardId}
                      </span>
                    )}
                  </label>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveProject(p.projectKey)}
                      className="text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Input
                type="text"
                placeholder="Key (e.g. OPS)"
                value={newProjectKey}
                onChange={(e) => setNewProjectKey(e.target.value)}
                className="flex-1"
              />
              <Input
                type="text"
                placeholder="Board ID"
                value={newBoardId}
                onChange={(e) => setNewBoardId(e.target.value)}
                className="w-24 shrink-0"
              />
              <button
                type="button"
                onClick={handleAddProject}
                className="h-10 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Jira Type
            </label>
            <Select
              ariaLabel="Jira Type"
              size="md"
              value={deploymentType}
              onChange={(val) => setDeploymentType(val as DeploymentType)}
              options={[
                {
                  value: "cloud",
                  label: "Jira Cloud (Basic + API Token)",
                  icon: <Cloud className="h-3.5 w-3.5 text-sky-500" />,
                },
                {
                  value: "datacenter",
                  label: "Jira Data Center / Server (Bearer PAT)",
                  icon: <Server className="h-3.5 w-3.5 text-slate-500" />,
                },
              ]}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Theme
            </label>
            <Select
              ariaLabel="Theme"
              size="md"
              value={theme}
              onChange={(val) => setTheme(val as ThemeMode)}
              options={[
                {
                  value: "system",
                  label: "System",
                  icon: <Monitor className="h-3.5 w-3.5 text-slate-500" />,
                },
                {
                  value: "light",
                  label: "Light",
                  icon: <Sun className="h-3.5 w-3.5 text-amber-500" />,
                },
                {
                  value: "dark",
                  label: "Dark",
                  icon: <Moon className="h-3.5 w-3.5 text-indigo-400" />,
                },
              ]}
            />
          </div>

          {testResult && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Authenticated as {testResult.displayName}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>{error.kind}:</strong> {error.message}
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50 transition-colors"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
    </Modal>
  );
}
