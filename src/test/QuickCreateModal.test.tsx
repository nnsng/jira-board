import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { QuickCreateModal } from "../components/QuickCreateModal";
import * as tauri from "../lib/tauri";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>("../lib/tauri");
  return {
    ...actual,
    searchAssignableUsers: vi.fn().mockResolvedValue([
      { accountId: "u2", displayName: "Bob" },
      { accountId: "me", displayName: "Alice" },
    ]),
  };
});

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("QuickCreateModal", () => {
  it("creates a subtask with parentKey and hides Sprint when parentIssue is set", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    renderWithQuery(
      <QuickCreateModal
        projectKey="PROJ"
        availablePriorities={[{ id: "1", name: "High" }]}
        availableSprints={[{ id: 10, name: "Sprint 1", state: "active" }]}
        parentIssue={{ key: "PROJ-42", summary: "Parent Story" }}
        onClose={onClose}
        onCreate={onCreate}
      />,
    );

    expect(screen.getByText("Create Subtask (PROJ)")).toBeInTheDocument();
    expect(screen.getByText("PROJ-42")).toBeInTheDocument();
    expect(screen.getByText("Parent Story")).toBeInTheDocument();
    expect(screen.queryByLabelText("Sprint")).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Short summary"), {
      target: { value: "Implement subtask API" },
    });
    fireEvent.change(screen.getByLabelText("Original Estimate"), {
      target: { value: "2h 30m" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Subtask" }));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        projectKey: "PROJ",
        issueType: "Sub-task",
        summary: "Implement subtask API",
        description: undefined,
        priorityName: undefined,
        assigneeId: undefined,
        sprintId: undefined,
        epicKey: undefined,
        parentKey: "PROJ-42",
        originalEstimate: "2h 30m",
      });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows currentUser directly below Unassigned in AssigneePicker without duplicating", async () => {
    renderWithQuery(
      <QuickCreateModal
        projectKey="PROJ"
        availablePriorities={[]}
        availableSprints={[]}
        currentUser={{ accountId: "me", displayName: "Alice" }}
        onClose={vi.fn()}
        onCreate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Unassigned/i }));

    await waitFor(() => {
      expect(tauri.searchAssignableUsers).toHaveBeenCalled();
      expect(screen.getAllByRole("option")).toHaveLength(3);
    });

    const options = screen.getAllByRole("option");
    expect(options[0]).toHaveTextContent("Unassigned");
    expect(options[1]).toHaveTextContent("Alice");
    expect(options[2]).toHaveTextContent("Bob");
    expect(options).toHaveLength(3);
  });
});
