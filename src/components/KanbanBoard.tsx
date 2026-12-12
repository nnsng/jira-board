import { useMemo, useRef, useState, type DragEvent } from "react";
import { usePersistedState } from "../hooks/usePersistedState";
import {
  ChevronDown,
  ChevronRight,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
} from "lucide-react";
import type { JiraIssue, JiraStatus } from "../types/jira";
import { IssueCard, isSubtaskIssue } from "./IssueCard";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { StatusBadge, StatusIcon, formatStatusTitleCase } from "./StatusBadge";

export type BoardGroupBy = "story" | "none";

interface KanbanBoardProps {
  projectKey?: string;
  statuses: JiraStatus[];
  issues: JiraIssue[];
  selectedIssueKey?: string | null;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
  onMoveIssue: (issueKey: string, targetStatus: JiraStatus) => void;
}

export function sortStatusesByWorkflow(statuses: JiraStatus[]): JiraStatus[] {
  const rank = (s: JiraStatus): number => {
    const cat = s.statusCategory.toLowerCase();
    if (cat === "to do" || cat === "new") return 0;
    if (cat === "done" || cat === "complete") return 2;
    return 1; // In Progress / Indeterminate
  };
  return [...statuses].sort((a, b) => rank(a) - rank(b));
}

interface StorySwimlane {
  id: string;
  parent?: JiraIssue;
  parentStatus?: JiraStatus;
  parentIssueType?: JiraIssue["issueType"];
  title: string;
  items: JiraIssue[];
  doneCount: number;
}

export function buildStorySwimlanes(issues: JiraIssue[]): {
  swimlanes: StorySwimlane[];
  standalone: JiraIssue[];
} {
  const byKey = new Map<string, JiraIssue>();
  for (const issue of issues) {
    byKey.set(issue.key, issue);
  }

  const childrenByParent = new Map<string, JiraIssue[]>();
  for (const issue of issues) {
    if (isSubtaskIssue(issue) && issue.parentKey) {
      const list = childrenByParent.get(issue.parentKey);
      if (list) list.push(issue);
      else childrenByParent.set(issue.parentKey, [issue]);
    }
  }

  const swimlanes: StorySwimlane[] = [];
  const standalone: JiraIssue[] = [];
  const consumedParentKeys = new Set<string>();

  for (const issue of issues) {
    if (isSubtaskIssue(issue)) {
      continue;
    }
    const children = childrenByParent.get(issue.key);
    if (children && children.length > 0) {
      consumedParentKeys.add(issue.key);
      const doneCount = children.filter(
        (c) => c.status.statusCategory.toLowerCase() === "done",
      ).length;
      swimlanes.push({
        id: issue.key,
        parent: issue,
        parentStatus: issue.status,
        parentIssueType: issue.issueType,
        title: issue.summary,
        items: children,
        doneCount,
      });
    } else {
      standalone.push(issue);
    }
  }

  // Subtasks whose parent isn't in the current filtered list
  for (const [parentKey, children] of childrenByParent.entries()) {
    if (consumedParentKeys.has(parentKey)) continue;
    const doneCount = children.filter(
      (c) => c.status.statusCategory.toLowerCase() === "done",
    ).length;
    const resolvedParent = byKey.get(parentKey);
    swimlanes.push({
      id: parentKey,
      parent: resolvedParent,
      parentStatus: resolvedParent?.status ?? children[0]?.parentStatus,
      parentIssueType:
        resolvedParent?.issueType ?? children[0]?.parentIssueType,
      title: children[0]?.parentSummary ?? parentKey,
      items: children,
      doneCount,
    });
  }

  return { swimlanes, standalone };
}

