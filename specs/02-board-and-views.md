# Spec 02 — Board, Views & Filters

## 1. Scope
Provide the main workspace views for the active Jira project: **Kanban Board**, **List View**, **Sprint & Backlog**, and **My Issues**, along with fast client-side filtering and optimistic drag-and-drop transitions.

## 2. Views
- **Sidebar (collapsible via `Ctrl+S`):**
  - *(Nice-to-have)* Project Switcher dropdown/list at the top when > 1 project is configured (`Ctrl+1`–`Ctrl+9`).
  - `Board` (Kanban)
  - `List` (Grouped list)
  - `Sprint & Backlog`
  - `My Issues`
  - `Settings`
- **Board (Kanban):**
  - Columns correspond to the active project's Jira `statuses` in workflow order (`To Do` -> `In Progress` -> `Review` -> `Done`, never `Done` before `Review`).
  - **Grouping Mode (`Group by: Story | None`):**
    - Default **Swimlanes by Story/Parent**: Each parent issue (Story/Task/Bug with subtasks) renders as a collapsible horizontal swimlane row (`[Parent Key] · [Parent Summary] · [Status badge] · [X/Y subtasks done]`), with columns underneath containing its subtasks.
    - Standalone issues (no parent and no subtasks) are grouped in a bottom *"Other Issues"* swimlane.
    - Clicking the swimlane header collapses/expands the row; clicking the parent key opens the parent Story in the Task Panel.
  - **Card Layout (3 clean rows, no wrapped keys):**
    - Row 1: `[Type Icon] [Key (whitespace-nowrap)]` on the left, `[Priority]` on the right.
    - Row 2: `Summary` (`line-clamp-2`).
    - Row 3 (Footer): `[Labels / Story Points]` on the left, `[Assignee Avatar (distinct per-user color or Jira avatar)]` on the right.
- **List View:**
  - Compact rows grouped by `Status` (default), `Priority`, or `Sprint`.
- **Sprint & Backlog:**
  - Active sprint header: Sprint name, dates, progress bar (% issues Done and Story Points Done / Total).
  - Backlog section below showing non-sprint open issues.
- **My Issues:**
  - Pre-filtered view showing only issues where `assignee.accountId === currentUser.accountId`.

## 3. Tauri Commands
- `get_issue_transitions(issueKey: string) -> JiraTransition[]`
- `transition_issue(issueKey: string, transitionId: string) -> void`

## 4. Acceptance Criteria
1. **Instant Client-Side Filtering:** Filter bar supports *My Issues* toggle, *Assignee*, *Sprint*, *Priority*, and *Label* — filtering runs in-memory (< 16ms) with zero API calls.
2. **Optimistic Drag & Drop:** Dragging a card to another column updates the RAM cache immediately. Rust calls Jira's transitions endpoint (`POST /rest/api/3/issue/{key}/transitions`).
3. **Invalid Transition Rollback:** If Jira rejects the transition (or the target status has no valid transition from the source status), revert the card to its original column and show an error toast explaining why.
4. **Card Selection:** Clicking a card selects it and opens it in the Task Panel (active tab). `Ctrl+Click` opens it in a new tab.

## 5. Edge Cases
- **Large columns (> 50 cards):** Virtualize card lists or keep DOM lightweight so scrolling stays 60fps on low-spec Windows 11 machines.
- **Multiple columns sharing a status category:** Map strictly by `status.id`, not just `statusCategory`.
