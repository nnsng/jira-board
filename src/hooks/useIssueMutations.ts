import { useMutation, useQueryClient } from "@tanstack/react-query";
import { bootstrapQueryKey } from "./useBootstrap";
import { issueDetailsQueryKey } from "./useIssueDetails";
import {
  addComment,
  addWorklog,
  createIssue,
  deleteComment,
  deleteWorklog,
  parseAppError,
  updateComment,
  updateIssue,
  updateWorklog,
} from "../lib/tauri";
import type {
  BootstrapData,
  CreateIssuePayload,
  IssueDetails,
  JiraComment,
  JiraIssue,
  JiraSprint,
  JiraUser,
  JiraWorklog,
  PartialIssueFields,
  WorklogPayload,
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
                ...(fields.epicKey !== undefined
                  ? {
                      epicKey: fields.epicKey ?? undefined,
                      ...(fields.epicKey === null
                        ? { epicSummary: undefined }
                        : {}),
                    }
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
          : { comments: [created], attachments: [] },
      );
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useUpdateComment(
  issueKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<
    JiraComment,
    Error,
    { commentId: string; bodyAdf: unknown }
  >({
    mutationFn: ({ commentId, bodyAdf }) =>
      updateComment(issueKey, commentId, bodyAdf),
    onSuccess: (updated) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.map((c) =>
                c.id === updated.id ? updated : c,
              ),
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useDeleteComment(
  issueKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<void, Error, string>({
    mutationFn: (commentId) => deleteComment(issueKey, commentId),
    onSuccess: (_data, commentId) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.filter((c) => c.id !== commentId),
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey });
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

export function useAddWorklog(
  issueKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<JiraWorklog, Error, WorklogPayload>({
    mutationFn: (payload) => addWorklog(issueKey, payload),
    onSuccess: (created) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? { ...prev, worklogs: [...(prev.worklogs ?? []), created] }
          : { comments: [], attachments: [], worklogs: [created] },
      );
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useUpdateWorklog(
  issueKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<
    JiraWorklog,
    Error,
    { worklogId: string; payload: WorklogPayload }
  >({
    mutationFn: ({ worklogId, payload }) =>
      updateWorklog(issueKey, worklogId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? {
              ...prev,
              worklogs: (prev.worklogs ?? []).map((w) =>
                w.id === updated.id ? updated : w,
              ),
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useDeleteWorklog(
  issueKey: string,
  onErrorToast: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<void, Error, string>({
    mutationFn: (worklogId) => deleteWorklog(issueKey, worklogId),
    onSuccess: (_data, worklogId) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? {
              ...prev,
              worklogs: (prev.worklogs ?? []).filter((w) => w.id !== worklogId),
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export type { JiraUser, JiraSprint };
