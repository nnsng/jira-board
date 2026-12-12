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
  assignee?: JiraUser;
  labels: string[];
  storyPoints?: number;
  dueDate?: string;
  sprint?: JiraSprint;
  updated: string;
}

export interface BootstrapData {
  statuses: JiraStatus[];
  issues: JiraIssue[];
  activeSprint?: JiraSprint | null;
  sprints?: JiraSprint[];
  currentUser: JiraUser;
}

export interface JiraTransition {
  id: string;
  name: string;
  to: JiraStatus;
}
