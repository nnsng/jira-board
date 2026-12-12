import { useEffect, useState } from "react";
import {
  X,
  ExternalLink,
  Copy,
  Check,
  CornerDownRight,
  Calendar,
} from "lucide-react";
import { getIssueTransitions } from "../lib/tauri";
import type { JiraIssue, JiraStatus, JiraTransition } from "../types/jira";
import { useJiraAvatar } from "../hooks/useJiraAvatar";

interface TaskPanelProps {
  jiraDomain: string;
  openIssues: JiraIssue[];
  activeKey: string;
  onSelectTab: (issueKey: string) => void;
  onCloseTab: (issueKey: string) => void;
  onClosePanel: () => void;
  onOpenParent: (parentKey: string) => void;
  onTransitionStatus: (issueKey: string, targetStatus: JiraStatus) => void;
}

function extractDescriptionText(desc: unknown): string {
  if (!desc) return "";
  if (typeof desc === "string") return desc;
  if (typeof desc === "object" && desc !== null) {
    // Extract plain text recursively from Jira Cloud ADF JSON
    const node = desc as { text?: string; content?: unknown[] };
    const parts: string[] = [];
    if (typeof node.text === "string") parts.push(node.text);
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        const text = extractDescriptionText(child);
        if (text) parts.push(text);
      }
    }
    return parts.join("\n").trim();
  }
  return "";
}

export function TaskPanel({
  jiraDomain,
  openIssues,
  activeKey,
  onSelectTab,
  onCloseTab,
  onClosePanel,
  onOpenParent,
  onTransitionStatus,
}: TaskPanelProps) {
  const activeIssue =
    openIssues.find((i) => i.key === activeKey) ?? openIssues[0];
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [transitions, setTransitions] = useState<JiraTransition[]>([]);
  const avatarDataUrl = useJiraAvatar(activeIssue?.assignee?.avatarUrl);

  useEffect(() => {
    if (!activeIssue) return;
    let active = true;
    setTransitions([]);
    getIssueTransitions(activeIssue.key)
      .then((list) => {
        if (active) setTransitions(list);
      })
      .catch(() => {
        if (active) setTransitions([]);
      });
    return () => {
      active = false;
    };
  }, [activeIssue?.key, activeIssue?.status.id]);

  if (!activeIssue) return null;

  const descriptionText = extractDescriptionText(activeIssue.description);
  const jiraBrowseUrl = `https://${jiraDomain}/browse/${activeIssue.key}`;

  async function handleCopyKey() {
    try {
      await navigator.clipboard.writeText(activeIssue.key);
      setCopiedKey(activeIssue.key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard may be unavailable in test env
    }
  }

  return (
    <aside
      data-testid="task-panel"
      className="w-[420px] xl:w-[480px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden"
    >
      {/* Tab Bar */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-x-auto">
        <div className="flex items-center flex-1 min-w-0 overflow-x-auto">
          {openIssues.map((issue) => {
            const isActive = issue.key === activeIssue.key;
            return (
              <div
                key={issue.key}
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(issue.key)}
                className={`group flex items-center gap-1.5 px-3 py-2 text-xs font-mono border-r border-slate-200 dark:border-slate-800 cursor-pointer shrink-0 ${
                  isActive
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-semibold border-b-2 border-b-blue-500"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span>{issue.key}</span>
                <button
                  type="button"
                  aria-label={`Close ${issue.key}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(issue.key);
                  }}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClosePanel}
          title="Close Panel"
          aria-label="Close Task Panel"
          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleCopyKey}
            title="Copy issue key"
            className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            {activeIssue.key}
            {copiedKey === activeIssue.key ? (
              <Check className="h-3 w-3 text-emerald-500" />
            ) : (
              <Copy className="h-3 w-3 opacity-60" />
            )}
          </button>

          {activeIssue.issueType?.name && (
            <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {activeIssue.issueType.name}
            </span>
          )}

          {activeIssue.parentKey && (
            <button
              type="button"
              onClick={() => onOpenParent(activeIssue.parentKey!)}
              title={activeIssue.parentSummary ?? activeIssue.parentKey}
              className="inline-flex items-center gap-1 rounded bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[11px] font-mono text-indigo-700 dark:text-indigo-300 hover:underline"
            >
              <CornerDownRight className="h-3 w-3" />
              {activeIssue.parentKey}
            </button>
          )}
        </div>

        <a
          href={jiraBrowseUrl}
          target="_blank"
          rel="noreferrer"
          title="Open in Jira"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
        >
          <ExternalLink className="h-3 w-3" />
          Open in Jira
        </a>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        <h2 className="text-base font-semibold leading-snug">
          {activeIssue.summary}
        </h2>

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 text-xs">
          <div>
            <div className="text-slate-400 mb-1">Status</div>
            <select
              aria-label="Issue Status"
              value={activeIssue.status.id}
              onChange={(e) => {
                const target = transitions.find(
                  (t) => t.to.id === e.target.value,
                )?.to;
                if (target) onTransitionStatus(activeIssue.key, target);
              }}
              className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium"
            >
              <option value={activeIssue.status.id}>
                {activeIssue.status.name}
              </option>
              {transitions
                .filter((t) => t.to.id !== activeIssue.status.id)
                .map((t) => (
                  <option key={t.id} value={t.to.id}>
                    {t.to.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <div className="text-slate-400 mb-1">Priority</div>
            <div className="font-medium py-1">
              {activeIssue.priority?.name ?? "None"}
            </div>
          </div>

          <div>
            <div className="text-slate-400 mb-1">Assignee</div>
            <div className="flex items-center gap-2 py-0.5">
              {activeIssue.assignee ? (
                <>
                  {avatarDataUrl ? (
                    <img
                      src={avatarDataUrl}
                      alt={activeIssue.assignee.displayName}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="h-5 w-5 rounded-full bg-blue-600 text-white text-[10px] font-semibold flex items-center justify-center">
                      {activeIssue.assignee.displayName[0]?.toUpperCase() ?? "?"}
                    </span>
                  )}
                  <span className="font-medium truncate">
                    {activeIssue.assignee.displayName}
                  </span>
                </>
              ) : (
                <span className="text-slate-400">Unassigned</span>
              )}
            </div>
          </div>

          <div>
            <div className="text-slate-400 mb-1">Sprint</div>
            <div className="font-medium py-1 truncate">
              {activeIssue.sprint?.name ?? "Backlog"}
            </div>
          </div>

          <div>
            <div className="text-slate-400 mb-1">Story Points</div>
            <div className="font-medium py-1">
              {activeIssue.storyPoints ?? "—"}
            </div>
          </div>

          <div>
            <div className="text-slate-400 mb-1">Due Date</div>
            <div className="font-medium py-1 inline-flex items-center gap-1">
              {activeIssue.dueDate ? (
                <>
                  <Calendar className="h-3 w-3 text-slate-400" />
                  {activeIssue.dueDate}
                </>
              ) : (
                "—"
              )}
            </div>
          </div>
        </div>

        {activeIssue.labels.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500">Labels</div>
            <div className="flex flex-wrap gap-1.5">
              {activeIssue.labels.map((lbl) => (
                <span
                  key={lbl}
                  className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs text-slate-700 dark:text-slate-300"
                >
                  {lbl}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Description</div>
          {descriptionText ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-3 text-sm whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300">
              {descriptionText}
            </div>
          ) : (
            <p className="text-xs italic text-slate-400">No description.</p>
          )}
        </div>
      </div>
    </aside>
  );
}
