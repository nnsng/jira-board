import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";

import { TaskPanel, type TabDraft } from "../components/TaskPanel";
import { bootstrapQueryKey } from "../hooks/useBootstrap";
import { useUpdateIssue } from "../hooks/useIssueMutations";
import * as tauri from "../lib/tauri";
import type { BootstrapData, JiraIssue } from "../types/jira";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>("../lib/tauri");
  return {
    ...actual,
    getIssueTransitions: vi.fn().mockResolvedValue([]),
    searchAssignableUsers: vi.fn().mockResolvedValue([{ accountId: "u2", displayName: "Bob" }]),
    getIssueDetails: vi.fn().mockResolvedValue({
      comments: [
        {
          id: "c1",
          author: { accountId: "u1", displayName: "Alice" },
          body: "Initial comment",
          created: "2026-12-12T10:00:00Z",
        },
      ],
      attachments: [],
      worklogs: [
        {
          id: "w1",
          author: { accountId: "u1", displayName: "Alice" },
          comment: "Initial investigation",
          started: "2026-12-12T09:00:00.000+0700",
          timeSpent: "1h 30m",
          timeSpentSeconds: 5400,
          created: "2026-12-12T10:30:00.000+0700",
        },
      ],
      timeTracking: {
        originalEstimate: "4h",
        remainingEstimate: "2h 30m",
        timeSpent: "1h 30m",
        originalEstimateSeconds: 14400,
        remainingEstimateSeconds: 9000,
        timeSpentSeconds: 5400,
      },
    }),
    updateIssue: vi.fn(),
    fetchAttachmentText: vi.fn(),
    saveAttachment: vi.fn(),
    fetchAvatar: vi.fn(),
    uploadAttachment: vi.fn(),
  };
});

const ISSUES: JiraIssue[] = [
  {
    id: "1",
    key: "PROJ-1",
    summary: "First task",
    status: { id: "10", name: "To Do", statusCategory: "To Do" },
    updated: "",
  },
  {
    id: "2",
    key: "PROJ-2",
    summary: "Second task",
    status: { id: "10", name: "To Do", statusCategory: "To Do" },
    updated: "",
  },
];

