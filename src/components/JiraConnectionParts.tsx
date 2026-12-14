import { AlertCircle, CheckCircle2, Cloud, Server } from "lucide-react";
import type { DeploymentType } from "../types/config";
import type { AppError, TestConnectionResult } from "../types/jira";

interface JiraDeploymentToggleProps {
  value: DeploymentType;
  onChange: (value: DeploymentType) => void;
  showIcons?: boolean;
  textSizeClass?: string;
}

export function JiraDeploymentToggle({
  value,
  onChange,
  showIcons = false,
  textSizeClass = "text-xs",
}: JiraDeploymentToggleProps) {
  const options: {
    value: DeploymentType;
    label: string;
    icon?: typeof Cloud;
    iconClass?: string;
  }[] = [
    {
      value: "cloud",
      label: "Jira Cloud (API Token)",
      icon: Cloud,
      iconClass: "text-sky-500",
    },
    {
      value: "datacenter",
      label: "Data Center / Server (PAT)",
      icon: Server,
      iconClass: "text-slate-500",
    },
  ];

  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
        Jira Type
      </span>
      <div className="grid grid-cols-2 gap-2">
        {options.map((opt) => {
          const Icon = opt.icon;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`h-9 rounded-lg border px-3 ${textSizeClass} font-medium flex items-center justify-center gap-1.5 transition-colors ${
                value === opt.value
                  ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900"
              }`}
            >
              {showIcons && Icon && (
                <Icon className={`h-3.5 w-3.5 shrink-0 ${opt.iconClass}`} />
              )}
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ConnectionFeedbackBannerProps {
  testResult: TestConnectionResult | null;
  error: AppError | null;
  textSizeClass?: string;
}

export function ConnectionFeedbackBanner({
  testResult,
  error,
  textSizeClass = "text-xs",
}: ConnectionFeedbackBannerProps) {
  return (
    <>
      {testResult && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 ${textSizeClass} text-emerald-700 dark:text-emerald-300`}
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
          className={`flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 ${textSizeClass} text-red-700 dark:text-red-300`}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            <strong>{error.kind}:</strong> {error.message}
          </span>
        </div>
      )}
    </>
  );
}
