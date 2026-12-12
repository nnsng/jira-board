# Spec 00 — Architecture & Overview

## 1. Scope
**JiraBoard** is a **Windows 11** desktop client for managing Jira projects with a fast, keyboard-first UI.

- **Runtime:** Tauri v2 (Windows 11 WebView2 + Rust backend).
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + TanStack Query.
- **Backend:** Rust (`reqwest` for Jira REST API v3 / Agile API, `keyring` for Windows Credential Manager, `serde` for JSON).
- **Multi-Project (Nice-to-have):** Core config and TanStack Query keys are scoped by `projectKey` (`['issues', projectKey]`) so the app works seamlessly for 1 project first and can support switching between multiple projects later without refactoring.

## 2. Explicit Non-Goals
- No local SQLite/IndexedDB issue persistence (RAM cache only via TanStack Query).
- No multi-window OS pop-outs (use tabs inside the Task Panel instead).

## 3. Data Flow

```text
[React UI + TanStack Query (RAM)]
        │  Tauri invoke()
        ▼
[Rust Commands (src-tauri)]
   ├── Reads token from Windows Credential Manager (keyring)
   └── Calls Jira REST API via reqwest (no CORS)
```

## 4. Error Classification
All Rust commands must return structured errors so the UI can handle them cleanly:
- `NetworkError`: Connection timeout, DNS failure, TLS/connection refused (show retry banner).
- `AuthError`: HTTP 401 / 403 (prompt user to verify Email / API Token).
- `JiraValidationError`: HTTP 400 / 404 / 422 (e.g., invalid workflow transition; trigger optimistic rollback and show Jira's message).
