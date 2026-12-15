import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { bootstrapQueryKey } from "../hooks/useBootstrap";
import { issueDetailsQueryKey } from "../hooks/useIssueDetails";
import { useUpdateIssue } from "../hooks/useIssueMutations";
import { orderWithSubtasks } from "../components/ListView";
import { buildStorySwimlanes } from "../components/KanbanBoard";
import * as tauri from "../lib/tauri";
import type { BootstrapData, IssueDetails, JiraIssue } from "../types/jira";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    updateIssue: vi.fn(),
  };
});

describe("useUpdateIssue rollback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rolls back both bootstrap and issueDetails caches when updateIssue fails", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const originalDoc = {
      type: "doc" as const,
      version: 1 as const,
      content: [{ type: "paragraph", content: [{ type: "text", text: "Old" }] }],
    };
    const newDoc = {
      type: "doc" as const,
      version: 1 as const,
      content: [{ type: "paragraph", content: [{ type: "text", text: "New" }] }],
    };

    const bootstrapData: BootstrapData = {
      statuses: [{ id: "1", name: "To Do", statusCategory: "To Do" }],
      issues: [
        {
          id: "1",
          key: "PROJ-1",
          summary: "Test",
          description: originalDoc,
          status: { id: "1", name: "To Do", statusCategory: "To Do" },
          updated: "",
        },
      ],
      currentUser: { accountId: "u1", displayName: "User" },
    };
    const detailsData: IssueDetails = {
      description: originalDoc,
      comments: [],
      attachments: [],
    };

    queryClient.setQueryData(bootstrapQueryKey("PROJ"), bootstrapData);
    queryClient.setQueryData(issueDetailsQueryKey("PROJ-1"), detailsData);

    vi.mocked(tauri.updateIssue).mockRejectedValueOnce(new Error("Save failed"));
    const onErrorToast = vi.fn();

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => useUpdateIssue("PROJ", onErrorToast),
      { wrapper },
    );

    await act(async () => {
      result.current.mutate({
        issueKey: "PROJ-1",
        fields: { description: newDoc },
      });
    });

    await waitFor(() => {
      expect(onErrorToast).toHaveBeenCalledWith("Save failed");
    });

    expect(
      queryClient.getQueryData<BootstrapData>(bootstrapQueryKey("PROJ"))
        ?.issues[0].description,
    ).toEqual(originalDoc);
    expect(
      queryClient.getQueryData<IssueDetails>(issueDetailsQueryKey("PROJ-1"))
        ?.description,
    ).toEqual(originalDoc);
  });
});

describe("orderWithSubtasks", () => {
  it("orders subtasks according to parent.subtaskKeys", () => {
    const parent: JiraIssue = {
      id: "1",
      key: "PROJ-1",
      summary: "Parent",
      status: { id: "1", name: "To Do", statusCategory: "To Do" },
      subtaskKeys: ["PROJ-3", "PROJ-2"],
      updated: "",
    };
    const sub2: JiraIssue = {
      id: "2",
      key: "PROJ-2",
      summary: "Sub 2",
      parentKey: "PROJ-1",
      issueType: { id: "st", name: "Sub-task", subtask: true },
      status: { id: "1", name: "To Do", statusCategory: "To Do" },
      updated: "",
    };
    const sub3: JiraIssue = {
      id: "3",
      key: "PROJ-3",
      summary: "Sub 3",
      parentKey: "PROJ-1",
      issueType: { id: "st", name: "Sub-task", subtask: true },
      status: { id: "1", name: "To Do", statusCategory: "To Do" },
      updated: "",
    };

    const ordered = orderWithSubtasks([parent, sub2, sub3]);
    expect(ordered.map((o) => o.issue.key)).toEqual([
      "PROJ-1",
      "PROJ-3",
      "PROJ-2",
    ]);

    const { swimlanes } = buildStorySwimlanes([parent, sub2, sub3]);
    expect(swimlanes[0]?.items.map((i) => i.key)).toEqual([
      "PROJ-3",
      "PROJ-2",
    ]);
  });
});
