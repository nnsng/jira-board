import { invoke } from "@tauri-apps/api/core";

import type { AppConfig, DeploymentType } from "../types/config";
import type {
  AppError,
  BootstrapData,
  CreateIssuePayload,
  IssueDetails,
  JiraAttachment,
  JiraComment,
  JiraIssue,
  JiraTransition,
  JiraUser,
  JiraWorklog,
  PartialIssueFields,
  TestConnectionResult,
  WorklogPayload,
} from "../types/jira";
import type { AdfDocument } from "./adf";

export function parseAppError(err: unknown): AppError {
  if (typeof err === "object" && err !== null && "kind" in err && "message" in err) {
    return err as AppError;
  }
  if (typeof err === "string") {
    try {
      const parsed = JSON.parse(err);
      if (parsed && typeof parsed.kind === "string") {
        return parsed as AppError;
      }
    } catch {
      // Fall through to generic network/unknown error
    }
    return { kind: "NetworkError", message: err };
  }
  if (err instanceof Error) {
    return { kind: "NetworkError", message: err.message };
  }
  return { kind: "NetworkError", message: "An unexpected error occurred." };
}

export async function getConfig(): Promise<AppConfig | null> {
  return invoke<AppConfig | null>("get_config");
}

export async function getSavedConfig(): Promise<AppConfig | null> {
  return invoke<AppConfig | null>("get_saved_config");
}

export async function saveConfig(config: AppConfig, apiToken?: string): Promise<void> {
  return invoke<void>("save_config", { config, apiToken });
}

export async function testConnection(
  jiraDomain: string,
  email: string,
  apiToken: string,
  deploymentType: DeploymentType = "cloud",
  proxyUrl?: string,
): Promise<TestConnectionResult> {
  return invoke<TestConnectionResult>("test_connection", {
    jiraDomain,
    deploymentType,
    email,
    apiToken,
    proxyUrl: proxyUrl?.trim() || undefined,
  });
}

export async function fetchProjectBootstrap(projectKey: string): Promise<BootstrapData> {
  return invoke<BootstrapData>("fetch_project_bootstrap", { projectKey });
}

export async function fetchProjectBacklog(projectKey: string): Promise<JiraIssue[]> {
  return invoke<JiraIssue[]>("fetch_project_backlog", { projectKey });
}

export async function fetchSprintIssues(
  projectKey: string,
  sprintId: number,
): Promise<JiraIssue[]> {
  return invoke<JiraIssue[]>("fetch_sprint_issues", { projectKey, sprintId });
}

export async function getIssueTransitions(issueKey: string): Promise<JiraTransition[]> {
  return invoke<JiraTransition[]>("get_issue_transitions", { issueKey });
}

export async function transitionIssue(issueKey: string, transitionId: string): Promise<void> {
  return invoke<void>("transition_issue", { issueKey, transitionId });
}

export async function fetchAvatar(avatarUrl: string): Promise<string> {
  return invoke<string>("fetch_avatar", { avatarUrl });
}

export async function fetchAttachmentText(attachmentUrl: string): Promise<string> {
  return invoke<string>("fetch_attachment_text", { attachmentUrl });
}

export async function saveAttachment(
  attachmentUrl: string,
  defaultFilename: string,
): Promise<boolean> {
  return invoke<boolean>("save_attachment", {
    attachmentUrl,
    defaultFilename,
  });
}

export async function uploadAttachment(issueKey: string): Promise<JiraAttachment | null> {
  return invoke<JiraAttachment | null>("upload_attachment", { issueKey });
}

export async function getIssue(issueKey: string): Promise<JiraIssue> {
  return invoke<JiraIssue>("get_issue", { issueKey });
}

export async function getIssueDetails(issueKey: string): Promise<IssueDetails> {
  return invoke<IssueDetails>("get_issue_details", { issueKey });
}

export async function updateIssue(issueKey: string, fields: PartialIssueFields): Promise<void> {
  return invoke<void>("update_issue", { issueKey, fields });
}

export async function addComment(issueKey: string, bodyAdf: AdfDocument): Promise<JiraComment> {
  return invoke<JiraComment>("add_comment", { issueKey, bodyAdf });
}

export async function updateComment(
  issueKey: string,
  commentId: string,
  bodyAdf: AdfDocument,
): Promise<JiraComment> {
  return invoke<JiraComment>("update_comment", {
    issueKey,
    commentId,
    bodyAdf,
  });
}

export async function deleteComment(issueKey: string, commentId: string): Promise<void> {
  return invoke<void>("delete_comment", { issueKey, commentId });
}

export async function addWorklog(issueKey: string, payload: WorklogPayload): Promise<JiraWorklog> {
  return invoke<JiraWorklog>("add_worklog", { issueKey, payload });
}

export async function updateWorklog(
  issueKey: string,
  worklogId: string,
  payload: WorklogPayload,
): Promise<JiraWorklog> {
  return invoke<JiraWorklog>("update_worklog", {
    issueKey,
    worklogId,
    payload,
  });
}

export async function deleteWorklog(issueKey: string, worklogId: string): Promise<void> {
  return invoke<void>("delete_worklog", { issueKey, worklogId });
}

export async function createIssue(payload: CreateIssuePayload): Promise<JiraIssue> {
  return invoke<JiraIssue>("create_issue", { payload });
}

export async function searchAssignableUsers(
  query: string,
  projectKey?: string,
): Promise<JiraUser[]> {
  return invoke<JiraUser[]>("search_assignable_users", { query, projectKey });
}

export async function openExternalUrl(url: string): Promise<void> {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    return invoke<void>("open_external_url", { url });
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
