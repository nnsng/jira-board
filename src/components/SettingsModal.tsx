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
  Plug,
} from "lucide-react";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";
import { parseAppError, saveConfig, testConnection } from "../lib/tauri";
import type { AppConfig, DeploymentType, ProjectConfig, ThemeMode } from "../types/config";
import type { AppError, TestConnectionResult } from "../types/jira";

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
    setProjects([...projects, { projectKey: key }]);
    if (!activeProjectKey) setActiveProjectKey(key);
    setNewProjectKey("");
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
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Jira Type
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    value: "cloud",
                    label: "Jira Cloud (API Token)",
                    icon: <Cloud className="h-3.5 w-3.5 text-sky-500 shrink-0" />,
                  },
                  {
                    value: "datacenter",
                    label: "Data Center / Server (PAT)",
                    icon: <Server className="h-3.5 w-3.5 text-slate-500 shrink-0" />,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDeploymentType(opt.value)}
                  className={`h-9 rounded-lg border px-3 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    deploymentType === opt.value
                      ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900"
                  }`}
                >
                  {opt.icon}
                  <span className="truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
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

            <div className="space-y-1.5">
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

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              {deploymentType === "datacenter"
                ? "Update Personal Access Token (leave blank to keep existing)"
                : "Update API Token (leave blank to keep existing)"}
            </label>
            <div className="flex gap-2">
              <Input
                type="password"
                placeholder={
                  deploymentType === "datacenter"
                    ? "Enter new Personal Access Token"
                    : "Enter new API token"
                }
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                className="flex-1"
              />
              <Button
                variant="secondary"
                size="lg"
                onClick={handleTestToken}
                disabled={testing || !apiToken.trim()}
                className="shrink-0"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plug className="h-3.5 w-3.5" />
                )}
                {testing ? "Testing..." : "Test Connection"}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Projects
            </label>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {projects.map((p) => {
                const checked = activeProjectKey === p.projectKey;
                return (
                  <div
                    key={p.projectKey}
                    className={`flex items-center justify-between h-10 rounded-lg border px-3 text-sm transition-colors ${
                      checked
                        ? "border-brand-500/60 bg-brand-50/50 dark:border-brand-500/50 dark:bg-brand-950/30"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-600"
                    }`}
                  >
                    <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer select-none">
                      <input
                        type="radio"
                        name="active-project"
                        checked={checked}
                        onChange={() => setActiveProjectKey(p.projectKey)}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`h-4 w-4 shrink-0 rounded-full border flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/25 ${
                          checked
                            ? "border-brand-500 bg-brand-500"
                            : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950"
                        }`}
                      >
                        {checked && (
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        )}
                      </span>
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.projectKey}
                      </span>
                    </label>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveProject(p.projectKey)}
                        className="text-slate-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2">
              <Input
                type="text"
                placeholder="Key (e.g. OPS)"
                value={newProjectKey}
                onChange={(e) => setNewProjectKey(e.target.value)}
                className="flex-1"
              />
              <Button
                variant="secondary"
                size="lg"
                onClick={handleAddProject}
                className="shrink-0"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Theme
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    value: "system",
                    label: "System",
                    icon: <Monitor className="h-3.5 w-3.5 text-slate-500 shrink-0" />,
                  },
                  {
                    value: "light",
                    label: "Light",
                    icon: <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />,
                  },
                  {
                    value: "dark",
                    label: "Dark",
                    icon: <Moon className="h-3.5 w-3.5 text-indigo-400 shrink-0" />,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTheme(opt.value)}
                  className={`h-9 rounded-lg border px-3 text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    theme === opt.value
                      ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900"
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {testResult && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Connected as <strong>{testResult.displayName}</strong>
              </span>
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
            <Button variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={saving}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </form>
    </Modal>
  );
}
