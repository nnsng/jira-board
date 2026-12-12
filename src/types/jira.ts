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
  description?: unknown;
  status: JiraStatus;
  priority?: JiraPriority;
  issueType?: JiraIssueType;
  parentKey?: string;
  parentSummary?: string;
  parentStatus?: JiraStatus;
  parentIssueType?: JiraIssueType;
  assignee?: JiraUser;
  labels: string[];
  storyPoints?: number;
  dueDate?: string;
  sprint?: JiraSprint;
  updated: string;
}

export interface JiraProjectInfo {
  key: string;
  name: string;
  avatarUrl?: string;
}

export interface BootstrapData {
  statuses: JiraStatus[];
  issues: JiraIssue[];
  activeSprint?: JiraSprint | null;
  sprints?: JiraSprint[];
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
  body: unknown;
  created: string;
  updated?: string;
}

export interface JiraHistoryChange {
  field: string;
  fromString?: string;
  toString?: string;
}

export interface JiraHistoryItem {
  id: string;
  author: JiraUser;
  created: string;
  items: JiraHistoryChange[];
}

export interface JiraAttachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  content: string;
  thumbnail?: string;
}

export interface IssueDetails {
  description?: unknown;
  comments: JiraComment[];
  changelog: JiraHistoryItem[];
  attachments: JiraAttachment[];
}

export interface PartialIssueFields {
  summary?: string;
  description?: unknown;
  priorityName?: string;
  assigneeId?: string | null;
  labels?: string[];
  storyPoints?: number | null;
  dueDate?: string | null;
  sprintId?: number | null;
}

export interface CreateIssuePayload {
  projectKey: string;
  issueType: string;
  summary: string;
  description?: unknown;
  priorityName?: string;
  assigneeId?: string;
  sprintId?: number;
  labels?: string[];
}
