# Spec 01 — Jira Connection, Auth & RAM Cache

## 1. Scope
Handle initial setup, secure credential storage in Windows Credential Manager, connection health checks, and fetching project issues into RAM.

## 2. Data Contracts

### Config (`AppConfig`)
```ts
export interface ProjectConfig {
  projectKey: string;     // e.g. "PROJ"
  boardId?: number;       // Optional Scrum/Kanban board ID for Sprint API
  label?: string;         // Optional display name
}

export interface AppConfig {
  jiraDomain: string;     // e.g. "company.atlassian.net" or "jira.company.com"
  deploymentType?: "cloud" | "datacenter"; // "cloud" = Basic Auth + API v3, "datacenter" = Bearer PAT + API v2
  email: string;
  projects: ProjectConfig[];
  activeProjectKey: string;
  theme: "light" | "dark" | "system";
}
```
*Note: `apiToken` is stored exclusively in Windows Credential Manager (`keyring` service: `"jira-board"`, account: `email`) and never returned to the frontend after saving.*

### Tauri Commands
- `get_config() -> AppConfig | null`
- `save_config(config: AppConfig, apiToken?: string) -> void`
- `test_connection(jiraDomain: string, email: string, apiToken: string) -> { accountId: string; displayName: string }`
- `fetch_project_bootstrap(projectKey: string) -> { statuses: JiraStatus[]; issues: JiraIssue[]; activeSprint: JiraSprint | null; currentUser: JiraUser }`

## 3. Acceptance Criteria
1. **First Launch:** If no config or token exists, show the Setup screen instead of the board.
2. **Test Connection:** Clicking "Test Connection" verifies credentials against `/rest/api/3/myself` and displays the authenticated user's name or a clear error (`NetworkError` vs `AuthError`).
3. **Bootstrap Fetch:** On startup with valid config, fetch the active project's statuses, active sprint (if any), and open/active-sprint issues via JQL (`project = <KEY> AND (sprint in openSprints() OR statusCategory != Done) ORDER BY updated DESC`) into TanStack Query RAM cache.
4. **Background Refresh:** Refetch automatically every 45 seconds and on window focus (`refetchOnWindowFocus: true`).
5. **Connection Indicator:** Sidebar/header shows connection state (`Connected`, `Syncing...`, or `Disconnected` with a **Retry** button).
6. **Multi-Project Ready (Nice-to-have):** Switching `activeProjectKey` loads/reads `['bootstrap', projectKey]` cleanly without clearing other cached projects.

## 4. Edge Cases
- **Network unreachable on launch:** Show a non-blocking error banner with a "Retry" button and allow opening Settings.
- **Invalid/expired API Token (401):** Prompt the user to update their API Token in Settings without wiping `jiraDomain` or `projects`.