describe("TaskPanel multi-tab drafts and optimistic updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("preserves unsaved comment drafts when switching between tabs", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    function Wrapper() {
      const [activeKey, setActiveKey] = useState("PROJ-1");
      const [drafts, setDrafts] = useState<Record<string, TabDraft>>({});
      return (
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey={activeKey}
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={drafts}
          onUpdateDraft={(key, patch) =>
            setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
          }
          onSelectTab={setActiveKey}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <Wrapper />
      </QueryClientProvider>,
    );

    // Switch to Comments tab and type a draft on PROJ-1
    fireEvent.click(screen.getByRole("button", { name: /^comments/i }));
    const commentBox = await screen.findByLabelText("Add a comment");
    fireEvent.change(commentBox, { target: { value: "Draft for PROJ-1" } });

    // Switch to PROJ-2 tab (starts on Details independently), open Comments, verify empty comment box, then switch back to PROJ-1
    fireEvent.click(screen.getByRole("tab", { name: /PROJ-2/i }));
    fireEvent.click(screen.getByRole("button", { name: /^comments/i }));
    expect(screen.getByLabelText("Add a comment")).toHaveValue("");

    fireEvent.click(screen.getByRole("tab", { name: /PROJ-1/i }));
    expect(screen.getByLabelText("Add a comment")).toHaveValue("Draft for PROJ-1");
  });

  it("rolls back optimistic field update and shows toast on error", async () => {
    vi.mocked(tauri.updateIssue).mockRejectedValueOnce({
      kind: "JiraValidationError",
      message: "Summary cannot be empty",
    });

    const queryClient = new QueryClient();
    const initial: BootstrapData = {
      statuses: [{ id: "10", name: "To Do", statusCategory: "To Do" }],
      issues: ISSUES,
      activeSprint: null,
      currentUser: { accountId: "u1", displayName: "Alice" },
    };
    queryClient.setQueryData(bootstrapQueryKey("PROJ"), initial);

    const onErrorToast = vi.fn();

    function TestUpdate() {
      const mutation = useUpdateIssue("PROJ", onErrorToast);
      return (
        <button
          type="button"
          onClick={() =>
            mutation.mutate({
              issueKey: "PROJ-1",
              fields: { summary: "Bad update" },
            })
          }
        >
          Update Summary
        </button>
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <TestUpdate />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Update Summary" }));

    await waitFor(() => {
      expect(onErrorToast).toHaveBeenCalledWith("Summary cannot be empty");
    });

    const cached = queryClient.getQueryData<BootstrapData>(bootstrapQueryKey("PROJ"));
    expect(cached?.issues[0].summary).toBe("First task");
  });

  it("renders worklogs, time tracking summary, and submits a new worklog", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onAddWorklog = vi.fn().mockResolvedValue(undefined);

    function Wrapper() {
      const [drafts, setDrafts] = useState<Record<string, TabDraft>>({});
      return (
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={drafts}
          onUpdateDraft={(key, patch) =>
            setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
          }
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
          onAddWorklog={onAddWorklog}
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <Wrapper />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Worklog/i }));

    await waitFor(() => {
      expect(screen.getByText("Initial investigation")).toBeInTheDocument();
    });
    expect(screen.getByText(/Estimate:/i)).toBeInTheDocument();
    expect(screen.getAllByText("4h").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("2h 30m")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "1h" }));
    fireEvent.click(screen.getByRole("button", { name: /Log Work/i }));

    await waitFor(() => {
      expect(onAddWorklog).toHaveBeenCalledTimes(1);
    });
    expect(onAddWorklog.mock.calls[0][0]).toBe("PROJ-1");
    expect(onAddWorklog.mock.calls[0][1].timeSpent).toBe("1h");
    expect(onAddWorklog.mock.calls[0][1].started).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{4}$/,
    );
    expect(onAddWorklog.mock.calls[0][1].commentAdf).toBeUndefined();
  });

  it("displays existing subtasks and creates a new subtask inline", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onCreateSubtask = vi.fn().mockResolvedValue(undefined);
    const onOpenParent = vi.fn();

    const childSubtask: JiraIssue = {
      id: "3",
      key: "PROJ-3",
      summary: "Existing subtask",
      status: { id: "10", name: "To Do", statusCategory: "To Do" },
      issueType: { id: "5", name: "Sub-task", subtask: true },
      parentKey: "PROJ-1",
      updated: "2026-04-01T10:00:00Z",
    };

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          allIssues={[...ISSUES, childSubtask]}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={onOpenParent}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
          onCreateSubtask={onCreateSubtask}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Existing subtask")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Existing subtask"));
    expect(onOpenParent).toHaveBeenCalledWith("PROJ-3");

    fireEvent.click(screen.getByRole("button", { name: /Add subtask/i }));
    const input = screen.getByLabelText("New subtask summary");
    fireEvent.change(input, { target: { value: "Write unit tests" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(onCreateSubtask).toHaveBeenCalledWith({
        projectKey: "PROJ",
        issueType: "Sub-task",
        summary: "Write unit tests",
        parentKey: "PROJ-1",
      });
    });
  });

  it("opens Create Subtask modal directly when onOpenCreateSubtaskModal is provided", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onOpenCreateSubtaskModal = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          allIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
          onOpenCreateSubtaskModal={onOpenCreateSubtaskModal}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Add subtask/i }));
    expect(onOpenCreateSubtaskModal).toHaveBeenCalledWith(ISSUES[0]);
  });

  it("autocompletes @mentions in comment and submits ADF mention node", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onAddComment = vi.fn().mockResolvedValue(undefined);

    function Wrapper() {
      const [drafts, setDrafts] = useState<Record<string, TabDraft>>({});
      return (
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={drafts}
          onUpdateDraft={(key, patch) =>
            setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
          }
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={onAddComment}
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <Wrapper />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^comments/i }));
    const commentBox = (await screen.findByLabelText("Add a comment")) as HTMLTextAreaElement;
    Object.defineProperty(commentBox, "selectionStart", {
      value: 9,
      writable: true,
      configurable: true,
    });
    fireEvent.change(commentBox, {
      target: { value: "Hello @Bo" },
    });

    const option = await screen.findByRole("option", { name: /Bob/i });
    fireEvent.mouseDown(option);

    expect(commentBox).toHaveValue("Hello @Bob ");

    fireEvent.click(screen.getByRole("button", { name: "Comment" }));
    await waitFor(() => {
      expect(onAddComment).toHaveBeenCalledTimes(1);
    });
    expect(onAddComment.mock.calls[0][0]).toBe("PROJ-1");
    expect(onAddComment.mock.calls[0][1]).toEqual({
      version: 1,
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Hello " },
            { type: "mention", attrs: { id: "u2", text: "@Bob" } },
          ],
        },
      ],
    });
  });

  it("edits and deletes an existing comment", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onUpdateComment = vi.fn().mockResolvedValue(undefined);
    const onDeleteComment = vi.fn().mockResolvedValue(undefined);

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          currentUser={{ accountId: "u1", displayName: "Alice" }}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
          onUpdateComment={onUpdateComment}
          onDeleteComment={onDeleteComment}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^comments/i }));
    const editBtn = await screen.findByRole("button", {
      name: "Edit comment c1",
    });
    expect(screen.getByText(/Dec 12, .*\b(AM|PM)\b/)).toBeInTheDocument();
    fireEvent.click(editBtn);

    const editBox = screen.getByLabelText("Edit comment");
    expect(editBox).toHaveValue("Initial comment");
    fireEvent.change(editBox, { target: { value: "Edited comment" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onUpdateComment).toHaveBeenCalledWith(
        "PROJ-1",
        "c1",
        expect.objectContaining({ type: "doc" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete comment c1" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(onDeleteComment).toHaveBeenCalledWith("PROJ-1", "c1");
    });
  });

  it("edits description without resetting cursor/IME composition, preserves draft across preview and tabs, and saves ADF", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onUpdateIssue = vi.fn();
    const issuesWithDesc: JiraIssue[] = [
      { ...ISSUES[0], description: "Initial PROJ-1 desc" },
      { ...ISSUES[1], description: "Initial PROJ-2 desc" },
    ];

    function Wrapper() {
      const [activeKey, setActiveKey] = useState("PROJ-1");
      const [drafts, setDrafts] = useState<Record<string, TabDraft>>({});
      return (
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={issuesWithDesc}
          activeKey={activeKey}
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={drafts}
          onUpdateDraft={(key, patch) =>
            setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
          }
          onSelectTab={setActiveKey}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={onUpdateIssue}
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <Wrapper />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const editor = screen.getByRole("textbox", {
      name: "Description editor",
    });
    expect(editor).toHaveTextContent("Initial PROJ-1 desc");
    expect(screen.getByRole("button", { name: "Bold (Ctrl+B)" })).toBeInTheDocument();

    // Simulate Vietnamese IME composition sequence without losing value
    fireEvent.compositionStart(editor);
    editor.innerHTML = "<p><strong>Mô tả</strong> mới</p>";
    fireEvent.input(editor);
    fireEvent.compositionEnd(editor);
    expect(editor).toHaveTextContent("Mô tả mới");

    // Switch to Preview and verify latest text renders
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByText("Mô tả").tagName).toBe("STRONG");

    // Switch back to Write and verify value is still intact
    fireEvent.click(screen.getByRole("button", { name: "Write" }));
    expect(screen.getByRole("textbox", { name: "Description editor" })).toHaveTextContent(
      "Mô tả mới",
    );

    // Switch to PROJ-2 tab, verify PROJ-2 description, then switch back to PROJ-1
    fireEvent.click(screen.getByRole("tab", { name: /PROJ-2/i }));
    expect(screen.getByText("Initial PROJ-2 desc")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /PROJ-1/i }));
    expect(screen.getByRole("textbox", { name: "Description editor" })).toHaveTextContent(
      "Mô tả mới",
    );

    // Save description
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onUpdateIssue).toHaveBeenCalledWith("PROJ-1", {
      description: expect.objectContaining({
        type: "doc",
        content: [
          expect.objectContaining({
            type: "paragraph",
            content: [
              { type: "text", text: "Mô tả", marks: [{ type: "strong" }] },
              { type: "text", text: " mới" },
            ],
          }),
        ],
      }),
    });
  });

  it("validates and saves edited original estimate and remaining estimate", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onUpdateIssue = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={onUpdateIssue}
          onAddComment={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Worklog/i }));

    await waitFor(() => {
      expect(screen.getByText("Initial investigation")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Edit estimate and remaining"));

    const origInput = screen.getByLabelText("Original Estimate");
    const remInput = screen.getByLabelText("Remaining Estimate");
    expect(origInput).toHaveValue("4h");
    expect(remInput).toHaveValue("2h 30m");

    // Invalid format shows error and does not save
    fireEvent.change(origInput, { target: { value: "invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText(/Use Jira format/i)).toBeInTheDocument();
    expect(onUpdateIssue).not.toHaveBeenCalled();

    // Valid values save only changed fields
    fireEvent.change(origInput, { target: { value: "6h" } });
    fireEvent.change(remInput, { target: { value: "3h" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onUpdateIssue).toHaveBeenCalledWith("PROJ-1", {
      originalEstimate: "6h",
      remainingEstimate: "3h",
    });
  });

  it("previews a JSON attachment as text instead of downloading it", async () => {
    vi.mocked(tauri.getIssueDetails).mockResolvedValueOnce({
      comments: [],
      attachments: [
        {
          id: "att-1",
          filename: "ASETEMP-1958.json",
          mimeType: "application/json",
          size: 1400,
          content: "https://acme.atlassian.net/secure/attachment/att-1/ASETEMP-1958.json",
        },
      ],
      worklogs: [],
    });
    const fetchAttachmentTextMock = vi
      .mocked(tauri.fetchAttachmentText)
      .mockResolvedValue('{"hello":"world"}');

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Attachments/i }));
    await waitFor(() => {
      expect(screen.getByText("ASETEMP-1958.json")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("ASETEMP-1958.json"));

    expect(fetchAttachmentTextMock).toHaveBeenCalledWith(
      "https://acme.atlassian.net/secure/attachment/att-1/ASETEMP-1958.json",
    );
    await waitFor(() => {
      expect(screen.getByText('{"hello":"world"}')).toBeInTheDocument();
    });
    expect(tauri.saveAttachment).not.toHaveBeenCalled();
  });

  it("opens the text preview for a [^file] wiki attachment reference in the description", async () => {
    vi.mocked(tauri.getIssueDetails).mockResolvedValueOnce({
      description: "Log Ref : [^ASETEMP-1958.json]",
      comments: [],
      attachments: [
        {
          id: "att-1",
          filename: "ASETEMP-1958.json",
          mimeType: "application/json",
          size: 1400,
          content: "https://acme.atlassian.net/secure/attachment/att-1/ASETEMP-1958.json",
        },
      ],
      worklogs: [],
    });
    vi.mocked(tauri.fetchAttachmentText).mockResolvedValue('{"hello":"world"}');

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /ASETEMP-1958\.json/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /ASETEMP-1958\.json/i }));

    await waitFor(() => {
      expect(screen.getByText('{"hello":"world"}')).toBeInTheDocument();
    });
    expect(tauri.saveAttachment).not.toHaveBeenCalled();
    expect(tauri.fetchAvatar).not.toHaveBeenCalled();
  });

  it("preserves an existing @mention as an ADF mention node when saving an unrelated comment edit", async () => {
    vi.mocked(tauri.getIssueDetails).mockResolvedValueOnce({
      comments: [
        {
          id: "c1",
          author: { accountId: "u1", displayName: "Alice" },
          body: {
            version: 1,
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  { type: "text", text: "Hello " },
                  { type: "mention", attrs: { id: "u2", text: "@Bob" } },
                ],
              },
            ],
          },
          created: "2026-12-12T10:00:00Z",
        },
      ],
      attachments: [],
      worklogs: [],
    });
    const onUpdateComment = vi.fn().mockResolvedValue(undefined);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          currentUser={{ accountId: "u1", displayName: "Alice" }}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
          onUpdateComment={onUpdateComment}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^comments/i }));
    const editBtn = await screen.findByRole("button", { name: "Edit comment c1" });
    fireEvent.click(editBtn);

    const editBox = screen.getByLabelText("Edit comment");
    expect(editBox).toHaveValue("Hello @Bob");
    fireEvent.change(editBox, { target: { value: "Hello @Bob, thanks!" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onUpdateComment).toHaveBeenCalledWith(
        "PROJ-1",
        "c1",
        expect.objectContaining({
          content: [
            expect.objectContaining({
              content: expect.arrayContaining([
                { type: "mention", attrs: { id: "u2", text: "@Bob" } },
              ]),
            }),
          ],
        }),
      );
    });
  });

  it("renders an ADF media node in a comment as a clickable attachment instead of dropping it", async () => {
    vi.mocked(tauri.getIssueDetails).mockResolvedValueOnce({
      comments: [
        {
          id: "c1",
          author: { accountId: "u1", displayName: "Alice" },
          body: {
            version: 1,
            type: "doc",
            content: [
              {
                type: "mediaSingle",
                content: [{ type: "media", attrs: { id: "att-1", type: "file" } }],
              },
            ],
          },
          created: "2026-12-12T10:00:00Z",
        },
      ],
      attachments: [
        {
          id: "att-1",
          filename: "notes.json",
          mimeType: "application/json",
          size: 10,
          content: "https://acme.atlassian.net/secure/attachment/att-1/notes.json",
        },
      ],
      worklogs: [],
    });
    vi.mocked(tauri.fetchAttachmentText).mockResolvedValue("{}");

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={{}}
          onUpdateDraft={vi.fn()}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^comments/i }));
    const attachmentBtn = await screen.findByRole("button", { name: /notes\.json/i });
    fireEvent.click(attachmentBtn);

    await waitFor(() => {
      expect(tauri.fetchAttachmentText).toHaveBeenCalledWith(
        "https://acme.atlassian.net/secure/attachment/att-1/notes.json",
      );
    });
  });

  it("uploads a file from the comment box and inserts a [^filename] reference", async () => {
    vi.mocked(tauri.uploadAttachment).mockResolvedValueOnce({
      id: "att-2",
      filename: "log.txt",
      mimeType: "text/plain",
      size: 5,
      content: "https://acme.atlassian.net/secure/attachment/att-2/log.txt",
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    function Wrapper() {
      const [drafts, setDrafts] = useState<Record<string, TabDraft>>({});
      return (
        <TaskPanel
          projectKey="PROJ"
          jiraDomain="acme.atlassian.net"
          openIssues={ISSUES}
          activeKey="PROJ-1"
          availablePriorities={[]}
          availableSprints={[]}
          draftsByKey={drafts}
          onUpdateDraft={(key, patch) =>
            setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
          }
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onClosePanel={vi.fn()}
          onOpenParent={vi.fn()}
          onTransitionStatus={vi.fn()}
          onUpdateIssue={vi.fn()}
          onAddComment={vi.fn()}
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <Wrapper />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^comments/i }));
    await screen.findByLabelText("Add a comment");
    fireEvent.click(screen.getByTitle("Attach a file"));

    await waitFor(() => {
      expect(screen.getByLabelText("Add a comment")).toHaveValue("[^log.txt] ");
    });
  });
});
