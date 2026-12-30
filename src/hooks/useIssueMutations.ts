import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";

import type { AdfDocument } from "../lib/adf";
import {
  addComment,
  addWorklog,
  createIssue,
  deleteComment,
  deleteWorklog,
  getIssue,
  getIssueDetails,
  parseAppError,
  updateComment,
  updateIssue,
  updateWorklog,
  uploadAttachment,
} from "../lib/tauri";
import type {
  BootstrapData,
  CreateIssuePayload,
  IssueDetails,
  JiraAttachment,
  JiraComment,
  JiraIssue,
  JiraTimeTracking,
  JiraWorklog,
  PartialIssueFields,
  WorklogPayload,
} from "../types/jira";
import { bootstrapQueryKey } from "./useBootstrap";
import { issueDetailsQueryKey } from "./useIssueDetails";

interface UpdateIssueVars {
  issueKey: string;
  fields: PartialIssueFields;
  optimisticPatch?: Partial<JiraIssue>;
}

function patchTimeTracking(
  prev: JiraTimeTracking | undefined,
  fields: PartialIssueFields,
): JiraTimeTracking | undefined {
  if (fields.originalEstimate === undefined && fields.remainingEstimate === undefined) {
    return prev;
  }
  return {
    ...prev,
    ...(fields.originalEstimate !== undefined
      ? { originalEstimate: fields.originalEstimate ?? undefined }
      : {}),
    ...(fields.remainingEstimate !== undefined
      ? { remainingEstimate: fields.remainingEstimate ?? undefined }
      : {}),
  };
}

export function useUpdateIssue(projectKey: string, onErrorToast: (message: string) => void) {
  const queryClient = useQueryClient();
  const queryKey = bootstrapQueryKey(projectKey);

  return useMutation<
    void,
    Error,
    UpdateIssueVars,
    { previous?: BootstrapData; previousDetails?: IssueDetails }
  >({
    mutationFn: ({ issueKey, fields }) => updateIssue(issueKey, fields),
    onMutate: async ({ issueKey, fields, optimisticPatch }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<BootstrapData>(queryKey);
      const detailsKey = issueDetailsQueryKey(issueKey);
      const hasTimeTrackingUpdate =
        fields.originalEstimate !== undefined || fields.remainingEstimate !== undefined;
      const previousDetails =
        fields.description !== undefined || hasTimeTrackingUpdate
          ? queryClient.getQueryData<IssueDetails>(detailsKey)
          : undefined;
      if (previous) {
        queryClient.setQueryData<BootstrapData>(queryKey, {
          ...previous,
          issues: previous.issues.map((issue) => {
            if (issue.key !== issueKey) return issue;
            return {
              ...issue,
              ...(fields.summary !== undefined ? { summary: fields.summary } : {}),
              ...(fields.description !== undefined ? { description: fields.description } : {}),
              ...(fields.epicKey !== undefined
                ? {
                    epicKey: fields.epicKey ?? undefined,
                    ...(fields.epicKey === null ? { epicSummary: undefined } : {}),
                  }
                : {}),
              ...(fields.storyPoints !== undefined
                ? { storyPoints: fields.storyPoints ?? undefined }
                : {}),
              ...(hasTimeTrackingUpdate
                ? { timeTracking: patchTimeTracking(issue.timeTracking, fields) }
                : {}),
              ...optimisticPatch,
            };
          }),
        });
      }
      if (fields.description !== undefined || hasTimeTrackingUpdate) {
        queryClient.setQueryData<IssueDetails>(detailsKey, (prev) =>
          prev
            ? {
                ...prev,
                ...(fields.description !== undefined ? { description: fields.description } : {}),
                ...(hasTimeTrackingUpdate
                  ? { timeTracking: patchTimeTracking(prev.timeTracking, fields) }
                  : {}),
              }
            : prev,
        );
      }
      return { previous, previousDetails };
    },
    onError: (err, vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      if (context?.previousDetails !== undefined) {
        queryClient.setQueryData(issueDetailsQueryKey(vars.issueKey), context.previousDetails);
      }
      onErrorToast(parseAppError(err).message);
    },
    onSettled: () => {},
    onSuccess: (_data, vars) => {
      void syncSingleIssueInBootstrap(queryClient, vars.issueKey);
      if (
        vars.fields.originalEstimate !== undefined ||
        vars.fields.remainingEstimate !== undefined
      ) {
        void syncWorklogsAndTimeTracking(queryClient, vars.issueKey);
      }
    },
  });
}

