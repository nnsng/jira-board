import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ListView } from "../components/ListView";
import type { JiraIssue } from "../types/jira";

const ISSUES: JiraIssue[] = [
  {
    id: "1",
    key: "PROJ-1",
    summary: "API work",
    status: { id: "10", name: "In Progress", statusCategory: "In Progress" },
    labels: [],
    timeTracking: {
      originalEstimate: "4h",
      timeSpent: "1h 30m",
      remainingEstimate: "2h 30m",
      originalEstimateSeconds: 14400,
      timeSpentSeconds: 5400,
      remainingEstimateSeconds: 9000,
    },
    updated: "",
  },
  {
    id: "2",
    key: "PROJ-2",
    summary: "UI work",
    status: { id: "10", name: "In Progress", statusCategory: "In Progress" },
    labels: [],
    timeTracking: {
      originalEstimate: "2h",
      timeSpent: "30m",
      remainingEstimate: "1h 30m",
      originalEstimateSeconds: 7200,
      timeSpentSeconds: 1800,
      remainingEstimateSeconds: 5400,
    },
    updated: "",
  },
];

describe("ListView time tracking summary", () => {
  it("aggregates total estimate, logged, and remaining hours across issues", () => {
    render(
      <ListView
        projectKey="PROJ"
        issues={ISSUES}
        hideAssignee
        onSelectIssue={vi.fn()}
      />,
    );

    const summary = screen.getByLabelText("Time tracking summary");
    expect(summary).toHaveTextContent("Estimate: 6h");
    expect(summary).toHaveTextContent("Logged: 2h");
    expect(summary).toHaveTextContent("Remaining: 4h");
    expect(summary).toHaveTextContent("33%");
    const pill1 = screen.getByText("1h 30m / 4h");
    expect(pill1).toHaveAttribute(
      "title",
      "Logged: 1h 30m · Remaining: 2h 30m · Estimate: 4h",
    );
    expect(screen.getByText("30m / 2h")).toBeInTheDocument();
  });
});
