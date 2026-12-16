import { useRef } from "react";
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

function mergeUniqueIssues(
  primary: JiraIssue[],
  secondary: JiraIssue[],
): JiraIssue[] {
  const existingKeys = new Set(primary.map((i) => i.key));
  const additions = secondary.filter((i) => !existingKeys.has(i.key));
  return additions.length > 0 ? [...primary, ...additions] : primary;
}

function reconcileBacklogIssues(
  prevIssues: JiraIssue[],
  backlogIssues: JiraIssue[],
  phase1Keys: Set<string>,
  prevBacklogKeys: Set<string>,
): JiraIssue[] {
  const freshByKey = new Map(backlogIssues.map((i) => [i.key, i]));
  const seenKeys = new Set<string>();
  const next: JiraIssue[] = [];

  for (const issue of prevIssues) {
    if (phase1Keys.has(issue.key)) {
      seenKeys.add(issue.key);
      next.push(issue);
    } else if (freshByKey.has(issue.key)) {
      seenKeys.add(issue.key);
      next.push(freshByKey.get(issue.key)!);
    } else if (!prevBacklogKeys.has(issue.key)) {
      seenKeys.add(issue.key);
      next.push(issue);
    }
  }

  for (const issue of backlogIssues) {
    if (!seenKeys.has(issue.key) && !phase1Keys.has(issue.key)) {
      seenKeys.add(issue.key);
      next.push(issue);
    }
  }

  return next;
}

export function useBootstrap(
  projectKey: string | undefined,
  enabled = true,
  selectedSprintId?: string,
) {
  const queryClient = useQueryClient();
  const phase1KeysByProject = useRef<Map<string, Set<string>>>(new Map());
  const prevBacklogKeysByProject = useRef<Map<string, Set<string>>>(new Map());

  const query = useQuery<BootstrapData, AppError>({
    queryKey: bootstrapQueryKey(projectKey ?? ""),
    queryFn: async () => {
      try {
        const bootstrap = await fetchProjectBootstrap(projectKey!);
        const prevPhase1Keys = phase1KeysByProject.current.get(projectKey!);
        phase1KeysByProject.current.set(
          projectKey!,
          new Set(bootstrap.issues.map((i) => i.key)),
        );
        const cachedBacklog = queryClient.getQueryData<JiraIssue[]>(
          bootstrapBacklogQueryKey(projectKey!),
        );
        if (cachedBacklog && cachedBacklog.length > 0) {
          const preservedBacklog = prevPhase1Keys
            ? cachedBacklog.filter((i) => !prevPhase1Keys.has(i.key))
            : cachedBacklog;
          return {
            ...bootstrap,
            issues: mergeUniqueIssues(bootstrap.issues, preservedBacklog),
          };
        }
        return bootstrap;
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
  const backlogQuery = useQuery<JiraIssue[], AppError>({
    queryKey: bootstrapBacklogQueryKey(projectKey ?? ""),
    queryFn: async () => {
      try {
        const backlogIssues = await fetchProjectBacklog(projectKey!);
        if (projectKey) {
          const phase1Keys =
            phase1KeysByProject.current.get(projectKey) ?? new Set<string>();
          const prevBacklogKeys =
            prevBacklogKeysByProject.current.get(projectKey) ?? new Set<string>();
          queryClient.setQueryData<BootstrapData>(
            bootstrapQueryKey(projectKey),
            (prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                issues: reconcileBacklogIssues(
                  prev.issues,
                  backlogIssues,
                  phase1Keys,
                  prevBacklogKeys,
                ),
              };
            },
          );
          prevBacklogKeysByProject.current.set(
            projectKey,
            new Set(backlogIssues.map((i) => i.key)),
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
    : query.isFetching || backlogQuery.isFetching || sprintQuery.isFetching
      ? "syncing"
      : query.isSuccess
        ? "connected"
        : "syncing";

  return {
    ...query,
    connectionState,
  };
}
