import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchProjectBacklog,
  fetchProjectBootstrap,
  fetchSprintIssues,
  parseAppError,
} from "../lib/tauri";
import type { AppError, BootstrapData, JiraIssue } from "../types/jira";

export type ConnectionState = "connected" | "syncing" | "disconnected";

export const BOOTSTRAP_REFETCH_INTERVAL_MS = 15 * 60_000;
export const BOOTSTRAP_STALE_TIME_MS = 5 * 60_000;

export function bootstrapQueryKey(projectKey: string) {
  return ["bootstrap", projectKey] as const;
}

export function bootstrapBacklogQueryKey(projectKey: string) {
  return ["bootstrap-backlog", projectKey] as const;
}

export function useBootstrap(
  projectKey: string | undefined,
  enabled = true,
  selectedSprintId?: string,
) {
  const queryClient = useQueryClient();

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
    staleTime: BOOTSTRAP_STALE_TIME_MS,
    refetchInterval: BOOTSTRAP_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  // Phase 2 (Background): fetch Backlog & non-open-sprint issues after Phase 1 renders the Board
  useQuery<JiraIssue[], AppError>({
    queryKey: bootstrapBacklogQueryKey(projectKey ?? ""),
    queryFn: async () => {
      try {
        const backlogIssues = await fetchProjectBacklog(projectKey!);
        if (backlogIssues.length > 0 && projectKey) {
          queryClient.setQueryData<BootstrapData>(
            bootstrapQueryKey(projectKey),
            (prev) => {
              if (!prev) return prev;
              const existingKeys = new Set(prev.issues.map((i) => i.key));
              const additions = backlogIssues.filter(
                (i) => !existingKeys.has(i.key),
              );
              if (additions.length === 0) return prev;
              return {
                ...prev,
                issues: [...prev.issues, ...additions],
              };
            },
          );
        }
        return backlogIssues;
      } catch {
        return [];
      }
    },
    enabled: Boolean(projectKey) && enabled && query.isSuccess,
    staleTime: BOOTSTRAP_REFETCH_INTERVAL_MS,
    refetchOnWindowFocus: false,
    retry: 0,
  });

  const sprintIdNum =
    selectedSprintId && selectedSprintId !== "__backlog__"
      ? Number(selectedSprintId)
      : null;
  const hasValidSprintId =
    sprintIdNum !== null && Number.isFinite(sprintIdNum) && sprintIdNum > 0;

  const sprintQuery = useQuery<JiraIssue[], AppError>({
    queryKey: ["sprint-issues", projectKey ?? "", sprintIdNum ?? 0] as const,
    queryFn: async () => {
      const sprintIssues = await fetchSprintIssues(projectKey!, sprintIdNum!);
      if (projectKey) {
        queryClient.setQueryData<BootstrapData>(
          bootstrapQueryKey(projectKey),
          (prev) => {
            if (!prev) return prev;
            const fetchedKeys = new Set(sprintIssues.map((i) => i.key));
            const remaining = prev.issues.filter(
              (i) => i.sprint?.id !== sprintIdNum && !fetchedKeys.has(i.key),
            );
            return {
              ...prev,
              issues: [...sprintIssues, ...remaining],
            };
          },
        );
      }
      return sprintIssues;
    },
    enabled: Boolean(projectKey) && enabled && query.isSuccess && hasValidSprintId,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const connectionState: ConnectionState = query.isError
    ? "disconnected"
    : query.isFetching || sprintQuery.isFetching
      ? "syncing"
      : query.isSuccess
        ? "connected"
        : "syncing";

  return {
    ...query,
    connectionState,
  };
}
