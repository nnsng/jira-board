import { useMemo } from "react";
import { usePersistedState } from "../hooks/usePersistedState";
import { ChevronDown, ChevronRight, CircleDot, Flag, Layers } from "lucide-react";
import type { JiraIssue } from "../types/jira";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { StatusBadge, StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { PriorityBadge } from "./PriorityBadge";
import { Select } from "./ui/Select";

export type ListGroupBy = "status" | "priority" | "sprint";

export function orderWithSubtasks(
  issues: JiraIssue[],
): { issue: JiraIssue; isNestedChild: boolean; subtaskCount: number }[] {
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

  const ordered: {
    issue: JiraIssue;
    isNestedChild: boolean;
    subtaskCount: number;
  }[] = [];
  for (const parent of topLevel) {
    const children = childrenByParent.get(parent.key);
    ordered.push({
      issue: parent,
      isNestedChild: false,
      subtaskCount: children?.length ?? 0,
    });
    if (children) {
      for (const child of children) {
        ordered.push({ issue: child, isNestedChild: true, subtaskCount: 0 });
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
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
}

export function ListView({
  projectKey,
  issues,
  selectedIssueKey,
  hideAssignee = false,
  onSelectIssue,
}: ListViewProps) {
  const [groupBy, setGroupBy] = usePersistedState<ListGroupBy>(
    projectKey ? `jiraboard:my-issues:groupBy:${projectKey}` : null,
    "status",
  );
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

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {issues.length} issue{issues.length === 1 ? "" : "s"}
        </span>
        <div className="flex items-center gap-2 text-xs">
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

      {groups.map(([groupName, groupIssues]) => (
        <section
          key={groupName}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <header className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {groupBy === "status" && groupIssues[0] && (
                <StatusIcon status={groupIssues[0].status} />
              )}
              <h3 className="text-xs font-medium tracking-wide text-slate-700 dark:text-slate-300">
                {groupBy === "status"
                  ? formatStatusTitleCase(groupName)
                  : groupName}
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {groupIssues.length}
            </span>
          </header>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {orderWithSubtasks(groupIssues).map(
              ({ issue, isNestedChild, subtaskCount }) => {
                if (
                  isNestedChild &&
                  issue.parentKey &&
                  !expandedParents[issue.parentKey]
                ) {
                  return null;
                }
                const selected = selectedIssueKey === issue.key;
                const isSubtask =
                  Boolean(issue.issueType?.subtask) ||
                  (issue.issueType?.name.toLowerCase().includes("sub-task") ??
                    false);
                const isExpanded = Boolean(expandedParents[issue.key]);
                return (
                  <li
                    key={issue.id}
                    onClick={(e) => onSelectIssue(issue.key, e.ctrlKey)}
                    className={`py-2.5 pr-4 flex items-center justify-between gap-4 text-sm cursor-pointer transition-colors ${
                      isNestedChild
                        ? "pl-10 bg-slate-50/50 dark:bg-slate-900/40"
                        : "pl-4"
                    } ${
                      selected
                        ? "bg-brand-50/70 dark:bg-brand-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="flex-1 flex items-center gap-2 min-w-0 overflow-hidden">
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
                          className="inline-flex items-center justify-center rounded p-0.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : !isNestedChild ? (
                        <span className="w-4.5 shrink-0" />
                      ) : null}
                      <IssueTypeIcon issueType={issue.issueType} />
                      <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400 w-22 shrink-0 whitespace-nowrap">
                        {issue.key}
                      </span>
                      {!isNestedChild && isSubtask && issue.parentKey && (
                        <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          ↳ {issue.parentKey}
                        </span>
                      )}
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {issue.summary}
                      </span>
                    </div>

                  <div className="flex items-center gap-2 shrink-0 text-xs text-slate-500">
                    <div className="w-18 flex items-center">
                      {issue.priority && (
                        <PriorityBadge priority={issue.priority} />
                      )}
                    </div>
                    <div className="w-12 flex items-center justify-center">
                      {issue.storyPoints !== undefined && (
                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-medium text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {issue.storyPoints} pts
                        </span>
                      )}
                    </div>
                    <div className="w-26 flex items-center justify-end">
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
      ))}

      {groups.length === 0 && (
        <div className="py-16 text-center text-sm text-slate-500">
          No issues match the current filters.
        </div>
      )}
    </div>
  );
}
