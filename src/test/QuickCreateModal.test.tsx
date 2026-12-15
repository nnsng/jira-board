import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QuickCreateModal } from "../components/QuickCreateModal";
import * as tauri from "../lib/tauri";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    searchAssignableUsers: vi.fn().mockResolvedValue([
      { accountId: "u2", displayName: "Bob" },
      { accountId: "me", displayName: "Alice" },
    ]),
  };
});

describe("QuickCreateModal", () => {
  it("creates a subtask with parentKey and hides Sprint when parentIssue is set", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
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
    render(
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
    });

    const options = screen.getAllByRole("option");
    expect(options[0]).toHaveTextContent("Unassigned");
    expect(options[1]).toHaveTextContent("Alice");
    expect(options[1]).toHaveTextContent("(Me)");
    expect(options[2]).toHaveTextContent("Bob");
    expect(options).toHaveLength(3);
  });
});
