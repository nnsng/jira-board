import { Search, X } from "lucide-react";
import {
  DEFAULT_FILTERS,
  type FilterFacets,
  type IssueFilters,
} from "../hooks/useIssueFilters";

interface FilterBarProps {
  filters: IssueFilters;
  facets: FilterFacets;
  onChange: (next: IssueFilters) => void;
  hideMyIssuesToggle?: boolean;
  totalCount: number;
  filteredCount: number;
}

export function FilterBar({
  filters,
  facets,
  onChange,
  hideMyIssuesToggle = false,
  totalCount,
  filteredCount,
}: FilterBarProps) {
  const hasActiveFilter =
    Boolean(filters.search) ||
    (!hideMyIssuesToggle && filters.myIssuesOnly) ||
    filters.hideSubtasks ||
    Boolean(filters.issueType) ||
    Boolean(filters.assigneeId) ||
    Boolean(filters.priorityId) ||
    Boolean(filters.label);

  const typeSelectValue = filters.hideSubtasks
    ? "__hide_subtasks__"
    : filters.issueType;

  function handleTypeChange(value: string) {
    if (value === "__hide_subtasks__") {
      onChange({ ...filters, hideSubtasks: true, issueType: "" });
    } else {
      onChange({ ...filters, hideSubtasks: false, issueType: value });
    }
  }

  return (
    <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 flex items-center gap-2 overflow-x-auto">
      <div className="relative flex-1 min-w-[160px] max-w-xs">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          aria-label="Filter issues"
          placeholder="Search key or summary..."
          value={filters.search}
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
          className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {!hideMyIssuesToggle && (
        <button
          type="button"
          onClick={() =>
            onChange({ ...filters, myIssuesOnly: !filters.myIssuesOnly })
          }
          className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
            filters.myIssuesOnly
              ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
              : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          My Issues
        </button>
      )}

      <select
        aria-label="Filter by Type"
        value={typeSelectValue}
        onChange={(e) => handleTypeChange(e.target.value)}
        className="shrink-0 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
      >
        <option value="">All Types</option>
        <option value="__hide_subtasks__">Hide Sub-tasks</option>
        {facets.issueTypes.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by Assignee"
        value={filters.assigneeId}
        onChange={(e) => onChange({ ...filters, assigneeId: e.target.value })}
        className="shrink-0 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
      >
        <option value="">All Assignees</option>
        {facets.assignees.map((a) => (
          <option key={a.accountId} value={a.accountId}>
            {a.displayName}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by Priority"
        value={filters.priorityId}
        onChange={(e) => onChange({ ...filters, priorityId: e.target.value })}
        className="shrink-0 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
      >
        <option value="">All Priorities</option>
        {facets.priorities.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>

      {facets.labels.length > 0 && (
        <select
          aria-label="Filter by Label"
          value={filters.label}
          onChange={(e) => onChange({ ...filters, label: e.target.value })}
          className="shrink-0 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
        >
          <option value="">All Labels</option>
          {facets.labels.map((lbl) => (
            <option key={lbl} value={lbl}>
              {lbl}
            </option>
          ))}
        </select>
      )}

      {hasActiveFilter && (
        <button
          type="button"
          onClick={() =>
            onChange({
              ...DEFAULT_FILTERS,
              sprintId: filters.sprintId,
              myIssuesOnly: hideMyIssuesToggle ? filters.myIssuesOnly : false,
            })
          }
          className="shrink-0 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-3 w-3" /> Clear
        </button>
      )}

      <span className="ml-auto shrink-0 text-xs text-slate-400">
        {filteredCount} / {totalCount}
      </span>
    </div>
  );
}
