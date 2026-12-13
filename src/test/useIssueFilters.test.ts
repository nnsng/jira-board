import { describe, it, expect } from "vitest";
import {
  DEFAULT_FILTERS,
  extractFilterFacets,
  filterIssues,
} from "../hooks/useIssueFilters";
import type { JiraIssue } from "../types/jira";

const SAMPLE_ISSUES: JiraIssue[] = [
  {
    id: "1",
    key: "PROJ-1",
    summary: "Fix login bug",
    status: { id: "10", name: "To Do", statusCategory: "To Do" },
    priority: { id: "p1", name: "High" },
    assignee: { accountId: "u1", displayName: "Alice" },
    epicKey: "EPIC-1",
    epicSummary: "Auth Revamp",
    sprint: { id: 100, name: "Sprint 1", state: "active" },
    updated: "2026-12-12T00:00:00Z",
  },
  {
    id: "2",
    key: "PROJ-2",
    summary: "Build Kanban board",
    status: { id: "20", name: "In Progress", statusCategory: "In Progress" },
    priority: { id: "p2", name: "Medium" },
    assignee: { accountId: "u2", displayName: "Bob" },
    epicKey: "EPIC-2",
    epicSummary: "UI Polish",
    updated: "2026-12-12T00:00:00Z",
  },
];

describe("useIssueFilters", () => {
  it("extracts facets for assignees, sprints, priorities, and epics", () => {
    const facets = extractFilterFacets(SAMPLE_ISSUES);
    expect(facets.assignees.map((a) => a.displayName)).toEqual(["Alice", "Bob"]);
    expect(facets.sprints.map((s) => s.name)).toEqual(["Sprint 1"]);
    expect(facets.priorities.map((p) => p.name)).toEqual(["Medium", "High"]);
    expect(facets.epics).toEqual([
      { key: "EPIC-1", summary: "Auth Revamp" },
      { key: "EPIC-2", summary: "UI Polish" },
    ]);
  });

  it("filters by My Issues, Priority, Epic, Sprint, and search tokens", () => {
    expect(
      filterIssues(SAMPLE_ISSUES, { ...DEFAULT_FILTERS, myIssuesOnly: true }, "u1").map(
        (i) => i.key,
      ),
    ).toEqual(["PROJ-1"]);

    expect(
      filterIssues(SAMPLE_ISSUES, { ...DEFAULT_FILTERS, sprintId: "__backlog__" }).map(
        (i) => i.key,
      ),
    ).toEqual(["PROJ-2"]);

    expect(
      filterIssues(SAMPLE_ISSUES, { ...DEFAULT_FILTERS, epicKey: "EPIC-2" }).map(
        (i) => i.key,
      ),
    ).toEqual(["PROJ-2"]);

    expect(
      filterIssues(SAMPLE_ISSUES, { ...DEFAULT_FILTERS, search: "login Auth" }).map(
        (i) => i.key,
      ),
    ).toEqual(["PROJ-1"]);

    expect(
      filterIssues(SAMPLE_ISSUES, { ...DEFAULT_FILTERS, statusId: "20" }).map(
        (i) => i.key,
      ),
    ).toEqual(["PROJ-2"]);

    const withDoneAndUnassigned: JiraIssue[] = [
      ...SAMPLE_ISSUES,
      {
        id: "3",
        key: "PROJ-3",
        summary: "Archived task",
        status: { id: "30", name: "Done", statusCategory: "Done" },
        updated: "2026-12-12T00:00:00Z",
      },
    ];
    expect(
      filterIssues(withDoneAndUnassigned, {
        ...DEFAULT_FILTERS,
        statusId: "__not_done__",
      }).map((i) => i.key),
    ).toEqual(["PROJ-1", "PROJ-2"]);
    expect(
      filterIssues(withDoneAndUnassigned, {
        ...DEFAULT_FILTERS,
        assigneeId: "__unassigned__",
      }).map((i) => i.key),
    ).toEqual(["PROJ-3"]);
  });
});
