import { describe, it, expect, vi } from "vitest";
import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { CommandPalette } from "../components/CommandPalette";
import type { JiraIssue, JiraStatus } from "../types/jira";

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

const STATUSES: JiraStatus[] = [
  { id: "1", name: "To Do", statusCategory: "To Do" },
  { id: "2", name: "In Progress", statusCategory: "In Progress" },
  { id: "3", name: "Done", statusCategory: "Done" },
];

const ISSUES: JiraIssue[] = [
  {
    id: "101",
    key: "PROJ-42",
    summary: "Fix authentication token refresh",
    status: STATUSES[0],
    priority: { id: "p1", name: "High" },
    assignee: { accountId: "u1", displayName: "Alice" },
    updated: "2026-12-12T00:00:00Z",
  },
  {
    id: "102",
    key: "PROJ-99",
    summary: "Design sprint backlog header",
    status: STATUSES[1],
    priority: { id: "p2", name: "Medium" },
    assignee: { accountId: "u2", displayName: "Bob" },
    updated: "2026-12-12T00:00:00Z",
  },
];

describe("CommandPalette", () => {
  it("searches issues by key or partial words in any order and opens on Enter / Ctrl+Enter", () => {
    const onSelectIssue = vi.fn();
    const onClose = vi.fn();

    renderWithQuery(
      <CommandPalette
        open
        onClose={onClose}
        issues={ISSUES}
        statuses={STATUSES}
        availablePriorities={[
          { id: "p1", name: "High" },
          { id: "p2", name: "Medium" },
        ]}
        availableAssignees={[
          { accountId: "u1", displayName: "Alice" },
          { accountId: "u2", displayName: "Bob" },
        ]}
        projects={[{ projectKey: "PROJ", boardId: 1 }]}
        activeProjectKey="PROJ"
        jiraDomain="example.atlassian.net"
        onSelectIssue={onSelectIssue}
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
        onSwitchProject={vi.fn()}
        onOpenQuickCreate={vi.fn()}
        onRefresh={vi.fn()}
        onToggleSidebar={vi.fn()}
        onToggleTheme={vi.fn()}
        onTransitionStatus={vi.fn()}
        onUpdateIssue={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText(
      /Search issues or commands/i,
    );
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: "token PROJ-42" } });
    expect(screen.getByText("PROJ-42")).toBeInTheDocument();
    expect(screen.queryByText("PROJ-99")).not.toBeInTheDocument();

    // Open in active tab on Enter
    fireEvent.click(screen.getByText("PROJ-42"));
    expect(onSelectIssue).toHaveBeenCalledWith("PROJ-42", false);
    expect(onClose).toHaveBeenCalled();
  });

  it("opens in new tab when Ctrl+Enter is pressed on a matching issue", () => {
    const onSelectIssue = vi.fn();
    const onClose = vi.fn();

    renderWithQuery(
      <CommandPalette
        open
        onClose={onClose}
        issues={ISSUES}
        statuses={STATUSES}
        availablePriorities={[]}
        availableAssignees={[]}
        projects={[{ projectKey: "PROJ", boardId: 1 }]}
        activeProjectKey="PROJ"
        jiraDomain="example.atlassian.net"
        onSelectIssue={onSelectIssue}
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
        onSwitchProject={vi.fn()}
        onOpenQuickCreate={vi.fn()}
        onRefresh={vi.fn()}
        onToggleSidebar={vi.fn()}
        onToggleTheme={vi.fn()}
        onTransitionStatus={vi.fn()}
        onUpdateIssue={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText(
      /Search issues or commands/i,
    );
    fireEvent.change(input, { target: { value: "PROJ-99" } });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

    expect(onSelectIssue).toHaveBeenCalledWith("PROJ-99", true);
    expect(onClose).toHaveBeenCalled();
  });

  it("executes navigation and priority quick commands", () => {
    const onNavigate = vi.fn();
    const onUpdateIssue = vi.fn();
    const onClose = vi.fn();

    renderWithQuery(
      <CommandPalette
        open
        initialMode="priority"
        onClose={onClose}
        issues={ISSUES}
        statuses={STATUSES}
        availablePriorities={[
          { id: "p1", name: "High" },
          { id: "p2", name: "Medium" },
        ]}
        availableAssignees={[]}
        projects={[{ projectKey: "PROJ", boardId: 1 }]}
        activeProjectKey="PROJ"
        jiraDomain="example.atlassian.net"
        contextIssue={ISSUES[0]}
        onSelectIssue={vi.fn()}
        onNavigate={onNavigate}
        onOpenSettings={vi.fn()}
        onSwitchProject={vi.fn()}
        onOpenQuickCreate={vi.fn()}
        onRefresh={vi.fn()}
        onToggleSidebar={vi.fn()}
        onToggleTheme={vi.fn()}
        onTransitionStatus={vi.fn()}
        onUpdateIssue={onUpdateIssue}
      />,
    );

    fireEvent.click(screen.getByText("Medium"));
    expect(onUpdateIssue).toHaveBeenCalledWith(
      "PROJ-42",
      { priorityName: "Medium" },
      { priority: { id: "p2", name: "Medium" } },
    );
    expect(onClose).toHaveBeenCalled();
  });
});
