import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ContextMenuProvider } from "../components/ui/ContextMenu";
import * as tauri from "../lib/tauri";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    openExternalUrl: vi.fn().mockResolvedValue(undefined),
  };
});

describe("ContextMenuProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
        readText: vi.fn().mockResolvedValue("pasted-text"),
      },
    });
  });

  it("shows issue actions on right-click of [data-issue-key] and triggers Open / Open in New Tab / Copy", () => {
    const onOpenIssue = vi.fn();
    render(
      <ContextMenuProvider
        jiraDomain="jira.example.com"
        onOpenIssue={onOpenIssue}
      >
        <div data-issue-key="ASETEMP-2102">Issue Card</div>
      </ContextMenuProvider>,
    );

    const card = screen.getByText("Issue Card");
    fireEvent.contextMenu(card, { clientX: 100, clientY: 120 });

    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Open" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Open in New Tab" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Copy Issue Key" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: "Open in New Tab" }));
    expect(onOpenIssue).toHaveBeenCalledWith("ASETEMP-2102", true);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    fireEvent.contextMenu(card, { clientX: 100, clientY: 120 });
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy Jira Link" }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      "https://jira.example.com/browse/ASETEMP-2102",
    );

    fireEvent.contextMenu(card, { clientX: 100, clientY: 120 });
    fireEvent.click(screen.getByRole("menuitem", { name: "Open in Jira" }));
    expect(tauri.openExternalUrl).toHaveBeenCalledWith(
      "https://jira.example.com/browse/ASETEMP-2102",
    );
  });

  it("shows Create Subtask in issue context menu when enabled", () => {
    const onCreateSubtask = vi.fn();
    render(
      <ContextMenuProvider
        jiraDomain="jira.example.com"
        onOpenIssue={vi.fn()}
        canCreateSubtask={(key) => key === "PROJ-1"}
        onCreateSubtask={onCreateSubtask}
      >
        <div data-issue-key="PROJ-1">Parent Issue</div>
        <div data-issue-key="PROJ-2">Subtask Issue</div>
      </ContextMenuProvider>,
    );

    fireEvent.contextMenu(screen.getByText("Parent Issue"), {
      clientX: 80,
      clientY: 80,
    });
    const item = screen.getByRole("menuitem", { name: "Create Subtask" });
    fireEvent.click(item);
    expect(onCreateSubtask).toHaveBeenCalledWith("PROJ-1");

    fireEvent.contextMenu(screen.getByText("Subtask Issue"), {
      clientX: 80,
      clientY: 80,
    });
    expect(
      screen.queryByRole("menuitem", { name: "Create Subtask" }),
    ).not.toBeInTheDocument();
  });

  it("shows edit actions on right-click inside an input", () => {
    render(
      <ContextMenuProvider jiraDomain="jira.example.com" onOpenIssue={vi.fn()}>
        <input aria-label="Summary" defaultValue="hello" />
      </ContextMenuProvider>,
    );

    const input = screen.getByLabelText("Summary");
    fireEvent.contextMenu(input, { clientX: 50, clientY: 50 });

    expect(screen.getByRole("menuitem", { name: /Cut/i })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: /Copy/i })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: /Paste/i })).toBeEnabled();
    expect(screen.getByRole("menuitem", { name: /Select All/i })).toBeEnabled();
  });

  it("shows app actions on empty area and closes on Escape", () => {
    const onRefresh = vi.fn();
    render(
      <ContextMenuProvider
        jiraDomain="jira.example.com"
        onOpenIssue={vi.fn()}
        onRefresh={onRefresh}
        onOpenSettings={vi.fn()}
      >
        <div>Empty Background</div>
      </ContextMenuProvider>,
    );

    fireEvent.contextMenu(screen.getByText("Empty Background"));
    expect(
      screen.getByRole("menuitem", { name: "Refresh Board" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Create Issue/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Settings" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
