import {
  IconBug,
  IconBookmark,
  IconCheckbox,
  IconCornerDownRight,
  IconBolt,
  IconTag,
  type Icon,
} from "@tabler/icons-react";

import { cn } from "../lib/cn";
import type { JiraIssueType } from "../types/jira";

export interface IssueTypeAppearance {
  badgeClass: string;
  iconClass: string;
  Icon: Icon;
}

export function getIssueTypeAppearance(issueType?: JiraIssueType): IssueTypeAppearance {
  const lower = issueType?.name.toLowerCase() ?? "";

  if (issueType?.subtask || lower.includes("sub-task") || lower.includes("subtask")) {
    return {
      badgeClass: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
      iconClass: "text-sky-500",
      Icon: IconCornerDownRight,
    };
  }

  if (lower.includes("bug") || lower.includes("defect")) {
    return {
      badgeClass: "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
      iconClass: "text-rose-500",
      Icon: IconBug,
    };
  }

  if (lower.includes("story")) {
    return {
      badgeClass: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
      iconClass: "text-emerald-600",
      Icon: IconBookmark,
    };
  }

  if (lower.includes("epic")) {
    return {
      badgeClass: "bg-violet-500/10 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
      iconClass: "text-violet-500",
      Icon: IconBolt,
    };
  }

  if (lower.includes("task")) {
    return {
      badgeClass: "bg-blue-500/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
      iconClass: "text-blue-500",
      Icon: IconCheckbox,
    };
  }

  return {
    badgeClass: "bg-black/5 text-black/65 dark:bg-white/8 dark:text-white/70",
    iconClass: "text-slate-500",
    Icon: IconTag,
  };
}

export function IssueTypeIcon({
  issueType,
  className = "w-3.5 h-3.5 shrink-0",
}: {
  issueType?: JiraIssueType;
  className?: string;
}) {
  const { Icon, iconClass } = getIssueTypeAppearance(issueType);
  return <Icon size={14} stroke={1.65} className={cn(className, iconClass)} />;
}

export function IssueTypeBadge({ issueType }: { issueType?: JiraIssueType }) {
  if (!issueType?.name) return null;
  const { badgeClass, Icon } = getIssueTypeAppearance(issueType);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap select-none ${badgeClass}`}
    >
      <Icon size={12} stroke={1.65} className="h-3 w-3 shrink-0" />
      {issueType.name}
    </span>
  );
}
