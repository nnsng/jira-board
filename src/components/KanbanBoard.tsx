import { useMemo, useRef, useState, type DragEvent } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { JiraIssue, JiraStatus } from "../types/jira";
import { IssueCard, isSubtaskIssue } from "./IssueCard";

export type BoardGroupBy = "story" | "none";

interface KanbanBoardProps {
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
    swimlanes.push({
      id: parentKey,
      parent: byKey.get(parentKey),
      title: children[0]?.parentSummary ?? parentKey,
      items: children,
      doneCount,
    });
  }

  return { swimlanes, standalone };
}

export function KanbanBoard({
  statuses,
  issues,
  selectedIssueKey,
  onSelectIssue,
  onMoveIssue,
}: KanbanBoardProps) {
  const [groupBy, setGroupBy] = useState<BoardGroupBy>("story");
  const [collapsedLanes, setCollapsedLanes] = useState<Record<string, boolean>>(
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
                  ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20"
                  : "border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50"
              }`}
            >
              {groupBy === "none" && (
                <header className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300 truncate">
                    {status.name}
                  </h3>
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
      <div className="shrink-0 px-4 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/40 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-500">Group by:</span>
          <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setGroupBy("story")}
              className={`rounded px-2 py-0.5 font-medium ${
                groupBy === "story"
                  ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Story
            </button>
            <button
              type="button"
              onClick={() => setGroupBy("none")}
              className={`rounded px-2 py-0.5 font-medium ${
                groupBy === "none"
                  ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              None
            </button>
          </div>
        </div>
        <span className="text-slate-400">
          {groupBy === "story"
            ? `${swimlanes.length} stories · ${standalone.length} standalone`
            : `${issues.length} issues`}
        </span>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {groupBy === "none" ? (
          renderColumnsRow(issues, "flat")
        ) : (
          <div className="space-y-4 min-w-max">
            {/* Sticky column headers for swimlane mode */}
            <div className="sticky top-0 z-10 flex gap-3 bg-slate-50/95 dark:bg-slate-950/95 pb-2 backdrop-blur-xs">
              {orderedStatuses.map((status) => (
                <div
                  key={`header-${status.id}`}
                  className="w-72 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 flex items-center justify-between"
                >
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300 truncate">
                    {status.name}
                  </span>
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
                    className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectIssue(lane.id, e.ctrlKey);
                      }}
                      className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      {lane.id}
                    </button>
                    <span className="text-sm font-medium truncate">
                      {lane.title}
                    </span>
                    {lane.parent && (
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                        {lane.parent.status.name}
                      </span>
                    )}
                    <span className="ml-auto text-xs text-slate-500 whitespace-nowrap">
                      {lane.doneCount}/{lane.items.length} subtasks done
                    </span>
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
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  {collapsedLanes["__other__"] ? (
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Other Issues
                  </span>
                  <span className="ml-auto text-xs text-slate-500">
                    {standalone.length} issues
                  </span>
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
