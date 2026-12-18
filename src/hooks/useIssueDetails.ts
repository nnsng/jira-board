import { useQuery } from "@tanstack/react-query";

import { getIssueDetails, parseAppError } from "../lib/tauri";
import type { AppError, IssueDetails } from "../types/jira";

export function issueDetailsQueryKey(issueKey: string) {
  return ["issue-details", issueKey] as const;
}

export function useIssueDetails(issueKey: string | undefined, enabled = true) {
  return useQuery<IssueDetails, AppError>({
    queryKey: issueDetailsQueryKey(issueKey ?? ""),
    queryFn: async () => {
      try {
        return await getIssueDetails(issueKey!);
      } catch (err) {
        throw parseAppError(err);
      }
    },
    enabled: Boolean(issueKey) && enabled,
    staleTime: 3 * 60_000,
    refetchOnWindowFocus: false,
    gcTime: 5 * 60_000, // Garbage-collected after 5 min of inactivity (Spec 03)
    retry: 1,
  });
}
