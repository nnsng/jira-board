import { Clock } from "lucide-react";
import type { JiraTimeTracking } from "../../types/jira";

interface WorklogPillProps {
  timeTracking?: JiraTimeTracking;
}

export function getWorklogPillMeta(tt: JiraTimeTracking) {
  const logged = tt.timeSpentSeconds ?? 0;
  const est = tt.originalEstimateSeconds ?? 0;

  let pillClass =
    "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
  let iconClass = "text-slate-400";

  if (logged === 0) {
    pillClass =
      "border-slate-200/80 bg-slate-100/70 text-slate-400 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500";
    iconClass = "text-slate-400 dark:text-slate-500";
  } else if (est > 0 && logged > est) {
    pillClass =
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300";
    iconClass = "text-amber-500 dark:text-amber-400";
  } else if (est > 0 && logged === est) {
    pillClass =
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300";
    iconClass = "text-emerald-500 dark:text-emerald-400";
  }

  const parts: string[] = [`Logged: ${tt.timeSpent ?? "0m"}`];
  if (tt.remainingEstimate) {
    parts.push(`Remaining: ${tt.remainingEstimate}`);
  }
  if (tt.originalEstimate) {
    parts.push(`Estimate: ${tt.originalEstimate}`);
  }

  return { pillClass, iconClass, tooltip: parts.join(" · ") };
}

export function WorklogPill({ timeTracking }: WorklogPillProps) {
  if (!timeTracking?.timeSpent && !timeTracking?.originalEstimate) {
    return null;
  }

  const meta = getWorklogPillMeta(timeTracking);

  return (
    <span
      title={meta.tooltip}
      className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums whitespace-nowrap ${meta.pillClass}`}
    >
      <Clock className={`h-3 w-3 shrink-0 ${meta.iconClass}`} />
      {timeTracking.timeSpent ?? "0m"}
      {timeTracking.originalEstimate
        ? ` / ${timeTracking.originalEstimate}`
        : ""}
    </span>
  );
}
