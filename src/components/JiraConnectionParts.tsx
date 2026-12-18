import {
  IconAlertCircle,
  IconCircleCheck,
  IconCloud,
  IconServer,
  type Icon,
} from "@tabler/icons-react";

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
    icon?: Icon;
    iconClass?: string;
  }[] = [
    {
      value: "cloud",
      label: "Jira Cloud (API Token)",
      icon: IconCloud,
      iconClass: "text-sky-500",
    },
    {
      value: "datacenter",
      label: "Data Center / Server (PAT)",
      icon: IconServer,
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
              className={`h-9 rounded-lg border px-3 ${textSizeClass} flex items-center justify-center gap-1.5 font-medium transition-colors ${
                value === opt.value
                  ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                  : "border-transparent bg-black/4 text-black/70 hover:bg-black/6 dark:bg-white/6 dark:text-white/75 dark:hover:bg-white/8"
              }`}
            >
              {showIcons && Icon && (
                <Icon size={14} stroke={1.65} className={`h-3.5 w-3.5 shrink-0 ${opt.iconClass}`} />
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
          className={`flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-900 dark:bg-emerald-950/50 ${textSizeClass} text-emerald-700 dark:text-emerald-300`}
        >
          <IconCircleCheck size={16} stroke={1.65} className="h-4 w-4 shrink-0" />
          <span>
            Connected as <strong>{testResult.displayName}</strong>
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className={`flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 dark:border-red-900 dark:bg-red-950/50 ${textSizeClass} text-red-700 dark:text-red-300`}
        >
          <IconAlertCircle size={16} stroke={1.65} className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>{error.kind}:</strong> {error.message}
          </span>
        </div>
      )}
    </>
  );
}
