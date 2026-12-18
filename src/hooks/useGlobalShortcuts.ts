import { useEffect } from "react";

import type { CommandPaletteMode } from "../components/CommandPalette";
import type { WorkspaceView } from "../components/Sidebar";
import { isModKey } from "../lib/platform";
import { isDoneStatus, sortStatusesByWorkflow } from "../lib/status";
import type { ProjectConfig } from "../types/config";
import type { JiraIssue, JiraStatus } from "../types/jira";

interface UseGlobalShortcutsOptions {
  projects: ProjectConfig[];
  statuses?: JiraStatus[];
  filteredIssues: JiraIssue[];
  openTabKeys: string[];
  activeTabKey: string | null;
  focusedIssueKey: string | null;
  contextIssue: JiraIssue | null;
  cmdkOpen: boolean;
  quickCreateOpen: boolean;
  settingsOpen: boolean;
  shortcutsOpen: boolean;
  setCmdkMode: (mode: CommandPaletteMode) => void;
  setCmdkOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setQuickCreateParent: (issue: JiraIssue | null) => void;
  setQuickCreateOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  setFocusedIssueKey: (key: string | null) => void;
  setActiveTabKey: (key: string) => void;
  setSidebarCollapsed: (updater: boolean | ((prev: boolean) => boolean)) => void;
  onSelectView: (view: WorkspaceView) => void;
  onSelectIssue: (issueKey: string, openInNewTab: boolean) => void;
  onCloseTab: (issueKey: string) => void;
  onMoveIssue: (issueKey: string, targetStatus: JiraStatus) => void;
  onManualSync: () => void;
  onSwitchProject: (projectKey: string) => Promise<void>;
}

function isTextInput(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

export function useGlobalShortcuts({
  projects,
  statuses,
  filteredIssues,
  openTabKeys,
  activeTabKey,
  focusedIssueKey,
  contextIssue,
  cmdkOpen,
  quickCreateOpen,
  settingsOpen,
  shortcutsOpen,
  setCmdkMode,
  setCmdkOpen,
  setQuickCreateParent,
  setQuickCreateOpen,
  setSettingsOpen,
  setShortcutsOpen,
  setFocusedIssueKey,
  setActiveTabKey,
  setSidebarCollapsed,
  onSelectView,
  onSelectIssue,
  onCloseTab,
  onMoveIssue,
  onManualSync,
  onSwitchProject,
}: UseGlobalShortcutsOptions) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (isModKey(e) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdkMode("root");
        setCmdkOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape") {
        if (cmdkOpen) {
          setCmdkOpen(false);
          return;
        }
        if (quickCreateOpen) {
          setQuickCreateOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (focusedIssueKey) {
          setFocusedIssueKey(null);
          return;
        }
      }

      if (cmdkOpen || quickCreateOpen || settingsOpen || shortcutsOpen) return;

      const typing = isTextInput(e.target);

      if (!e.ctrlKey && !e.altKey && !e.metaKey && !typing) {
        if (e.key === "?") {
          e.preventDefault();
          setShortcutsOpen(true);
          return;
        }
        const lower = e.key.toLowerCase();
        if (lower === "c") {
          e.preventDefault();
          setQuickCreateParent(null);
          setQuickCreateOpen(true);
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          if (filteredIssues.length === 0) return;
          e.preventDefault();
          const currentKey = focusedIssueKey ?? activeTabKey;
          const idx = currentKey ? filteredIssues.findIndex((i) => i.key === currentKey) : -1;
          const nextIdx =
            e.key === "ArrowDown"
              ? idx < 0
                ? 0
                : Math.min(idx + 1, filteredIssues.length - 1)
              : idx < 0
                ? filteredIssues.length - 1
                : Math.max(idx - 1, 0);
          setFocusedIssueKey(filteredIssues[nextIdx].key);
          return;
        }
        if (e.key === "Enter" && focusedIssueKey) {
          const el = e.target as HTMLElement | null;
          if (el && (el.tagName === "BUTTON" || el.tagName === "A")) return;
          e.preventDefault();
          onSelectIssue(focusedIssueKey, false);
          return;
        }
        if ((e.key === "[" || e.key === "]") && contextIssue && statuses) {
          const ordered = sortStatusesByWorkflow(statuses);
          const curIdx = ordered.findIndex((s) => s.id === contextIssue.status.id);
          if (curIdx !== -1) {
            const nextIdx = e.key === "]" ? curIdx + 1 : curIdx - 1;
            const targetStatus = ordered[nextIdx];
            if (targetStatus) {
              e.preventDefault();
              onMoveIssue(contextIssue.key, targetStatus);
            }
          }
          return;
        }
        if (contextIssue && (lower === "s" || lower === "p" || lower === "a")) {
          e.preventDefault();
          setCmdkMode(lower === "s" ? "status" : lower === "p" ? "priority" : "assignee");
          setCmdkOpen(true);
          return;
        }
      }

      if (e.ctrlKey && !e.altKey && e.key === "Tab" && openTabKeys.length > 1 && activeTabKey) {
        e.preventDefault();
        const idx = openTabKeys.indexOf(activeTabKey);
        const delta = e.shiftKey ? -1 : 1;
        const nextIdx = (idx + delta + openTabKeys.length) % openTabKeys.length;
        setActiveTabKey(openTabKeys[nextIdx]);
        return;
      }
      if (!isModKey(e) || e.altKey) return;
      if (e.key === "Enter" && !e.shiftKey && !typing && contextIssue && statuses) {
        const doneStatus = statuses.find((s) => isDoneStatus(s));
        if (doneStatus && doneStatus.id !== contextIssue.status.id) {
          e.preventDefault();
          onMoveIssue(contextIssue.key, doneStatus);
        }
        return;
      }
      if (e.shiftKey) return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setQuickCreateParent(null);
        setQuickCreateOpen(true);
        return;
      }
      if (e.key.toLowerCase() === "w" && activeTabKey) {
        e.preventDefault();
        onCloseTab(activeTabKey);
        return;
      }
      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        onManualSync();
        return;
      }
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
        return;
      }
      if (!typing && (e.key === "1" || e.key === "2" || e.key === "3")) {
        e.preventDefault();
        onSelectView(e.key === "1" ? "board" : e.key === "2" ? "sprint" : "my-issues");
        return;
      }
      if (/^[1-9]$/.test(e.key) && projects.length > 1) {
        const idx = Number(e.key) - 1;
        const target = projects[idx];
        if (target) {
          e.preventDefault();
          void onSwitchProject(target.projectKey);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    projects,
    onSwitchProject,
    openTabKeys,
    activeTabKey,
    focusedIssueKey,
    contextIssue,
    filteredIssues,
    statuses,
    onCloseTab,
    onSelectIssue,
    onMoveIssue,
    onManualSync,
    cmdkOpen,
    quickCreateOpen,
    settingsOpen,
    shortcutsOpen,
    setCmdkMode,
    setCmdkOpen,
    setQuickCreateParent,
    setQuickCreateOpen,
    setSettingsOpen,
    setShortcutsOpen,
    setFocusedIssueKey,
    setActiveTabKey,
    setSidebarCollapsed,
    onSelectView,
  ]);
}
