import type { DragEvent, MouseEvent } from "react";
import {
  Calendar,
  Bug,
  Bookmark,
  CheckSquare,
  ArrowUp,
  CornerDownRight,
} from "lucide-react";
import { useJiraAvatar } from "../hooks/useJiraAvatar";
import type { JiraIssue } from "../types/jira";

interface IssueCardProps {
  issue: JiraIssue;
  selected?: boolean;
  onSelect: (issueKey: string, openInNewTab: boolean) => void;
  onDragStart?: (e: DragEvent<HTMLDivElement>, issue: JiraIssue) => void;
  onDragEnd?: () => void;
}

const AVATAR_COLORS = [
  "bg-blue-600",
  "bg-emerald-600",
  "bg-violet-600",
  "bg-amber-600",
  "bg-rose-600",
  "bg-cyan-600",
  "bg-indigo-600",
  "bg-teal-600",
];

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function isOverdue(dueDate?: string): boolean {
  if (!dueDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

export function isSubtaskIssue(issue: JiraIssue): boolean {
  const lower = issue.issueType?.name.toLowerCase() ?? "";
  return (
    Boolean(issue.issueType?.subtask) ||
    lower.includes("sub-task") ||
    lower.includes("subtask")
  );
}

function IssueTypeIcon({ issue }: { issue: JiraIssue }) {
  if (isSubtaskIssue(issue)) {
    return <CornerDownRight className="h-3.5 w-3.5 text-indigo-500 shrink-0" />;
  }
  const lower = issue.issueType?.name.toLowerCase() ?? "";
  if (lower.includes("bug")) {
    return <Bug className="h-3.5 w-3.5 text-red-500 shrink-0" />;
  }
  if (lower.includes("story")) {
    return <Bookmark className="h-3.5 w-3.5 text-emerald-500 shrink-0" />;
  }
  return <CheckSquare className="h-3.5 w-3.5 text-blue-500 shrink-0" />;
}

export function IssueCard({
  issue,
  selected = false,
  onSelect,
  onDragStart,
  onDragEnd,
}: IssueCardProps) {
  const avatarDataUrl = useJiraAvatar(issue.assignee?.avatarUrl);
  const overdue = isOverdue(issue.dueDate);
  const subtask = isSubtaskIssue(issue);
  const visibleLabels = issue.labels.slice(0, 2);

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
      data-testid={`issue-card-${issue.key}`}
      className={`[content-visibility:auto] cursor-pointer rounded-lg border bg-white dark:bg-slate-900 p-2.5 space-y-2 shadow-xs transition-colors ${
        subtask ? "border-l-2 border-l-indigo-400 dark:border-l-indigo-500 " : ""
      }${
        selected
          ? "border-blue-500 ring-1 ring-blue-500"
          : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
      }`}
    >
      {/* Row 1: [Type Icon] [Key (whitespace-nowrap)] | [Priority] */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <IssueTypeIcon issue={issue} />
          <span className="font-mono text-xs font-medium whitespace-nowrap text-slate-500 dark:text-slate-400">
            {issue.key}
          </span>
        </div>
        {issue.priority && (
          <span
            title={`Priority: ${issue.priority.name}`}
            className="inline-flex items-center gap-0.5 shrink-0 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap"
          >
            <ArrowUp className="h-3 w-3 text-amber-500" />
            {issue.priority.name}
          </span>
        )}
      </div>

      {/* Row 2: Summary (line-clamp-2) */}
      <p className="text-sm font-medium leading-snug line-clamp-2">
        {issue.summary}
      </p>

      {/* Row 3 (Footer): [Labels / Story Points / Due Date] | [Assignee Avatar] */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {issue.storyPoints !== undefined && (
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
              {issue.storyPoints} pts
            </span>
          )}
          {visibleLabels.map((lbl) => (
            <span
              key={lbl}
              className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-[84px]"
            >
              {lbl}
            </span>
          ))}
          {issue.dueDate && (
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                overdue
                  ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Calendar className="h-2.5 w-2.5" />
              {issue.dueDate}
            </span>
          )}
        </div>

        {issue.assignee &&
          (avatarDataUrl ? (
            <img
              src={avatarDataUrl}
              alt={issue.assignee.displayName}
              title={issue.assignee.displayName}
              className="h-6 w-6 shrink-0 rounded-full object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <span
              title={issue.assignee.displayName}
              className={`h-6 w-6 shrink-0 rounded-full text-white text-[10px] font-semibold flex items-center justify-center ${getAvatarColor(
                issue.assignee.accountId || issue.assignee.displayName,
              )}`}
            >
              {getInitials(issue.assignee.displayName)}
            </span>
          ))}
      </div>
    </div>
  );
}
