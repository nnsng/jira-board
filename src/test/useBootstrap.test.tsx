import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  bootstrapBacklogQueryKey,
  bootstrapQueryKey,
  useBootstrap,
} from "../hooks/useBootstrap";
import * as tauri from "../lib/tauri";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    fetchProjectBootstrap: vi.fn(),
    fetchProjectBacklog: vi.fn().mockResolvedValue([]),
  };
});

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("useBootstrap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("scopes query key by projectKey", () => {
    expect(bootstrapQueryKey("PROJ")).toEqual(["bootstrap", "PROJ"]);
    expect(bootstrapQueryKey("OPS")).toEqual(["bootstrap", "OPS"]);
  });

  it("transitions to connected when bootstrap succeeds", async () => {
    vi.mocked(tauri.fetchProjectBootstrap).mockResolvedValueOnce({
      statuses: [{ id: "1", name: "To Do", statusCategory: "To Do" }],
      issues: [],
      activeSprint: null,
      currentUser: { accountId: "acc-1", displayName: "Jane Doe" },
    });

    const { result } = renderHook(() => useBootstrap("PROJ"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.connectionState).toBe("connected");
    });
    expect(result.current.data?.currentUser.displayName).toBe("Jane Doe");
  });

  it("transitions to disconnected on NetworkError", async () => {
    vi.mocked(tauri.fetchProjectBootstrap).mockRejectedValue({
      kind: "NetworkError",
      message: "Connection timed out",
    });

    const { result } = renderHook(() => useBootstrap("PROJ"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.connectionState).toBe("disconnected");
    });
    expect(result.current.error?.kind).toBe("NetworkError");
  });

  it("merges Phase 2 background backlog issues without duplicating Phase 1 issues", async () => {
    vi.mocked(tauri.fetchProjectBootstrap).mockResolvedValueOnce({
      statuses: [{ id: "1", name: "To Do", statusCategory: "To Do" }],
      issues: [
        {
          id: "1",
          key: "PROJ-1",
          summary: "Open sprint issue",
          status: { id: "1", name: "To Do", statusCategory: "To Do" },
          updated: "",
        },
      ],
      activeSprint: null,
      currentUser: { accountId: "acc-1", displayName: "Jane Doe" },
    });

    vi.mocked(tauri.fetchProjectBacklog).mockResolvedValueOnce([
      {
        id: "1",
        key: "PROJ-1",
        summary: "Duplicate open sprint issue",
        status: { id: "1", name: "To Do", statusCategory: "To Do" },
        updated: "",
      },
      {
        id: "2",
        key: "PROJ-2",
        summary: "Backlog issue",
        status: { id: "1", name: "To Do", statusCategory: "To Do" },
        updated: "",
      },
    ]);

    const { result } = renderHook(() => useBootstrap("PROJ"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data?.issues).toHaveLength(2);
    });
    expect(result.current.data?.issues.map((i) => i.key)).toEqual([
      "PROJ-1",
      "PROJ-2",
    ]);
    expect(result.current.data?.issues[0].summary).toBe("Open sprint issue");
  });

  it("preserves cached backlog issues when bootstrap refetches", async () => {
    vi.mocked(tauri.fetchProjectBootstrap).mockResolvedValue({
      statuses: [{ id: "1", name: "To Do", statusCategory: "To Do" }],
      issues: [
        {
          id: "1",
          key: "PROJ-1",
          summary: "Open sprint issue",
          status: { id: "1", name: "To Do", statusCategory: "To Do" },
          updated: "",
        },
      ],
      activeSprint: null,
      currentUser: { accountId: "acc-1", displayName: "Jane Doe" },
    });

    vi.mocked(tauri.fetchProjectBacklog).mockResolvedValueOnce([
      {
        id: "2",
        key: "PROJ-2",
        summary: "Future sprint / backlog issue",
        status: { id: "1", name: "To Do", statusCategory: "To Do" },
        updated: "",
      },
    ]);

    const { result } = renderHook(() => useBootstrap("PROJ"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data?.issues).toHaveLength(2);
    });

    await result.current.refetch();

    await waitFor(() => {
      expect(result.current.data?.issues.map((i) => i.key)).toEqual([
        "PROJ-1",
        "PROJ-2",
      ]);
    });
  });

  it("updates and removes stale backlog issues when backlog query refreshes", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, retryDelay: 0 } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    vi.mocked(tauri.fetchProjectBootstrap).mockResolvedValue({
      statuses: [{ id: "1", name: "To Do", statusCategory: "To Do" }],
      issues: [
        {
          id: "1",
          key: "PROJ-1",
          summary: "Open sprint issue",
          status: { id: "1", name: "To Do", statusCategory: "To Do" },
          updated: "",
        },
      ],
      activeSprint: null,
      currentUser: { accountId: "acc-1", displayName: "Jane Doe" },
    });

    vi.mocked(tauri.fetchProjectBacklog)
      .mockResolvedValueOnce([
        {
          id: "2",
          key: "PROJ-2",
          summary: "Old backlog summary",
          status: { id: "1", name: "To Do", statusCategory: "To Do" },
          updated: "",
        },
        {
          id: "3",
          key: "PROJ-3",
          summary: "Removed from backlog",
          status: { id: "1", name: "To Do", statusCategory: "To Do" },
          updated: "",
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "2",
          key: "PROJ-2",
          summary: "Updated backlog summary",
          status: { id: "1", name: "To Do", statusCategory: "To Do" },
          updated: "",
        },
      ]);

    const { result } = renderHook(() => useBootstrap("PROJ"), { wrapper });

    await waitFor(() => {
      expect(result.current.data?.issues).toHaveLength(3);
    });

    await client.invalidateQueries({
      queryKey: bootstrapBacklogQueryKey("PROJ"),
    });

    await waitFor(() => {
      expect(result.current.data?.issues).toHaveLength(2);
    });
    expect(result.current.data?.issues.map((i) => [i.key, i.summary])).toEqual([
      ["PROJ-1", "Open sprint issue"],
      ["PROJ-2", "Updated backlog summary"],
    ]);
  });

  it("does not resurrect removed open-sprint issues from cached backlog on bootstrap refetch", async () => {
    vi.mocked(tauri.fetchProjectBootstrap)
      .mockResolvedValueOnce({
        statuses: [{ id: "1", name: "To Do", statusCategory: "To Do" }],
        issues: [
          {
            id: "1",
            key: "PROJ-1",
            summary: "Open sprint issue",
            status: { id: "1", name: "To Do", statusCategory: "To Do" },
            updated: "",
          },
        ],
        activeSprint: null,
        currentUser: { accountId: "acc-1", displayName: "Jane Doe" },
      })
      .mockResolvedValueOnce({
        statuses: [{ id: "1", name: "To Do", statusCategory: "To Do" }],
        issues: [],
        activeSprint: null,
        currentUser: { accountId: "acc-1", displayName: "Jane Doe" },
      });

    vi.mocked(tauri.fetchProjectBacklog).mockResolvedValueOnce([
      {
        id: "1",
        key: "PROJ-1",
        summary: "Open sprint issue",
        status: { id: "1", name: "To Do", statusCategory: "To Do" },
        updated: "",
      },
      {
        id: "2",
        key: "PROJ-2",
        summary: "Backlog issue",
        status: { id: "1", name: "To Do", statusCategory: "To Do" },
        updated: "",
      },
    ]);

    const { result } = renderHook(() => useBootstrap("PROJ"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data?.issues).toHaveLength(2);
    });

    await result.current.refetch();

    await waitFor(() => {
      expect(result.current.data?.issues.map((i) => i.key)).toEqual(["PROJ-2"]);
    });
  });
});
