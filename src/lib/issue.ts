import type { JiraIssue } from "../types/jira";

export function isSubtaskIssue(issue: JiraIssue): boolean {
  const lower = issue.issueType?.name.toLowerCase() ?? "";
  return (
    Boolean(issue.issueType?.subtask) ||
    lower.includes("sub-task") ||
    lower.includes("subtask")
  );
}

export function sortSubtasksByParentOrder(
  subtasks: JiraIssue[],
  subtaskKeys?: string[],
): JiraIssue[] {
  if (!subtaskKeys?.length || subtasks.length <= 1) return subtasks;
  const order = new Map(subtaskKeys.map((k, idx) => [k, idx]));
  return [...subtasks].sort(
    (a, b) => (order.get(a.key) ?? Infinity) - (order.get(b.key) ?? Infinity),
  );
}
