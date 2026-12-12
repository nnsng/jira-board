import { useMemo, useState } from "react";
import { CornerDownRight } from "lucide-react";
import type { JiraIssue } from "../types/jira";

export type ListGroupBy = "status" | "priority" | "sprint";

export function orderWithSubtasks(
  issues: JiraIssue[],
): { issue: JiraIssue; isNestedChild: boolean }[] {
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

  const ordered: { issue: JiraIssue; isNestedChild: boolean }[] = [];
  for (const parent of topLevel) {
    ordered.push({ issue: parent, isNestedChild: false });
    const children = childrenByParent.get(parent.key);
    if (children) {
      for (const child of children) {
        ordered.push({ issue: child, isNestedChild: true });
      }
    }
  }
  return ordered;
}

interface ListViewProps {
  issues: JiraIssue[];
  selectedIssueKey?: string | null;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
}

export function ListView({
  issues,
  selectedIssueKey,
  onSelectIssue,
}: ListViewProps) {
  const [groupBy, setGroupBy] = useState<ListGroupBy>("status");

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
        <span className="text-xs text-slate-500">
          {issues.length} issue{issues.length === 1 ? "" : "s"}
        </span>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">Group by:</span>
          <select
            aria-label="Group list by"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as ListGroupBy)}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
          >
            <option value="status">Status</option>
            <option value="priority">Priority</option>
            <option value="sprint">Sprint</option>
          </select>
        </div>
      </div>

      {groups.map(([groupName, groupIssues]) => (
        <section
          key={groupName}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <header className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              {groupName}
            </h3>
            <span className="text-xs text-slate-500">{groupIssues.length}</span>
          </header>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {orderWithSubtasks(groupIssues).map(({ issue, isNestedChild }) => {
              const selected = selectedIssueKey === issue.key;
              const isSubtask =
                Boolean(issue.issueType?.subtask) ||
                (issue.issueType?.name.toLowerCase().includes("sub-task") ?? false);
              return (
                <li
                  key={issue.id}
                  onClick={(e) => onSelectIssue(issue.key, e.ctrlKey)}
                  className={`py-2.5 pr-4 flex items-center justify-between gap-4 text-sm cursor-pointer transition-colors ${
                    isNestedChild ? "pl-10 bg-slate-50/50 dark:bg-slate-900/40" : "pl-4"
                  } ${
                    selected
                      ? "bg-blue-50/70 dark:bg-blue-950/30"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isNestedChild && (
                      <CornerDownRight className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    )}
                    <span className="font-mono text-xs text-slate-500 w-24 shrink-0">
                      {issue.key}
                    </span>
                    {issue.issueType?.name && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          isSubtask
                            ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        }`}
                      >
                        {issue.issueType.name}
                      </span>
                    )}
                    {!isNestedChild && isSubtask && issue.parentKey && (
                      <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-500">
                        ↳ {issue.parentKey}
                      </span>
                    )}
                    <span className="truncate font-medium">{issue.summary}</span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-xs text-slate-500">
                    {issue.priority && <span>{issue.priority.name}</span>}
                    {issue.storyPoints !== undefined && (
                      <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5">
                        {issue.storyPoints} pts
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-medium text-slate-700 dark:text-slate-300">
                      {issue.status.name}
                    </span>
                    <span className="w-28 truncate text-right">
                      {issue.assignee?.displayName ?? "Unassigned"}
                    </span>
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
