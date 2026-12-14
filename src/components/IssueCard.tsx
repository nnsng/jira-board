import { memo, type DragEvent, type MouseEvent } from "react";
import { CornerDownRight, Zap } from "lucide-react";
import type { JiraIssue } from "../types/jira";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { UserAvatar } from "./UserAvatar";
import { WorklogPill } from "./ui/WorklogPill";

interface IssueCardProps {
  issue: JiraIssue;
  selected?: boolean;
  showParentTag?: boolean;
  onSelect: (issueKey: string, openInNewTab: boolean) => void;
  onDragStart?: (e: DragEvent<HTMLDivElement>, issue: JiraIssue) => void;
  onDragEnd?: () => void;
}

export function isSubtaskIssue(issue: JiraIssue): boolean {
  const lower = issue.issueType?.name.toLowerCase() ?? "";
  return (
    Boolean(issue.issueType?.subtask) ||
    lower.includes("sub-task") ||
    lower.includes("subtask")
  );
}

export const IssueCard = memo(function IssueCard({
  issue,
  selected = false,
  showParentTag = false,
  onSelect,
  onDragStart,
  onDragEnd,
}: IssueCardProps) {
  const subtask = isSubtaskIssue(issue);

  function handleClick(e: MouseEvent<HTMLDivElement>) {
    onSelect(issue.key, e.ctrlKey);
  }

  function handleAuxClick(e: MouseEvent<HTMLDivElement>) {
    if (e.button === 1) {
      e.preventDefault();
      onSelect(issue.key, true);
    }
  }

  return (
    <div
      draggable={Boolean(onDragStart)}
      onDragStart={(e) => onDragStart?.(e, issue)}
      onDragEnd={() => onDragEnd?.()}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      data-issue-key={issue.key}
      data-testid={`issue-card-${issue.key}`}
      className={`[content-visibility:auto] min-w-0 overflow-hidden select-none cursor-pointer active:cursor-grabbing rounded-lg border bg-white dark:bg-slate-900 p-3 space-y-2.5 shadow-xs transition-colors ${
        subtask ? "border-l-2 border-l-brand-400 dark:border-l-brand-500 " : ""
      }${
        selected
          ? "border-brand-500 ring-1 ring-brand-500"
          : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
      }`}
    >
      {/* Row 1: [Type Icon] [Key (whitespace-nowrap)] | [Priority] */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <IssueTypeIcon issueType={issue.issueType} />
          <span className="font-mono text-xs font-medium tabular-nums whitespace-nowrap text-slate-500 dark:text-slate-400">
            {issue.key}
          </span>
        </div>
        {issue.priority && <PriorityBadge priority={issue.priority} />}
      </div>

      {/* Row 2: Summary (line-clamp-2) */}
      <p className="text-sm font-normal leading-snug line-clamp-2 break-words text-slate-700 dark:text-slate-200">
        {issue.summary}
      </p>

      {/* Row 3 (Footer): [Epic / Story Points] | [Assignee Avatar] */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
          {issue.storyPoints !== undefined && (
            <span className="shrink-0 inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {issue.storyPoints} pts
            </span>
          )}
          <WorklogPill timeTracking={issue.timeTracking} />
          {showParentTag && subtask && issue.parentKey && (
            <span
              title={
                issue.parentSummary
                  ? `${issue.parentKey}: ${issue.parentSummary}`
                  : issue.parentKey
              }
              className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 whitespace-nowrap"
            >
              <CornerDownRight className="h-3 w-3 shrink-0 text-slate-400" />
              <span>{issue.parentKey}</span>
            </span>
          )}
          {issue.epicKey && (
            <span
              title={
                issue.epicSummary
                  ? `${issue.epicKey}: ${issue.epicSummary}`
                  : issue.epicKey
              }
              className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-300 min-w-0 truncate"
            >
              <Zap className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {issue.epicSummary || issue.epicKey}
              </span>
            </span>
          )}
        </div>

        {issue.assignee && <UserAvatar user={issue.assignee} />}
      </div>
    </div>
  );
});
