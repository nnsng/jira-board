import {
  IconChevronDown,
  IconChevronRight,
  IconArrowsMinimize,
  IconArrowsMaximize,
  IconLayoutRows,
} from "@tabler/icons-react";
import { memo, useMemo, useRef, useState, type DragEvent } from "react";

import { usePersistedState } from "../hooks/usePersistedState";
import { sortSubtasksByParentOrder } from "../lib/issue";
import { isModKey } from "../lib/platform";
import { isDoneStatus, sortStatusesByWorkflow } from "../lib/status";
import type { JiraIssue, JiraStatus } from "../types/jira";
import { IssueCard, isSubtaskIssue } from "./IssueCard";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { StatusBadge, StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";

export type BoardGroupBy = "story" | "none";

interface KanbanBoardProps {
  projectKey?: string;
  statuses: JiraStatus[];
  issues: JiraIssue[];
  groupBy?: BoardGroupBy;
  onGroupByChange?: (next: BoardGroupBy) => void;
  collapsedLanes?: Record<string, boolean>;
  onCollapsedLanesChange?: (
    next: Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>),
  ) => void;
  hideToolbar?: boolean;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
  onMoveIssue: (issueKey: string, targetStatus: JiraStatus) => void;
}

export function isLaneAllDone(lane: { items: JiraIssue[]; doneCount: number }): boolean {
  return lane.items.length > 0 && lane.doneCount === lane.items.length;
}

export { sortStatusesByWorkflow };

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
      const doneCount = children.filter((c) => isDoneStatus(c.status)).length;
      swimlanes.push({
        id: issue.key,
        parent: issue,
        parentStatus: issue.status,
        parentIssueType: issue.issueType,
        title: issue.summary,
        items: sortSubtasksByParentOrder(children, issue.subtaskKeys),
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
      parentIssueType: resolvedParent?.issueType ?? children[0]?.parentIssueType,
      title: children[0]?.parentSummary ?? parentKey,
      items: children,
      doneCount,
    });
  }

  return { swimlanes, standalone };
}

interface KanbanColumnsRowProps {
  rowIssues: JiraIssue[];
  laneId: string;
  orderedStatuses: JiraStatus[];
  groupBy: BoardGroupBy;
  dragOverTarget: string | null;
  onDragOverTargetChange: (next: string | null) => void;
  onDropStatus: (e: DragEvent<HTMLElement>, targetStatus: JiraStatus) => void;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
  onDragStart: (e: DragEvent<HTMLDivElement>, issue: JiraIssue) => void;
  onDragEnd: () => void;
}

