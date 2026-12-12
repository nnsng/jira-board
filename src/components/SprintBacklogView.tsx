import { useMemo } from "react";
import { Calendar, CornerDownRight } from "lucide-react";
import type { JiraIssue, JiraSprint } from "../types/jira";
import { orderWithSubtasks } from "./ListView";

interface SprintBacklogViewProps {
  activeSprint?: JiraSprint | null;
  issues: JiraIssue[];
  selectedIssueKey?: string | null;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
}

export function calculateSprintProgress(sprintIssues: JiraIssue[]) {
  const totalIssues = sprintIssues.length;
  const doneIssues = sprintIssues.filter(
    (i) => i.status.statusCategory.toLowerCase() === "done",
  ).length;
  const totalPoints = sprintIssues.reduce(
    (sum, i) => sum + (i.storyPoints ?? 0),
    0,
  );
  const donePoints = sprintIssues
    .filter((i) => i.status.statusCategory.toLowerCase() === "done")
    .reduce((sum, i) => sum + (i.storyPoints ?? 0), 0);

  const percentDone =
    totalIssues > 0 ? Math.round((doneIssues / totalIssues) * 100) : 0;

  return { totalIssues, doneIssues, totalPoints, donePoints, percentDone };
}

export function SprintBacklogView({
  activeSprint,
  issues,
  selectedIssueKey,
  onSelectIssue,
}: SprintBacklogViewProps) {
  const { sprintIssues, backlogIssues } = useMemo(() => {
    const inSprint: JiraIssue[] = [];
    const inBacklog: JiraIssue[] = [];

    for (const issue of issues) {
      if (activeSprint && issue.sprint?.id === activeSprint.id) {
        inSprint.push(issue);
      } else if (!issue.sprint) {
        inBacklog.push(issue);
      } else {
        inSprint.push(issue);
      }
    }
    return { sprintIssues: inSprint, backlogIssues: inBacklog };
  }, [issues, activeSprint]);

  const progress = useMemo(
    () => calculateSprintProgress(sprintIssues),
    [sprintIssues],
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">
              {activeSprint ? activeSprint.name : "Active Sprint"}
            </h2>
            {activeSprint && (activeSprint.startDate || activeSprint.endDate) && (
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                {activeSprint.startDate?.slice(0, 10) ?? "?"} →{" "}
                {activeSprint.endDate?.slice(0, 10) ?? "?"}
              </p>
            )}
          </div>

          <div className="text-right text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
            <div>
              <strong>{progress.percentDone}%</strong> Done ({progress.doneIssues}/
              {progress.totalIssues} issues)
            </div>
            <div>
              Story Points:{" "}
              <strong>
                {progress.donePoints} / {progress.totalPoints}
              </strong>
            </div>
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={progress.percentDone}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
        >
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${progress.percentDone}%` }}
          />
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
          {orderWithSubtasks(sprintIssues).map(({ issue, isNestedChild }) => {
            const isSubtask =
              Boolean(issue.issueType?.subtask) ||
              (issue.issueType?.name.toLowerCase().includes("sub-task") ?? false);
            return (
              <li
                key={issue.id}
                onClick={(e) => onSelectIssue(issue.key, e.ctrlKey)}
                className={`py-2 pr-2 rounded-md flex items-center justify-between gap-4 text-sm cursor-pointer ${
                  isNestedChild ? "pl-8 bg-slate-50/50 dark:bg-slate-900/40" : "pl-2"
                } ${
                  selectedIssueKey === issue.key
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
                  <span className="truncate">{issue.summary}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-xs">
                  {issue.storyPoints !== undefined && (
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5">
                      {issue.storyPoints} pts
                    </span>
                  )}
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-medium">
                    {issue.status.name}
                  </span>
                </div>
              </li>
            );
          })}
          {sprintIssues.length === 0 && (
            <li className="py-6 text-center text-xs text-slate-500">
              No issues in the active sprint.
            </li>
          )}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Backlog</h3>
          <span className="text-xs text-slate-500">
            {backlogIssues.length} issues
          </span>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {backlogIssues.map((issue) => (
            <li
              key={issue.id}
              onClick={(e) => onSelectIssue(issue.key, e.ctrlKey)}
              className={`py-2 px-2 rounded-md flex items-center justify-between gap-4 text-sm cursor-pointer ${
                selectedIssueKey === issue.key
                  ? "bg-blue-50/70 dark:bg-blue-950/30"
                  : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-xs text-slate-500 w-24 shrink-0">
                  {issue.key}
                </span>
                <span className="truncate">{issue.summary}</span>
              </div>
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium shrink-0">
                {issue.status.name}
              </span>
            </li>
          ))}
          {backlogIssues.length === 0 && (
            <li className="py-6 text-center text-xs text-slate-500">
              Backlog is empty.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
