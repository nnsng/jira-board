# Spec 03 — Task Panel (Multi-Tab) & Quick Create

## 1. Scope
Right-hand inspector panel supporting **multiple open task tabs** (`Ctrl+Click`, `Ctrl+W`, `Ctrl+Tab`), inline editing of Jira fields, Markdown ↔ Jira ADF conversion, comments/history, and quick issue creation (`C` / `Ctrl+N`).

## 2. Tab Behavior
- **Tab Bar:** Displayed at the top of the Task Panel whenever at least 1 task is open.
  - Each tab shows `jiraKey` (e.g. `PROJ-123`) and a close (`×`) button.
  - Clicking a card on the board replaces the **active tab** (or opens the first tab if panel is closed).
  - **`Ctrl+Click`** (or middle-click) on any card opens it in a **new tab** and focuses it (if already open, focuses the existing tab instead of duplicating).
  - `Ctrl+W` closes the active tab (closes the panel if it was the last tab).
  - `Ctrl+Tab` / `Ctrl+Shift+Tab` cycles through open tabs.
- **Unsaved Drafts:** Unsaved edits in Description or Comment box are preserved per tab in component/RAM state when switching between tabs.

## 3. Panel Content & Actions
- **Header:** `jiraKey` (click to copy), Issue Type badge, **Open in Jira** external link button, Close panel button.
- **Tab 1 — Details:**
  - Editable `Summary` (saves on Enter or blur).
  - Editable `Description` with Markdown editor/preview, converted to/from Jira Atlassian Document Format (ADF).
  - Property controls: `Status` (valid transitions dropdown), `Assignee` (searchable user picker), `Priority`, `Sprint`, `Labels`, `Story Points`, `Due Date`.
- **Tab 2 — Comments:**
  - Lazy-loaded (`get_issue_details(issueKey)`) only when the task is opened.
  - View comments and add new comment.
- **Tab 3 — History:**
  - View issue changelog history.
- **Attachments (in Details):**
  - View image attachment previews/lightbox and download/open non-image attachments.
- **Quick Create Modal (`C` or `Ctrl+N`):**
  - Fields: `Issue Type` (Task / Bug / Story), `Summary` (required), `Description`, `Priority`, `Assignee`, `Sprint`, `Labels`.
  - Submitting optimistically adds or refreshes the board via `create_issue`.

## 4. Tauri Commands
- `get_issue_details(issueKey: string) -> { comments: JiraComment[]; changelog: JiraHistoryItem[]; attachments: JiraAttachment[] }`
- `update_issue(issueKey: string, fields: PartialIssueFields) -> void`
- `add_comment(issueKey: string, bodyAdf: unknown) -> JiraComment`
- `create_issue(payload: CreateIssuePayload) -> JiraIssue`
- `search_assignable_users(query: string) -> JiraUser[]`

## 5. Acceptance Criteria
1. Opening 3 different tickets via `Ctrl+Click` shows 3 distinct tabs; switching tabs preserves unsaved comment/description text.
2. Updating a field triggers optimistic RAM update + background Jira API `PUT`; failures roll back and display an error toast.
3. Lazy-loaded comments are cached in TanStack Query per `issueKey` and garbage-collected after inactivity.
