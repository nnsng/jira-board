import { invoke } from "@tauri-apps/api/core";
import type { AppConfig, DeploymentType } from "../types/config";
import type {
  AppError,
  BootstrapData,
  JiraTransition,
  TestConnectionResult,
} from "../types/jira";

export function parseAppError(err: unknown): AppError {
  if (
    typeof err === "object" &&
    err !== null &&
    "kind" in err &&
    "message" in err
  ) {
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

export async function saveConfig(
  config: AppConfig,
  apiToken?: string,
): Promise<void> {
  return invoke<void>("save_config", { config, apiToken });
}

export async function testConnection(
  jiraDomain: string,
  email: string,
  apiToken: string,
  deploymentType: DeploymentType = "cloud",
): Promise<TestConnectionResult> {
  return invoke<TestConnectionResult>("test_connection", {
    jiraDomain,
    deploymentType,
    email,
    apiToken,
  });
}

export async function fetchProjectBootstrap(
  projectKey: string,
): Promise<BootstrapData> {
  return invoke<BootstrapData>("fetch_project_bootstrap", { projectKey });
}

export async function getIssueTransitions(
  issueKey: string,
): Promise<JiraTransition[]> {
  return invoke<JiraTransition[]>("get_issue_transitions", { issueKey });
}

export async function transitionIssue(
  issueKey: string,
  transitionId: string,
): Promise<void> {
  return invoke<void>("transition_issue", { issueKey, transitionId });
}

export async function fetchAvatar(avatarUrl: string): Promise<string> {
  return invoke<string>("fetch_avatar", { avatarUrl });
}
