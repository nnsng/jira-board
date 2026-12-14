import { useMemo } from "react";
import { getPriorityRank } from "../components/PriorityBadge";
import type {
  JiraEpic,
  JiraIssue,
  JiraSprint,
  JiraStatus,
  JiraUser,
} from "../types/jira";

export interface IssueFilters {
  search: string;
  myIssuesOnly: boolean;
  hideSubtasks: boolean;
  issueType: string;
  statusId: string;
  assigneeId: string;
  sprintId: string;
  priorityId: string;
  epicKey: string;
}

export const DEFAULT_FILTERS: IssueFilters = {
  search: "",
  myIssuesOnly: false,
  hideSubtasks: false,
  issueType: "",
  statusId: "",
  assigneeId: "",
  sprintId: "",
  priorityId: "",
  epicKey: "",
};

export interface FilterFacets {
  assignees: JiraUser[];
  sprints: JiraSprint[];
  statuses: JiraStatus[];
  priorities: { id: string; name: string }[];
  issueTypes: string[];
  epics: JiraEpic[];
}

function getStatusCategoryRank(statusCategory: string): number {
  const cat = statusCategory.toLowerCase();
  if (cat === "to do" || cat === "new") return 0;
  if (cat === "done" || cat === "complete") return 2;
  return 1;
}

export function sortStatusesForDropdown(
  statuses: JiraStatus[],
  boardStatuses: JiraStatus[] = [],
): JiraStatus[] {
  const boardOrder = new Map<string, number>();
  boardStatuses.forEach((s, idx) => boardOrder.set(s.id, idx));

  return [...statuses].sort((a, b) => {
    const rankDiff =
      getStatusCategoryRank(a.statusCategory) -
      getStatusCategoryRank(b.statusCategory);
    if (rankDiff !== 0) return rankDiff;

    const idxA = boardOrder.get(a.id);
    const idxB = boardOrder.get(b.id);
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return 0;
  });
}

export function extractFilterFacets(
  issues: JiraIssue[],
  bootstrapSprints: JiraSprint[] = [],
  bootstrapStatuses: JiraStatus[] = [],
  bootstrapEpics: JiraEpic[] = [],
): FilterFacets {
  const assigneeMap = new Map<string, JiraUser>();
  const sprintMap = new Map<number, JiraSprint>();
  const statusMap = new Map<string, JiraStatus>();
  const priorityMap = new Map<string, { id: string; name: string }>();
  const issueTypeSet = new Set<string>();
  const epicMap = new Map<string, JiraEpic>();

  for (const s of bootstrapSprints) {
    if (s.state.toLowerCase() !== "closed") {
      sprintMap.set(s.id, s);
    }
  }
  for (const st of bootstrapStatuses) {
    statusMap.set(st.id, st);
  }
  for (const ep of bootstrapEpics) {
    epicMap.set(ep.key, ep);
  }

  for (const issue of issues) {
    if (issue.assignee) {
      assigneeMap.set(issue.assignee.accountId, issue.assignee);
    }
    if (issue.sprint && issue.sprint.state.toLowerCase() !== "closed") {
      sprintMap.set(issue.sprint.id, issue.sprint);
    }
    if (issue.status?.id && !statusMap.has(issue.status.id)) {
      statusMap.set(issue.status.id, issue.status);
    }
    if (issue.priority) {
      priorityMap.set(issue.priority.id, {
        id: issue.priority.id,
        name: issue.priority.name,
      });
    }
    if (issue.issueType?.name) {
      issueTypeSet.add(issue.issueType.name);
      if (issue.issueType.name.toLowerCase() === "epic") {
        epicMap.set(issue.key, { key: issue.key, summary: issue.summary });
      }
    }
    if (issue.epicKey && !epicMap.has(issue.epicKey)) {
      epicMap.set(issue.epicKey, {
        key: issue.epicKey,
        summary: issue.epicSummary ?? issue.epicKey,
      });
    }
  }

  return {
    assignees: Array.from(assigneeMap.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName),
    ),
    sprints: Array.from(sprintMap.values()),
    statuses: sortStatusesForDropdown(
      Array.from(statusMap.values()),
      bootstrapStatuses,
    ),
    priorities: Array.from(priorityMap.values()).sort((a, b) => {
      const diff = getPriorityRank(a.name) - getPriorityRank(b.name);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    }),
    issueTypes: Array.from(issueTypeSet).sort((a, b) => a.localeCompare(b)),
    epics: Array.from(epicMap.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    ),
  };
}

export function filterIssues(
  issues: JiraIssue[],
  filters: IssueFilters,
  currentUserId?: string,
): JiraIssue[] {
  const tokens = filters.search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return issues.filter((issue) => {
    const isSubtask =
      Boolean(issue.issueType?.subtask) ||
      (issue.issueType?.name.toLowerCase().includes("sub-task") ?? false) ||
      (issue.issueType?.name.toLowerCase().includes("subtask") ?? false);

    if (filters.hideSubtasks && isSubtask) {
      return false;
    }
    if (filters.issueType && issue.issueType?.name !== filters.issueType) {
      return false;
    }
    if (filters.statusId) {
      if (filters.statusId === "__not_done__") {
        if (issue.status.statusCategory.toLowerCase() === "done") return false;
      } else if (issue.status.id !== filters.statusId) {
        return false;
      }
    }
    if (filters.myIssuesOnly) {
      if (!currentUserId || issue.assignee?.accountId !== currentUserId) {
        return false;
      }
    }
    if (filters.assigneeId) {
      if (filters.assigneeId === "__unassigned__") {
        if (issue.assignee) return false;
      } else if (issue.assignee?.accountId !== filters.assigneeId) {
        return false;
      }
    }
    if (filters.sprintId) {
      if (filters.sprintId === "__backlog__") {
        if (issue.sprint) return false;
      } else if (String(issue.sprint?.id ?? "") !== filters.sprintId) {
        return false;
      }
    }
    if (filters.priorityId && issue.priority?.id !== filters.priorityId) {
      return false;
    }
    if (filters.epicKey && issue.epicKey !== filters.epicKey) {
      return false;
    }
    if (tokens.length > 0) {
      const haystack = [
        issue.key,
        issue.summary,
        issue.assignee?.displayName ?? "",
        issue.epicKey ?? "",
        issue.epicSummary ?? "",
      ]
        .join(" ")
        .toLowerCase();
      for (const token of tokens) {
        if (!haystack.includes(token)) return false;
      }
    }
    return true;
  });
}

export function useIssueFilters(
  issues: JiraIssue[],
  filters: IssueFilters,
  currentUserId?: string,
  bootstrapSprints: JiraSprint[] = [],
  bootstrapStatuses: JiraStatus[] = [],
  bootstrapEpics: JiraEpic[] = [],
) {
  const facets = useMemo(
    () =>
      extractFilterFacets(
        issues,
        bootstrapSprints,
        bootstrapStatuses,
        bootstrapEpics,
      ),
    [issues, bootstrapSprints, bootstrapStatuses, bootstrapEpics],
  );
  const filteredIssues = useMemo(
    () => filterIssues(issues, filters, currentUserId),
    [issues, filters, currentUserId],
  );

  return { facets, filteredIssues };
}
