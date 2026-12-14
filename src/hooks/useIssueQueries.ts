import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  const [remoteUsers, setRemoteUsers] = useState<JiraUser[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setRemoteUsers(null);
      setLoading(false);
      return;
    }

    const trimmed = query.trim();
    if (requireQuery && !trimmed) {
      setRemoteUsers(null);
      setLoading(false);
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      searchAssignableUsers(trimmed, projectKey)
        .then((users) => {
          if (active) setRemoteUsers(users);
        })
        .catch(() => {
          if (active) setRemoteUsers(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, debounceMs);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [enabled, query, projectKey, debounceMs, requireQuery]);

  const users = useMemo(() => {
    const base = remoteUsers ?? [];
    if (!currentUser) return base;
    const q = query.trim().toLowerCase();
    const matchesCurrent =
      !q || currentUser.displayName.toLowerCase().includes(q);
    if (!matchesCurrent) return base;
    const rest = base.filter((u) => u.accountId !== currentUser.accountId);
    return [currentUser, ...rest];
  }, [remoteUsers, currentUser, query]);

  return { users, remoteUsers, loading };
}
