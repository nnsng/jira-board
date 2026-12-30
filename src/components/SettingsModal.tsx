import {
  IconPlus,
  IconTrash,
  IconLoader2,
  IconDeviceDesktop,
  IconSun,
  IconMoon,
  IconSettings,
  IconPlug,
} from "@tabler/icons-react";
import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState, type FormEvent } from "react";

import { parseAppError, saveConfig, testConnection } from "../lib/tauri";
import type { AppConfig, DeploymentType, ProjectConfig, ThemeMode } from "../types/config";
import type { AppError, TestConnectionResult } from "../types/jira";
import { ConnectionFeedbackBanner, JiraDeploymentToggle } from "./JiraConnectionParts";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";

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
  const [activeProjectKey, setActiveProjectKey] = useState(config.activeProjectKey);
  const [theme, setTheme] = useState<ThemeMode>(config.theme);
  const [proxyUrl, setProxyUrl] = useState(config.proxyUrl ?? "");

  const [newProjectKey, setNewProjectKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [appVersion, setAppVersion] = useState("");

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => {});
  }, []);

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
      const res = await testConnection(jiraDomain, email, apiToken, deploymentType, proxyUrl);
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
      proxyUrl: proxyUrl.trim() || undefined,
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
      icon={<IconSettings size={16} stroke={1.65} className="h-4 w-4 shrink-0 text-brand-500" />}
      onClose={onClose}
      closeLabel="Close settings"
    >
      <form onSubmit={handleSave} className="max-h-[75vh] space-y-4 overflow-y-auto p-4">
        <JiraDeploymentToggle value={deploymentType} onChange={setDeploymentType} showIcons />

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
              className="rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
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
              className="rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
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
              className="flex-1 rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
            />
            <Button
              variant="secondary"
              size="lg"
              onClick={handleTestToken}
              disabled={testing || !apiToken.trim()}
              className="shrink-0 rounded-lg border-transparent bg-black/5 hover:bg-black/8 dark:bg-white/6 dark:hover:bg-white/10"
            >
              {testing ? (
                <IconLoader2 size={14} stroke={1.65} className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <IconPlug size={14} stroke={1.65} className="h-3.5 w-3.5" />
              )}
              {testing ? "Testing..." : "Test Connection"}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            HTTP / SOCKS Proxy URL (optional, e.g. SSH tunnel)
          </label>
          <Input
            type="text"
            placeholder="http://127.0.0.1:8888"
            value={proxyUrl}
            onChange={(e) => setProxyUrl(e.target.value)}
            className="rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Projects
          </label>
          <div className="max-h-32 space-y-1.5 overflow-y-auto">
            {projects.map((p) => {
              const checked = activeProjectKey === p.projectKey;
              return (
                <div
                  key={p.projectKey}
                  className={`flex h-10 items-center justify-between rounded-lg border px-3 text-sm transition-colors ${
                    checked
                      ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                      : "border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 select-none">
                    <input
                      type="radio"
                      name="active-project"
                      checked={checked}
                      onChange={() => setActiveProjectKey(p.projectKey)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`peer- peer- flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        checked
                          ? "border-brand-500 bg-brand-500"
                          : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950"
                      }`}
                    >
                      {checked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </span>
                    <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {p.projectKey}
                    </span>
                  </label>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveProject(p.projectKey)}
                      className="text-slate-400 transition-colors hover:text-red-500"
                    >
                      <IconTrash size={14} stroke={1.65} className="h-3.5 w-3.5" />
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
              className="flex-1 rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
            />
            <Button
              variant="secondary"
              size="lg"
              onClick={handleAddProject}
              className="shrink-0 rounded-lg border-transparent bg-black/5 hover:bg-black/8 dark:bg-white/6 dark:hover:bg-white/10"
            >
              <IconPlus size={14} stroke={1.65} className="h-3.5 w-3.5" /> Add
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
                  icon: (
                    <IconDeviceDesktop
                      size={14}
                      stroke={1.65}
                      className="h-3.5 w-3.5 shrink-0 text-slate-500"
                    />
                  ),
                },
                {
                  value: "light",
                  label: "Light",
                  icon: (
                    <IconSun
                      size={14}
                      stroke={1.65}
                      className="h-3.5 w-3.5 shrink-0 text-amber-500"
                    />
                  ),
                },
                {
                  value: "dark",
                  label: "Dark",
                  icon: (
                    <IconMoon
                      size={14}
                      stroke={1.65}
                      className="h-3.5 w-3.5 shrink-0 text-indigo-400"
                    />
                  ),
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTheme(opt.value)}
                className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
                  theme === opt.value
                    ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                    : "border-transparent bg-black/4 text-black/70 hover:bg-black/6 dark:bg-white/6 dark:text-white/75 dark:hover:bg-white/8"
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <ConnectionFeedbackBanner testResult={testResult} error={error} />

        <div className="flex items-center justify-between gap-2 border-t border-black/6 pt-2 dark:border-white/8">
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {appVersion && `v${appVersion}`}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={onClose}
              className="rounded-lg border-transparent bg-black/5 hover:bg-black/8 dark:bg-white/6 dark:hover:bg-white/10"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={saving}>
              {saving && (
                <IconLoader2 size={14} stroke={1.65} className="h-3.5 w-3.5 animate-spin" />
              )}
              Save Changes
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
