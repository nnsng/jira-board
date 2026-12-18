import { IconClock } from "@tabler/icons-react";

import type { JiraTimeTracking } from "../../types/jira";

interface WorklogPillProps {
  timeTracking?: JiraTimeTracking;
}

export function getWorklogPillMeta(tt: JiraTimeTracking) {
  const logged = tt.timeSpentSeconds ?? 0;
  const est = tt.originalEstimateSeconds ?? 0;

  let pillClass = "bg-black/5 text-black/60 dark:bg-white/8 dark:text-white/65";
  let iconClass = "text-black/45 dark:text-white/50";

  if (logged === 0) {
    pillClass = "bg-black/4 text-black/45 dark:bg-white/6 dark:text-white/50";
    iconClass = "text-black/40 dark:text-white/45";
  } else if (est > 0 && logged > est) {
    pillClass = "bg-amber-500/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
    iconClass = "text-amber-500 dark:text-amber-400";
  } else if (est > 0 && logged === est) {
    pillClass = "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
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
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums select-none ${meta.pillClass}`}
    >
      <IconClock size={12} stroke={1.65} className={`h-3 w-3 shrink-0 ${meta.iconClass}`} />
      {timeTracking.timeSpent ?? "0m"}
      {timeTracking.originalEstimate ? ` / ${timeTracking.originalEstimate}` : ""}
    </span>
  );
}
