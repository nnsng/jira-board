import { IconCalendar, IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { memo, useMemo } from "react";

import { usePersistedState } from "../hooks/usePersistedState";
import { isDoneStatus } from "../lib/status";
import { formatDisplayDate } from "../lib/worklog";
import type { JiraIssue, JiraSprint } from "../types/jira";
import { IssueListRow } from "./IssueListRow";
import { orderWithSubtasks } from "./ListView";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";
import { UserAvatar } from "./UserAvatar";

interface SprintBacklogViewProps {
  projectKey?: string;
  sprints?: JiraSprint[];
  activeSprint?: JiraSprint | null;
  selectedSprintId?: string;
  issues: JiraIssue[];
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
}

export function calculateSprintProgress(sprintIssues: JiraIssue[]) {
  const totalIssues = sprintIssues.length;
  const doneIssues = sprintIssues.filter((i) => isDoneStatus(i.status)).length;
  const totalPoints = sprintIssues.reduce((sum, i) => sum + (i.storyPoints ?? 0), 0);
  const donePoints = sprintIssues
    .filter((i) => isDoneStatus(i.status))
    .reduce((sum, i) => sum + (i.storyPoints ?? 0), 0);

  const percentDone = totalIssues > 0 ? Math.round((doneIssues / totalIssues) * 100) : 0;

  return { totalIssues, doneIssues, totalPoints, donePoints, percentDone };
}

function SprintIssueRow({
  issue,
  isNestedChild,
  subtaskCount,
  doneSubtaskCount,
  isParentExpanded,
  onToggleSubtasks,
  onSelect,
}: {
  issue: JiraIssue;
  isNestedChild: boolean;
  subtaskCount: number;
  doneSubtaskCount: number;
  isParentExpanded: boolean;
  onToggleSubtasks: (parentKey: string) => void;
  onSelect: (key: string, openInNewTab: boolean) => void;
}) {
  return (
    <IssueListRow
      issue={issue}
      isNestedChild={isNestedChild}
      subtaskCount={subtaskCount}
      doneSubtaskCount={doneSubtaskCount}
      isParentExpanded={isParentExpanded}
      onToggleSubtasks={onToggleSubtasks}
      onSelect={onSelect}
      hideWorklog
      className="rounded-md"
      assigneeSlot={
        <div className="flex w-8 items-center justify-center">
          <UserAvatar user={issue.assignee} sizeClass="h-6 w-6" />
        </div>
      }
    />
  );
}

export const SprintBacklogView = memo(function SprintBacklogView({
  projectKey,
  sprints = [],
  activeSprint,
  selectedSprintId = "",
  issues,
  onSelectIssue,
}: SprintBacklogViewProps) {
  const [collapsedSections, setCollapsedSections] = usePersistedState<Record<string, boolean>>(
    projectKey ? `jiraboard:sprint:collapsedSections:${projectKey}` : null,
    {},
  );
  const [expandedParents, setExpandedParents] = usePersistedState<Record<string, boolean>>(
    projectKey ? `jiraboard:sprint:expandedParents:${projectKey}` : null,
    {},
  );

  function toggleSection(sectionId: string) {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  }

  function toggleParentSubtasks(parentKey: string) {
    setExpandedParents((prev) => ({
      ...prev,
      [parentKey]: !prev[parentKey],
    }));
  }

  const { sprintGroups, backlogIssues } = useMemo(() => {
    const isNotClosed = (s: JiraSprint) => s.state.toLowerCase() !== "closed";
    const sprintMetaMap = new Map<number, JiraSprint>();
    if (activeSprint && isNotClosed(activeSprint)) {
      sprintMetaMap.set(activeSprint.id, activeSprint);
    }
    for (const s of sprints) {
      if (isNotClosed(s)) sprintMetaMap.set(s.id, s);
    }

    const issuesBySprint = new Map<number, JiraIssue[]>();
    const backlog: JiraIssue[] = [];

    for (const issue of issues) {
      if (issue.sprint && isNotClosed(issue.sprint)) {
        if (!sprintMetaMap.has(issue.sprint.id)) {
          sprintMetaMap.set(issue.sprint.id, issue.sprint);
        }
        const list = issuesBySprint.get(issue.sprint.id);
        if (list) list.push(issue);
        else issuesBySprint.set(issue.sprint.id, [issue]);
      } else {
        backlog.push(issue);
      }
    }

    let sprintList = Array.from(sprintMetaMap.values()).sort((a, b) => {
      const rank = (s: JiraSprint) =>
        s.state.toLowerCase() === "active" ? 0 : s.state.toLowerCase() === "future" ? 1 : 2;
      return rank(a) - rank(b) || a.id - b.id;
    });

    if (selectedSprintId === "__backlog__") {
      sprintList = [];
    } else if (selectedSprintId) {
      sprintList = sprintList.filter((s) => String(s.id) === selectedSprintId);
    }

    return {
      sprintGroups: sprintList.map((sprint) => ({
        sprint,
        items: issuesBySprint.get(sprint.id) ?? [],
      })),
      backlogIssues: backlog,
    };
  }, [issues, sprints, activeSprint, selectedSprintId]);

  const showBacklog = !selectedSprintId || selectedSprintId === "__backlog__";

  return (
    <div className="flex-1 space-y-4 overflow-y-auto bg-[#f7f7f9] p-4 select-none dark:bg-[#1c1c1e]">
      {sprintGroups.map(({ sprint, items }) => {
        const sectionKey = `sprint-${sprint.id}`;
        const isCollapsed = Boolean(collapsedSections[sectionKey]);
        const progress = calculateSprintProgress(items);

        return (
          <section
            key={sectionKey}
            className="space-y-3 rounded-xl border border-black/6 bg-white p-4 dark:border-white/8 dark:bg-[#232325]"
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => toggleSection(sectionKey)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleSection(sectionKey);
                }
              }}
              className={`flex cursor-pointer items-center justify-between gap-3 select-none ${
                !isCollapsed ? "border-b border-black/5 pb-3 dark:border-white/6" : ""
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {isCollapsed ? (
                  <IconChevronRight
                    size={16}
                    stroke={1.65}
                    className="h-4 w-4 shrink-0 text-slate-400"
                  />
                ) : (
                  <IconChevronDown
                    size={16}
                    stroke={1.65}
                    className="h-4 w-4 shrink-0 text-slate-400"
                  />
                )}
                <div className="flex min-w-0 items-center gap-2.5">
                  <h2 className="min-w-0 truncate text-base font-semibold text-slate-800 dark:text-slate-100">
                    {sprint.name}
                  </h2>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                      sprint.state.toLowerCase() === "active"
                        ? "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                        : "bg-black/5 text-black/60 dark:bg-white/8 dark:text-white/65"
                    }`}
                  >
                    {sprint.state}
                  </span>
                  {(sprint.startDate || sprint.endDate) && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">
                      <IconCalendar size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0" />
                      {sprint.startDate
                        ? formatDisplayDate(sprint.startDate.slice(0, 10))
                        : "?"} →{" "}
                      {sprint.endDate ? formatDisplayDate(sprint.endDate.slice(0, 10)) : "?"}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                <SubtaskProgressPill
                  doneCount={progress.doneIssues}
                  totalCount={progress.totalIssues}
                  title={`${progress.doneIssues}/${progress.totalIssues} issues done (${progress.percentDone}%)`}
                />
              </div>
            </div>

            {!isCollapsed && (
              <ul className="divide-y divide-black/5 pt-1 dark:divide-white/6">
                {orderWithSubtasks(items).map(
                  ({ issue, isNestedChild, subtaskCount, doneSubtaskCount }) => {
                    if (isNestedChild && issue.parentKey && !expandedParents[issue.parentKey]) {
                      return null;
                    }
                    return (
                      <SprintIssueRow
                        key={issue.id}
                        issue={issue}
                        isNestedChild={isNestedChild}
                        subtaskCount={subtaskCount}
                        doneSubtaskCount={doneSubtaskCount}
                        isParentExpanded={Boolean(expandedParents[issue.key])}
                        onToggleSubtasks={toggleParentSubtasks}
                        onSelect={onSelectIssue}
                      />
                    );
                  },
                )}
                {items.length === 0 && (
                  <li className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    No issues in this sprint
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}

      {showBacklog && (
        <section className="space-y-3 rounded-xl border border-black/6 bg-white p-4 dark:border-white/8 dark:bg-[#232325]">
          <div
            role="button"
            tabIndex={0}
            onClick={() => toggleSection("backlog")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleSection("backlog");
              }
            }}
            className={`flex cursor-pointer items-center justify-between select-none ${
              !collapsedSections["backlog"]
                ? "border-b border-black/5 pb-3 dark:border-white/6"
                : ""
            }`}
          >
            <div className="flex items-center gap-2">
              {collapsedSections["backlog"] ? (
                <IconChevronRight
                  size={16}
                  stroke={1.65}
                  className="h-4 w-4 shrink-0 text-slate-400"
                />
              ) : (
                <IconChevronDown
                  size={16}
                  stroke={1.65}
                  className="h-4 w-4 shrink-0 text-slate-400"
                />
              )}
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Backlog
              </h2>
            </div>
            <span className="shrink-0 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {backlogIssues.length} issues
            </span>
          </div>

          {!collapsedSections["backlog"] && (
            <ul className="divide-y divide-black/5 pt-1 dark:divide-white/6">
              {orderWithSubtasks(backlogIssues).map(
                ({ issue, isNestedChild, subtaskCount, doneSubtaskCount }) => {
                  if (isNestedChild && issue.parentKey && !expandedParents[issue.parentKey]) {
                    return null;
                  }
                  return (
                    <SprintIssueRow
                      key={issue.id}
                      issue={issue}
                      isNestedChild={isNestedChild}
                      subtaskCount={subtaskCount}
                      doneSubtaskCount={doneSubtaskCount}
                      isParentExpanded={Boolean(expandedParents[issue.key])}
                      onToggleSubtasks={toggleParentSubtasks}
                      onSelect={onSelectIssue}
                    />
                  );
                },
              )}
              {backlogIssues.length === 0 && (
                <li className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  Backlog is empty.
                </li>
              )}
            </ul>
          )}
        </section>
      )}
    </div>
  );
});
