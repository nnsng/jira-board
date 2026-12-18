import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { getIssueTransitions, searchAssignableUsers } from "../lib/tauri";
import type { JiraTransition, JiraUser } from "../types/jira";

export function useIssueTransitions(issueKey?: string, enabled = true) {
  return useQuery<JiraTransition[]>({
    queryKey: ["issue-transitions", issueKey ?? ""],
    queryFn: () => getIssueTransitions(issueKey!),
    enabled: Boolean(issueKey) && enabled,
    staleTime: 30_000,
    retry: 1,
  });
}

interface UseAssignableUsersOptions {
  projectKey?: string;
  query: string;
  enabled: boolean;
  currentUser?: JiraUser | null;
  debounceMs?: number;
  requireQuery?: boolean;
}

export function useAssignableUsers({
  projectKey,
  query,
  enabled,
  currentUser,
  debounceMs = 150,
  requireQuery = false,
}: UseAssignableUsersOptions) {
  const trimmed = query.trim();
  const [debouncedQuery, setDebouncedQuery] = useState(trimmed);

  useEffect(() => {
    if (!enabled) return;
    if (!trimmed) {
      const timer = setTimeout(() => setDebouncedQuery(""), 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setDebouncedQuery(trimmed), debounceMs);
    return () => clearTimeout(timer);
  }, [enabled, trimmed, debounceMs]);

  const effectiveQuery = !trimmed ? "" : debouncedQuery;
  const shouldFetch = enabled && (!requireQuery || Boolean(effectiveQuery));

  const { data, isFetching } = useQuery<JiraUser[]>({
    queryKey: ["assignable-users", projectKey ?? "", effectiveQuery],
    queryFn: () => searchAssignableUsers(effectiveQuery, projectKey),
    enabled: shouldFetch,
    staleTime: 5 * 60_000,
    placeholderData: (prev) => prev,
    retry: 1,
  });

  const remoteUsers = shouldFetch ? (data ?? null) : null;
  const loading = shouldFetch && isFetching && !data;

  const users = useMemo(() => {
    const base = remoteUsers ?? [];
    if (!currentUser) return base;
    const q = query.trim().toLowerCase();
    const matchesCurrent = !q || currentUser.displayName.toLowerCase().includes(q);
    if (!matchesCurrent) return base;
    const rest = base.filter((u) => u.accountId !== currentUser.accountId);
    return [currentUser, ...rest];
  }, [remoteUsers, currentUser, query]);

  return { users, remoteUsers, loading };
}
