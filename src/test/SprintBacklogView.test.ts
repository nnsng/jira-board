import { describe, it, expect } from "vitest";
import { calculateSprintProgress } from "../components/SprintBacklogView";
import type { JiraIssue } from "../types/jira";

describe("SprintBacklogView progress calculation", () => {
  it("computes percent done and story points done/total", () => {
    const issues: JiraIssue[] = [
      {
        id: "1",
        key: "PROJ-1",
        summary: "Done item",
        status: { id: "3", name: "Done", statusCategory: "Done" },
        storyPoints: 5,
        labels: [],
        updated: "",
      },
      {
        id: "2",
        key: "PROJ-2",
        summary: "In progress item",
        status: { id: "2", name: "In Progress", statusCategory: "In Progress" },
        storyPoints: 3,
        labels: [],
        updated: "",
      },
    ];

    const progress = calculateSprintProgress(issues);
    expect(progress).toEqual({
      totalIssues: 2,
      doneIssues: 1,
      totalPoints: 8,
      donePoints: 5,
      percentDone: 50,
    });
  });
});
