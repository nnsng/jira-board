import { useMutation, useQueryClient } from "@tanstack/react-query";
import { bootstrapQueryKey } from "./useBootstrap";
import { issueDetailsQueryKey } from "./useIssueDetails";
import {
  addComment,
  createIssue,
  parseAppError,
  updateIssue,
} from "../lib/tauri";
import type {
  BootstrapData,
  CreateIssuePayload,
  IssueDetails,
  JiraComment,
  JiraIssue,
  JiraSprint,
  JiraUser,
  PartialIssueFields,
} from "../types/jira";

interface UpdateIssueVars {
  issueKey: string;
  fields: PartialIssueFields;
  optimisticPatch?: Partial<JiraIssue>;
}

export function useUpdateIssue(
  projectKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = bootstrapQueryKey(projectKey);

  return useMutation<void, Error, UpdateIssueVars, { previous?: BootstrapData }>(
    {
      mutationFn: ({ issueKey, fields }) => updateIssue(issueKey, fields),
      onMutate: async ({ issueKey, fields, optimisticPatch }) => {
        await queryClient.cancelQueries({ queryKey });
        const previous = queryClient.getQueryData<BootstrapData>(queryKey);
        if (previous) {
          queryClient.setQueryData<BootstrapData>(queryKey, {
            ...previous,
            issues: previous.issues.map((issue) => {
              if (issue.key !== issueKey) return issue;
              return {
                ...issue,
                ...(fields.summary !== undefined
                  ? { summary: fields.summary }
                  : {}),
                ...(fields.description !== undefined
                  ? { description: fields.description }
                  : {}),
                ...(fields.labels !== undefined
                  ? { labels: fields.labels }
                  : {}),
                ...(fields.storyPoints !== undefined
                  ? { storyPoints: fields.storyPoints ?? undefined }
                  : {}),
                ...(fields.dueDate !== undefined
                  ? { dueDate: fields.dueDate ?? undefined }
                  : {}),
                ...optimisticPatch,
              };
            }),
          });
        }
        if (fields.description !== undefined) {
          queryClient.setQueryData<IssueDetails>(
            issueDetailsQueryKey(issueKey),
            (prev) =>
              prev ? { ...prev, description: fields.description } : prev,
          );
        }
        return { previous };
      },
      onError: (err, _vars, context) => {
        if (context?.previous) {
          queryClient.setQueryData(queryKey, context.previous);
        }
        onErrorToast(parseAppError(err).message);
      },
      onSettled: (_data, _err, vars) => {
        void queryClient.invalidateQueries({ queryKey });
        if (vars.fields.description !== undefined) {
          void queryClient.invalidateQueries({
            queryKey: issueDetailsQueryKey(vars.issueKey),
          });
        }
      },
    },
  );
}

export function useAddComment(
  issueKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<JiraComment, Error, unknown>({
    mutationFn: (bodyAdf) => addComment(issueKey, bodyAdf),
    onSuccess: (created) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? { ...prev, comments: [...prev.comments, created] }
          : { comments: [created], changelog: [], attachments: [] },
      );
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useCreateIssue(
  projectKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = bootstrapQueryKey(projectKey);

  return useMutation<JiraIssue, Error, CreateIssuePayload>({
    mutationFn: (payload) => createIssue(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<BootstrapData>(queryKey, (prev) =>
        prev ? { ...prev, issues: [created, ...prev.issues] } : prev,
      );
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export type { JiraUser, JiraSprint };
