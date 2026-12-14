import {
  Circle,
  Clock,
  Eye,
  CheckCircle2,
  RotateCcw,
  Ban,
  Copy,
  FlaskConical,
  XCircle,
} from "lucide-react";
import { isDoneStatus } from "../lib/status";
import type { JiraStatus } from "../types/jira";

export interface StatusAppearance {
  badgeClass: string;
  dotClass: string;
  iconClass: string;
  Icon: typeof Circle;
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
      badgeClass:
        "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
      dotClass: "bg-red-500",
      iconClass: "text-red-500",
      Icon: Ban,
    };
  }

  if (name.includes("reopen")) {
    return {
      badgeClass:
        "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
      dotClass: "bg-amber-500",
      iconClass: "text-amber-500",
      Icon: RotateCcw,
    };
  }

  if (name.includes("duplicat")) {
    return {
      badgeClass:
        "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/50 dark:text-pink-300 dark:border-pink-900",
      dotClass: "bg-pink-500",
      iconClass: "text-pink-500",
      Icon: Copy,
    };
  }

  if (name.includes("cancel") || name.includes("won't") || name.includes("reject")) {
    return {
      badgeClass:
        "bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-900 dark:text-stone-300 dark:border-stone-700",
      dotClass: "bg-stone-500",
      iconClass: "text-stone-500",
      Icon: XCircle,
    };
  }

  if (name.includes("test") || name.includes("qa") || name.includes("verify")) {
    return {
      badgeClass:
        "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-900",
      dotClass: "bg-cyan-500",
      iconClass: "text-cyan-500",
      Icon: FlaskConical,
    };
  }

  if (name.includes("review")) {
    return {
      badgeClass:
        "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900",
      dotClass: "bg-violet-500",
      iconClass: "text-violet-500",
      Icon: Eye,
    };
  }

  if (isDoneStatus(status) || name === "done" || name === "closed") {
    return {
      badgeClass:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
      dotClass: "bg-emerald-500",
      iconClass: "text-emerald-500",
      Icon: CheckCircle2,
    };
  }

  if (cat === "in progress" || cat === "indeterminate") {
    return {
      badgeClass:
        "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900",
      dotClass: "bg-blue-500",
      iconClass: "text-blue-500",
      Icon: Clock,
    };
  }

  return {
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dotClass: "bg-slate-400",
    iconClass: "text-slate-400",
    Icon: Circle,
  };
}

export function StatusIcon({
  status,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  status: JiraStatus;
  className?: string;
}) {
  const { Icon, iconClass } = getStatusAppearance(status);
  return <Icon className={`${className} ${iconClass}`} />;
}

export function StatusBadge({ status }: { status: JiraStatus }) {
  const { badgeClass, Icon } = getStatusAppearance(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${badgeClass}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {formatStatusTitleCase(status.name)}
    </span>
  );
}
