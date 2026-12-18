import { IconLoader2, IconShieldCheck } from "@tabler/icons-react";
import { useEffect, useState, type FormEvent } from "react";

import { cn } from "../lib/cn";
import { isMacOS } from "../lib/platform";
import { getSavedConfig, parseAppError, saveConfig, testConnection } from "../lib/tauri";
import type { AppConfig, DeploymentType } from "../types/config";
import type { AppError, TestConnectionResult } from "../types/jira";
import { ConnectionFeedbackBanner, JiraDeploymentToggle } from "./JiraConnectionParts";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { WindowControls } from "./WindowControls";

interface SetupScreenProps {
  onConfigured: (config: AppConfig) => void;
}

export function SetupScreen({ onConfigured }: SetupScreenProps) {
  const [savedConfig, setSavedConfig] = useState<AppConfig | null>(null);
  const [jiraDomain, setJiraDomain] = useState("");
  const [deploymentType, setDeploymentType] = useState<DeploymentType>("cloud");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [projectKey, setProjectKey] = useState("");
  const [proxyUrl, setProxyUrl] = useState("");

  useEffect(() => {
    let active = true;
    getSavedConfig()
      .then((cfg) => {
        if (!active || !cfg) return;
        setSavedConfig(cfg);
        setJiraDomain((prev) => prev || cfg.jiraDomain);
        setDeploymentType(cfg.deploymentType ?? "cloud");
        setEmail((prev) => prev || cfg.email);
        setProjectKey((prev) => prev || cfg.activeProjectKey);
        setProxyUrl((prev) => prev || cfg.proxyUrl || "");
      })
      .catch(() => {
        // Ignore if no saved config is available
      });
    return () => {
      active = false;
    };
  }, []);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  async function handleTestConnection() {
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

    const existingProjects = savedConfig?.projects ?? [];
    const hasProject = existingProjects.some((p) => p.projectKey === normalizedKey);
    const projects = hasProject
      ? existingProjects
      : [...existingProjects, { projectKey: normalizedKey }];

    const config: AppConfig = {
      jiraDomain: jiraDomain.trim(),
      deploymentType,
      email: email.trim(),
      projects,
      activeProjectKey: normalizedKey,
      theme: savedConfig?.theme ?? "system",
      proxyUrl: proxyUrl.trim() || undefined,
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
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div
        data-tauri-drag-region
        className={cn("flex h-12 shrink-0 items-center justify-between px-4", isMacOS() && "pl-22")}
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
      <div className="flex min-h-0 flex-1 justify-center overflow-y-auto p-6">
        <div className="my-auto w-full max-w-lg space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Connect to Jira
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Your token is stored securely in your system Keychain / Credential Manager and never
              written to disk.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <JiraDeploymentToggle
              value={deploymentType}
              onChange={setDeploymentType}
              textSizeClass="text-sm"
            />

            <div className="space-y-1.5">
              <label
                htmlFor="jira-domain"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Jira Domain
              </label>
              <Input
                id="jira-domain"
                type="text"
                required
                placeholder={
                  deploymentType === "datacenter" ? "jira.company.com" : "company.atlassian.net"
                }
                value={jiraDomain}
                onChange={(e) => setJiraDomain(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jira-email"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Email
              </label>
              <Input
                id="jira-email"
                type="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jira-token"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                {deploymentType === "datacenter" ? "Personal Access Token (PAT)" : "Jira API Token"}
              </label>
              <Input
                id="jira-token"
                type="password"
                required
                placeholder={
                  deploymentType === "datacenter"
                    ? "Enter your Personal Access Token"
                    : "ATATT3xFfGF0..."
                }
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="project-key"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Project Key
              </label>
              <Input
                id="project-key"
                type="text"
                required
                placeholder="PROJ"
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value)}
                className="uppercase"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="proxy-url"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                HTTP / SOCKS Proxy URL (optional, e.g. SSH tunnel)
              </label>
              <Input
                id="proxy-url"
                type="text"
                placeholder="http://127.0.0.1:8888"
                value={proxyUrl}
                onChange={(e) => setProxyUrl(e.target.value)}
              />
            </div>

            <ConnectionFeedbackBanner
              testResult={testResult}
              error={error}
              textSizeClass="text-sm"
            />

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button
                variant="secondary"
                size="lg"
                onClick={handleTestConnection}
                disabled={testing || !jiraDomain || !email || !apiToken}
              >
                {testing && (
                  <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
                )}
                Test Connection
              </Button>

              <Button type="submit" variant="primary" size="lg" disabled={saving}>
                {saving ? (
                  <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
                ) : (
                  <IconShieldCheck size={16} stroke={1.65} className="h-4 w-4" />
                )}
                Save &amp; Connect
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
