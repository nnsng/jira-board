# Spec 04 — Command Palette (`Ctrl+K`) & Windows Shortcuts

## 1. Scope
Keyboard-first navigation, global Command Palette (`Ctrl+K`), and Windows 11 standard shortcuts across the application.

## 2. Command Palette (`Ctrl+K`)
- Opens a centered modal overlay using `cmdk`.
- **Instant Search (in-memory):** Searches across all cached issues of the active project by `jiraKey`, `summary`, `description`, `assignee`, and `labels`.
  - `Enter`: Opens selected issue in the active Task Panel tab.
  - `Ctrl+Enter`: Opens selected issue in a **new** Task Panel tab.
- **Quick Commands:**
  - Navigation: `Go to Board`, `Go to List`, `Go to Sprint & Backlog`, `Go to My Issues`, `Open Settings`.
  - *(Nice-to-have)* `Switch Project...` when multiple projects are configured.
  - Actions: `Create New Issue`, `Refresh Board`, `Toggle Sidebar`, `Toggle Light/Dark Theme`.
  - Contextual actions (when a task is selected/open): `Change Status...`, `Assign to me`, `Change Priority...`, `Copy Issue Key`, `Open in Jira`.

## 3. Windows Keyboard Shortcuts Table
*All shortcuts are suppressed when typing inside `<input>`, `<textarea>`, or contenteditable fields (except `Escape` and `Ctrl+K` / `Ctrl+Enter` where noted).*

| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Open / close Command Palette |
| `C` or `Ctrl + N` | Open Quick Create Issue modal |
| `Ctrl + S` | Toggle Sidebar |
| `↑` / `↓` | Select previous / next card in column or list |
| `Enter` | Open selected card in Task Panel |
| `Ctrl + Click` | Open card in a new Task Panel tab |
| `Ctrl + W` | Close active Task Panel tab |
| `Ctrl + Tab` | Next Task Panel tab |
| `[` / `]` | Move selected card to previous / next column |
| `A` | Quick-pick Assignee for selected card |
| `P` | Quick-pick Priority for selected card |
| `S` | Quick-pick Status (transition) for selected card |
| `Ctrl + Enter` | Transition selected card to `Done` (or submit comment/form when focused in editor) |
| `Ctrl + 1..9` | *(Nice-to-have)* Switch between configured Jira projects |
| `Escape` | Close active modal / popover / clear selection |

## 4. Acceptance Criteria
1. Pressing `Ctrl+K` from anywhere in the app opens the Command Palette and focuses the search input immediately.
2. Searching by key (`PROJ-42`) or partial words in any order returns matching issues instantaneously (< 16ms).
3. Pressing `C`, `A`, `P`, `S`, `[`, `]` while typing in a text input does **not** trigger board shortcuts.
