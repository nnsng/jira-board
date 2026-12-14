import type { JiraIssue } from "../types/jira";

export function isSubtaskIssue(issue: JiraIssue): boolean {
  const lower = issue.issueType?.name.toLowerCase() ?? "";
  return (
    Boolean(issue.issueType?.subtask) ||
    lower.includes("sub-task") ||
    lower.includes("subtask")
  );
}