function KanbanColumnsRow({
  rowIssues,
  laneId,
  orderedStatuses,
  groupBy,
  dragOverTarget,
  onDragOverTargetChange,
  onDropStatus,
  onSelectIssue,
  onDragStart,
  onDragEnd,
}: KanbanColumnsRowProps) {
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
      className={`grid w-full gap-3 ${groupBy === "none" ? "flex-1" : ""}`}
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
              if (dragOverTarget !== dropKey) onDragOverTargetChange(dropKey);
            }}
            onDragLeave={(e) => {
              if (
                dragOverTarget === dropKey &&
                !e.currentTarget.contains(e.relatedTarget as Node | null)
              ) {
                onDragOverTargetChange(null);
              }
            }}
            onDrop={(e) => onDropStatus(e, status)}
            className={`flex min-w-0 flex-col border transition-colors ${
              groupBy === "none" ? "rounded-b-xl border-t-0" : "rounded-xl"
            } ${
              isOver
                ? "border-dashed border-brand-500 bg-brand-500/6 dark:bg-brand-400/10"
                : "border-transparent bg-black/3 dark:bg-white/3"
            }`}
          >
            <div className="min-h-14 flex-1 space-y-2 p-2">
              {columnIssues.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  showParentTag={groupBy === "none"}
                  onSelect={onSelectIssue}
                  onDragStart={onDragStart}
                  onDragEnd={onDragEnd}
                />
              ))}
              {groupBy === "none" && columnIssues.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">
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

export const KanbanBoard = memo(function KanbanBoard({
  projectKey,
  statuses,
  issues,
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
  >(projectKey ? `jiraboard:board:collapsedLanes:${projectKey}` : null, {});
  const groupBy = controlledGroupBy ?? internalGroupBy;
  const setGroupBy = onGroupByChange ?? setInternalGroupBy;
  const collapsedLanes = controlledCollapsedLanes ?? internalCollapsedLanes;
  const setCollapsedLanes = onCollapsedLanesChange ?? setInternalCollapsedLanes;
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const draggingIssueRef = useRef<{ key: string; statusId: string } | null>(null);

  const orderedStatuses = useMemo(() => sortStatusesByWorkflow(statuses), [statuses]);

  const { swimlanes, standalone } = useMemo(() => buildStorySwimlanes(issues), [issues]);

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
    allLaneIds.every((id) => collapsedLanes[id] ?? allDoneById.get(id) ?? false);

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

  function handleDrop(e: DragEvent<HTMLElement>, targetStatus: JiraStatus) {
    e.preventDefault();
    setDragOverTarget(null);
    const issueKey = e.dataTransfer.getData("text/plain") || draggingIssueRef.current?.key;
    const sourceStatusId =
      e.dataTransfer.getData("application/x-jira-status-id") || draggingIssueRef.current?.statusId;
    draggingIssueRef.current = null;
    if (!issueKey || sourceStatusId === targetStatus.id) return;
    onMoveIssue(issueKey, targetStatus);
  }

  const rowProps = {
    orderedStatuses,
    groupBy,
    dragOverTarget,
    onDragOverTargetChange: setDragOverTarget,
    onDropStatus: handleDrop,
    onSelectIssue,
    onDragStart: handleDragStart,
    onDragEnd: handleDragEnd,
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden select-none">
      {!hideToolbar && (
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white/70 px-4 py-2 text-sm dark:border-slate-800 dark:bg-slate-900/40">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-pressed={groupBy === "story"}
              onClick={() => setGroupBy(groupBy === "story" ? "none" : "story")}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition-colors ${
                groupBy === "story"
                  ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-900"
              }`}
            >
              <IconLayoutRows size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0" />
              <span>By Story</span>
            </button>

            {groupBy === "story" && allLaneIds.length > 0 && (
              <button
                type="button"
                onClick={handleToggleAllLanes}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                {allCollapsed ? (
                  <>
                    <IconArrowsMaximize size={14} stroke={1.65} className="h-3.5 w-3.5" />
                    <span>Expand all</span>
                  </>
                ) : (
                  <>
                    <IconArrowsMinimize size={14} stroke={1.65} className="h-3.5 w-3.5" />
                    <span>Collapse all</span>
                  </>
                )}
              </button>
            )}
          </div>
          <span className="text-slate-400 dark:text-slate-500">
            {groupBy === "story"
              ? `${swimlanes.length} stories${
                  standalone.length > 0 ? ` · ${standalone.length} standalone` : ""
                }`
              : `${issues.length} issues`}
          </span>
        </div>
      )}

      <div className="[container-type:inline-size] flex-1 overflow-auto bg-[#f7f7f9] px-4 pt-0 pb-4 dark:bg-[#1c1c1e]">
        <div
          className={groupBy === "none" ? "flex min-h-full flex-col" : "space-y-4"}
          style={{
            minWidth: `max(100%, ${orderedStatuses.length * 272}px)`,
          }}
        >
          {groupBy === "none" ? (
            <div
              className="sticky top-0 z-10 grid w-full gap-3 bg-[#f7f7f9] pt-3 dark:bg-[#1c1c1e]"
              style={{
                gridTemplateColumns: `repeat(${Math.max(orderedStatuses.length, 1)}, minmax(0, 1fr))`,
              }}
            >
              {orderedStatuses.map((status) => (
                <div
                  key={`header-${status.id}`}
                  className="rounded-t-xl bg-[#efeff2] p-1.5 pb-0 dark:bg-[#242427]"
                >
                  <header className="flex items-center justify-between gap-2 rounded-lg border border-black/5 bg-white/95 px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-white/6 dark:bg-[#2c2c2f]">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusIcon status={status} className="h-4 w-4 shrink-0" />
                      <h3 className="truncate text-sm font-medium tracking-tight text-black/85 dark:text-white/90">
                        {formatStatusTitleCase(status.name)}
                      </h3>
                    </div>
                    <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-medium text-black/60 tabular-nums dark:bg-white/8 dark:text-white/65">
                      {issues.filter((i) => i.status.id === status.id).length}
                    </span>
                  </header>
                </div>
              ))}
            </div>
          ) : (
            <div
              className="sticky top-0 z-10 grid w-full gap-3 border-b border-black/5 bg-[#f7f7f9] pt-3 pb-2.5 dark:border-white/6 dark:bg-[#1c1c1e]"
              style={{
                gridTemplateColumns: `repeat(${Math.max(orderedStatuses.length, 1)}, minmax(0, 1fr))`,
              }}
            >
              {orderedStatuses.map((status) => (
                <div
                  key={`header-${status.id}`}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-black/5 bg-white/90 px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-white/6 dark:bg-white/6"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <StatusIcon status={status} className="h-4 w-4 shrink-0" />
                    <span className="truncate text-sm font-medium tracking-tight text-black/85 dark:text-white/90">
                      {formatStatusTitleCase(status.name)}
                    </span>
                  </div>
                  <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-medium text-black/60 tabular-nums dark:bg-white/8 dark:text-white/65">
                    {issues.filter((i) => i.status.id === status.id).length}
                  </span>
                </div>
              ))}
            </div>
          )}

          {groupBy === "none" ? (
            <KanbanColumnsRow rowIssues={issues} laneId="flat" {...rowProps} />
          ) : (
            <>
              {swimlanes.map((lane) => {
                const isCollapsed = collapsedLanes[lane.id] ?? isLaneAllDone(lane);
                return (
                  <div key={lane.id} className="space-y-2">
                    <div
                      onClick={(e) => onSelectIssue(lane.id, isModKey(e))}
                      data-issue-key={lane.parent ? lane.id : undefined}
                      className="w-full cursor-pointer rounded-lg border border-black/5 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors hover:bg-black/2 dark:border-white/6 dark:bg-[#28282b] dark:hover:bg-white/3"
                    >
                      <div className="sticky left-0 z-[5] flex w-[calc(100cqw-2.5rem)] items-center gap-2.5 px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLane(lane.id, isCollapsed);
                          }}
                          title={isCollapsed ? "Show subtasks" : "Hide subtasks"}
                          aria-label={`Toggle subtasks for ${lane.id}`}
                          className="inline-flex shrink-0 items-center justify-center rounded p-1 text-black/40 transition-colors hover:text-black/75 dark:text-white/40 dark:hover:text-white/80"
                        >
                          {isCollapsed ? (
                            <IconChevronRight size={16} stroke={1.65} className="h-4 w-4" />
                          ) : (
                            <IconChevronDown size={16} stroke={1.65} className="h-4 w-4" />
                          )}
                        </button>
                        <IssueTypeIcon
                          issueType={lane.parentIssueType ?? { id: "story", name: "Story" }}
                        />
                        <span className="shrink-0 font-mono text-xs font-medium whitespace-nowrap text-black/45 tabular-nums dark:text-white/45">
                          {lane.id}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-black/90 dark:text-white/90">
                          {lane.title}
                        </span>
                        <div className="flex shrink-0 items-center gap-2.5">
                          {lane.parentStatus && <StatusBadge status={lane.parentStatus} />}
                          <div className="flex w-16 items-center justify-end">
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

                    {!isCollapsed && (
                      <KanbanColumnsRow rowIssues={lane.items} laneId={lane.id} {...rowProps} />
                    )}
                  </div>
                );
              })}

              {standalone.length > 0 && (
                <div className="space-y-2">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleLane("__other__", Boolean(collapsedLanes["__other__"]))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleLane("__other__", Boolean(collapsedLanes["__other__"]));
                      }
                    }}
                    className="w-full cursor-pointer rounded-lg border border-black/5 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors hover:bg-black/2 dark:border-white/6 dark:bg-[#28282b] dark:hover:bg-white/3"
                  >
                    <div className="sticky left-0 z-[5] flex w-[calc(100cqw-2.5rem)] items-center gap-2.5 px-3 py-2">
                      {collapsedLanes["__other__"] ? (
                        <IconChevronRight
                          size={16}
                          stroke={1.65}
                          className="h-4 w-4 shrink-0 text-black/45 dark:text-white/45"
                        />
                      ) : (
                        <IconChevronDown
                          size={16}
                          stroke={1.65}
                          className="h-4 w-4 shrink-0 text-black/45 dark:text-white/45"
                        />
                      )}
                      <span className="text-sm font-medium text-black/80 dark:text-white/85">
                        Other Issues
                      </span>
                      <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-medium text-black/60 tabular-nums dark:bg-white/8 dark:text-white/65">
                        {standalone.length} issues
                      </span>
                    </div>
                  </div>

                  {!collapsedLanes["__other__"] && (
                    <KanbanColumnsRow rowIssues={standalone} laneId="__other__" {...rowProps} />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
});
