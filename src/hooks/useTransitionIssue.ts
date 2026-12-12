import { useMutation, useQueryClient } from "@tanstack/react-query";
import { bootstrapQueryKey } from "./useBootstrap";
import {
  getIssueTransitions,
  parseAppError,
  transitionIssue,
} from "../lib/tauri";
import type { BootstrapData, JiraStatus } from "../types/jira";

interface TransitionVariables {
  issueKey: string;
  targetStatus: JiraStatus;
}

interface TransitionContext {
  previous?: BootstrapData;
}

export function useTransitionIssue(
  projectKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = bootstrapQueryKey(projectKey);

  return useMutation<void, Error, TransitionVariables, TransitionContext>({
    mutationFn: async ({ issueKey, targetStatus }) => {
      const transitions = await getIssueTransitions(issueKey);
      const match =
        transitions.find((t) => t.to.id === targetStatus.id) ??
        transitions.find(
          (t) => t.to.name.toLowerCase() === targetStatus.name.toLowerCase(),
        );

      if (!match) {
        throw new Error(
          `No valid workflow transition from current status to "${targetStatus.name}" for ${issueKey}.`,
        );
      }

      await transitionIssue(issueKey, match.id);
    },
    onMutate: async ({ issueKey, targetStatus }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<BootstrapData>(queryKey);

      if (previous) {
        queryClient.setQueryData<BootstrapData>(queryKey, {
          ...previous,
          issues: previous.issues.map((issue) =>
            issue.key === issueKey ? { ...issue, status: targetStatus } : issue,
          ),
        });
      }

      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      const parsed = parseAppError(err);
      onErrorToast(parsed.message);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}
