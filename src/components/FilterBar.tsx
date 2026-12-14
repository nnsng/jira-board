import { useEffect, useRef, useState } from "react";
import {
  Search,
  X,
  EyeOff,
  CircleDot,
  CircleDashed,
  UserX,
  Users,
  Shapes,
  Flag,
  Plus,
  ChevronRight,
  ChevronLeft,
  Check,
  Zap,
} from "lucide-react";
import {
  DEFAULT_FILTERS,
  type FilterFacets,
  type IssueFilters,
} from "../hooks/useIssueFilters";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { UserAvatar } from "./UserAvatar";
import type { JiraUser } from "../types/jira";
import type { WorkspaceView } from "./Sidebar";

interface FilterBarProps {
  view: WorkspaceView;
  filters: IssueFilters;
  facets: FilterFacets;
  currentUser?: JiraUser;
  onChange: (next: IssueFilters) => void;
}

interface PageFilterConfig {
  searchPlaceholder: string;
  showType: boolean;
  showStatus: boolean;
  showAssignee: boolean;
  showUnassigned: boolean;
  showPriority: boolean;
}

type FilterCategory = "status" | "assignee" | "type" | "priority" | "epic";

const PAGE_FILTER_CONFIG: Record<WorkspaceView, PageFilterConfig> = {
  board: {
    searchPlaceholder: "Search board...",
    showType: true,
    showStatus: true,
    showAssignee: true,
    showUnassigned: true,
    showPriority: true,
  },
  "my-issues": {
    searchPlaceholder: "Search my issues...",
    showType: true,
    showStatus: true,
    showAssignee: false,
    showUnassigned: false,
    showPriority: true,
  },
  sprint: {
    searchPlaceholder: "Search sprint & backlog...",
    showType: true,
    showStatus: true,
    showAssignee: true,
    showUnassigned: true,
    showPriority: true,
  },
};

