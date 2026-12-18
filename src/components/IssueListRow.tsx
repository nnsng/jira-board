import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import type { ReactNode } from "react";

import { cn } from "../lib/cn";
import { isModKey } from "../lib/platform";
import type { JiraIssue } from "../types/jira";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { StatusBadge } from "./StatusBadge";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";
import { WorklogPill } from "./ui/WorklogPill";

interface IssueListRowProps {
  issue: JiraIssue;
  isNestedChild: boolean;
  subtaskCount: number;
  doneSubtaskCount: number;
  isParentExpanded: boolean;
  onToggleSubtasks: (parentKey: string) => void;
  onSelect: (issueKey: string, openInNewTab: boolean) => void;
  hideWorklog?: boolean;
  hidePriority?: boolean;
  hideStatus?: boolean;
  assigneeSlot?: ReactNode;
  className?: string;
}

export function IssueListRow({
  issue,
  isNestedChild,
  subtaskCount,
  doneSubtaskCount,
  isParentExpanded,
  onToggleSubtasks,
  onSelect,
  hideWorklog = false,
  hidePriority = false,
  hideStatus = false,
  assigneeSlot,
  className,
}: IssueListRowProps) {
  return (
    <li
      data-issue-key={issue.key}
      onClick={(e) => onSelect(issue.key, isModKey(e))}
      className={cn(
        "@container flex cursor-pointer items-center justify-between gap-4 py-3 pr-3.5 pl-3.5 text-sm transition-colors select-none hover:bg-black/3 dark:hover:bg-white/4",
        isNestedChild && "ml-14.5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
        {subtaskCount > 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSubtasks(issue.key);
            }}
            title={isParentExpanded ? "Hide subtasks" : "Show subtasks"}
            aria-label={`Toggle subtasks for ${issue.key}`}
            className="inline-flex shrink-0 items-center justify-center rounded p-1 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
          >
            {isParentExpanded ? (
              <IconChevronDown size={16} stroke={1.65} className="h-4 w-4" />
            ) : (
              <IconChevronRight size={16} stroke={1.65} className="h-4 w-4" />
            )}
          </button>
        ) : !isNestedChild ? (
          <span className="w-6 shrink-0" />
        ) : null}
        <IssueTypeIcon issueType={issue.issueType} />
        <span className="w-24 shrink-0 font-mono text-xs font-medium whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
          {issue.key}
        </span>
        <span
          className={`truncate ${
            isNestedChild
              ? "font-normal text-slate-700 dark:text-slate-200"
              : "font-medium text-slate-900 dark:text-slate-100"
          }`}
        >
          {issue.summary}
        </span>
      </div>

      <div className="hidden shrink-0 items-center gap-2.5 text-xs text-slate-500 @2xl:flex dark:text-slate-400">
        {!hideWorklog && (
          <div className="flex w-24 shrink-0 items-center justify-end">
            <WorklogPill timeTracking={issue.timeTracking} />
          </div>
        )}
        <div className="flex w-16 shrink-0 items-center justify-end">
          {subtaskCount > 0 && (
            <SubtaskProgressPill
              doneCount={doneSubtaskCount}
              totalCount={subtaskCount}
              expanded={isParentExpanded}
              onClick={() => onToggleSubtasks(issue.key)}
            />
          )}
        </div>
        {!hidePriority && (
          <div className="flex w-6 shrink-0 items-center justify-center @4xl:w-20 @4xl:min-w-16 @4xl:justify-start">
            {issue.priority && (
              <PriorityBadge priority={issue.priority} labelClassName="hidden @4xl:inline" />
            )}
          </div>
        )}
        <div className="flex w-7 shrink-0 items-center justify-center">
          {issue.storyPoints !== undefined && (
            <span
              title={`${issue.storyPoints} story points`}
              className="inline-flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-black/5 px-1.5 text-xs font-medium text-black/65 tabular-nums dark:bg-white/8 dark:text-white/70"
            >
              {issue.storyPoints}
            </span>
          )}
        </div>
        {!hideStatus && (
          <div className="flex w-28 shrink-0 items-center justify-end">
            <StatusBadge status={issue.status} />
          </div>
        )}
        {assigneeSlot}
      </div>
    </li>
  );
}
