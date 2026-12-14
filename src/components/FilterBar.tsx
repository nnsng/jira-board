import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  EyeOff,
  CircleDot,
  CircleDashed,
  UserX,
  Users,
  Shapes,
  Flag,
  ChevronDown,
  Check,
  Zap,
  Search,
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
  rightControls?: ReactNode;
}

interface PageFilterConfig {
  showType: boolean;
  showStatus: boolean;
  showAssignee: boolean;
  showUnassigned: boolean;
  showPriority: boolean;
}

type OpenMenu = "assignee" | "type" | "status" | "priority" | "epic" | null;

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

export function FilterBar({
  view,
  filters,
  facets,
  currentUser,
  onChange,
  rightControls,
}: FilterBarProps) {
  const cfg = PAGE_FILTER_CONFIG[view];
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [menuSearch, setMenuSearch] = useState("");
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) {
      setMenuSearch("");
      return;
    }
    function handleMouseDown(e: MouseEvent) {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenu(null);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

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

  const selectedEpic = facets.epics.find((e) => e.key === filters.epicKey);

  function closeMenu() {
    setOpenMenu(null);
  }

  function toggleMenu(menu: Exclude<OpenMenu, null>, el: HTMLElement) {
    if (openMenu === menu) {
      setOpenMenu(null);
      return;
    }
    setMenuSearch("");
    const rect = el.getBoundingClientRect();
    const maxLeft =
      typeof window !== "undefined" ? Math.max(8, window.innerWidth - 260) : rect.left;
    setMenuPos({
      top: rect.bottom + 4,
      left: Math.min(rect.left, maxLeft),
    });
    setOpenMenu(menu);
  }

  function handleSelectType(value: string) {
    if (value === "__hide_subtasks__") {
      onChange({ ...filters, hideSubtasks: true, issueType: "" });
    } else {
      onChange({ ...filters, hideSubtasks: false, issueType: value });
    }
    closeMenu();
  }

  function triggerClass(active: boolean, isOpen: boolean) {
    if (active) {
      return "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300";
    }
    if (isOpen) {
      return "border-brand-500 ring-2 ring-brand-500/20 bg-brand-50/50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300";
    }
    return "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900";
  }

  return (
    <div
      ref={barRef}
      className="h-11 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center gap-3 select-none"
    >
      {/* Left: Single-row horizontally scrollable filter strip */}
      <div className="relative flex-1 min-w-0 flex items-center">
        <div
          onScroll={() => {
            if (openMenu) setOpenMenu(null);
          }}
          className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar pr-5 py-0.5"
        >
          {/* Assignee */}
          {cfg.showAssignee && (
            <button
              type="button"
              aria-label="Assignee filter"
              aria-expanded={openMenu === "assignee"}
              onClick={(e) => toggleMenu("assignee", e.currentTarget)}
              className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${triggerClass(
                hasAssigneeFilter,
                openMenu === "assignee",
              )}`}
            >
              {hasAssigneeFilter ? (
                filters.assigneeId === "__unassigned__" ? (
                  <UserX className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <UserAvatar user={selectedAssignee} sizeClass="h-4 w-4" />
                )
              ) : (
                <Users className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
              <span>{assigneeLabel || "Assignee"}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </button>
          )}

          {/* Type */}
          {cfg.showType && (
            <button
              type="button"
              aria-label="Type filter"
              aria-expanded={openMenu === "type"}
              onClick={(e) => toggleMenu("type", e.currentTarget)}
              className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${triggerClass(
                hasTypeFilter,
                openMenu === "type",
              )}`}
            >
              {hasTypeFilter ? (
                filters.hideSubtasks ? (
                  <EyeOff className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <IssueTypeIcon
                    issueType={{ id: filters.issueType, name: filters.issueType }}
                    className="h-3.5 w-3.5 shrink-0"
                  />
                )
              ) : (
                <Shapes className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
              <span>{typeLabel || "Type"}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </button>
          )}

          {/* Status */}
          {cfg.showStatus && (
            <button
              type="button"
              aria-label="Status filter"
              aria-expanded={openMenu === "status"}
              onClick={(e) => toggleMenu("status", e.currentTarget)}
              className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${triggerClass(
                hasStatusFilter,
                openMenu === "status",
              )}`}
            >
              {hasStatusFilter ? (
                filters.statusId === "__not_done__" ? (
                  <CircleDot className="h-3.5 w-3.5 shrink-0" />
                ) : selectedStatus ? (
                  <StatusIcon status={selectedStatus} />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 shrink-0" />
                )
              ) : (
                <CircleDashed className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
              <span>{statusLabel || "Status"}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </button>
          )}

          {/* Priority */}
          {cfg.showPriority && (
            <button
              type="button"
              aria-label="Priority filter"
              aria-expanded={openMenu === "priority"}
              onClick={(e) => toggleMenu("priority", e.currentTarget)}
              className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${triggerClass(
                hasPriorityFilter,
                openMenu === "priority",
              )}`}
            >
              {hasPriorityFilter && selectedPriority ? (
                <PriorityBadge priority={selectedPriority} showLabel={false} />
              ) : (
                <Flag className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
              <span>{selectedPriority?.name || "Priority"}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </button>
          )}

          {/* Epic */}
          {facets.epics.length > 0 && (
            <button
              type="button"
              aria-label="Epic filter"
              aria-expanded={openMenu === "epic"}
              onClick={(e) => toggleMenu("epic", e.currentTarget)}
              className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${triggerClass(
                hasEpicFilter,
                openMenu === "epic",
              )}`}
            >
              <Zap
                className={`h-3.5 w-3.5 shrink-0 ${
                  hasEpicFilter ? "text-violet-500" : "text-slate-400"
                }`}
              />
              <span>{selectedEpic?.summary || filters.epicKey || "Epic"}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </button>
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
              className="whitespace-nowrap shrink-0 h-8 inline-flex items-center gap-1 rounded-lg px-2.5 text-sm text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer transition-colors"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>

        {/* Subtle right fade hint for horizontal overflow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 bottom-0 w-5 bg-gradient-to-l from-white dark:from-slate-900 to-transparent"
        />
      </div>

      {/* Fixed-positioned dropdown menus so overflow-x-auto never clips them */}
      {openMenu === "assignee" && cfg.showAssignee && (() => {
        const query = menuSearch.trim().toLowerCase();
        const showCurrentUser =
          currentUser &&
          (!query || currentUser.displayName.toLowerCase().includes(query));
        const showUnassigned =
          cfg.showUnassigned && (!query || "unassigned".includes(query));
        const filteredAssignees = facets.assignees
          .filter((a) => a.accountId !== currentUser?.accountId)
          .filter((a) => !query || a.displayName.toLowerCase().includes(query));
        const hasAnyMatch =
          !query || showCurrentUser || showUnassigned || filteredAssignees.length > 0;

        return (
          <div
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-50 min-w-[230px] w-max max-w-[90vw] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg text-sm flex flex-col max-h-72"
          >
            <FilterMenuSearch
              placeholder="Search assignee..."
              value={menuSearch}
              onChange={setMenuSearch}
            />
            <div className="overflow-y-auto py-1 flex-1">
              {!query && (
                <FilterMenuItem
                  icon={<Users className="h-3.5 w-3.5 text-slate-400" />}
                  label="All Assignees"
                  selected={!filters.assigneeId}
                  onClick={() => {
                    onChange({ ...filters, assigneeId: "" });
                    closeMenu();
                  }}
                />
              )}
              {showCurrentUser && (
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
              {showUnassigned && (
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
              {filteredAssignees.map((a) => (
                <FilterMenuItem
                  key={a.accountId}
                  icon={<UserAvatar user={a} sizeClass="h-4 w-4" />}
                  label={a.displayName}
                  selected={filters.assigneeId === a.accountId}
                  onClick={() => {
                    onChange({
                      ...filters,
                      assigneeId: a.accountId,
                    });
                    closeMenu();
                  }}
                />
              ))}
              {!hasAnyMatch && (
                <div className="px-3 py-2 text-xs text-slate-400 text-center">
                  No matching assignees
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {openMenu === "type" && cfg.showType && (
        <div
          style={{ top: menuPos.top, left: menuPos.left }}
          className="fixed z-50 min-w-[200px] w-max max-w-[90vw] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 text-sm max-h-64 overflow-y-auto"
        >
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
        </div>
      )}

      {openMenu === "status" && cfg.showStatus && (
        <div
          style={{ top: menuPos.top, left: menuPos.left }}
          className="fixed z-50 min-w-[200px] w-max max-w-[90vw] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 text-sm max-h-64 overflow-y-auto"
        >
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
        </div>
      )}

      {openMenu === "priority" && cfg.showPriority && (
        <div
          style={{ top: menuPos.top, left: menuPos.left }}
          className="fixed z-50 min-w-[180px] w-max max-w-[90vw] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 text-sm max-h-64 overflow-y-auto"
        >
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
        </div>
      )}

      {openMenu === "epic" && facets.epics.length > 0 && (() => {
        const query = menuSearch.trim().toLowerCase();
        const filteredEpics = facets.epics.filter(
          (ep) =>
            !query ||
            (ep.summary || "").toLowerCase().includes(query) ||
            ep.key.toLowerCase().includes(query),
        );

        return (
          <div
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-50 min-w-[230px] w-max max-w-[90vw] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg text-sm flex flex-col max-h-72"
          >
            <FilterMenuSearch
              placeholder="Search epic..."
              value={menuSearch}
              onChange={setMenuSearch}
            />
            <div className="overflow-y-auto py-1 flex-1">
              {!query && (
                <FilterMenuItem
                  icon={<Zap className="h-3.5 w-3.5 text-slate-400" />}
                  label="All Epics"
                  selected={!filters.epicKey}
                  onClick={() => {
                    onChange({ ...filters, epicKey: "" });
                    closeMenu();
                  }}
                />
              )}
              {filteredEpics.map((ep) => (
                <FilterMenuItem
                  key={ep.key}
                  icon={<Zap className="h-3.5 w-3.5 text-violet-500" />}
                  label={ep.summary || ep.key}
                  selected={filters.epicKey === ep.key}
                  onClick={() => {
                    onChange({ ...filters, epicKey: ep.key });
                    closeMenu();
                  }}
                />
              ))}
              {filteredEpics.length === 0 && (
                <div className="px-3 py-2 text-xs text-slate-400 text-center">
                  No matching epics
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Right: Board summary + Collapse all + View toggle (pinned right) */}
      {rightControls && (
        <div className="shrink-0 flex items-center gap-2">{rightControls}</div>
      )}
    </div>
  );
}

function FilterMenuSearch({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="p-1.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          autoFocus
          aria-label={placeholder}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 pl-7 pr-6 text-xs focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition-colors"
        />
        {value && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onChange("")}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}

function FilterMenuItem({
  icon,
  label,
  selected,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-3 text-left cursor-pointer ${
        selected
          ? "bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300 font-medium"
          : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className="shrink-0 flex items-center">{icon}</span>
        <span className="whitespace-nowrap">{label}</span>
      </span>
      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />}
    </button>
  );
}
