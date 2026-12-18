import {
  IconBolt,
  IconCategory,
  IconCircleDashed,
  IconCircleDot,
  IconEyeOff,
  IconFlag,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import type { ReactNode } from "react";

import { DEFAULT_FILTERS, type FilterFacets, type IssueFilters } from "../hooks/useIssueFilters";
import { useAssignableUsers } from "../hooks/useIssueQueries";
import { cn } from "../lib/cn";
import type { JiraUser } from "../types/jira";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import type { WorkspaceView } from "./Sidebar";
import { StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { Select, type SelectOption } from "./ui/Select";
import { UserAvatar } from "./UserAvatar";

interface FilterBarProps {
  view: WorkspaceView;
  projectKey?: string;
  filters: IssueFilters;
  facets: FilterFacets;
  currentUser?: JiraUser;
  onChange: (next: IssueFilters) => void;
  rightControls?: ReactNode;
}

interface PageFilterConfig {
  showType: boolean;
  showStatus: boolean;
  showAssignee: boolean;
  showUnassigned: boolean;
  showPriority: boolean;
}

const PAGE_FILTER_CONFIG: Record<WorkspaceView, PageFilterConfig> = {
  board: {
    showType: true,
    showStatus: true,
    showAssignee: true,
    showUnassigned: true,
    showPriority: true,
  },
  "my-issues": {
    showType: true,
    showStatus: true,
    showAssignee: false,
    showUnassigned: false,
    showPriority: true,
  },
  sprint: {
    showType: true,
    showStatus: true,
    showAssignee: true,
    showUnassigned: true,
    showPriority: true,
  },
};

function filterTriggerClass(active: boolean) {
  return cn(
    "shadow-none",
    active
      ? "border-brand-500/20 bg-brand-500/12 text-brand-700 hover:border-brand-500/30 dark:border-brand-400/20 dark:bg-brand-400/15 dark:text-brand-300"
      : "border-transparent bg-black/4 text-black/75 hover:border-transparent hover:bg-black/7 dark:border-transparent dark:bg-white/6 dark:text-white/75 dark:hover:border-transparent dark:hover:bg-white/10",
  );
}

export function FilterBar({
  view,
  projectKey,
  filters,
  facets,
  currentUser,
  onChange,
  rightControls,
}: FilterBarProps) {
  const cfg = PAGE_FILTER_CONFIG[view];
  const { remoteUsers } = useAssignableUsers({
    projectKey,
    query: "",
    enabled: Boolean(projectKey && cfg.showAssignee),
  });

  const mergedAssignees = (() => {
    const byId = new Map<string, JiraUser>();
    for (const u of facets.assignees) byId.set(u.accountId, u);
    for (const u of remoteUsers ?? []) byId.set(u.accountId, u);
    return Array.from(byId.values()).sort((a, b) => a.displayName.localeCompare(b.displayName));
  })();

  const hasStatusFilter = cfg.showStatus && Boolean(filters.statusId);
  const hasAssigneeFilter = cfg.showAssignee && Boolean(filters.assigneeId);
  const hasTypeFilter = cfg.showType && (filters.hideSubtasks || Boolean(filters.issueType));
  const hasPriorityFilter = cfg.showPriority && Boolean(filters.priorityId);
  const hasEpicFilter = Boolean(filters.epicKey);

  const hasActiveFilter =
    Boolean(filters.search) ||
    hasStatusFilter ||
    hasAssigneeFilter ||
    hasTypeFilter ||
    hasPriorityFilter ||
    hasEpicFilter;

  const assigneeOptions: SelectOption[] = [
    {
      value: "",
      label: "All assignees",
      icon: (
        <IconUsers
          size={14}
          stroke={1.65}
          className="h-3.5 w-3.5 text-black/55 dark:text-white/55"
        />
      ),
    },
    ...(cfg.showUnassigned
      ? [
          {
            value: "__unassigned__",
            label: "Unassigned",
            icon: <UserAvatar user={null} sizeClass="h-4 w-4" />,
          },
        ]
      : []),
    ...(currentUser
      ? [
          {
            value: currentUser.accountId,
            label: currentUser.displayName,
            icon: <UserAvatar user={currentUser} sizeClass="h-4 w-4" />,
          },
        ]
      : []),
    ...mergedAssignees
      .filter((u) => !currentUser || u.accountId !== currentUser.accountId)
      .map((user, idx) => ({
        value: user.accountId,
        label: user.displayName,
        icon: <UserAvatar user={user} sizeClass="h-4 w-4" />,
        separatorBefore: idx === 0,
      })),
  ];

  const typeOptions: SelectOption[] = [
    {
      value: "",
      label: "All types",
      icon: (
        <IconCategory
          size={14}
          stroke={1.65}
          className="h-3.5 w-3.5 text-black/55 dark:text-white/55"
        />
      ),
    },
    {
      value: "__hide_subtasks__",
      label: "Hide Sub-tasks",
      icon: (
        <IconEyeOff
          size={14}
          stroke={1.65}
          className="h-3.5 w-3.5 text-black/55 dark:text-white/55"
        />
      ),
      separatorBefore: true,
    },
    ...facets.issueTypes.map((typeName, idx) => ({
      value: typeName,
      label: typeName,
      icon: (
        <IssueTypeIcon
          issueType={{ id: typeName, name: typeName }}
          className="h-3.5 w-3.5 shrink-0"
        />
      ),
      separatorBefore: idx === 0,
    })),
  ];

  const statusOptions: SelectOption[] = [
    {
      value: "",
      label: "All statuses",
      icon: (
        <IconCircleDashed
          size={14}
          stroke={1.65}
          className="h-3.5 w-3.5 text-black/55 dark:text-white/55"
        />
      ),
    },
    {
      value: "__not_done__",
      label: "Hide Done",
      icon: (
        <IconCircleDot
          size={14}
          stroke={1.65}
          className="h-3.5 w-3.5 text-black/55 dark:text-white/55"
        />
      ),
      separatorBefore: true,
    },
    ...facets.statuses.map((s, idx) => ({
      value: s.id,
      label: formatStatusTitleCase(s.name),
      icon: <StatusIcon status={s} className="h-3.5 w-3.5 shrink-0" />,
      separatorBefore: idx === 0,
    })),
  ];

  const priorityOptions: SelectOption[] = [
    {
      value: "",
      label: "All priorities",
      icon: (
        <IconFlag
          size={14}
          stroke={1.65}
          className="h-3.5 w-3.5 text-black/55 dark:text-white/55"
        />
      ),
    },
    ...facets.priorities.map((p, idx) => ({
      value: p.id,
      label: p.name,
      icon: <PriorityBadge priority={p} showLabel={false} />,
      separatorBefore: idx === 0,
    })),
  ];

  const epicOptions: SelectOption[] = [
    {
      value: "",
      label: "All epics",
      icon: (
        <IconBolt
          size={14}
          stroke={1.65}
          className="h-3.5 w-3.5 text-black/55 dark:text-white/55"
        />
      ),
    },
    ...facets.epics.map((epic, idx) => ({
      value: epic.key,
      label: epic.summary || epic.key,
      keywords: epic.key,
      icon: <IconBolt size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0 text-violet-500" />,
      separatorBefore: idx === 0,
    })),
  ];

  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-black/5 bg-[#fafafa]/70 px-4 py-2 select-none dark:border-white/5 dark:bg-white/2">
      {/* Left: Single-row horizontally scrollable filter strip */}
      <div className="relative flex min-w-0 flex-1 items-center">
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pr-5">
          {cfg.showAssignee && (
            <Select
              ariaLabel="Assignee filter"
              value={filters.assigneeId}
              options={assigneeOptions}
              placeholder="Assignee"
              showPlaceholderWhenEmpty
              placeholderIcon={
                <IconUsers
                  size={14}
                  stroke={1.65}
                  className="h-3.5 w-3.5 shrink-0 text-black/55 dark:text-white/55"
                />
              }
              searchable
              searchPlaceholder="Search assignee..."
              emptyMessage="No matching assignees"
              onChange={(assigneeId) => onChange({ ...filters, assigneeId })}
              className="shrink-0"
              triggerClassName={filterTriggerClass(hasAssigneeFilter)}
              menuClassName="w-60"
            />
          )}

          {cfg.showType && (
            <Select
              ariaLabel="Type filter"
              value={filters.hideSubtasks ? "__hide_subtasks__" : filters.issueType}
              options={typeOptions}
              placeholder="Type"
              showPlaceholderWhenEmpty
              placeholderIcon={
                <IconCategory
                  size={14}
                  stroke={1.65}
                  className="h-3.5 w-3.5 shrink-0 text-black/55 dark:text-white/55"
                />
              }
              onChange={(val) => {
                if (val === "__hide_subtasks__") {
                  onChange({ ...filters, hideSubtasks: true, issueType: "" });
                } else {
                  onChange({ ...filters, hideSubtasks: false, issueType: val });
                }
              }}
              className="shrink-0"
              triggerClassName={filterTriggerClass(hasTypeFilter)}
            />
          )}

          {cfg.showStatus && (
            <Select
              ariaLabel="Status filter"
              value={filters.statusId}
              options={statusOptions}
              placeholder="Status"
              showPlaceholderWhenEmpty
              placeholderIcon={
                <IconCircleDashed
                  size={14}
                  stroke={1.65}
                  className="h-3.5 w-3.5 shrink-0 text-black/55 dark:text-white/55"
                />
              }
              onChange={(statusId) => onChange({ ...filters, statusId })}
              className="shrink-0"
              triggerClassName={filterTriggerClass(hasStatusFilter)}
            />
          )}

          {cfg.showPriority && (
            <Select
              ariaLabel="Priority filter"
              value={filters.priorityId}
              options={priorityOptions}
              placeholder="Priority"
              showPlaceholderWhenEmpty
              placeholderIcon={
                <IconFlag
                  size={14}
                  stroke={1.65}
                  className="h-3.5 w-3.5 shrink-0 text-black/55 dark:text-white/55"
                />
              }
              onChange={(priorityId) => onChange({ ...filters, priorityId })}
              className="shrink-0"
              triggerClassName={filterTriggerClass(hasPriorityFilter)}
            />
          )}

          {facets.epics.length > 0 && (
            <Select
              ariaLabel="Epic filter"
              value={filters.epicKey}
              options={epicOptions}
              placeholder="Epic"
              showPlaceholderWhenEmpty
              placeholderIcon={
                <IconBolt
                  size={14}
                  stroke={1.65}
                  className="h-3.5 w-3.5 shrink-0 text-black/55 dark:text-white/55"
                />
              }
              searchable
              searchPlaceholder="Search epic..."
              emptyMessage="No matching epics"
              onChange={(epicKey) => onChange({ ...filters, epicKey })}
              className="max-w-52 shrink-0"
              triggerClassName={filterTriggerClass(hasEpicFilter)}
              menuClassName="w-72"
            />
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...DEFAULT_FILTERS,
                  sprintId: filters.sprintId,
                  myIssuesOnly: view === "my-issues",
                })
              }
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-black/55 transition-colors hover:bg-black/5 hover:text-black/85 dark:text-white/55 dark:hover:bg-white/8 dark:hover:text-white/85"
            >
              <IconX size={12} stroke={1.65} className="h-3 w-3" /> Clear
            </button>
          )}
        </div>

        {/* Subtle right fade hint for horizontal overflow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 bottom-0 w-5 bg-linear-to-l from-[#fafafa] to-transparent dark:from-[#232325]"
        />
      </div>

      {/* Right: Board summary + Collapse all + View toggle (pinned right) */}
      {rightControls && <div className="flex shrink-0 items-center gap-2">{rightControls}</div>}
    </div>
  );
}
