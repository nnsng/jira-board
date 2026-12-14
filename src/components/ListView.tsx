import { useMemo } from "react";
import { usePersistedState } from "../hooks/usePersistedState";
import { ChevronDown, ChevronRight, CircleDot, Clock, Flag, Inbox, Layers } from "lucide-react";
import { formatSecondsToDuration } from "../lib/worklog";
import type { JiraIssue } from "../types/jira";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { StatusBadge, StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { PriorityBadge } from "./PriorityBadge";
import { Select } from "./ui/Select";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";
import { WorklogPill } from "./ui/WorklogPill";

export type ListGroupBy = "status" | "priority" | "sprint";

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
    const children = childrenByParent.get(parent.key);
    const doneSubtaskCount =
      children?.filter((c) => c.status.statusCategory.toLowerCase() === "done")
        .length ?? 0;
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
    return Array.from(map.entries());
  }, [issues, groupBy]);

  const timeTotals = useMemo(() => {
    let originalSeconds = 0;
    let loggedSeconds = 0;
    let remainingSeconds = 0;
    for (const issue of issues) {
      originalSeconds += issue.timeTracking?.originalEstimateSeconds ?? 0;
      loggedSeconds += issue.timeTracking?.timeSpentSeconds ?? 0;
      remainingSeconds += issue.timeTracking?.remainingEstimateSeconds ?? 0;
    }
    const denomSeconds =
      originalSeconds > 0 ? originalSeconds : loggedSeconds + remainingSeconds;
    const progressPct =
      denomSeconds > 0
        ? Math.min(100, Math.round((loggedSeconds / denomSeconds) * 100))
        : 0;
    const isOverEstimate =
      originalSeconds > 0 && loggedSeconds > originalSeconds;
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
              options={[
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
              ]}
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
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                timeTotals.isOverEstimate ? "bg-amber-500" : "bg-brand-500"
              }`}
              style={{ width: `${timeTotals.progressPct}%` }}
            />
          </div>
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
              <span className="text-xs text-slate-400 tabular-nums shrink-0">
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
                const selected = selectedIssueKey === issue.key;
                const isExpanded = Boolean(expandedParents[issue.key]);
                return (
                  <li
                    key={issue.id}
                    data-issue-key={issue.key}
                    onClick={(e) => onSelectIssue(issue.key, e.ctrlKey)}
                    className={`py-3 pr-3.5 flex items-center justify-between gap-4 text-sm cursor-pointer transition-colors ${
                      isNestedChild
                        ? "pl-20 border-l-2 border-l-brand-400/70 dark:border-l-brand-600/70 bg-slate-50/80 dark:bg-slate-900/60"
                        : "pl-3.5"
                    } ${
                      selected
                        ? "bg-brand-50/70 dark:bg-brand-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="flex-1 flex items-center gap-2.5 min-w-0 overflow-hidden">
                      {subtaskCount > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleParentSubtasks(issue.key);
                          }}
                          title={
                            isExpanded ? "Hide subtasks" : "Show subtasks"
                          }
                          aria-label={`Toggle subtasks for ${issue.key}`}
                          className="inline-flex items-center justify-center rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 transition-colors"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                      ) : !isNestedChild ? (
                        <span className="w-6 shrink-0" />
                      ) : null}
                      <IssueTypeIcon issueType={issue.issueType} />
                      <span className="w-24 shrink-0 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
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

                  <div className="flex items-center gap-2.5 shrink-0 text-[13px] text-slate-500">
                    <div className="w-24 flex items-center justify-end">
                      <WorklogPill timeTracking={issue.timeTracking} />
                    </div>
                    <div className="w-16 flex items-center justify-end">
                      {subtaskCount > 0 && (
                        <SubtaskProgressPill
                          doneCount={doneSubtaskCount}
                          totalCount={subtaskCount}
                          expanded={isExpanded}
                          onClick={() => toggleParentSubtasks(issue.key)}
                        />
                      )}
                    </div>
                    <div className="w-20 flex items-center">
                      {issue.priority && (
                        <PriorityBadge priority={issue.priority} />
                      )}
                    </div>
                    <div className="w-14 flex items-center justify-center">
                      {issue.storyPoints !== undefined && (
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {issue.storyPoints} pts
                        </span>
                      )}
                    </div>
                    <div className="w-28 flex items-center justify-end">
                      <StatusBadge status={issue.status} />
                    </div>
                    {!hideAssignee && (
                      <span className="w-28 truncate text-right">
                        {issue.assignee?.displayName ?? "Unassigned"}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        );
      })}

      {groups.length === 0 && (
        <div className="py-16 text-center text-sm text-slate-500">
          No issues match the current filters.
        </div>
      )}
    </div>
  );
}
