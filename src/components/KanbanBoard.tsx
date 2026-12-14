import { useMemo, useRef, useState, type DragEvent } from "react";
import { usePersistedState } from "../hooks/usePersistedState";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Rows3,
} from "lucide-react";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";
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
  groupBy?: BoardGroupBy;
  onGroupByChange?: (next: BoardGroupBy) => void;
  collapsedLanes?: Record<string, boolean>;
  onCollapsedLanesChange?: (
    next:
      | Record<string, boolean>
      | ((prev: Record<string, boolean>) => Record<string, boolean>),
  ) => void;
  hideToolbar?: boolean;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
  onMoveIssue: (issueKey: string, targetStatus: JiraStatus) => void;
}

export function isLaneAllDone(lane: {
  items: JiraIssue[];
  doneCount: number;
}): boolean {
  return lane.items.length > 0 && lane.doneCount === lane.items.length;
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
  groupBy: controlledGroupBy,
  onGroupByChange,
  collapsedLanes: controlledCollapsedLanes,
  onCollapsedLanesChange,
  hideToolbar = false,
  onSelectIssue,
  onMoveIssue,
}: KanbanBoardProps) {
  const [internalGroupBy, setInternalGroupBy] = usePersistedState<BoardGroupBy>(
    projectKey ? `jiraboard:board:groupBy:${projectKey}` : null,
    "story",
  );
  const [internalCollapsedLanes, setInternalCollapsedLanes] = usePersistedState<
    Record<string, boolean>
  >(
    projectKey ? `jiraboard:board:collapsedLanes:${projectKey}` : null,
    {},
  );
  const groupBy = controlledGroupBy ?? internalGroupBy;
  const setGroupBy = onGroupByChange ?? setInternalGroupBy;
  const collapsedLanes = controlledCollapsedLanes ?? internalCollapsedLanes;
  const setCollapsedLanes =
    onCollapsedLanesChange ?? setInternalCollapsedLanes;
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

  function toggleLane(laneId: string, currentCollapsed: boolean) {
    setCollapsedLanes((prev) => ({ ...prev, [laneId]: !currentCollapsed }));
  }

  const allLaneIds = useMemo(() => {
    const ids = swimlanes.map((l) => l.id);
    if (standalone.length > 0) ids.push("__other__");
    return ids;
  }, [swimlanes, standalone.length]);

  const allDoneById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const lane of swimlanes) {
      map.set(lane.id, isLaneAllDone(lane));
    }
    return map;
  }, [swimlanes]);

  const allCollapsed =
    allLaneIds.length > 0 &&
    allLaneIds.every(
      (id) => collapsedLanes[id] ?? (allDoneById.get(id) ?? false),
    );

  function handleToggleAllLanes() {
    const next: Record<string, boolean> = {};
    const targetValue = !allCollapsed;
    for (const id of allLaneIds) next[id] = targetValue;
    setCollapsedLanes(next);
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
      <div
        className={`grid gap-3 w-full ${groupBy === "none" ? "flex-1" : ""}`}
        style={{
          gridTemplateColumns: `repeat(${Math.max(orderedStatuses.length, 1)}, minmax(0, 1fr))`,
        }}
      >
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
              className={`min-w-0 flex flex-col rounded-xl border transition-colors ${
                isOver
                  ? "border-dashed border-brand-500 bg-brand-50/50 dark:bg-brand-950/20"
                  : "border-transparent bg-[#F4F5F7] dark:bg-slate-900/50"
              }`}
            >
              {groupBy === "none" && (
                <header className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <StatusIcon status={status} className="h-4 w-4 shrink-0" />
                    <h3 className="text-sm font-semibold tracking-wide text-slate-800 dark:text-slate-100 truncate">
                      {formatStatusTitleCase(status.name)}
                    </h3>
                  </div>
                  <span className="rounded-full bg-slate-200 dark:bg-slate-800 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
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
                    showParentTag={groupBy === "none"}
                    onSelect={onSelectIssue}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                ))}
                {groupBy === "none" && columnIssues.length === 0 && (
                  <div className="py-8 text-center text-sm text-slate-400">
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
      {!hideToolbar && (
        <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/40 flex items-center justify-between text-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-pressed={groupBy === "story"}
              onClick={() => setGroupBy(groupBy === "story" ? "none" : "story")}
              className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium cursor-pointer transition-colors ${
                groupBy === "story"
                  ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
              }`}
            >
              <Rows3 className="h-3.5 w-3.5 shrink-0" />
              <span>By Story</span>
            </button>

            {groupBy === "story" && allLaneIds.length > 0 && (
              <button
                type="button"
                onClick={handleToggleAllLanes}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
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
              ? `${swimlanes.length} stories${
                  standalone.length > 0 ? ` · ${standalone.length} standalone` : ""
                }`
              : `${issues.length} issues`}
          </span>
        </div>
      )}

      <div
        className={`[container-type:inline-size] flex-1 overflow-auto bg-slate-50 dark:bg-slate-950 px-4 pb-4 ${
          groupBy === "none" ? "pt-4" : "pt-0"
        }`}
      >
        {groupBy === "none" ? (
          <div
            className="min-h-full flex flex-col"
            style={{
              minWidth: `max(100%, ${orderedStatuses.length * 272}px)`,
            }}
          >
            {renderColumnsRow(issues, "flat")}
          </div>
        ) : (
          <div
            className="space-y-4"
            style={{
              minWidth: `max(100%, ${orderedStatuses.length * 272}px)`,
            }}
          >
            {/* Sticky column headers for swimlane mode */}
            <div
              className="sticky top-0 z-10 grid gap-3 w-full bg-slate-50 dark:bg-slate-950 pt-3 pb-2.5 border-b border-slate-200/80 dark:border-slate-800/80"
              style={{
                gridTemplateColumns: `repeat(${Math.max(orderedStatuses.length, 1)}, minmax(0, 1fr))`,
              }}
            >
              {orderedStatuses.map((status) => (
                <div
                  key={`header-${status.id}`}
                  className="min-w-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <StatusIcon status={status} className="h-4 w-4 shrink-0" />
                    <span className="text-sm font-semibold tracking-wide text-slate-800 dark:text-slate-100 truncate">
                      {formatStatusTitleCase(status.name)}
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    {issues.filter((i) => i.status.id === status.id).length}
                  </span>
                </div>
              ))}
            </div>

            {swimlanes.map((lane) => {
              const isCollapsed = collapsedLanes[lane.id] ?? isLaneAllDone(lane);
              const isLaneSelected = selectedIssueKey === lane.id;
              return (
                <div key={lane.id} className="space-y-2">
                  <div
                    onClick={(e) => onSelectIssue(lane.id, e.ctrlKey)}
                    data-issue-key={lane.parent ? lane.id : undefined}
                    className={`w-full rounded-lg border bg-white dark:bg-slate-900 cursor-pointer transition-colors ${
                      isLaneSelected
                        ? "border-brand-500 ring-1 ring-brand-500 bg-brand-50/40 dark:bg-brand-950/20"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="sticky left-0 z-[5] w-[calc(100cqw-2.5rem)] flex items-center gap-2.5 px-3.5 py-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLane(lane.id, isCollapsed);
                        }}
                        title={isCollapsed ? "Show subtasks" : "Hide subtasks"}
                        aria-label={`Toggle subtasks for ${lane.id}`}
                        className="inline-flex items-center justify-center rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 transition-colors"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      <IssueTypeIcon
                        issueType={
                          lane.parentIssueType ?? { id: "story", name: "Story" }
                        }
                      />
                      <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {lane.id}
                      </span>
                      <span className="flex-1 min-w-0 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {lane.title}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {lane.parentStatus && (
                          <StatusBadge status={lane.parentStatus} />
                        )}
                        <div className="w-16 flex items-center justify-end">
                          <SubtaskProgressPill
                            doneCount={lane.doneCount}
                            totalCount={lane.items.length}
                            expanded={!isCollapsed}
                            onClick={() => toggleLane(lane.id, isCollapsed)}
                          />
                        </div>
                      </div>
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
                  onClick={() =>
                    toggleLane("__other__", Boolean(collapsedLanes["__other__"]))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleLane(
                        "__other__",
                        Boolean(collapsedLanes["__other__"]),
                      );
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
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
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
