import type { ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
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
  selected: boolean;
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
  selected,
  onSelect,
  hideWorklog = false,
  hidePriority = false,
  hideStatus = false,
  assigneeSlot,
  className = "",
}: IssueListRowProps) {
  return (
    <li
      data-issue-key={issue.key}
      onClick={(e) => onSelect(issue.key, e.ctrlKey)}
      className={`@container py-3 pr-3.5 flex items-center justify-between gap-4 text-sm cursor-pointer transition-colors ${className} ${
        isNestedChild
          ? "pl-8 @2xl:pl-20 border-l-2 border-l-brand-400/70 dark:border-l-brand-600/70"
          : "pl-3.5"
      } ${
        selected
          ? "bg-brand-50/70 dark:bg-brand-950/30"
          : isNestedChild
            ? "bg-slate-50/80 dark:bg-slate-900/60 hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
      }`}
    >
      <div className="flex-1 flex items-center gap-2.5 min-w-0 overflow-hidden">
        {subtaskCount > 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSubtasks(issue.key);
            }}
            title={isParentExpanded ? "Hide subtasks" : "Show subtasks"}
            aria-label={`Toggle subtasks for ${issue.key}`}
            className="inline-flex items-center justify-center rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 transition-colors"
          >
            {isParentExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        ) : !isNestedChild ? (
          <span className="w-6 shrink-0" />
        ) : null}
        <IssueTypeIcon issueType={issue.issueType} />
        <span className="w-24 shrink-0 font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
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

      <div className="hidden @2xl:flex items-center gap-2.5 shrink-0 text-xs text-slate-500 dark:text-slate-400">
        {!hideWorklog && (
          <div className="w-24 flex items-center justify-end">
            <WorklogPill timeTracking={issue.timeTracking} />
          </div>
        )}
        <div className="w-16 flex items-center justify-end">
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
          <div className="w-6 @4xl:w-20 flex items-center justify-center @4xl:justify-start">
            {issue.priority && (
              <PriorityBadge
                priority={issue.priority}
                labelClassName="hidden @4xl:inline"
              />
            )}
          </div>
        )}
        <div className="w-7 flex items-center justify-center">
          {issue.storyPoints !== undefined && (
            <span
              title={`${issue.storyPoints} story points`}
              className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full border border-slate-200 bg-slate-100 px-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 tabular-nums"
            >
              {issue.storyPoints}
            </span>
          )}
        </div>
        {!hideStatus && (
          <div className="w-28 flex items-center justify-end">
            <StatusBadge status={issue.status} />
          </div>
        )}
        {assigneeSlot}
      </div>
    </li>
  );
}
