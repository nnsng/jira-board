# JiraBoard

A fast, lightweight Windows 11 & macOS desktop app for managing Jira projects, built with **Tauri v2**, **React 19**, **TypeScript**, and **Tailwind CSS v4**.

## Features

- **Jira Cloud & Data Center Support**: Supports both Jira Cloud (API Token) and Data Center / Server (PAT) and connects directly via the Jira REST API.
- **Secure Credential Storage**: API tokens are stored in **Windows Credential Manager** / macOS Keychain (via `keyring`), preserved across email updates in Settings, and never written to `config.json` on disk (`config.json` uses `0600` permissions on Unix/macOS). If Keychain access is invalidated (for example, after an unsigned macOS rebuild or upgrade), the setup screen pre-fills your saved connection details and preserves configured projects and theme so you only need to re-enter your token. Media previews and external URLs are validated against SSRF, oversized downloads, and unsafe MIME types.
- **Multiple Workspace Views**:
  - **Board**: Kanban board with workflow-ordered status columns, Story swimlanes preserving Jira subtask order, and quick status transitions.
  - **Sprint & Backlog**: Manage active/future sprints and project backlog, dynamically reloading issues when switching sprints in Jira rank order.
  - **My Issues**: Dedicated list view of issues assigned to you with nested subtask indentation.
- **Multi-Tab Task Panel**:
  - Open multiple issues simultaneously in tabs (`Ctrl+Click` to open in a new tab), with per-tab draft preservation.
  - Edit descriptions with a **WYSIWYG rich-text editor** (formatting toolbar, auto-linked URLs, and **ADF / Jira Wiki Markup** conversion for Cloud & Data Center), and edit comments with **Markdown ↔ ADF** conversion (including `@mention` serialization).
  - Preview (up to 2 MB) and download issue attachments (with an interactive image preview modal).
  - Update Status, Priority, Assignee (with searchable user picker and quick current-user selection), Sprint, Epic, and navigate to parent issues.
  - **Subtasks**: View child subtasks in Jira order with progress indicators, open them in tabs, and create subtasks with optional original estimates directly from the Task Panel (`+ Add subtask`), right-click context menu, or Command Palette (`Ctrl+K`).
  - **Worklog & Time Tracking**: View time-tracking progress, edit **Original Estimate** and **Remaining Estimate** inline, log time with quick duration presets (`15m`, `30m`, `1h`, `2h`, `4h`), and edit or delete worklogs.
- **Flexible Filtering (`FilterBar`)**: Filter issues by search query, status, assignee, unassigned, issue type, priority, and epic with searchable filter menus; filters persist per project and view.
- **Command Palette (`Ctrl+K`)**: Search issues, switch projects or views, toggle themes, quick-create issues, or update status/priority/assignee on the selected issue.
- **Multi-Project Support**: Switch between configured Jira projects from the sidebar or with `Ctrl+1..9`.
- **Native Desktop Experience (Windows & macOS)**:
  - Custom frameless window on Windows and unified translucent sidebar/titlebar on macOS.
  - **System Tray & Installer**: Closing the window hides it to the tray (left-click to restore or quit from the tray menu); on Windows, the NSIS pre-install hook automatically closes any running tray instance before upgrading.
  - **Single Instance**: Enforces a single instance per build type—re-launching focuses the existing window, while development builds (`JiraBoard [DEV]` with a `DEV` icon badge) run side-by-side with release builds.
  - **Connection Status & Themes**: Live connection status pill in the top bar (with error details in the Disconnected tooltip) and **Light / Dark / System** theme support.

## Tech Stack

