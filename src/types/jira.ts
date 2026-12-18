import type { AdfDocument } from "../lib/adf";

export type JiraRichText = AdfDocument | string;

export type AppErrorKind =
  | "NetworkError"
  | "AuthError"
  | "JiraValidationError"
  | "ConfigError"
  | "KeyringError";

export interface AppError {
  kind: AppErrorKind;
  message: string;
  status?: number;
}

export interface TestConnectionResult {
  accountId: string;
  displayName: string;
}

export interface JiraUser {
  accountId: string;
  displayName: string;
  avatarUrl?: string;
}

export interface JiraStatus {
  id: string;
  name: string;
  statusCategory: string;
}

export interface JiraSprint {
  id: number;
  name: string;
  state: string;
  startDate?: string;
  endDate?: string;
}

export interface JiraPriority {
  id: string;
  name: string;
  iconUrl?: string;
}

export interface JiraIssueType {
  id: string;
  name: string;
  iconUrl?: string;
  subtask?: boolean;
}

export interface JiraIssue {
  id: string;
  key: string;
  summary: string;
  description?: JiraRichText;
  status: JiraStatus;
  priority?: JiraPriority;
  issueType?: JiraIssueType;
  parentKey?: string;
  parentSummary?: string;
  parentStatus?: JiraStatus;
  parentIssueType?: JiraIssueType;
  subtaskKeys?: string[];
  assignee?: JiraUser;
  reporter?: JiraUser;
  epicKey?: string;
  epicSummary?: string;
  storyPoints?: number;
  sprint?: JiraSprint;
  timeTracking?: JiraTimeTracking;
  updated: string;
}

export interface JiraProjectInfo {
  key: string;
  name: string;
  avatarUrl?: string;
}

export interface JiraEpic {
  key: string;
  summary: string;
}

export interface BootstrapData {
  statuses: JiraStatus[];
  issues: JiraIssue[];
  activeSprint?: JiraSprint | null;
  sprints?: JiraSprint[];
  epics?: JiraEpic[];
  currentUser: JiraUser;
  project?: JiraProjectInfo | null;
}

export interface JiraTransition {
  id: string;
  name: string;
  to: JiraStatus;
}

export interface JiraComment {
  id: string;
  author: JiraUser;
  body: JiraRichText;
  created: string;
  updated?: string;
}

export interface JiraAttachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  content: string;
  thumbnail?: string;
}

export interface JiraWorklog {
  id: string;
  author: JiraUser;
  comment?: JiraRichText;
  started: string;
  timeSpent: string;
  timeSpentSeconds: number;
  created: string;
  updated?: string;
}

export interface JiraTimeTracking {
  originalEstimate?: string;
  remainingEstimate?: string;
  timeSpent?: string;
  originalEstimateSeconds?: number;
  remainingEstimateSeconds?: number;
  timeSpentSeconds?: number;
}

export interface WorklogPayload {
  timeSpent: string;
  started: string;
  commentAdf?: AdfDocument;
}

export interface IssueDetails {
  description?: JiraRichText;
  comments: JiraComment[];
  attachments: JiraAttachment[];
  worklogs?: JiraWorklog[];
  timeTracking?: JiraTimeTracking;
}

export interface PartialIssueFields {
  summary?: string;
  description?: AdfDocument;
  priorityName?: string;
  assigneeId?: string | null;
  epicKey?: string | null;
  storyPoints?: number | null;
  sprintId?: number | null;
  originalEstimate?: string | null;
  remainingEstimate?: string | null;
}

export interface CreateIssuePayload {
  projectKey: string;
  issueType: string;
  summary: string;
  description?: AdfDocument;
  priorityName?: string;
  assigneeId?: string;
  sprintId?: number;
  epicKey?: string;
  parentKey?: string;
  originalEstimate?: string;
}