export function KanbanBoard({
  projectKey,
  statuses,
  issues,
  selectedIssueKey,
  onSelectIssue,
  onMoveIssue,
}: KanbanBoardProps) {
  const [groupBy, setGroupBy] = usePersistedState<BoardGroupBy>(
    projectKey ? `jiraboard:board:groupBy:${projectKey}` : null,
    "story",
  );
  const [collapsedLanes, setCollapsedLanes] = usePersistedState<
    Record<string, boolean>
  >(
    projectKey ? `jiraboard:board:collapsedLanes:${projectKey}` : null,
    {},
  );
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const draggingIssueRef = useRef<{ key: string; statusId: string } | null>(
    null,
  );

  const orderedStatuses = useMemo(
    () => sortStatusesByWorkflow(statuses),
    [statuses],
  );

  const { swimlanes, standalone } = useMemo(
    () => buildStorySwimlanes(issues),
    [issues],
  );

  function toggleLane(laneId: string) {
    setCollapsedLanes((prev) => ({ ...prev, [laneId]: !prev[laneId] }));
  }

  const allLaneIds = useMemo(() => {
    const ids = swimlanes.map((l) => l.id);
    if (standalone.length > 0) ids.push("__other__");
    return ids;
  }, [swimlanes, standalone.length]);

  const allCollapsed =
    allLaneIds.length > 0 && allLaneIds.every((id) => Boolean(collapsedLanes[id]));

  function handleToggleAllLanes() {
    if (allCollapsed) {
      setCollapsedLanes({});
    } else {
      const next: Record<string, boolean> = {};
      for (const id of allLaneIds) next[id] = true;
      setCollapsedLanes(next);
    }
  }

  function handleDragStart(e: DragEvent<HTMLDivElement>, issue: JiraIssue) {
    draggingIssueRef.current = { key: issue.key, statusId: issue.status.id };
    e.dataTransfer.setData("text/plain", issue.key);
    e.dataTransfer.setData("application/x-jira-status-id", issue.status.id);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragEnd() {
    draggingIssueRef.current = null;
    setDragOverTarget(null);
  }

  function handleDrop(
    e: DragEvent<HTMLElement>,
    targetStatus: JiraStatus,
  ) {
    e.preventDefault();
    setDragOverTarget(null);
    const issueKey =
      e.dataTransfer.getData("text/plain") || draggingIssueRef.current?.key;
    const sourceStatusId =
      e.dataTransfer.getData("application/x-jira-status-id") ||
      draggingIssueRef.current?.statusId;
    draggingIssueRef.current = null;
    if (!issueKey || sourceStatusId === targetStatus.id) return;
    onMoveIssue(issueKey, targetStatus);
  }

  function renderColumnsRow(rowIssues: JiraIssue[], laneId: string) {
    const byStatusId = new Map<string, JiraIssue[]>();
    for (const s of orderedStatuses) {
      byStatusId.set(s.id, []);
    }
    for (const issue of rowIssues) {
      const bucket = byStatusId.get(issue.status.id);
      if (bucket) bucket.push(issue);
      else byStatusId.set(issue.status.id, [issue]);
    }

    return (
      <div className="flex gap-3 min-w-max">
        {orderedStatuses.map((status) => {
          const columnIssues = byStatusId.get(status.id) ?? [];
          const dropKey = `${laneId}:${status.id}`;
          const isOver = dragOverTarget === dropKey;

          return (
            <section
              key={dropKey}
              data-testid={
                groupBy === "none"
                  ? `kanban-column-${status.id}`
                  : `kanban-cell-${laneId}-${status.id}`
              }
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverTarget !== dropKey) setDragOverTarget(dropKey);
              }}
              onDragLeave={(e) => {
                if (
                  dragOverTarget === dropKey &&
                  !e.currentTarget.contains(e.relatedTarget as Node | null)
                ) {
                  setDragOverTarget(null);
                }
              }}
              onDrop={(e) => handleDrop(e, status)}
              className={`w-72 shrink-0 flex flex-col rounded-xl border transition-colors ${
                isOver
                  ? "border-brand-500 bg-brand-50/50 dark:bg-brand-950/20"
                  : "border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50"
              }`}
            >
              {groupBy === "none" && (
                <header className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <StatusIcon status={status} />
                    <h3 className="text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-300 truncate">
                      {formatStatusTitleCase(status.name)}
                    </h3>
                  </div>
                  <span className="rounded-full bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    {columnIssues.length}
                  </span>
                </header>
              )}

              <div className="flex-1 p-2 space-y-2 min-h-[56px]">
                {columnIssues.map((issue) => (
                  <IssueCard
                    key={issue.id}
                    issue={issue}
                    selected={selectedIssueKey === issue.key}
                    onSelect={onSelectIssue}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                ))}
                {groupBy === "none" && columnIssues.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No issues
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/40 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Group by
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setGroupBy("story")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                  groupBy === "story"
                    ? "bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Story
              </button>
              <button
                type="button"
                onClick={() => setGroupBy("none")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                  groupBy === "none"
                    ? "bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                None
              </button>
            </div>
          </div>

          {groupBy === "story" && allLaneIds.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAllLanes}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {allCollapsed ? (
                <>
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                  <span>Expand all</span>
                </>
              ) : (
                <>
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                  <span>Collapse all</span>
                </>
              )}
            </button>
          )}
        </div>
        <span className="text-slate-400">
          {groupBy === "story"
            ? `${swimlanes.length} stories · ${standalone.length} standalone`
            : `${issues.length} issues`}
        </span>
      </div>

      <div
        className={`[container-type:inline-size] flex-1 overflow-auto px-4 pb-4 ${
          groupBy === "none" ? "pt-4" : "pt-0"
        }`}
      >
        {groupBy === "none" ? (
          renderColumnsRow(issues, "flat")
        ) : (
          <div className="space-y-4 min-w-max">
            {/* Sticky column headers for swimlane mode */}
            <div className="sticky top-0 z-10 flex gap-3 bg-slate-50 dark:bg-slate-950 pt-3 pb-2.5 border-b border-slate-200/80 dark:border-slate-800/80">
              {orderedStatuses.map((status) => (
                <div
                  key={`header-${status.id}`}
                  className="w-72 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <StatusIcon status={status} />
                    <span className="text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-300 truncate">
                      {formatStatusTitleCase(status.name)}
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    {issues.filter((i) => i.status.id === status.id).length}
                  </span>
                </div>
              ))}
            </div>

            {swimlanes.map((lane) => {
              const isCollapsed = Boolean(collapsedLanes[lane.id]);
              return (
                <div key={lane.id} className="space-y-2">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleLane(lane.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleLane(lane.id);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <div className="sticky left-0 z-[5] w-[calc(100cqw-2.5rem)] flex items-center gap-2.5 px-3 py-2">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      <IssueTypeIcon
                        issueType={
                          lane.parentIssueType ?? { id: "story", name: "Story" }
                        }
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectIssue(lane.id, e.ctrlKey);
                        }}
                        className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                      >
                        {lane.id}
                      </button>
                      <span className="text-sm font-medium truncate">
                        {lane.title}
                      </span>
                      {lane.parentStatus && (
                        <StatusBadge status={lane.parentStatus} />
                      )}
                      {(() => {
                        const allDone = lane.doneCount === lane.items.length;
                        const pct =
                          lane.items.length > 0
                            ? lane.doneCount / lane.items.length
                            : 0;
                        const r = 4.5;
                        const c = 2 * Math.PI * r;
                        return (
                          <span
                            title={`${lane.doneCount}/${lane.items.length} subtasks done`}
                            className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                              allDone
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {allDone ? (
                              <Check className="h-3 w-3 shrink-0" />
                            ) : (
                              <svg
                                viewBox="0 0 12 12"
                                className="h-3 w-3 shrink-0 -rotate-90"
                              >
                                <circle
                                  cx="6"
                                  cy="6"
                                  r={r}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeOpacity="0.25"
                                  strokeWidth="1.75"
                                />
                                <circle
                                  cx="6"
                                  cy="6"
                                  r={r}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.75"
                                  strokeDasharray={c}
                                  strokeDashoffset={c * (1 - pct)}
                                  strokeLinecap="round"
                                />
                              </svg>
                            )}
                            <span>
                              {lane.doneCount}/{lane.items.length}
                            </span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {!isCollapsed && renderColumnsRow(lane.items, lane.id)}
                </div>
              );
            })}

            {standalone.length > 0 && (
              <div className="space-y-2">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleLane("__other__")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleLane("__other__");
                    }
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <div className="sticky left-0 z-[5] w-[calc(100cqw-2.5rem)] flex items-center gap-2.5 px-3 py-2">
                    {collapsedLanes["__other__"] ? (
                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Other Issues
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {standalone.length} issues
                    </span>
                  </div>
                </div>

                {!collapsedLanes["__other__"] &&
                  renderColumnsRow(standalone, "__other__")}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