- **Desktop & Backend**: [Tauri v2](https://v2.tauri.app/), Rust (`reqwest`, `tokio`, `serde`, `keyring`, `tauri-plugin-single-instance`)
- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4
- **State & UI**: TanStack React Query v5, `cmdk`, `@tabler/icons-react`
- **Testing & Tooling**: Vitest 5, React Testing Library, `jsdom`, `oxlint`, `oxfmt`

## Prerequisites

- **Node.js** (LTS recommended) & **npm**
- **Rust & Cargo** (via [rustup](https://rustup.rs/))
- **Windows**: Microsoft Edge WebView2 & Visual Studio C++ Build Tools (per [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/))
- **macOS**: Xcode Command Line Tools (`xcode-select --install`)

## Getting Started

1. Install frontend dependencies:

```bash
npm install
```

2. Run the desktop app in development mode (starts the Vite dev server at `http://localhost:1420` and launches the Tauri window using `src-tauri/tauri.dev.conf.json`):

```bash
npm run tauri:dev
```

Or run only the Vite frontend dev server:

```bash
npm run dev
```

## Building

- Type-check and build the frontend (`dist/`):

```bash
npm run build
```

- Build the native installer/bundle with Tauri (`.exe` NSIS on Windows, `.app`/`.dmg` on macOS):

```bash
npm run tauri build
```

The bundle output is generated under `src-tauri/target/release/bundle/`.

- Interactive target build (`mac-arm64`, `mac-x64`, `win-x64`, `win-arm64`, with optional `--install` flag):

```bash
npm run build:app
npm run build:app -- --install
```

- **Automated CI & Releases**: Pushing to `main` runs frontend & Rust checks ([.github/workflows/ci.yml](.github/workflows/ci.yml)). Triggering **Actions → Release → Run workflow** ([.github/workflows/release.yml](.github/workflows/release.yml)) bumps the version, tags, builds `mac-arm64` / `win-x64` / `win-arm64`, and publishes a GitHub Release.

## SSH Reverse Proxy Tunnel

If your Jira instance is only reachable from another host inside a private network or VPN, you can route JiraBoard traffic through an HTTP `CONNECT` proxy ([scripts/proxy.mjs](scripts/proxy.mjs)) and an SSH reverse tunnel ([scripts/tunnel.sh](scripts/tunnel.sh)):

```bash
cp .env.example .env
# Set TUNNEL_TARGET=<local_user>@<local_ip> in .env
npm run tunnel
```

Or pass the target and port directly:

```bash
npm run tunnel -- -t <local_user>@<local_ip> -p 8888
```

By default, [scripts/proxy.mjs](scripts/proxy.mjs) blocks loopback/private network targets and restricts forwarding to ports `443,80`. You can further lock it down in `.env`:

- `PROXY_ALLOWED_HOSTS`: comma-separated host allowlist (supports `*.domain.com` wildcards)
- `PROXY_ALLOWED_PORTS`: comma-separated allowed target ports (default: `443,80`)
- `PROXY_TOKEN`: optional bearer/basic token required via `Proxy-Authorization`

See [docs/ssh-proxy-tunnel.md](docs/ssh-proxy-tunnel.md) for the full setup and troubleshooting guide.

## Testing, Linting & Type Checking

```bash
# Run TypeScript type check
npm run typecheck

# Run frontend linter and formatter check
npm run lint
npm run fmt:check

# Run frontend unit tests (Vitest)
npm test

# Run Vitest in watch mode
npm run test:watch

# Run Rust unit tests, clippy, and rustfmt check
cd src-tauri && cargo test
npm run rust:lint
npm run rust:fmt:check
```

## Keyboard Shortcuts

Press `?` in the app to open the shortcuts reference:

| Shortcut                            | Action                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| `Ctrl + K`                          | Open / close Command Palette                                                            |
| `Ctrl + R`                          | Sync / refresh Jira board                                                               |
| `Ctrl + S`                          | Toggle Sidebar                                                                          |
| `Ctrl + 1..9`                       | Switch configured Jira project                                                          |
| `C` / `Ctrl + N`                    | Quick Create Issue                                                                      |
| `↑` / `↓`                           | Select previous / next issue                                                            |
| `Enter`                             | Open selected issue in Task Panel                                                       |
| `Ctrl + Click`                      | Open issue in a new tab                                                                 |
| `[` / `]`                           | Move issue to previous / next status                                                    |
| `S` / `P` / `A`                     | Change Status / Priority / Assignee of selected issue                                   |
| `Ctrl + Enter`                      | Transition selected issue to Done                                                       |
| `Ctrl + W`                          | Close active Task Panel tab                                                             |
| `Ctrl + Tab` / `Ctrl + Shift + Tab` | Switch to next / previous tab                                                           |
| `Ctrl + Enter`                      | Submit / save comment (in comment editor) or open issue in new tab (in Command Palette) |
| `+` / `-` / `0`                     | Zoom in / out / reset zoom (in Image Preview)                                           |
| `Esc`                               | Close modal / clear selection                                                           |

## Project Structure

```text
jira-board/
├── src/                    # Frontend source (React + TypeScript)
│   ├── components/         # UI components (Board, List, Sprint, TaskPanel, Worklog, ...)
│   │   └── ui/             # Shared UI primitives
│   ├── hooks/              # Custom hooks (bootstrap, filters, mutations, transitions, ...)
│   ├── lib/                # Utilities (ADF converter, Tauri IPC wrapper, theme, worklog)
│   ├── test/               # Unit tests (Vitest + Testing Library)
│   └── types/              # TypeScript type definitions (config, jira)
├── src-tauri/              # Rust backend (Tauri v2)
│   ├── src/
│   │   ├── commands.rs     # Tauri IPC commands exposed to the frontend
│   │   ├── config.rs       # config.json persistence & Keychain / Credential Manager keyring
│   │   ├── error.rs        # Structured error types
│   │   ├── jira_client/    # Modular Jira REST API client (issues, comments, worklogs, media, cache)
│   │   ├── lib.rs          # Tauri app setup, system tray, dev badge & single-instance plugin
│   │   └── main.rs         # Desktop entry point
│   ├── windows/
│   │   └── hooks.nsh       # NSIS pre-install hook (closes running tray instance on upgrade)
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── tauri.dev.conf.json
├── scripts/                # Build, HTTP CONNECT proxy, and SSH tunnel scripts
├── docs/                   # Additional documentation (SSH proxy tunnel guide)
├── index.html
├── package.json
└── vite.config.ts
```
