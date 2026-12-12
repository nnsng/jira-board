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

export function getPriorityAppearance(priorityName: string): PriorityAppearance {
  const name = priorityName.trim().toLowerCase();

  if (name === "blocker") {
    return {
      textClass: "text-red-600 dark:text-red-400",
      Icon: AlertOctagon,
    };
  }
  if (name === "critical") {
    return {
      textClass: "text-red-600 dark:text-red-400",
      Icon: Flame,
    };
  }
  if (name === "highest") {
    return {
      textClass: "text-red-500 dark:text-red-400",
      Icon: ChevronsUp,
    };
  }
  if (name === "high") {
    return {
      textClass: "text-orange-500 dark:text-orange-400",
      Icon: ArrowUp,
    };
  }
  if (name === "major") {
    return {
      textClass: "text-orange-500 dark:text-orange-400",
      Icon: ChevronUp,
    };
  }
  if (name === "medium" || name === "normal") {
    return {
      textClass: "text-amber-500 dark:text-amber-400",
      Icon: Equal,
    };
  }
  if (name === "minor") {
    return {
      textClass: "text-blue-500 dark:text-blue-400",
      Icon: ArrowDown,
    };
  }
  if (name === "low") {
    return {
      textClass: "text-blue-500 dark:text-blue-400",
      Icon: ChevronDown,
    };
  }
  if (name === "lowest") {
    return {
      textClass: "text-sky-500 dark:text-sky-400",
      Icon: ChevronsDown,
    };
  }
  if (name === "trivial") {
    return {
      textClass: "text-slate-400 dark:text-slate-500",
      Icon: Minus,
    };
  }

  return {
    textClass: "text-slate-500 dark:text-slate-400",
    Icon: Equal,
  };
}

export function PriorityBadge({
  priority,
  showLabel = true,
}: {
  priority: JiraPriority;
  showLabel?: boolean;
}) {
  const { textClass, Icon } = getPriorityAppearance(priority.name);
  return (
    <span
      title={`Priority: ${priority.name}`}
      className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${textClass}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {showLabel && <span>{priority.name}</span>}
    </span>
  );
}
