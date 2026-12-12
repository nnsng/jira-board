# JiraBoard — Agent & Engineering Guide

**JiraBoard** is a fast, lightweight **Windows 11** desktop app for managing Jira projects, built with **Tauri v2 (Rust)** and **React + TypeScript**. It keeps issue data in **RAM cache** (no local database) and supports opening multiple tasks via **tabs** in the right-hand Task Panel.

## Core Principles

- **Target OS:** Windows 11 only (WebView2, Windows Credential Manager, `Ctrl`-based shortcuts).
- **Project Scope:** Primarily focused on a single active Jira project, with a data model designed to support switching between multiple projects (nice-to-have).
- **RAM Cache Only:** No local SQLite/IndexedDB persistence of Jira issues. Use TanStack Query in-memory cache with optimistic updates and background refresh.
- **Task Panel Tabs:** Multiple tasks open as tabs inside the right-hand Task Panel (`Ctrl+Click`, `Ctrl+W`, `Ctrl+Tab`). Do not spawn multiple OS windows.
- **Spec-Driven Development:** Every feature is specified in `specs/` before implementation. Read the relevant spec file before writing code, and keep the spec updated if contracts change.

## Architecture

```text
jira-board/
├── AGENTS.md                   # This file
├── specs/                      # Source-of-truth specifications
│   ├── 00-architecture.md
│   ├── 01-jira-connection.md
│   ├── 02-board-and-views.md
│   ├── 03-task-panel-tabs.md
│   └── 04-cmdk-shortcuts.md
├── src/                        # React 19 + TypeScript + Vite + Tailwind CSS
└── src-tauri/                  # Rust (Tauri v2): keyring + reqwest Jira client
```

### Responsibilities
- **Rust (`src-tauri/src/`):**
  - Store non-sensitive config (`jira_domain`, `email`, `projects`, `active_project_key`, `theme`) in app config JSON.
  - Store Jira API Token securely in **Windows Credential Manager** via `keyring`.
  - Execute all Jira REST API v3 & Agile API HTTP calls via `reqwest` (avoids CORS).
  - Expose thin, typed `#[tauri::command]` endpoints to the frontend.
- **Frontend (`src/`):**
  - Own all UI state, Kanban/List/Sprint views, Task Panel tabs, Markdown ↔ Jira ADF conversion, `Ctrl+K` command palette, and TanStack Query RAM cache + optimistic mutations.

## Development & Verification Commands

- **Typecheck & Frontend tests:** `npm run typecheck` and `npm test`
- **Rust check & tests:** `cd src-tauri && cargo test`
- **Dev (on Windows 11):** `npm run tauri dev`
- **Build Windows installer (on Windows 11):** `npm run tauri build`

## Coding Rules

- Keep Rust commands small, typed, and stateless where possible; return structured error types (`NetworkError` / `AuthError` / `JiraValidationError`) so the UI can handle connectivity and validation failures cleanly.
- Never log or serialize the Jira API Token to disk or frontend state.
- All keyboard shortcuts use Windows conventions (`Ctrl`, `Alt`, `Shift`), never `Cmd`/`⌘`.
