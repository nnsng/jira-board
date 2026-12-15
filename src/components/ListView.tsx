import { useMemo } from "react";
import { usePersistedState } from "../hooks/usePersistedState";
import { CircleDot, Clock, Flag, Inbox, Layers } from "lucide-react";
import {
  calculateTimeTrackingProgress,
  formatSecondsToDuration,
} from "../lib/worklog";
import { sortSubtasksByParentOrder } from "../lib/issue";
import { isDoneStatus, sortStatusesByWorkflow } from "../lib/status";
import type { JiraIssue, JiraStatus } from "../types/jira";
import { IssueListRow } from "./IssueListRow";
import { PriorityBadge } from "./PriorityBadge";
import { StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { Select, type SelectOption } from "./ui/Select";
import { TimeTrackingBar } from "./ui/TimeTrackingBar";

export type ListGroupBy = "status" | "priority" | "sprint";

export const LIST_GROUP_BY_OPTIONS: SelectOption[] = [
  {
    value: "status",
    label: "Status",
    icon: <CircleDot className="h-3.5 w-3.5 text-slate-400" />,
  },
  {
    value: "priority",
    label: "Priority",
    icon: <Flag className="h-3.5 w-3.5 text-slate-400" />,
  },
  {
    value: "sprint",
    label: "Sprint",
    icon: <Layers className="h-3.5 w-3.5 text-slate-400" />,
  },
];

export interface OrderedIssueItem {
  issue: JiraIssue;
  isNestedChild: boolean;
  subtaskCount: number;
  doneSubtaskCount: number;
}

export function orderWithSubtasks(issues: JiraIssue[]): OrderedIssueItem[] {
  const keysInList = new Set(issues.map((i) => i.key));
  const childrenByParent = new Map<string, JiraIssue[]>();
  const topLevel: JiraIssue[] = [];

  for (const issue of issues) {
    if (issue.parentKey && keysInList.has(issue.parentKey)) {
      const list = childrenByParent.get(issue.parentKey);
      if (list) list.push(issue);
      else childrenByParent.set(issue.parentKey, [issue]);
    } else {
      topLevel.push(issue);
    }
  }

  const ordered: OrderedIssueItem[] = [];
  for (const parent of topLevel) {
    const rawChildren = childrenByParent.get(parent.key);
    const children = rawChildren
      ? sortSubtasksByParentOrder(rawChildren, parent.subtaskKeys)
      : undefined;
    const doneSubtaskCount =
      children?.filter((c) => isDoneStatus(c.status)).length ?? 0;
    ordered.push({
      issue: parent,
      isNestedChild: false,
      subtaskCount: children?.length ?? 0,
      doneSubtaskCount,
    });
    if (children) {
      for (const child of children) {
        ordered.push({
          issue: child,
          isNestedChild: true,
          subtaskCount: 0,
          doneSubtaskCount: 0,
        });
      }
    }
  }
  return ordered;
}

interface ListViewProps {
  projectKey?: string;
  issues: JiraIssue[];
  boardStatuses?: JiraStatus[];
  selectedIssueKey?: string | null;
  hideAssignee?: boolean;
  groupBy?: ListGroupBy;
  onGroupByChange?: (next: ListGroupBy) => void;
  hideToolbar?: boolean;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
}

export function ListView({
  projectKey,
  issues,
  boardStatuses = [],
  selectedIssueKey,
  hideAssignee = false,
  groupBy: controlledGroupBy,
  onGroupByChange,
  hideToolbar = false,
  onSelectIssue,
}: ListViewProps) {
  const [internalGroupBy, setInternalGroupBy] = usePersistedState<ListGroupBy>(
    projectKey ? `jiraboard:my-issues:groupBy:${projectKey}` : null,
    "status",
  );
  const groupBy = controlledGroupBy ?? internalGroupBy;
  const setGroupBy = onGroupByChange ?? setInternalGroupBy;
  const [expandedParents, setExpandedParents] = usePersistedState<
    Record<string, boolean>
  >(
    projectKey ? `jiraboard:my-issues:expandedParents:${projectKey}` : null,
    {},
  );

  function toggleParentSubtasks(parentKey: string) {
    setExpandedParents((prev) => ({
      ...prev,
      [parentKey]: !prev[parentKey],
    }));
  }

  const groups = useMemo(() => {
    const map = new Map<string, JiraIssue[]>();
    for (const issue of issues) {
      const key =
        groupBy === "status"
          ? issue.status.name
          : groupBy === "priority"
            ? (issue.priority?.name ?? "No Priority")
            : (issue.sprint?.name ?? "Backlog");
      const list = map.get(key);
      if (list) {
        list.push(issue);
      } else {
        map.set(key, [issue]);
      }
    }
    const entries = Array.from(map.entries());
    if (groupBy === "status") {
      const statusByName = new Map<string, JiraStatus>();
      for (const [, groupIssues] of entries) {
        const st = groupIssues[0]?.status;
        if (st) statusByName.set(st.name, st);
      }
      const sortedStatuses = sortStatusesByWorkflow(
        Array.from(statusByName.values()),
        boardStatuses,
      );
      const orderIndex = new Map<string, number>();
      sortedStatuses.forEach((s, idx) => orderIndex.set(s.name, idx));
      entries.sort(
        ([nameA], [nameB]) =>
          (orderIndex.get(nameA) ?? 0) - (orderIndex.get(nameB) ?? 0),
      );
    }
    return entries;
  }, [issues, groupBy, boardStatuses]);

  const timeTotals = useMemo(() => {
    let originalSeconds = 0;
    let loggedSeconds = 0;
    let remainingSeconds = 0;
    for (const issue of issues) {
      originalSeconds += issue.timeTracking?.originalEstimateSeconds ?? 0;
      loggedSeconds += issue.timeTracking?.timeSpentSeconds ?? 0;
      remainingSeconds += issue.timeTracking?.remainingEstimateSeconds ?? 0;
    }
    const { progressPct, isOverEstimate } = calculateTimeTrackingProgress(
      originalSeconds,
      loggedSeconds,
      remainingSeconds,
    );
    return {
      originalSeconds,
      loggedSeconds,
      remainingSeconds,
      progressPct,
      isOverEstimate,
    };
  }, [issues]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {!hideToolbar && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-500 dark:text-slate-400">
            {issues.length} issue{issues.length === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Group by:
            </span>
            <Select
              ariaLabel="Group list by"
              value={groupBy}
              onChange={(val) => setGroupBy(val as ListGroupBy)}
              options={LIST_GROUP_BY_OPTIONS}
            />
          </div>
        </div>
      )}

      {issues.length > 0 && (
        <div
          aria-label="Time tracking summary"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-brand-500 shrink-0" />
                <span>Estimate:</span>{" "}
                <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatSecondsToDuration(timeTotals.originalSeconds)}
                </strong>
              </span>
              <span>
                Logged:{" "}
                <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatSecondsToDuration(timeTotals.loggedSeconds)}
                </strong>
              </span>
              <span>
                Remaining:{" "}
                <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatSecondsToDuration(timeTotals.remainingSeconds)}
                </strong>
              </span>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {timeTotals.progressPct}%
            </span>
          </div>
          <TimeTrackingBar
            progressPct={timeTotals.progressPct}
            isOverEstimate={timeTotals.isOverEstimate}
          />
        </div>
      )}

      {groups.map(([groupName, groupIssues]) => {
        const firstIssue = groupIssues[0];
        const sprintMeta = groupBy === "sprint" ? firstIssue?.sprint : undefined;
        return (
          <section
            key={groupName}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <header className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                {groupBy === "status" && firstIssue && (
                  <StatusIcon status={firstIssue.status} className="h-4 w-4 shrink-0" />
                )}
                {groupBy === "priority" &&
                  (firstIssue?.priority ? (
                    <PriorityBadge priority={firstIssue.priority} showLabel={false} />
                  ) : (
                    <Flag className="h-4 w-4 text-slate-400 shrink-0" />
                  ))}
                {groupBy === "sprint" &&
                  (sprintMeta ? (
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        sprintMeta.state.toLowerCase() === "active"
                          ? "bg-emerald-500"
                          : "bg-slate-400"
                      }`}
                    />
                  ) : (
                    <Inbox className="h-4 w-4 text-slate-400 shrink-0" />
                  ))}
                <h2 className="text-base font-semibold truncate min-w-0 text-slate-800 dark:text-slate-100">
                  {groupBy === "status"
                    ? formatStatusTitleCase(groupName)
                    : groupName}
                </h2>
              </div>
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                {groupIssues.length}
              </span>
            </header>

            <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
            {orderWithSubtasks(groupIssues).map(
              ({ issue, isNestedChild, subtaskCount, doneSubtaskCount }) => {
                if (
                  isNestedChild &&
                  issue.parentKey &&
                  !expandedParents[issue.parentKey]
                ) {
                  return null;
                }
                return (
                  <IssueListRow
                    key={issue.id}
                    issue={issue}
                    isNestedChild={isNestedChild}
                    subtaskCount={subtaskCount}
                    doneSubtaskCount={doneSubtaskCount}
                    isParentExpanded={Boolean(expandedParents[issue.key])}
                    onToggleSubtasks={toggleParentSubtasks}
                    selected={selectedIssueKey === issue.key}
                    onSelect={onSelectIssue}
                    hidePriority={groupBy === "priority"}
                    hideStatus={groupBy === "status"}
                    className="rounded-md"
                    assigneeSlot={
                      !hideAssignee && (
                        <span className="w-28 truncate text-right">
                          {issue.assignee?.displayName ?? "Unassigned"}
                        </span>
                      )
                    }
                  />
                );
            })}
          </ul>
        </section>
        );
      })}

      {groups.length === 0 && (
        <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
          No issues match the current filters.
        </div>
      )}
    </div>
  );
}
