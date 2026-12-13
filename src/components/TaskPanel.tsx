import { useEffect, useRef, useState } from "react";
import {
  X,
  ExternalLink,
  Copy,
  Check,
  MessageSquare,
  Send,
  Plus,
  Loader2,
  Paperclip,
  Download,
  FileText,
  Minus,
  Inbox,
  Clock,
  CornerDownRight,
  Pencil,
  Trash2,
} from "lucide-react";
import { sortStatusesForDropdown } from "../hooks/useIssueFilters";
import { useIssueDetails } from "../hooks/useIssueDetails";
import { useJiraAvatar } from "../hooks/useJiraAvatar";
import { adfToMarkdown, markdownToAdf } from "../lib/adf";
import {
  formatLocal12hDateTime,
  formatRelativeDateTime,
} from "../lib/worklog";
import {
  fetchAvatar,
  getIssueTransitions,
  openExternalUrl,
  saveAttachment,
  searchAssignableUsers,
} from "../lib/tauri";
import type {
  CreateIssuePayload,
  JiraAttachment,
  JiraIssue,
  JiraSprint,
  JiraStatus,
  JiraTransition,
  JiraUser,
  PartialIssueFields,
  WorklogPayload,
} from "../types/jira";
import { AssigneePicker } from "./AssigneePicker";
import { isSubtaskIssue } from "./IssueCard";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { RichTextView } from "./RichTextView";
import { StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { PriorityBadge } from "./PriorityBadge";
import { Button } from "./ui/Button";
import { Input, Textarea } from "./ui/Input";
import { ImagePreviewModal } from "./ImagePreviewModal";
import { ConfirmModal } from "./ui/ConfirmModal";
import { Select } from "./ui/Select";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";
import { UserAvatar } from "./UserAvatar";
import { WorklogTab } from "./WorklogTab";

export interface TabDraft {
  description?: string;
  comment?: string;
  worklogTime?: string;
}

interface TaskPanelProps {
  projectKey: string;
  jiraDomain: string;
  openIssues: JiraIssue[];
  allIssues?: JiraIssue[];
  activeKey: string;
  boardStatuses?: JiraStatus[];
  availablePriorities: { id: string; name: string }[];
  availableSprints: JiraSprint[];
  currentUser?: JiraUser | null;
  draftsByKey: Record<string, TabDraft>;
  onUpdateDraft: (issueKey: string, patch: Partial<TabDraft>) => void;
  onSelectTab: (issueKey: string) => void;
  onCloseTab: (issueKey: string) => void;
  onClosePanel: () => void;
  onOpenParent: (parentKey: string) => void;
  onTransitionStatus: (issueKey: string, targetStatus: JiraStatus) => void;
  onUpdateIssue: (
    issueKey: string,
    fields: PartialIssueFields,
    optimisticPatch?: Partial<JiraIssue>,
  ) => void;
  onAddComment: (issueKey: string, bodyAdf: unknown) => Promise<void>;
  onUpdateComment?: (
    issueKey: string,
    commentId: string,
    bodyAdf: unknown,
  ) => Promise<void>;
  onDeleteComment?: (issueKey: string, commentId: string) => Promise<void>;
  onAddWorklog?: (issueKey: string, payload: WorklogPayload) => Promise<void>;
  onUpdateWorklog?: (
    issueKey: string,
    worklogId: string,
    payload: WorklogPayload,
  ) => Promise<void>;
  onDeleteWorklog?: (issueKey: string, worklogId: string) => Promise<void>;
  onCreateSubtask?: (payload: CreateIssuePayload) => Promise<void>;
  onOpenCreateSubtaskModal?: (parentIssue: JiraIssue) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AttachmentCard({
  attachment,
  onPreviewImage,
}: {
  attachment: JiraAttachment;
  onPreviewImage: (att: JiraAttachment) => void;
}) {
  const isImage = attachment.mimeType.startsWith("image/");
  const thumbDataUrl = useJiraAvatar(
    isImage ? (attachment.thumbnail ?? attachment.content) : undefined,
  );
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      await saveAttachment(attachment.content, attachment.filename);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-2.5 text-sm">
      {isImage && thumbDataUrl ? (
        <button
          type="button"
          onClick={() => onPreviewImage(attachment)}
          className="h-10 w-10 shrink-0 rounded overflow-hidden border border-slate-200 dark:border-slate-700 hover:opacity-90"
        >
          <img
            src={thumbDataUrl}
            alt={attachment.filename}
            className="h-full w-full object-cover"
          />
        </button>
      ) : (
        <div className="h-10 w-10 shrink-0 rounded bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center text-slate-500">
          <Paperclip className="h-4 w-4" />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <button
          type="button"
          onClick={() =>
            isImage ? onPreviewImage(attachment) : void handleDownload()
          }
          className="font-medium truncate block text-left w-full hover:underline"
        >
          {attachment.filename}
        </button>
        <div className="text-xs text-slate-400">
          {formatBytes(attachment.size)}
        </div>
      </div>

      <button
        type="button"
        disabled={downloading}
        onClick={() => void handleDownload()}
        title="Download attachment"
        aria-label={`Download ${attachment.filename}`}
        className="rounded p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50"
      >
        {downloading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}

export function TaskPanel({
  projectKey,
  jiraDomain,
  openIssues,
  allIssues = [],
  activeKey,
  boardStatuses,
  availablePriorities,
  availableSprints,
  currentUser,
  draftsByKey,
  onUpdateDraft,
  onSelectTab,
  onCloseTab,
  onClosePanel,
  onOpenParent,
  onTransitionStatus,
  onUpdateIssue,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onAddWorklog,
  onUpdateWorklog,
  onDeleteWorklog,
  onCreateSubtask,
  onOpenCreateSubtaskModal,
}: TaskPanelProps) {
  const activeIssue =
    openIssues.find((i) => i.key === activeKey) ?? openIssues[0];

  const [panelTab, setPanelTab] = useState<
    "details" | "attachments" | "comments" | "worklogs"
  >("details");
  const [previewAttachment, setPreviewAttachment] =
    useState<JiraAttachment | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [transitions, setTransitions] = useState<JiraTransition[]>([]);

  // Inline Summary editing
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryInput, setSummaryInput] = useState("");

  // Description editing
  const [editingDesc, setEditingDesc] = useState(false);
  const [descMode, setDescMode] = useState<"edit" | "preview">("edit");

  // Labels input
  const [addingLabel, setAddingLabel] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);

  // Subtask inline creation
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [newSubtaskSummary, setNewSubtaskSummary] = useState("");
  const [creatingSubtask, setCreatingSubtask] = useState(false);

  // Comment @mention autocomplete
  const [commentMentions, setCommentMentions] = useState<JiraUser[]>([]);
  const [mentionMatch, setMentionMatch] = useState<{
    start: number;
    end: number;
    query: string;
  } | null>(null);
  const [mentionResults, setMentionResults] = useState<JiraUser[]>([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);
  const commentTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Comment edit / delete
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [savingCommentId, setSavingCommentId] = useState<string | null>(null);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<
    string | null
  >(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(
    null,
  );

  const detailsQuery = useIssueDetails(
    activeIssue?.key,
    Boolean(activeIssue),
  );

  useEffect(() => {
    if (!activeIssue) return;
    setEditingSummary(false);
    setAddingLabel(false);
    setNewLabel("");
    setAddingSubtask(false);
    setNewSubtaskSummary("");
    setMentionMatch(null);
    setEditingCommentId(null);
    setConfirmDeleteCommentId(null);
    setSummaryInput(activeIssue.summary);
    // If there is a saved draft for description on this tab, keep edit mode open
    const hasDraftDesc = draftsByKey[activeIssue.key]?.description !== undefined;
    setEditingDesc(hasDraftDesc);
    setDescMode("edit");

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

  const effectiveDescription =
    detailsQuery.data?.description ?? activeIssue.description;
  const baseDescriptionMd = adfToMarkdown(effectiveDescription);
  const currentDraft = draftsByKey[activeIssue.key] ?? {};
  const descriptionValue = currentDraft.description ?? baseDescriptionMd;
  const commentValue = currentDraft.comment ?? "";
  const jiraBrowseUrl = `https://${jiraDomain}/browse/${activeIssue.key}`;

  async function handleCopyKey() {
    try {
      await navigator.clipboard.writeText(activeIssue.key);
      setCopiedKey(activeIssue.key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  function commitSummary() {
    setEditingSummary(false);
    setAddingLabel(false);
    setNewLabel("");
    const trimmed = summaryInput.trim();
    if (trimmed && trimmed !== activeIssue.summary) {
      onUpdateIssue(activeIssue.key, { summary: trimmed });
    } else {
      setSummaryInput(activeIssue.summary);
    }
  }

  function saveDescription() {
    const adf = markdownToAdf(descriptionValue);
    onUpdateIssue(activeIssue.key, { description: adf });
    onUpdateDraft(activeIssue.key, { description: undefined });
    setEditingDesc(false);
  }

  function handleAddLabel() {
    const lbl = newLabel.trim();
    if (!lbl || activeIssue.labels.includes(lbl)) {
      setNewLabel("");
      setAddingLabel(false);
      return;
    }
    const next = [...activeIssue.labels, lbl];
    onUpdateIssue(activeIssue.key, { labels: next });
    setNewLabel("");
    setAddingLabel(false);
  }

  function handleRemoveLabel(lbl: string) {
    const next = activeIssue.labels.filter((l) => l !== lbl);
    onUpdateIssue(activeIssue.key, { labels: next });
  }

  async function handleCreateInlineSubtask() {
    const summary = newSubtaskSummary.trim();
    if (!summary || !onCreateSubtask || creatingSubtask) return;
    setCreatingSubtask(true);
    try {
      await onCreateSubtask({
        projectKey,
        issueType: "Sub-task",
        summary,
        parentKey: activeIssue.key,
      });
      setNewSubtaskSummary("");
      setAddingSubtask(false);
    } finally {
      setCreatingSubtask(false);
    }
  }

  const isCurrentSubtask = activeIssue ? isSubtaskIssue(activeIssue) : false;
  const subtasks =
    activeIssue && !isCurrentSubtask
      ? allIssues.filter((i) => i.parentKey === activeIssue.key)
      : [];
  const doneSubtaskCount = subtasks.filter((s) => {
    const cat = s.status.statusCategory.toLowerCase();
    return cat === "done" || cat === "complete";
  }).length;

  async function handleSubmitComment() {
    const trimmed = commentValue.trim();
    if (!trimmed) return;
    setSubmittingComment(true);
    try {
      await onAddComment(activeIssue.key, markdownToAdf(trimmed, commentMentions));
      onUpdateDraft(activeIssue.key, { comment: undefined });
      setCommentMentions([]);
      setMentionMatch(null);
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleSaveEditedComment(commentId: string) {
    const trimmed = editingCommentText.trim();
    if (!trimmed || !onUpdateComment || savingCommentId) return;
    setSavingCommentId(commentId);
    try {
      await onUpdateComment(activeIssue.key, commentId, markdownToAdf(trimmed));
      setEditingCommentId(null);
      setEditingCommentText("");
    } finally {
      setSavingCommentId(null);
    }
  }

  async function handleDeleteCommentItem(commentId: string) {
    if (!onDeleteComment || deletingCommentId) return;
    setDeletingCommentId(commentId);
    try {
      await onDeleteComment(activeIssue.key, commentId);
      setConfirmDeleteCommentId(null);
    } finally {
      setDeletingCommentId(null);
    }
  }

  useEffect(() => {
    if (!mentionMatch) {
      setMentionResults([]);
      setMentionLoading(false);
      return;
    }
    let active = true;
    const q = mentionMatch.query;
    const timer = setTimeout(() => {
      setMentionLoading(true);
      searchAssignableUsers(q, projectKey)
        .then((users) => {
          if (!active) return;
          const lower = q.trim().toLowerCase();
          const includeSelf =
            currentUser &&
            (!lower || currentUser.displayName.toLowerCase().includes(lower));
          const filtered = currentUser
            ? users.filter((u) => u.accountId !== currentUser.accountId)
            : users;
          setMentionResults(
            includeSelf ? [currentUser, ...filtered] : filtered,
          );
          setMentionActiveIdx(0);
        })
        .catch(() => {
          if (active) setMentionResults([]);
        })
        .finally(() => {
          if (active) setMentionLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [mentionMatch?.query, projectKey, currentUser]);

  function detectMentionAtCursor(text: string, cursorPos: number) {
    const before = text.slice(0, cursorPos);
    const match = /(?:^|\s)@([^\s@]*)$/.exec(before);
    if (!match) return null;
    const query = match[1];
    const start = cursorPos - query.length - 1;
    return { start, end: cursorPos, query };
  }

  function insertMention(user: JiraUser) {
    if (!mentionMatch) return;
    const inserted = `@${user.displayName} `;
    const nextValue =
      commentValue.slice(0, mentionMatch.start) +
      inserted +
      commentValue.slice(mentionMatch.end);
    onUpdateDraft(activeIssue.key, { comment: nextValue });
    setCommentMentions((prev) =>
      prev.some((u) => u.accountId === user.accountId) ? prev : [...prev, user],
    );
    const nextCursor = mentionMatch.start + inserted.length;
    setMentionMatch(null);
    requestAnimationFrame(() => {
      const el = commentTextareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  async function handlePreviewImage(att: JiraAttachment) {
    setPreviewAttachment(att);
    setPreviewDataUrl(null);
    try {
      const url = await fetchAvatar(att.content);
      setPreviewDataUrl(url);
    } catch {
      setPreviewDataUrl(null);
    }
  }

  return (
    <aside
      data-testid="task-panel"
      className="w-[440px] xl:w-[520px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-0 overflow-hidden"
    >
      {/* Tab Bar */}
      <div className="h-12 shrink-0 flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-x-auto">
        <div className="flex items-center flex-1 min-w-0 h-full overflow-x-auto">
          {openIssues.map((issue) => {
            const isActive = issue.key === activeIssue.key;
            const hasUnsaved =
              draftsByKey[issue.key]?.description !== undefined ||
              Boolean(draftsByKey[issue.key]?.comment?.trim());
            return (
              <div
                key={issue.key}
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(issue.key)}
                className={`group flex items-center gap-1.5 h-full px-3 text-sm font-mono border-r border-r-slate-200 dark:border-r-slate-800 cursor-pointer shrink-0 ${
                  isActive
                    ? "bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-400 font-medium border-b-2 border-b-brand-500 dark:border-b-brand-500"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <IssueTypeIcon issueType={issue.issueType} className="h-3 w-3 shrink-0" />
                <span>{issue.key}</span>
                {hasUnsaved && (
                  <span
                    title="Unsaved draft"
                    className="h-1.5 w-1.5 rounded-full bg-amber-500"
                  />
                )}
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
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeIssue.parentKey && (
            <>
              <button
                type="button"
                onClick={() => onOpenParent(activeIssue.parentKey!)}
                title={
                  activeIssue.parentSummary
                    ? `Open parent: ${activeIssue.parentSummary}`
                    : `Open parent ${activeIssue.parentKey}`
                }
                className="inline-flex items-center rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-sm font-mono text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline shrink-0"
              >
                {activeIssue.parentKey}
              </button>
              <span
                aria-hidden="true"
                className="text-slate-400 dark:text-slate-600 select-none"
              >
                /
              </span>
            </>
          )}

          <IssueTypeIcon issueType={activeIssue.issueType} />
          <button
            type="button"
            onClick={handleCopyKey}
            title="Copy issue key"
            className="inline-flex items-center gap-2 font-mono text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            {activeIssue.key}
            {copiedKey === activeIssue.key ? (
              <Check className="h-3 w-3 text-emerald-500" />
            ) : (
              <Copy className="h-3 w-3 opacity-60" />
            )}
          </button>
        </div>

        <a
          href={jiraBrowseUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            e.preventDefault();
            void openExternalUrl(jiraBrowseUrl);
          }}
          title="Open in Jira"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
        >
          <ExternalLink className="h-3 w-3" />
          Open in Jira
        </a>
      </div>

      {/* Sub-tabs: Details | Attachments | Comments | Worklog */}
      <div className="px-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-sm font-medium">
        {(
          [
            {
              id: "details",
              label: "Details",
              icon: <FileText className="h-3.5 w-3.5 shrink-0" />,
            },
            {
              id: "attachments",
              label: "Attachments",
              icon: <Paperclip className="h-3.5 w-3.5 shrink-0" />,
              count: detailsQuery.data?.attachments.length,
            },
            {
              id: "comments",
              label: "Comments",
              icon: <MessageSquare className="h-3.5 w-3.5 shrink-0" />,
              count: detailsQuery.data?.comments.length,
            },
            {
              id: "worklogs",
              label: "Worklog",
              icon: <Clock className="h-3.5 w-3.5 shrink-0" />,
              count: detailsQuery.data?.worklogs?.length ?? (detailsQuery.data ? 0 : undefined),
            },
          ] as const
        ).map((tab) => {
          const isActive = panelTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPanelTab(tab.id)}
              className={`px-2 py-2 border-b-2 inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                isActive
                  ? "border-brand-500 text-brand-700 dark:text-brand-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {"count" in tab && tab.count !== undefined && (
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-1 text-xs tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {panelTab === "details" ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Editable Summary */}
          {editingSummary ? (
            <input
              type="text"
              autoFocus
              aria-label="Edit summary"
              value={summaryInput}
              onChange={(e) => setSummaryInput(e.target.value)}
              onBlur={commitSummary}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitSummary();
                if (e.key === "Escape") {
                  setSummaryInput(activeIssue.summary);
                  setEditingSummary(false);
    setAddingLabel(false);
    setNewLabel("");
                }
              }}
              className="w-full rounded-lg border border-brand-500 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500/25 transition-colors"
            />
          ) : (
            <h2
              onClick={() => {
                setSummaryInput(activeIssue.summary);
                setEditingSummary(true);
              }}
              title="Click to edit summary"
              className="text-lg font-semibold leading-snug cursor-text rounded px-1 -mx-1 hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
            >
              {activeIssue.summary}
            </h2>
          )}

          {/* Properties Grid */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 text-sm">
            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Status</div>
              <Select
                ariaLabel="Issue Status"
                value={activeIssue.status.id}
                onChange={(val) => {
                  const target = transitions.find((t) => t.to.id === val)?.to;
                  if (target) onTransitionStatus(activeIssue.key, target);
                }}
                options={sortStatusesForDropdown(
                  [
                    activeIssue.status,
                    ...transitions
                      .filter((t) => t.to.id !== activeIssue.status.id)
                      .map((t) => t.to),
                  ],
                  boardStatuses,
                ).map((st) => ({
                  value: st.id,
                  label: formatStatusTitleCase(st.name),
                  icon: <StatusIcon status={st} />,
                }))}
              />
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Priority</div>
              <Select
                ariaLabel="Issue Priority"
                value={activeIssue.priority?.name ?? ""}
                onChange={(name) => {
                  if (!name) return;
                  const prioObj = availablePriorities.find(
                    (p) => p.name === name,
                  );
                  onUpdateIssue(
                    activeIssue.key,
                    { priorityName: name },
                    prioObj ? { priority: prioObj } : undefined,
                  );
                }}
                options={[
                  ...(!activeIssue.priority
                    ? [
                        {
                          value: "",
                          label: "None",
                          icon: <Minus className="h-3.5 w-3.5 text-slate-400" />,
                        },
                      ]
                    : []),
                  ...availablePriorities.map((p) => ({
                    value: p.name,
                    label: p.name,
                    icon: <PriorityBadge priority={p} showLabel={false} />,
                  })),
                  ...(activeIssue.priority &&
                  !availablePriorities.some(
                    (p) => p.name === activeIssue.priority?.name,
                  )
                    ? [
                        {
                          value: activeIssue.priority.name,
                          label: activeIssue.priority.name,
                          icon: (
                            <PriorityBadge
                              priority={activeIssue.priority}
                              showLabel={false}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Assignee</div>
              <AssigneePicker
                projectKey={projectKey}
                value={activeIssue.assignee}
                currentUser={currentUser}
                onSelect={(user: JiraUser | null) =>
                  onUpdateIssue(
                    activeIssue.key,
                    { assigneeId: user ? user.accountId : null },
                    { assignee: user ?? undefined },
                  )
                }
              />
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Sprint</div>
              <Select
                ariaLabel="Issue Sprint"
                value={activeIssue.sprint ? String(activeIssue.sprint.id) : ""}
                onChange={(val) => {
                  const sid = val ? Number(val) : null;
                  const sprintObj = sid
                    ? availableSprints.find((s) => s.id === sid)
                    : undefined;
                  onUpdateIssue(
                    activeIssue.key,
                    { sprintId: sid },
                    { sprint: sprintObj },
                  );
                }}
                options={[
                  {
                    value: "",
                    label: "Backlog",
                    icon: <Inbox className="h-3.5 w-3.5 text-slate-400" />,
                  },
                  ...availableSprints.map((s) => ({
                    value: String(s.id),
                    label: s.name,
                    icon: (
                      <span
                        className={`h-2 w-2 rounded-full inline-block ${
                          s.state === "active"
                            ? "bg-emerald-500"
                            : "bg-slate-400"
                        }`}
                      />
                    ),
                  })),
                ]}
              />
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Story Points</div>
              <Input
                type="number"
                size="sm"
                step="0.5"
                min="0"
                aria-label="Story Points"
                defaultValue={activeIssue.storyPoints ?? ""}
                key={`sp-${activeIssue.key}-${activeIssue.storyPoints ?? ""}`}
                onBlur={(e) => {
                  const raw = e.target.value.trim();
                  const next = raw === "" ? null : Number(raw);
                  if (next !== (activeIssue.storyPoints ?? null)) {
                    onUpdateIssue(activeIssue.key, {
                      storyPoints: Number.isNaN(next) ? null : next,
                    });
                  }
                }}
                className="font-medium"
              />
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Due Date</div>
              <Input
                type="date"
                size="sm"
                aria-label="Due Date"
                value={activeIssue.dueDate ?? ""}
                onChange={(e) =>
                  onUpdateIssue(activeIssue.key, {
                    dueDate: e.target.value || null,
                  })
                }
                className="font-medium"
              />
            </div>
          </div>

          {/* Labels */}
          <div className="space-y-1.5">
            <div className="text-sm font-medium text-slate-500">Labels</div>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeIssue.labels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-sm text-slate-700 dark:text-slate-300"
                >
                  {lbl}
                  <button
                    type="button"
                    aria-label={`Remove label ${lbl}`}
                    onClick={() => handleRemoveLabel(lbl)}
                    className="text-slate-400 hover:text-red-500"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {addingLabel ? (
                <input
                  type="text"
                  autoFocus
                  aria-label="New label"
                  placeholder="Label name"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onBlur={handleAddLabel}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddLabel();
                    } else if (e.key === "Escape") {
                      setNewLabel("");
                      setAddingLabel(false);
                    }
                  }}
                  className="w-28 rounded-md border border-brand-500 bg-white dark:bg-slate-950 px-2.5 py-0.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 transition-colors"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingLabel(true)}
                  aria-label="Add label"
                  className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 dark:border-slate-700 px-2.5 py-0.5 text-sm text-slate-500 dark:text-slate-400 hover:border-slate-400 hover:text-slate-700 dark:hover:border-slate-600 dark:hover:text-slate-200 transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add label</span>
                </button>
              )}
            </div>
          </div>

          {/* Editable Description */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">
                Description
              </span>
              {editingDesc ? (
                <div className="flex items-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() =>
                      setDescMode((m) => (m === "edit" ? "preview" : "edit"))
                    }
                    className="text-brand-700 dark:text-brand-400 hover:underline"
                  >
                    {descMode === "edit" ? "Preview" : "Edit"}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDescMode("edit");
                    setEditingDesc(true);
                  }}
                  className="text-sm text-brand-700 dark:text-brand-400 hover:underline"
                >
                  Edit
                </button>
              )}
            </div>

            {editingDesc ? (
              <div className="space-y-2">
                {descMode === "edit" ? (
                  <Textarea
                    rows={6}
                    aria-label="Description editor"
                    value={descriptionValue}
                    onChange={(e) =>
                      onUpdateDraft(activeIssue.key, {
                        description: e.target.value,
                      })
                    }
                    className="font-mono"
                  />
                ) : (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-3">
                    {descriptionValue ? (
                      <RichTextView
                        text={descriptionValue}
                        attachments={detailsQuery.data?.attachments}
                        onOpenAttachment={(att) => void handlePreviewImage(att)}
                      />
                    ) : (
                      <span className="text-xs italic text-slate-400">
                        Nothing to preview.
                      </span>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onUpdateDraft(activeIssue.key, {
                        description: undefined,
                      });
                      setEditingDesc(false);
                      setDescMode("edit");
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={saveDescription}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ) : descriptionValue ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-3 text-slate-700 dark:text-slate-300">
                <RichTextView
                  text={descriptionValue}
                  attachments={detailsQuery.data?.attachments}
                  onOpenAttachment={(att) => void handlePreviewImage(att)}
                />
              </div>
            ) : !descriptionValue &&
              detailsQuery.isLoading &&
              activeIssue.description === undefined ? (
              <div className="flex items-center gap-2 text-sm text-slate-400 py-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading description...
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDescMode("edit");
                  setEditingDesc(true);
                }}
                className="text-sm italic text-slate-400 hover:text-slate-600"
              >
                Add a description...
              </button>
            )}
          </div>

          {/* Subtasks */}
          {!isCurrentSubtask &&
            (subtasks.length > 0 ||
              onOpenCreateSubtaskModal ||
              onCreateSubtask) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-500">
                    Subtasks
                  </span>
                  {subtasks.length > 0 && (
                    <SubtaskProgressPill
                      doneCount={doneSubtaskCount}
                      totalCount={subtasks.length}
                    />
                  )}
                </div>
                {(onOpenCreateSubtaskModal || onCreateSubtask) &&
                  !addingSubtask && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenCreateSubtaskModal) {
                        onOpenCreateSubtaskModal(activeIssue);
                      } else {
                        setAddingSubtask(true);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-sm text-brand-700 dark:text-brand-400 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add subtask
                  </button>
                )}
              </div>

              {subtasks.length > 0 && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
                  {subtasks.map((sub) => (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => onOpenParent(sub.key)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left bg-white dark:bg-slate-950/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <CornerDownRight className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                      <StatusIcon status={sub.status} />
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {sub.key}
                      </span>
                      <span className="text-sm text-slate-800 dark:text-slate-200 truncate flex-1">
                        {sub.summary}
                      </span>
                      <UserAvatar user={sub.assignee} sizeClass="h-5 w-5" />
                    </button>
                  ))}
                </div>
              )}

              {addingSubtask && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-2.5 space-y-2">
                  <Input
                    type="text"
                    size="sm"
                    autoFocus
                    aria-label="New subtask summary"
                    placeholder="Subtask summary..."
                    value={newSubtaskSummary}
                    disabled={creatingSubtask}
                    onChange={(e) => setNewSubtaskSummary(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleCreateInlineSubtask();
                      } else if (e.key === "Escape") {
                        setNewSubtaskSummary("");
                        setAddingSubtask(false);
                      }
                    }}
                  />
                  <div className="flex items-center justify-between gap-2">
                    {onOpenCreateSubtaskModal ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingSubtask(false);
                          onOpenCreateSubtaskModal(activeIssue);
                        }}
                        className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 hover:underline"
                      >
                        More options...
                      </button>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={creatingSubtask}
                        onClick={() => {
                          setNewSubtaskSummary("");
                          setAddingSubtask(false);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={creatingSubtask || !newSubtaskSummary.trim()}
                        onClick={() => void handleCreateInlineSubtask()}
                      >
                        {creatingSubtask ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        Add
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : panelTab === "attachments" ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {detailsQuery.isLoading ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading attachments...
            </div>
          ) : detailsQuery.isError ? (
            <div className="text-xs text-red-600 dark:text-red-400">
              {detailsQuery.error.message}
            </div>
          ) : detailsQuery.data && detailsQuery.data.attachments.length > 0 ? (
            detailsQuery.data.attachments.map((att) => (
              <AttachmentCard
                key={att.id}
                attachment={att}
                onPreviewImage={(a) => void handlePreviewImage(a)}
              />
            ))
          ) : (
            <p className="text-sm text-slate-400">No attachments.</p>
          )}
        </div>
      ) : panelTab === "comments" ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {detailsQuery.isLoading ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-8 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading comments...
              </div>
            ) : detailsQuery.isError ? (
              <div className="text-xs text-red-600 dark:text-red-400">
                {detailsQuery.error.message}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {detailsQuery.data?.comments.map((c) => {
                  const isEditing = editingCommentId === c.id;
                  const isOwnComment = Boolean(
                    currentUser && c.author.accountId === currentUser.accountId,
                  );
                  const isEdited = Boolean(
                    c.updated && c.updated !== c.created,
                  );
                  return (
                    <div
                      key={c.id}
                      className="group py-3.5 first:pt-0 last:pb-0 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <UserAvatar user={c.author} sizeClass="h-6 w-6" />
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {c.author.displayName}
                          </span>
                          <span
                            title={formatLocal12hDateTime(c.created)}
                            className="text-xs text-slate-400 shrink-0 tabular-nums"
                          >
                            {formatRelativeDateTime(c.created)}
                          </span>
                          {isEdited && (
                            <span
                              title={
                                c.updated
                                  ? `Edited ${formatLocal12hDateTime(c.updated)}`
                                  : "Edited"
                              }
                              className="text-xs text-slate-400/80 shrink-0"
                            >
                              (edited)
                            </span>
                          )}
                        </div>
                        {isOwnComment && !isEditing && (
                          <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            {onUpdateComment && (
                              <button
                                type="button"
                                title="Edit comment"
                                aria-label={`Edit comment ${c.id}`}
                                onClick={() => {
                                  setConfirmDeleteCommentId(null);
                                  setEditingCommentId(c.id);
                                  setEditingCommentText(adfToMarkdown(c.body));
                                }}
                                className="rounded p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {onDeleteComment && (
                              <button
                                type="button"
                                title="Delete comment"
                                aria-label={`Delete comment ${c.id}`}
                                onClick={() => setConfirmDeleteCommentId(c.id)}
                                className="rounded p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {isEditing ? (
                        <div className="space-y-2 pt-1 pl-8">
                          <Textarea
                            rows={3}
                            aria-label="Edit comment"
                            value={editingCommentText}
                            onChange={(e) =>
                              setEditingCommentText(e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.ctrlKey && e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveEditedComment(c.id);
                              } else if (e.key === "Escape") {
                                setEditingCommentId(null);
                                setEditingCommentText("");
                              }
                            }}
                            className="dark:bg-slate-900"
                          />
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={savingCommentId === c.id}
                              onClick={() => {
                                setEditingCommentId(null);
                                setEditingCommentText("");
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={
                                savingCommentId === c.id ||
                                !editingCommentText.trim()
                              }
                              onClick={() => void handleSaveEditedComment(c.id)}
                            >
                              {savingCommentId === c.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : null}
                              Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="pl-8 text-slate-700 dark:text-slate-300 leading-relaxed">
                          <RichTextView
                            text={adfToMarkdown(c.body)}
                            attachments={detailsQuery.data?.attachments}
                            onOpenAttachment={(att) =>
                              void handlePreviewImage(att)
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
                {detailsQuery.data?.comments.length === 0 && (
                  <p className="text-sm text-slate-400">No comments yet.</p>
                )}
              </div>
            )}
          </div>

          {/* Add Comment Box */}
          <div className="relative p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
            {mentionMatch && (
              <div
                role="listbox"
                aria-label="Mention user"
                className="absolute bottom-full left-3 right-3 mb-1 z-30 max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1 space-y-0.5"
              >
                {mentionLoading && mentionResults.length === 0 ? (
                  <div className="px-2.5 py-1.5 text-xs text-slate-400">
                    Searching users...
                  </div>
                ) : mentionResults.length === 0 ? (
                  <div className="px-2.5 py-1.5 text-xs text-slate-400">
                    No matching users
                  </div>
                ) : (
                  mentionResults.map((u, idx) => {
                    const isActive = idx === mentionActiveIdx;
                    return (
                      <button
                        key={u.accountId}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          insertMention(u);
                        }}
                        className={`w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                          isActive
                            ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-medium"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <UserAvatar user={u} sizeClass="h-4 w-4" />
                        <span className="truncate">{u.displayName}</span>
                        {currentUser?.accountId === u.accountId && (
                          <span className="text-xs text-slate-400 shrink-0">
                            (Me)
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}

            <Textarea
              ref={commentTextareaRef}
              rows={2}
              aria-label="Add a comment"
              placeholder="Write a comment (Markdown, @ to mention)..."
              value={commentValue}
              onChange={(e) => {
                const next = e.target.value;
                onUpdateDraft(activeIssue.key, { comment: next });
                const pos = e.target.selectionStart ?? next.length;
                setMentionMatch(detectMentionAtCursor(next, pos));
              }}
              onKeyDown={(e) => {
                if (mentionMatch && mentionResults.length > 0 && !e.ctrlKey) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setMentionActiveIdx(
                      (prev) => (prev + 1) % mentionResults.length,
                    );
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setMentionActiveIdx(
                      (prev) =>
                        (prev - 1 + mentionResults.length) %
                        mentionResults.length,
                    );
                    return;
                  }
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    const selected = mentionResults[mentionActiveIdx];
                    if (selected) insertMention(selected);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setMentionMatch(null);
                    return;
                  }
                }
                if (e.ctrlKey && e.key === "Enter") {
                  e.preventDefault();
                  void handleSubmitComment();
                }
              }}
              className="dark:bg-slate-900"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Ctrl+Enter to send · @ to mention
              </span>
              <Button
                variant="primary"
                size="sm"
                disabled={submittingComment || !commentValue.trim()}
                onClick={() => void handleSubmitComment()}
              >
                <Send className="h-3 w-3" />
                Comment
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <WorklogTab
          issueKey={activeIssue.key}
          isLoading={detailsQuery.isLoading}
          isError={detailsQuery.isError}
          errorMessage={detailsQuery.error?.message}
          worklogs={detailsQuery.data?.worklogs ?? []}
          timeTracking={detailsQuery.data?.timeTracking}
          attachments={detailsQuery.data?.attachments}
          draftTime={currentDraft.worklogTime ?? ""}
          onUpdateDraft={(patch) => onUpdateDraft(activeIssue.key, patch)}
          onPreviewAttachment={(att) => void handlePreviewImage(att)}
          onAddWorklog={
            onAddWorklog
              ? (payload) => onAddWorklog(activeIssue.key, payload)
              : undefined
          }
          onUpdateWorklog={
            onUpdateWorklog
              ? (worklogId, payload) =>
                  onUpdateWorklog(activeIssue.key, worklogId, payload)
              : undefined
          }
          onDeleteWorklog={
            onDeleteWorklog
              ? (worklogId) => onDeleteWorklog(activeIssue.key, worklogId)
              : undefined
          }
        />
      )}

      {confirmDeleteCommentId && (
        <ConfirmModal
          title="Delete Comment"
          message="Are you sure you want to delete this comment? This action cannot be undone."
          loading={deletingCommentId === confirmDeleteCommentId}
          onConfirm={() =>
            void handleDeleteCommentItem(confirmDeleteCommentId)
          }
          onCancel={() => setConfirmDeleteCommentId(null)}
        />
      )}

      {previewAttachment && (
        <ImagePreviewModal
          attachment={previewAttachment}
          dataUrl={previewDataUrl}
          onClose={() => setPreviewAttachment(null)}
        />
      )}
    </aside>
  );
}
