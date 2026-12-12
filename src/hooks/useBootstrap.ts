import { useQuery } from "@tanstack/react-query";
import { fetchProjectBootstrap, parseAppError } from "../lib/tauri";
import type { AppError, BootstrapData } from "../types/jira";

export type ConnectionState = "connected" | "syncing" | "disconnected";

export const BOOTSTRAP_REFETCH_INTERVAL_MS = 45_000;

export function bootstrapQueryKey(projectKey: string) {
  return ["bootstrap", projectKey] as const;
}

export function useBootstrap(projectKey: string | undefined, enabled = true) {
  const query = useQuery<BootstrapData, AppError>({
    queryKey: bootstrapQueryKey(projectKey ?? ""),
    queryFn: async () => {
      try {
        return await fetchProjectBootstrap(projectKey!);
      } catch (err) {
        throw parseAppError(err);
      }
    },
    enabled: Boolean(projectKey) && enabled,
    refetchInterval: BOOTSTRAP_REFETCH_INTERVAL_MS,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const connectionState: ConnectionState = query.isError
    ? "disconnected"
    : query.isFetching
      ? "syncing"
      : query.isSuccess
        ? "connected"
        : "syncing";

  return {
    ...query,
    connectionState,
  };
}