export function FilterBar({
  view,
  filters,
  facets,
  currentUser,
  onChange,
}: FilterBarProps) {
  const cfg = PAGE_FILTER_CONFIG[view];
  const [searchInput, setSearchInput] = useState(filters.search);
  const latestRef = useRef({ filters, onChange });
  latestRef.current = { filters, onChange };

  useEffect(() => {
    setSearchInput(filters.search);
  }, [filters.search]);

  useEffect(() => {
    if (searchInput === latestRef.current.filters.search) return;
    const timer = window.setTimeout(() => {
      const { filters: cur, onChange: emit } = latestRef.current;
      if (searchInput !== cur.search) {
        emit({ ...cur, search: searchInput });
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<FilterCategory | null>(
    null,
  );
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleMouseDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setActiveCategory(null);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setActiveCategory(null);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const hasStatusFilter = cfg.showStatus && Boolean(filters.statusId);
  const hasAssigneeFilter = cfg.showAssignee && Boolean(filters.assigneeId);
  const hasTypeFilter =
    cfg.showType && (filters.hideSubtasks || Boolean(filters.issueType));
  const hasPriorityFilter = cfg.showPriority && Boolean(filters.priorityId);
  const hasEpicFilter = Boolean(filters.epicKey);

  const hasActiveFilter =
    Boolean(filters.search) ||
    hasStatusFilter ||
    hasAssigneeFilter ||
    hasTypeFilter ||
    hasPriorityFilter ||
    hasEpicFilter;

  const selectedStatus = facets.statuses.find((s) => s.id === filters.statusId);
  const statusLabel =
    filters.statusId === "__not_done__"
      ? "Hide Done"
      : selectedStatus
        ? formatStatusTitleCase(selectedStatus.name)
        : "";

  const selectedAssignee =
    filters.assigneeId && filters.assigneeId !== "__unassigned__"
      ? currentUser?.accountId === filters.assigneeId
        ? currentUser
        : facets.assignees.find((a) => a.accountId === filters.assigneeId)
      : undefined;
  const assigneeLabel =
    filters.assigneeId === "__unassigned__"
      ? "Unassigned"
      : selectedAssignee
        ? selectedAssignee.accountId === currentUser?.accountId
          ? `${selectedAssignee.displayName} (Me)`
          : selectedAssignee.displayName
        : "";

  const selectedPriority = facets.priorities.find(
    (p) => p.id === filters.priorityId,
  );

  const typeLabel = filters.hideSubtasks
    ? "Hide Sub-tasks"
    : filters.issueType || "";

  const availableCategories: {
    id: FilterCategory;
    label: string;
    icon: React.ReactNode;
    activeText?: string;
  }[] = [
    ...(cfg.showStatus
      ? [
          {
            id: "status" as const,
            label: "Status",
            icon: <CircleDashed className="h-3.5 w-3.5 text-slate-400" />,
            activeText: statusLabel || undefined,
          },
        ]
      : []),
    ...(cfg.showAssignee
      ? [
          {
            id: "assignee" as const,
            label: "Assignee",
            icon: <Users className="h-3.5 w-3.5 text-slate-400" />,
            activeText: assigneeLabel || undefined,
          },
        ]
      : []),
    ...(cfg.showType
      ? [
          {
            id: "type" as const,
            label: "Type",
            icon: <Shapes className="h-3.5 w-3.5 text-slate-400" />,
            activeText: typeLabel || undefined,
          },
        ]
      : []),
    ...(cfg.showPriority
      ? [
          {
            id: "priority" as const,
            label: "Priority",
            icon: <Flag className="h-3.5 w-3.5 text-slate-400" />,
            activeText: selectedPriority?.name,
          },
        ]
      : []),
    ...(facets.epics.length > 0
      ? [
          {
            id: "epic" as const,
            label: "Epic",
            icon: <Zap className="h-3.5 w-3.5 text-slate-400" />,
            activeText: filters.epicKey || undefined,
          },
        ]
      : []),
  ];

  function closeMenu() {
    setMenuOpen(false);
    setActiveCategory(null);
  }

  function handleSelectType(value: string) {
    if (value === "__hide_subtasks__") {
      onChange({ ...filters, hideSubtasks: true, issueType: "" });
    } else {
      onChange({ ...filters, hideSubtasks: false, issueType: value });
    }
    closeMenu();
  }

  return (
    <div className="min-h-12 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 flex flex-wrap items-center gap-2 select-none">
      <div className="relative flex-1 min-w-[140px] max-w-xs">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          aria-label="Filter issues"
          placeholder={cfg.searchPlaceholder}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="h-8 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 pl-8 pr-3 text-sm focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 select-text transition-colors"
        />
      </div>

      {availableCategories.length > 0 && (
        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-label="Add Filter"
            aria-expanded={menuOpen}
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setActiveCategory(null);
            }}
            className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-3 text-sm font-medium cursor-pointer transition-colors ${
              menuOpen
                ? "border-brand-500 ring-2 ring-brand-500/20 bg-brand-50/50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900"
            }`}
          >
            <Plus className="h-3.5 w-3.5 text-slate-400" />
            <span>Filter</span>
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-full mt-1 z-50 min-w-[220px] max-w-[280px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 text-sm">
              {activeCategory === null ? (
                availableCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {cat.icon}
                      <span>{cat.label}</span>
                    </span>
                    <span className="flex items-center gap-1 text-xs text-slate-400">
                      {cat.activeText && (
                        <span className="max-w-[90px] truncate text-brand-600 dark:text-brand-400 font-medium">
                          {cat.activeText}
                        </span>
                      )}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                ))
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveCategory(null)}
                    className="w-full px-2.5 py-1.5 flex items-center gap-1.5 text-left font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer mb-0.5"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>
                      {activeCategory === "status"
                        ? "Status"
                        : activeCategory === "assignee"
                          ? "Assignee"
                          : activeCategory === "type"
                            ? "Type"
                            : "Priority"}
                    </span>
                  </button>

                  <div className="max-h-60 overflow-y-auto py-0.5">
                    {activeCategory === "status" && (
                      <>
                        <FilterMenuItem
                          icon={<CircleDashed className="h-3.5 w-3.5 text-slate-400" />}
                          label="All Statuses"
                          selected={!filters.statusId}
                          onClick={() => {
                            onChange({ ...filters, statusId: "" });
                            closeMenu();
                          }}
                        />
                        <FilterMenuItem
                          icon={<CircleDot className="h-3.5 w-3.5 text-brand-500" />}
                          label="Hide Done"
                          selected={filters.statusId === "__not_done__"}
                          onClick={() => {
                            onChange({ ...filters, statusId: "__not_done__" });
                            closeMenu();
                          }}
                        />
                        {facets.statuses.map((st) => (
                          <FilterMenuItem
                            key={st.id}
                            icon={<StatusIcon status={st} />}
                            label={formatStatusTitleCase(st.name)}
                            selected={filters.statusId === st.id}
                            onClick={() => {
                              onChange({ ...filters, statusId: st.id });
                              closeMenu();
                            }}
                          />
                        ))}
                      </>
                    )}

                    {activeCategory === "assignee" && (
                      <>
                        <FilterMenuItem
                          icon={<Users className="h-3.5 w-3.5 text-slate-400" />}
                          label="All Assignees"
                          selected={!filters.assigneeId}
                          onClick={() => {
                            onChange({ ...filters, assigneeId: "" });
                            closeMenu();
                          }}
                        />
                        {currentUser && (
                          <FilterMenuItem
                            icon={<UserAvatar user={currentUser} sizeClass="h-4 w-4" />}
                            label={`${currentUser.displayName} (Me)`}
                            selected={filters.assigneeId === currentUser.accountId}
                            onClick={() => {
                              onChange({
                                ...filters,
                                assigneeId: currentUser.accountId,
                              });
                              closeMenu();
                            }}
                          />
                        )}
                        {cfg.showUnassigned && (
                          <FilterMenuItem
                            icon={<UserX className="h-3.5 w-3.5 text-slate-400" />}
                            label="Unassigned"
                            selected={filters.assigneeId === "__unassigned__"}
                            onClick={() => {
                              onChange({
                                ...filters,
                                assigneeId: "__unassigned__",
                              });
                              closeMenu();
                            }}
                          />
                        )}
                        {facets.assignees
                          .filter((a) => a.accountId !== currentUser?.accountId)
                          .map((a) => (
                            <FilterMenuItem
                              key={a.accountId}
                              icon={<UserAvatar user={a} sizeClass="h-4 w-4" />}
                              label={a.displayName}
                              selected={filters.assigneeId === a.accountId}
                              onClick={() => {
                                onChange({ ...filters, assigneeId: a.accountId });
                                closeMenu();
                              }}
                            />
                          ))}
                      </>
                    )}

                    {activeCategory === "type" && (
                      <>
                        <FilterMenuItem
                          icon={<Shapes className="h-3.5 w-3.5 text-slate-400" />}
                          label="All Types"
                          selected={!filters.hideSubtasks && !filters.issueType}
                          onClick={() => handleSelectType("")}
                        />
                        <FilterMenuItem
                          icon={<EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                          label="Hide Sub-tasks"
                          selected={filters.hideSubtasks}
                          onClick={() => handleSelectType("__hide_subtasks__")}
                        />
                        {facets.issueTypes.map((t) => (
                          <FilterMenuItem
                            key={t}
                            icon={
                              <IssueTypeIcon
                                issueType={{ id: t, name: t }}
                                className="h-3.5 w-3.5"
                              />
                            }
                            label={t}
                            selected={!filters.hideSubtasks && filters.issueType === t}
                            onClick={() => handleSelectType(t)}
                          />
                        ))}
                      </>
                    )}

                    {activeCategory === "priority" && (
                      <>
                        <FilterMenuItem
                          icon={<Flag className="h-3.5 w-3.5 text-slate-400" />}
                          label="All Priorities"
                          selected={!filters.priorityId}
                          onClick={() => {
                            onChange({ ...filters, priorityId: "" });
                            closeMenu();
                          }}
                        />
                        {facets.priorities.map((p) => (
                          <FilterMenuItem
                            key={p.id}
                            icon={<PriorityBadge priority={p} showLabel={false} />}
                            label={p.name}
                            selected={filters.priorityId === p.id}
                            onClick={() => {
                              onChange({ ...filters, priorityId: p.id });
                              closeMenu();
                            }}
                          />
                        ))}
                      </>
                    )}

                    {activeCategory === "epic" && (
                      <>
                        <FilterMenuItem
                          icon={<Zap className="h-3.5 w-3.5 text-slate-400" />}
                          label="All Epics"
                          selected={!filters.epicKey}
                          onClick={() => {
                            onChange({ ...filters, epicKey: "" });
                            closeMenu();
                          }}
                        />
                        {facets.epics.map((ep) => (
                          <FilterMenuItem
                            key={ep.key}
                            icon={<Zap className="h-3.5 w-3.5 text-violet-500" />}
                            label={
                              ep.summary ? `${ep.key} — ${ep.summary}` : ep.key
                            }
                            selected={filters.epicKey === ep.key}
                            onClick={() => {
                              onChange({ ...filters, epicKey: ep.key });
                              closeMenu();
                            }}
                          />
                        ))}
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {hasStatusFilter && statusLabel && (
        <span className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-sm font-medium text-brand-700 dark:border-brand-900 dark:bg-brand-950/50 dark:text-brand-300">
          {filters.statusId === "__not_done__" ? (
            <CircleDot className="h-3.5 w-3.5" />
          ) : selectedStatus ? (
            <StatusIcon status={selectedStatus} />
          ) : (
            <CircleDashed className="h-3.5 w-3.5" />
          )}
          <span>{statusLabel}</span>
          <button
            type="button"
            aria-label="Remove status filter"
            onClick={() => onChange({ ...filters, statusId: "" })}
            className="rounded hover:bg-brand-100 dark:hover:bg-brand-900 p-0.5 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {hasAssigneeFilter && assigneeLabel && (
        <span className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-sm font-medium text-brand-700 dark:border-brand-900 dark:bg-brand-950/50 dark:text-brand-300">
          {filters.assigneeId === "__unassigned__" ? (
            <UserX className="h-3.5 w-3.5" />
          ) : (
            <UserAvatar user={selectedAssignee} sizeClass="h-4 w-4" />
          )}
          <span className="whitespace-nowrap">{assigneeLabel}</span>
          <button
            type="button"
            aria-label="Remove assignee filter"
            onClick={() => onChange({ ...filters, assigneeId: "" })}
            className="rounded hover:bg-brand-100 dark:hover:bg-brand-900 p-0.5 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {hasTypeFilter && (
        <span className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-sm font-medium text-brand-700 dark:border-brand-900 dark:bg-brand-950/50 dark:text-brand-300">
          {filters.hideSubtasks ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <IssueTypeIcon
              issueType={{ id: filters.issueType, name: filters.issueType }}
              className="h-3.5 w-3.5"
            />
          )}
          <span>{typeLabel}</span>
          <button
            type="button"
            aria-label="Remove type filter"
            onClick={() =>
              onChange({ ...filters, hideSubtasks: false, issueType: "" })
            }
            className="rounded hover:bg-brand-100 dark:hover:bg-brand-900 p-0.5 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {hasPriorityFilter && selectedPriority && (
        <span className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-sm font-medium text-brand-700 dark:border-brand-900 dark:bg-brand-950/50 dark:text-brand-300">
          <PriorityBadge priority={selectedPriority} showLabel={false} />
          <span>{selectedPriority.name}</span>
          <button
            type="button"
            aria-label="Remove priority filter"
            onClick={() => onChange({ ...filters, priorityId: "" })}
            className="rounded hover:bg-brand-100 dark:hover:bg-brand-900 p-0.5 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {hasEpicFilter && (
        <span className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-sm font-medium text-brand-700 dark:border-brand-900 dark:bg-brand-950/50 dark:text-brand-300 max-w-[220px]">
          <Zap className="h-3.5 w-3.5 text-violet-500 shrink-0" />
          <span className="truncate">
            {facets.epics.find((e) => e.key === filters.epicKey)?.summary ||
              filters.epicKey}
          </span>
          <button
            type="button"
            aria-label="Remove epic filter"
            onClick={() => onChange({ ...filters, epicKey: "" })}
            className="rounded hover:bg-brand-100 dark:hover:bg-brand-900 p-0.5 cursor-pointer shrink-0"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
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
          className="shrink-0 h-8 inline-flex items-center gap-1 rounded-md px-2.5 text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-3 w-3" /> Clear
        </button>
      )}
    </div>
  );
}

function FilterMenuItem({
  icon,
  label,
  selected,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer ${
        selected
          ? "bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300 font-medium"
          : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className="shrink-0 flex items-center">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-brand-600" />}
    </button>
  );
}
