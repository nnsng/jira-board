import {
  AlertOctagon,
  Flame,
  ChevronsUp,
  ChevronUp,
  ArrowUp,
  Equal,
  ArrowDown,
  ChevronDown,
  ChevronsDown,
  Minus,
} from "lucide-react";
import type { JiraPriority } from "../types/jira";

export interface PriorityAppearance {
  textClass: string;
  Icon: typeof ArrowUp;
}

const PRIORITY_ASCENDING_ORDER: Record<string, number> = {
  trivial: 1,
  lowest: 2,
  low: 3,
  minor: 4,
  normal: 5,
  medium: 6,
  major: 7,
  high: 8,
  highest: 9,
  critical: 10,
  blocker: 11,
};

export function getPriorityRank(priorityName: string): number {
  return PRIORITY_ASCENDING_ORDER[priorityName.trim().toLowerCase()] ?? 50;
}

const PRIORITY_APPEARANCE_MAP: Record<string, PriorityAppearance> = {
  blocker: { textClass: "text-rose-700 dark:text-rose-400", Icon: AlertOctagon },
  critical: { textClass: "text-red-600 dark:text-red-400", Icon: Flame },
  highest: { textClass: "text-orange-600 dark:text-orange-400", Icon: ChevronsUp },
  high: { textClass: "text-amber-600 dark:text-amber-400", Icon: ArrowUp },
  major: { textClass: "text-yellow-600 dark:text-yellow-400", Icon: ChevronUp },
  medium: { textClass: "text-emerald-600 dark:text-emerald-400", Icon: Equal },
  normal: { textClass: "text-teal-600 dark:text-teal-400", Icon: Equal },
  minor: { textClass: "text-sky-600 dark:text-sky-400", Icon: ArrowDown },
  low: { textClass: "text-blue-600 dark:text-blue-400", Icon: ChevronDown },
  lowest: { textClass: "text-indigo-500 dark:text-indigo-400", Icon: ChevronsDown },
  trivial: { textClass: "text-slate-500 dark:text-slate-400", Icon: Minus },
};

export function getPriorityAppearance(priorityName: string): PriorityAppearance {
  const name = priorityName.trim().toLowerCase();
  return (
    PRIORITY_APPEARANCE_MAP[name] ?? {
      textClass: "text-slate-400 dark:text-slate-500",
      Icon: Equal,
    }
  );
}

export function PriorityBadge({
  priority,
  showLabel = true,
  labelClassName = "",
}: {
  priority: JiraPriority;
  showLabel?: boolean;
  labelClassName?: string;
}) {
  const { textClass, Icon } = getPriorityAppearance(priority.name);
  return (
    <span
      title={`Priority: ${priority.name}`}
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${textClass}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {showLabel && <span className={labelClassName}>{priority.name}</span>}
    </span>
  );
}
