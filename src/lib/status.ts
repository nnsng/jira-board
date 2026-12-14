import type { JiraStatus } from "../types/jira";

/**
 * Returns true when a Jira status or statusCategory represents a completed ("Done") state.
 */
export function isDoneStatus(
  status?: Pick<JiraStatus, "statusCategory" | "name"> | string | null,
): boolean {
  if (!status) return false;
  const raw =
    typeof status === "string"
      ? status
      : status.statusCategory || status.name || "";
  const lower = raw.trim().toLowerCase();
  return lower === "done" || lower === "complete";
}

export function getStatusCategoryRank(statusCategory: string): number {
  const cat = statusCategory.trim().toLowerCase();
  if (cat === "to do" || cat === "new") return 0;
  if (cat === "done" || cat === "complete") return 2;
  return 1;
}

/**
 * Sorts statuses by workflow category (To Do -> In Progress -> Done),
 * optionally preserving board column order within the same category.
 */
export function sortStatusesByWorkflow<
  T extends Pick<JiraStatus, "id" | "statusCategory">,
>(statuses: T[], boardStatuses: Pick<JiraStatus, "id">[] = []): T[] {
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