export function useAddComment(issueKey: string, onErrorToast: (message: string) => void) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<JiraComment, Error, AdfDocument>({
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

export function useUploadAttachment(issueKey: string, onErrorToast: (message: string) => void) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<JiraAttachment | null, Error, void>({
    mutationFn: () => uploadAttachment(issueKey),
    onSuccess: (created) => {
      if (!created) return;
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? { ...prev, attachments: [...prev.attachments, created] }
          : { comments: [], attachments: [created] },
      );
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useUpdateComment(issueKey: string, onErrorToast: (message: string) => void) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<JiraComment, Error, { commentId: string; bodyAdf: AdfDocument }>({
    mutationFn: ({ commentId, bodyAdf }) => updateComment(issueKey, commentId, bodyAdf),
    onSuccess: (updated) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.map((c) => (c.id === updated.id ? updated : c)),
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

export function useDeleteComment(issueKey: string, onErrorToast: (message: string) => void) {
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

export function useCreateIssue(projectKey: string, onErrorToast: (message: string) => void) {
  const queryClient = useQueryClient();
  const queryKey = bootstrapQueryKey(projectKey);

  return useMutation<JiraIssue, Error, CreateIssuePayload>({
    mutationFn: (payload) => createIssue(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<BootstrapData>(queryKey, (prev) => {
        if (!prev) return prev;
        if (prev.issues.some((i) => i.key === created.key)) return prev;
        const nextIssues = created.parentKey
          ? prev.issues.map((item) =>
              item.key === created.parentKey
                ? { ...item, subtaskKeys: [...(item.subtaskKeys ?? []), created.key] }
                : item,
            )
          : prev.issues;
        return { ...prev, issues: [created, ...nextIssues] };
      });
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

async function syncSingleIssueInBootstrap(queryClient: QueryClient, issueKey: string) {
  try {
    const freshIssue = await getIssue(issueKey);
    queryClient.setQueriesData<BootstrapData>({ queryKey: ["bootstrap"] }, (prev) => {
      if (!prev) return prev;
      let changed = false;
      const nextIssues = prev.issues.map((item) => {
        if (item.key !== issueKey) return item;
        changed = true;
        return freshIssue;
      });
      return changed ? { ...prev, issues: nextIssues } : prev;
    });
  } catch {
    // Keep optimistic state if background single-issue sync fails
  }
}

async function syncWorklogsAndTimeTracking(queryClient: QueryClient, issueKey: string) {
  try {
    const details = await getIssueDetails(issueKey);
    queryClient.setQueryData<IssueDetails>(issueDetailsQueryKey(issueKey), details);
    queryClient.setQueriesData<BootstrapData>({ queryKey: ["bootstrap"] }, (prev) => {
      if (!prev) return prev;
      let changed = false;
      const nextIssues = prev.issues.map((item) => {
        if (item.key !== issueKey) return item;
        changed = true;
        return {
          ...item,
          timeTracking: details.timeTracking,
        };
      });
      return changed ? { ...prev, issues: nextIssues } : prev;
    });
  } catch {
    void queryClient.invalidateQueries({
      queryKey: issueDetailsQueryKey(issueKey),
    });
    void queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
  }
}

export function useAddWorklog(issueKey: string, onErrorToast: (message: string) => void) {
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
      void syncWorklogsAndTimeTracking(queryClient, issueKey);
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useUpdateWorklog(issueKey: string, onErrorToast: (message: string) => void) {
  const queryClient = useQueryClient();
  const queryKey = issueDetailsQueryKey(issueKey);

  return useMutation<JiraWorklog, Error, { worklogId: string; payload: WorklogPayload }>({
    mutationFn: ({ worklogId, payload }) => updateWorklog(issueKey, worklogId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData<IssueDetails>(queryKey, (prev) =>
        prev
          ? {
              ...prev,
              worklogs: (prev.worklogs ?? []).map((w) => (w.id === updated.id ? updated : w)),
            }
          : prev,
      );
      void syncWorklogsAndTimeTracking(queryClient, issueKey);
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}

export function useDeleteWorklog(issueKey: string, onErrorToast: (message: string) => void) {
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
      void syncWorklogsAndTimeTracking(queryClient, issueKey);
    },
    onError: (err) => {
      onErrorToast(parseAppError(err).message);
    },
  });
}
