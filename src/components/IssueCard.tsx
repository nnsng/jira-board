import { IconCornerDownRight, IconBolt } from "@tabler/icons-react";
import { memo, type DragEvent, type MouseEvent } from "react";

import { isSubtaskIssue } from "../lib/issue";
import { isModKey } from "../lib/platform";
import type { JiraIssue } from "../types/jira";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { UserAvatar } from "./UserAvatar";

export { isSubtaskIssue };

interface IssueCardProps {
  issue: JiraIssue;
  showParentTag?: boolean;
  onSelect: (issueKey: string, openInNewTab: boolean) => void;
  onDragStart?: (e: DragEvent<HTMLDivElement>, issue: JiraIssue) => void;
  onDragEnd?: () => void;
}

export const IssueCard = memo(function IssueCard({
  issue,
  showParentTag = false,
  onSelect,
  onDragStart,
  onDragEnd,
}: IssueCardProps) {
  const subtask = isSubtaskIssue(issue);

  function handleClick(e: MouseEvent<HTMLDivElement>) {
    onSelect(issue.key, isModKey(e));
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
      className={`min-w-0 cursor-pointer space-y-2.5 overflow-hidden rounded-lg border bg-white p-3 transition-all duration-150 select-none [content-visibility:auto] active:cursor-grabbing dark:bg-[#2c2c2f] ${
        subtask
          ? "border-l-2 border-l-brand-400 hover:border-l-brand-400 dark:border-l-brand-500 dark:hover:border-l-brand-500 "
          : ""
      }border-black/6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-black/10 hover:shadow-[0_3px_8px_rgba(0,0,0,0.07)] dark:border-white/7 dark:hover:border-white/14`}
    >
      {/* Row 1: [Type Icon] [Key (whitespace-nowrap)] | [Priority] */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <IssueTypeIcon issueType={issue.issueType} />
          <span className="font-mono text-xs font-medium whitespace-nowrap text-black/45 tabular-nums dark:text-white/45">
            {issue.key}
          </span>
        </div>
        {issue.priority && <PriorityBadge priority={issue.priority} />}
      </div>

      {/* Row 2: Summary (line-clamp-2) */}
      <p className="line-clamp-2 text-sm leading-snug font-normal break-words text-black/85 dark:text-white/90">
        {issue.summary}
      </p>

      {/* Row 3 (Footer): [Epic / Story Points] | [Assignee Avatar] */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
          {issue.storyPoints !== undefined && (
            <span
              title={`${issue.storyPoints} story points`}
              className="inline-flex h-5.5 min-w-5.5 shrink-0 items-center justify-center rounded-full bg-black/5 px-1.5 text-xs font-medium text-black/65 tabular-nums dark:bg-white/8 dark:text-white/70"
            >
              {issue.storyPoints}
            </span>
          )}
          {showParentTag && subtask && issue.parentKey && (
            <span
              title={
                issue.parentSummary ? `${issue.parentKey}: ${issue.parentSummary}` : issue.parentKey
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/5 px-2 py-0.5 font-mono text-xs font-medium whitespace-nowrap text-black/65 dark:bg-white/8 dark:text-white/70"
            >
              <IconCornerDownRight
                size={12}
                stroke={1.65}
                className="h-3 w-3 shrink-0 text-black/45 dark:text-white/45"
              />
              <span>{issue.parentKey}</span>
            </span>
          )}
          {issue.epicKey && (
            <span
              title={issue.epicSummary ? `${issue.epicKey}: ${issue.epicSummary}` : issue.epicKey}
              className="inline-flex min-w-0 items-center gap-1 truncate rounded-full bg-violet-500/10 px-2 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
            >
              <IconBolt size={12} stroke={1.65} className="h-3 w-3 shrink-0" />
              <span className="truncate">{issue.epicSummary || issue.epicKey}</span>
            </span>
          )}
        </div>

        {issue.assignee && <UserAvatar user={issue.assignee} />}
      </div>
    </div>
  );
});
