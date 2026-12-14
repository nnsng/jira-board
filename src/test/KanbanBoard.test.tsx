import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { KanbanBoard, sortStatusesByWorkflow } from "../components/KanbanBoard";
import { bootstrapQueryKey } from "../hooks/useBootstrap";
import { useTransitionIssue } from "../hooks/useTransitionIssue";
import * as tauri from "../lib/tauri";
import type { BootstrapData, JiraIssue, JiraStatus } from "../types/jira";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    getIssueTransitions: vi.fn(),
    transitionIssue: vi.fn(),
  };
});

const STATUSES: JiraStatus[] = [
  { id: "10", name: "In Progress", statusCategory: "In Progress" },
  { id: "11", name: "In Review", statusCategory: "In Progress" },
  { id: "20", name: "Done", statusCategory: "Done" },
];

const ISSUES: JiraIssue[] = [
  {
    id: "1",
    key: "PROJ-10",
    summary: "Column A task",
    status: STATUSES[0],
    updated: "2026-12-12T00:00:00Z",
  },
  {
    id: "2",
    key: "PROJ-11",
    summary: "Column B task",
    status: STATUSES[1],
    updated: "2026-12-12T00:00:00Z",
  },
];

describe("KanbanBoard & useTransitionIssue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sorts columns in workflow order (To Do -> In Progress -> Done)", () => {
    const unordered: JiraStatus[] = [
      { id: "30", name: "Done", statusCategory: "Done" },
      { id: "10", name: "To Do", statusCategory: "To Do" },
      { id: "20", name: "Review", statusCategory: "In Progress" },
    ];
    expect(sortStatusesByWorkflow(unordered).map((s) => s.name)).toEqual([
      "To Do",
      "Review",
      "Done",
    ]);
  });

  it("renders Story swimlanes by default and Other Issues for standalone tasks", () => {
    const storyAndSubtasks: JiraIssue[] = [
      {
        id: "100",
        key: "PROJ-100",
        summary: "Parent Story",
        status: STATUSES[0],
        issueType: { id: "1", name: "Story", subtask: false },
        updated: "",
      },
      {
        id: "101",
        key: "PROJ-101",
        summary: "Child Subtask",
        status: STATUSES[2],
        issueType: { id: "2", name: "Sub-task", subtask: true },
        parentKey: "PROJ-100",
        updated: "",
      },
      {
        id: "102",
        key: "PROJ-102",
        summary: "Standalone Task",
        status: STATUSES[0],
        issueType: { id: "3", name: "Task", subtask: false },
        updated: "",
      },
    ];

    render(
      <KanbanBoard
        statuses={STATUSES}
        issues={storyAndSubtasks}
        onSelectIssue={vi.fn()}
        onMoveIssue={vi.fn()}
      />,
    );

    expect(screen.getByText("Parent Story")).toBeInTheDocument();
    expect(screen.getByText("1/1")).toBeInTheDocument();
    expect(screen.getByText("Other Issues")).toBeInTheDocument();
    // Completed (1/1) story is auto-collapsed by default
    expect(screen.queryByText("PROJ-101")).not.toBeInTheDocument();

    // Expanding the story reveals its child subtask
    fireEvent.click(screen.getByRole("button", { name: "Toggle subtasks for PROJ-100" }));
    expect(screen.getByText("PROJ-101")).toBeInTheDocument();

    // Switching to None (Flat) mode shows the parent Story tag on subtask cards
    fireEvent.click(screen.getByRole("button", { name: "By Story" }));
    const subtaskCard = screen.getByTestId("issue-card-PROJ-101");
    expect(within(subtaskCard).getByText("PROJ-100")).toBeInTheDocument();
  });

  it("maps columns strictly by status.id even when sharing statusCategory", () => {
    render(
      <KanbanBoard
        statuses={STATUSES}
        issues={ISSUES}
        onSelectIssue={vi.fn()}
        onMoveIssue={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "By Story" }));

    const col10 = screen.getByTestId("kanban-column-10");
    const col11 = screen.getByTestId("kanban-column-11");

    expect(within(col10).getByText("PROJ-10")).toBeInTheDocument();
    expect(within(col10).queryByText("PROJ-11")).not.toBeInTheDocument();
    expect(within(col11).getByText("PROJ-11")).toBeInTheDocument();
  });

  it("rolls back optimistic move and triggers error toast when transition is invalid", async () => {
    vi.mocked(tauri.getIssueTransitions).mockResolvedValueOnce([
      { id: "t1", name: "To Review", to: STATUSES[1] },
    ]);

    const queryClient = new QueryClient();
    const initialBootstrap: BootstrapData = {
      statuses: STATUSES,
      issues: ISSUES,
      activeSprint: null,
      currentUser: { accountId: "u1", displayName: "Alice" },
    };
    queryClient.setQueryData(bootstrapQueryKey("PROJ"), initialBootstrap);

    const onErrorToast = vi.fn();

    function TestHarness() {
      const mutation = useTransitionIssue("PROJ", onErrorToast);
      return (
        <button
          type="button"
          onClick={() =>
            mutation.mutate({ issueKey: "PROJ-10", targetStatus: STATUSES[2] })
          }
        >
          Move to Done
        </button>
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <TestHarness />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Move to Done" }));

    await waitFor(() => {
      expect(onErrorToast).toHaveBeenCalledWith(
        expect.stringContaining('No valid workflow transition'),
      );
    });

    const cached = queryClient.getQueryData<BootstrapData>(
      bootstrapQueryKey("PROJ"),
    );
    expect(cached?.issues.find((i) => i.key === "PROJ-10")?.status.id).toBe(
      "10",
    );
  });
});
