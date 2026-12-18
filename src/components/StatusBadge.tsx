import {
  IconCircle,
  IconClock,
  IconEye,
  IconCircleCheck,
  IconRotateClockwise2,
  IconBan,
  IconCopy,
  IconFlask,
  IconCircleX,
  type Icon,
} from "@tabler/icons-react";

import { cn } from "../lib/cn";
import { isDoneStatus } from "../lib/status";
import type { JiraStatus } from "../types/jira";

export interface StatusAppearance {
  badgeClass: string;
  dotClass: string;
  iconClass: string;
  Icon: Icon;
}

export function formatStatusTitleCase(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getStatusAppearance(status: JiraStatus): StatusAppearance {
  const name = status.name.toLowerCase();
  const cat = status.statusCategory.toLowerCase();

  if (name.includes("block") || name.includes("hold")) {
    return {
      badgeClass: "bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-300",
      dotClass: "bg-red-500",
      iconClass: "text-red-500",
      Icon: IconBan,
    };
  }

  if (name.includes("reopen")) {
    return {
      badgeClass: "bg-amber-500/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      dotClass: "bg-amber-500",
      iconClass: "text-amber-500",
      Icon: IconRotateClockwise2,
    };
  }

  if (name.includes("duplicat")) {
    return {
      badgeClass: "bg-pink-500/10 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300",
      dotClass: "bg-pink-500",
      iconClass: "text-pink-500",
      Icon: IconCopy,
    };
  }

  if (name.includes("cancel") || name.includes("won't") || name.includes("reject")) {
    return {
      badgeClass: "bg-black/5 text-black/65 dark:bg-white/8 dark:text-white/70",
      dotClass: "bg-stone-500",
      iconClass: "text-stone-500",
      Icon: IconCircleX,
    };
  }

  if (name.includes("test") || name.includes("qa") || name.includes("verify")) {
    return {
      badgeClass: "bg-teal-500/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
      dotClass: "bg-cyan-500",
      iconClass: "text-cyan-500",
      Icon: IconFlask,
    };
  }

  if (name.includes("review")) {
    return {
      badgeClass: "bg-purple-500/10 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300",
      dotClass: "bg-violet-500",
      iconClass: "text-violet-500",
      Icon: IconEye,
    };
  }

  if (isDoneStatus(status) || name === "done" || name === "closed") {
    return {
      badgeClass: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
      dotClass: "bg-emerald-500",
      iconClass: "text-emerald-500",
      Icon: IconCircleCheck,
    };
  }

  if (cat === "in progress" || cat === "indeterminate") {
    return {
      badgeClass: "bg-blue-500/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
      dotClass: "bg-blue-500",
      iconClass: "text-blue-500",
      Icon: IconClock,
    };
  }

  return {
    badgeClass: "bg-black/5 text-black/65 dark:bg-white/8 dark:text-white/70",
    dotClass: "bg-slate-400",
    iconClass: "text-slate-400",
    Icon: IconCircle,
  };
}

export function StatusIcon({
  status,
  className = "w-3.5 h-3.5 shrink-0",
}: {
  status: JiraStatus;
  className?: string;
}) {
  const { Icon, iconClass } = getStatusAppearance(status);
  return <Icon size={14} stroke={1.65} className={cn(className, iconClass)} />;
}

export function StatusBadge({ status }: { status: JiraStatus }) {
  const { badgeClass, Icon } = getStatusAppearance(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap select-none ${badgeClass}`}
    >
      <Icon size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0" />
      {formatStatusTitleCase(status.name)}
    </span>
  );
}
