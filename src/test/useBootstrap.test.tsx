import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { bootstrapQueryKey, useBootstrap } from "../hooks/useBootstrap";
import * as tauri from "../lib/tauri";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    fetchProjectBootstrap: vi.fn(),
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
});
