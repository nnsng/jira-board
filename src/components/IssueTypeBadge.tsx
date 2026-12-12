import {
  Bug,
  Bookmark,
  CheckSquare,
  CornerDownRight,
  Zap,
  Tag,
} from "lucide-react";
import type { JiraIssueType } from "../types/jira";

export interface IssueTypeAppearance {
  badgeClass: string;
  iconClass: string;
  Icon: typeof CheckSquare;
}

export function getIssueTypeAppearance(
  issueType?: JiraIssueType,
): IssueTypeAppearance {
  const lower = issueType?.name.toLowerCase() ?? "";

  if (
    issueType?.subtask ||
    lower.includes("sub-task") ||
    lower.includes("subtask")
  ) {
    return {
      badgeClass:
        "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900",
      iconClass: "text-sky-500",
      Icon: CornerDownRight,
    };
  }

  if (lower.includes("bug") || lower.includes("defect")) {
    return {
      badgeClass:
        "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900",
      iconClass: "text-rose-500",
      Icon: Bug,
    };
  }

  if (lower.includes("story")) {
    return {
      badgeClass:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900",
      iconClass: "text-emerald-600",
      Icon: Bookmark,
    };
  }

  if (lower.includes("epic")) {
    return {
      badgeClass:
        "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900",
      iconClass: "text-violet-500",
      Icon: Zap,
    };
  }

  if (lower.includes("task")) {
    return {
      badgeClass:
        "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900",
      iconClass: "text-blue-500",
      Icon: CheckSquare,
    };
  }

  return {
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    iconClass: "text-slate-500",
    Icon: Tag,
  };
}

export function IssueTypeIcon({
  issueType,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  issueType?: JiraIssueType;
  className?: string;
}) {
  const { Icon, iconClass } = getIssueTypeAppearance(issueType);
  return <Icon className={`${className} ${iconClass}`} />;
}

export function IssueTypeBadge({ issueType }: { issueType?: JiraIssueType }) {
  if (!issueType?.name) return null;
  const { badgeClass, Icon } = getIssueTypeAppearance(issueType);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium shrink-0 whitespace-nowrap ${badgeClass}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {issueType.name}
    </span>
  );
}
