import { useMemo } from "react";
import { usePersistedState } from "../hooks/usePersistedState";
import { Calendar, ChevronDown, ChevronRight } from "lucide-react";
import type { JiraIssue, JiraSprint } from "../types/jira";
import { isDoneStatus } from "../lib/status";
import { formatDisplayDate } from "../lib/worklog";
import { IssueListRow } from "./IssueListRow";
import { orderWithSubtasks } from "./ListView";
import { UserAvatar } from "./UserAvatar";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";

interface SprintBacklogViewProps {
  projectKey?: string;
  sprints?: JiraSprint[];
  activeSprint?: JiraSprint | null;
  selectedSprintId?: string;
  issues: JiraIssue[];
  selectedIssueKey?: string | null;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
}

export function calculateSprintProgress(sprintIssues: JiraIssue[]) {
  const totalIssues = sprintIssues.length;
  const doneIssues = sprintIssues.filter((i) => isDoneStatus(i.status)).length;
  const totalPoints = sprintIssues.reduce(
    (sum, i) => sum + (i.storyPoints ?? 0),
    0,
  );
  const donePoints = sprintIssues
    .filter((i) => isDoneStatus(i.status))
    .reduce((sum, i) => sum + (i.storyPoints ?? 0), 0);

  const percentDone =
    totalIssues > 0 ? Math.round((doneIssues / totalIssues) * 100) : 0;

  return { totalIssues, doneIssues, totalPoints, donePoints, percentDone };
}

function SprintIssueRow({
  issue,
  isNestedChild,
  subtaskCount,
  doneSubtaskCount,
  isParentExpanded,
  onToggleSubtasks,
  selected,
  onSelect,
}: {
  issue: JiraIssue;
  isNestedChild: boolean;
  subtaskCount: number;
  doneSubtaskCount: number;
  isParentExpanded: boolean;
  onToggleSubtasks: (parentKey: string) => void;
  selected: boolean;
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
      selected={selected}
      onSelect={onSelect}
      hideWorklog
      className="rounded-md"
      assigneeSlot={
        <div className="w-8 flex items-center justify-center">
          <UserAvatar user={issue.assignee} sizeClass="h-6 w-6" />
        </div>
      }
    />
  );
}

export function SprintBacklogView({
  projectKey,
  sprints = [],
  activeSprint,
  selectedSprintId = "",
  issues,
  selectedIssueKey,
  onSelectIssue,
}: SprintBacklogViewProps) {
  const [collapsedSections, setCollapsedSections] = usePersistedState<
    Record<string, boolean>
  >(
    projectKey ? `jiraboard:sprint:collapsedSections:${projectKey}` : null,
    {},
  );
  const [expandedParents, setExpandedParents] = usePersistedState<
    Record<string, boolean>
  >(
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
        s.state.toLowerCase() === "active"
          ? 0
          : s.state.toLowerCase() === "future"
            ? 1
            : 2;
      return rank(a) - rank(b) || a.id - b.id;
    });

    if (selectedSprintId === "__backlog__") {
      sprintList = [];
    } else if (selectedSprintId) {
      sprintList = sprintList.filter(
        (s) => String(s.id) === selectedSprintId,
      );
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
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {sprintGroups.map(({ sprint, items }) => {
        const sectionKey = `sprint-${sprint.id}`;
        const isCollapsed = Boolean(collapsedSections[sectionKey]);
        const progress = calculateSprintProgress(items);

        return (
          <section
            key={sectionKey}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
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
              className={`flex items-center justify-between gap-3 cursor-pointer select-none ${
                !isCollapsed
                  ? "pb-3 border-b border-slate-100 dark:border-slate-800"
                  : ""
              }`}
            >
              <div className="flex-1 flex items-center gap-2.5 min-w-0">
                {isCollapsed ? (
                  <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                )}
                <div className="flex items-center gap-2.5 min-w-0">
                  <h2 className="text-base font-semibold truncate min-w-0 text-slate-800 dark:text-slate-100">
                    {sprint.name}
                  </h2>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${
                      sprint.state.toLowerCase() === "active"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {sprint.state}
                  </span>
                  {(sprint.startDate || sprint.endDate) && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      {sprint.startDate
                        ? formatDisplayDate(sprint.startDate.slice(0, 10))
                        : "?"}{" "}
                      →{" "}
                      {sprint.endDate
                        ? formatDisplayDate(sprint.endDate.slice(0, 10))
                        : "?"}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                <SubtaskProgressPill
                  doneCount={progress.doneIssues}
                  totalCount={progress.totalIssues}
                  title={`${progress.doneIssues}/${progress.totalIssues} issues done (${progress.percentDone}%)`}
                />
              </div>
            </div>

            {!isCollapsed && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
                {orderWithSubtasks(items).map(
                  ({
                    issue,
                    isNestedChild,
                    subtaskCount,
                    doneSubtaskCount,
                  }) => {
                    if (
                      isNestedChild &&
                      issue.parentKey &&
                      !expandedParents[issue.parentKey]
                    ) {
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
                        selected={selectedIssueKey === issue.key}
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
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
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
            className={`flex items-center justify-between cursor-pointer select-none ${
              !collapsedSections["backlog"]
                ? "pb-3 border-b border-slate-100 dark:border-slate-800"
                : ""
            }`}
          >
            <div className="flex items-center gap-2">
              {collapsedSections["backlog"] ? (
                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
              )}
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Backlog
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {backlogIssues.length} issues
            </span>
          </div>

          {!collapsedSections["backlog"] && (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
              {orderWithSubtasks(backlogIssues).map(
                ({
                  issue,
                  isNestedChild,
                  subtaskCount,
                  doneSubtaskCount,
                }) => {
                  if (
                    isNestedChild &&
                    issue.parentKey &&
                    !expandedParents[issue.parentKey]
                  ) {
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
                      selected={selectedIssueKey === issue.key}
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
}
