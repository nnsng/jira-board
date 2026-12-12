import { useMemo } from "react";
import type { JiraIssue, JiraSprint, JiraUser } from "../types/jira";

export interface IssueFilters {
  search: string;
  myIssuesOnly: boolean;
  hideSubtasks: boolean;
  issueType: string;
  assigneeId: string;
  sprintId: string;
  priorityId: string;
  label: string;
}

export const DEFAULT_FILTERS: IssueFilters = {
  search: "",
  myIssuesOnly: false,
  hideSubtasks: false,
  issueType: "",
  assigneeId: "",
  sprintId: "",
  priorityId: "",
  label: "",
};

export interface FilterFacets {
  assignees: JiraUser[];
  sprints: JiraSprint[];
  priorities: { id: string; name: string }[];
  issueTypes: string[];
  labels: string[];
}

export function extractFilterFacets(
  issues: JiraIssue[],
  bootstrapSprints: JiraSprint[] = [],
): FilterFacets {
  const assigneeMap = new Map<string, JiraUser>();
  const sprintMap = new Map<number, JiraSprint>();
  const priorityMap = new Map<string, { id: string; name: string }>();
  const issueTypeSet = new Set<string>();
  const labelSet = new Set<string>();

  for (const s of bootstrapSprints) {
    sprintMap.set(s.id, s);
  }

  for (const issue of issues) {
    if (issue.assignee) {
      assigneeMap.set(issue.assignee.accountId, issue.assignee);
    }
    if (issue.sprint) {
      sprintMap.set(issue.sprint.id, issue.sprint);
    }
    if (issue.priority) {
      priorityMap.set(issue.priority.id, {
        id: issue.priority.id,
        name: issue.priority.name,
      });
    }
    if (issue.issueType?.name) {
      issueTypeSet.add(issue.issueType.name);
    }
    for (const lbl of issue.labels) {
      labelSet.add(lbl);
    }
  }

  return {
    assignees: Array.from(assigneeMap.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName),
    ),
    sprints: Array.from(sprintMap.values()),
    priorities: Array.from(priorityMap.values()),
    issueTypes: Array.from(issueTypeSet).sort((a, b) => a.localeCompare(b)),
    labels: Array.from(labelSet).sort((a, b) => a.localeCompare(b)),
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
    if (filters.myIssuesOnly) {
      if (!currentUserId || issue.assignee?.accountId !== currentUserId) {
        return false;
      }
    }
    if (filters.assigneeId && issue.assignee?.accountId !== filters.assigneeId) {
      return false;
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
    if (filters.label && !issue.labels.includes(filters.label)) {
      return false;
    }
    if (tokens.length > 0) {
      const haystack = [
        issue.key,
        issue.summary,
        issue.assignee?.displayName ?? "",
        ...issue.labels,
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
) {
  const facets = useMemo(
    () => extractFilterFacets(issues, bootstrapSprints),
    [issues, bootstrapSprints],
  );
  const filteredIssues = useMemo(
    () => filterIssues(issues, filters, currentUserId),
    [issues, filters, currentUserId],
  );

  return { facets, filteredIssues };
}
