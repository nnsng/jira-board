import {
  IconX,
  IconArrowUpRight,
  IconCopy,
  IconCheck,
  IconMessageCircle,
  IconLoader2,
  IconPaperclip,
  IconDownload,
  IconFileText,
  IconMinus,
  IconInbox,
  IconClock,
  IconBolt,
} from "@tabler/icons-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useIssueDetails } from "../hooks/useIssueDetails";
import { sortStatusesForDropdown } from "../hooks/useIssueFilters";
import {
  useAddComment,
  useAddWorklog,
  useDeleteComment,
  useDeleteWorklog,
  useUpdateComment,
  useUpdateWorklog,
  useUploadAttachment,
} from "../hooks/useIssueMutations";
import { useIssueTransitions } from "../hooks/useIssueQueries";
import { useJiraAvatar } from "../hooks/useJiraAvatar";
import { adfToHtml, adfToMarkdown, htmlToAdf, isAdfDocument, type AdfDocument } from "../lib/adf";
import { sortSubtasksByParentOrder } from "../lib/issue";
import {
  fetchAttachmentText,
  fetchAvatar,
  openExternalUrl,
  parseAppError,
  saveAttachment,
} from "../lib/tauri";
import type {
  CreateIssuePayload,
  JiraAttachment,
  JiraEpic,
  JiraIssue,
  JiraPriority,
  JiraSprint,
  JiraStatus,
  JiraUser,
  PartialIssueFields,
  WorklogPayload,
} from "../types/jira";
import { AssigneePicker } from "./AssigneePicker";
import { ImagePreviewModal } from "./ImagePreviewModal";
import { isSubtaskIssue } from "./IssueCard";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { RichTextEditor, type RichTextEditorHandle } from "./RichTextEditor";
import { RichTextView } from "./RichTextView";
import { StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { TaskCommentsTab } from "./TaskCommentsTab";
import { TaskSubtasksSection } from "./TaskSubtasksSection";
import { TextPreviewModal } from "./TextPreviewModal";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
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
  availablePriorities: JiraPriority[];
  availableSprints: JiraSprint[];
  availableEpics?: JiraEpic[];
  currentUser?: JiraUser | null;
  draftsByKey: Record<string, TabDraft>;
  closing?: boolean;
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
  onAddComment?: (issueKey: string, bodyAdf: AdfDocument) => Promise<void>;
  onUpdateComment?: (issueKey: string, commentId: string, bodyAdf: AdfDocument) => Promise<void>;
  onDeleteComment?: (issueKey: string, commentId: string) => Promise<void>;
  onAddWorklog?: (issueKey: string, payload: WorklogPayload) => Promise<void>;
  onUpdateWorklog?: (issueKey: string, worklogId: string, payload: WorklogPayload) => Promise<void>;
  onDeleteWorklog?: (issueKey: string, worklogId: string) => Promise<void>;
  onCreateSubtask?: (payload: CreateIssuePayload) => Promise<void>;
  onOpenCreateSubtaskModal?: (parentIssue: JiraIssue) => void;
  onErrorToast?: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const TEXT_PREVIEW_EXTENSIONS = new Set(["txt", "json", "log", "csv", "xml", "md", "yaml", "yml"]);

function isTextPreviewable(attachment: JiraAttachment): boolean {
  if (attachment.mimeType.startsWith("text/")) return true;
  if (attachment.mimeType === "application/json" || attachment.mimeType === "application/xml") {
    return true;
  }
  const ext = attachment.filename.split(".").pop()?.toLowerCase();
  return Boolean(ext && TEXT_PREVIEW_EXTENSIONS.has(ext));
}

function AttachmentCard({
  attachment,
  onPreviewImage,
  onPreviewText,
  onErrorToast,
}: {
  attachment: JiraAttachment;
  onPreviewImage: (att: JiraAttachment) => void;
  onPreviewText: (att: JiraAttachment) => void;
  onErrorToast?: (message: string) => void;
}) {
  const isImage = attachment.mimeType.startsWith("image/");
  const isText = !isImage && isTextPreviewable(attachment);
  const thumbDataUrl = useJiraAvatar(isImage ? attachment.thumbnail : undefined);
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      await saveAttachment(attachment.content, attachment.filename);
    } catch (err) {
      onErrorToast?.(parseAppError(err).message);
    } finally {
      setDownloading(false);
    }
  }

  function handleOpen() {
    if (isImage) onPreviewImage(attachment);
    else if (isText) onPreviewText(attachment);
    else void handleDownload();
  }

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-transparent bg-black/3 p-2.5 text-sm transition-colors hover:bg-black/6 dark:bg-white/4 dark:hover:bg-white/8">
      {isImage && thumbDataUrl ? (
        <button
          type="button"
          onClick={() => onPreviewImage(attachment)}
          className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-black/6 hover:opacity-90 dark:border-white/10"
        >
          <img
            src={thumbDataUrl}
            alt={attachment.filename}
            className="h-full w-full object-cover"
          />
        </button>
      ) : (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          {isText ? (
            <IconFileText size={16} stroke={1.65} className="h-4 w-4" />
          ) : (
            <IconPaperclip size={16} stroke={1.65} className="h-4 w-4" />
          )}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={handleOpen}
          className="block w-full truncate text-left font-medium hover:underline"
        >
          {attachment.filename}
        </button>
        <div className="text-xs text-slate-400 dark:text-slate-500">
          {formatBytes(attachment.size)}
        </div>
      </div>

      <button
        type="button"
        disabled={downloading}
        onClick={() => void handleDownload()}
        title="Download attachment"
        aria-label={`Download ${attachment.filename}`}
        className="rounded p-1.5 text-slate-500 hover:bg-slate-200/70 disabled:opacity-50 dark:hover:bg-slate-800"
      >
        {downloading ? (
          <IconLoader2 size={14} stroke={1.65} className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <IconDownload size={14} stroke={1.65} className="h-3.5 w-3.5" />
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
  availableEpics = [],
  currentUser,
  draftsByKey,
  closing = false,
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
  onErrorToast = () => {},
}: TaskPanelProps) {
  const activeIssue = openIssues.find((i) => i.key === activeKey) ?? openIssues[0];
  const activeIssueKey = activeIssue?.key ?? "";

  const [panelTabsByIssue, setPanelTabsByIssue] = useState<
    Record<string, "details" | "attachments" | "comments" | "worklogs">
  >({});
  const panelTab = panelTabsByIssue[activeIssueKey] ?? "details";
  const setPanelTab = (tab: "details" | "attachments" | "comments" | "worklogs") => {
    if (!activeIssueKey) return;
    setPanelTabsByIssue((prev) => ({ ...prev, [activeIssueKey]: tab }));
  };
  const [previewAttachment, setPreviewAttachment] = useState<JiraAttachment | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewTextAttachment, setPreviewTextAttachment] = useState<JiraAttachment | null>(null);
  const [previewTextContent, setPreviewTextContent] = useState<string | null>(null);
  const [previewTextError, setPreviewTextError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Inline Summary editing
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryInput, setSummaryInput] = useState("");

  // Description editing
  const [editingDesc, setEditingDesc] = useState(() =>
    activeIssue ? draftsByKey[activeIssue.key]?.description !== undefined : false,
  );
  const [descMode, setDescMode] = useState<"edit" | "preview">("edit");
  const descEditorRef = useRef<RichTextEditorHandle | null>(null);
  const descSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDescDraftRef = useRef<{ key: string; value: string } | null>(null);

  const detailsQuery = useIssueDetails(activeIssue?.key, Boolean(activeIssue));
  const { data: transitions = [] } = useIssueTransitions(activeIssue?.key);

  const addCommentMutation = useAddComment(activeIssueKey, onErrorToast);
  const updateCommentMutation = useUpdateComment(activeIssueKey, onErrorToast);
  const deleteCommentMutation = useDeleteComment(activeIssueKey, onErrorToast);
  const addWorklogMutation = useAddWorklog(activeIssueKey, onErrorToast);
  const updateWorklogMutation = useUpdateWorklog(activeIssueKey, onErrorToast);
  const deleteWorklogMutation = useDeleteWorklog(activeIssueKey, onErrorToast);
  const uploadAttachmentMutation = useUploadAttachment(activeIssueKey, onErrorToast);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (descSyncTimerRef.current) clearTimeout(descSyncTimerRef.current);
    };
  }, []);

  const flushPendingDescDraft = useCallback(() => {
    if (descSyncTimerRef.current) {
      clearTimeout(descSyncTimerRef.current);
      descSyncTimerRef.current = null;
    }
    const pending = pendingDescDraftRef.current;
    if (pending) {
      pendingDescDraftRef.current = null;
      onUpdateDraft(pending.key, { description: pending.value });
    }
  }, [onUpdateDraft]);

  function scheduleDescDraftSync(issueKey: string, value: string) {
    pendingDescDraftRef.current = { key: issueKey, value };
    if (descSyncTimerRef.current) clearTimeout(descSyncTimerRef.current);
    descSyncTimerRef.current = setTimeout(() => {
      descSyncTimerRef.current = null;
      const pending = pendingDescDraftRef.current;
      if (pending && pending.key === issueKey) {
        pendingDescDraftRef.current = null;
        onUpdateDraft(issueKey, { description: pending.value });
      }
    }, 250);
  }

  const [prevActiveKey, setPrevActiveKey] = useState(activeIssue?.key);
  if (activeIssue && activeIssue.key !== prevActiveKey) {
    setPrevActiveKey(activeIssue.key);
    setEditingSummary(false);
    setSummaryInput(activeIssue.summary);
    // If there is a saved draft for description on this tab, keep edit mode open
    const hasDraftDesc = draftsByKey[activeIssue.key]?.description !== undefined;
    setEditingDesc(hasDraftDesc);
    setDescMode("edit");
  }

  useEffect(() => {
    return () => {
      flushPendingDescDraft();
    };
  }, [activeIssue?.key, flushPendingDescDraft]);

  if (!activeIssue) return null;

  const effectiveDescription = detailsQuery.data?.description ?? activeIssue.description;
  const baseDescriptionMd = adfToMarkdown(effectiveDescription);
  const baseDescriptionHtml = adfToHtml(effectiveDescription);
  const currentDraft = draftsByKey[activeIssue.key] ?? {};
  const descriptionHtml = currentDraft.description ?? baseDescriptionHtml;
  const hasDescriptionContent = Boolean(baseDescriptionMd.trim());
  const commentValue = currentDraft.comment ?? "";
  const jiraBrowseUrl = `https://${jiraDomain}/browse/${activeIssue.key}`;

  async function handleCopyKey() {
    try {
      await navigator.clipboard.writeText(activeIssue.key);
      setCopiedKey(activeIssue.key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  function commitSummary() {
    setEditingSummary(false);
    const trimmed = summaryInput.trim();
    if (trimmed && trimmed !== activeIssue.summary) {
      onUpdateIssue(activeIssue.key, { summary: trimmed });
    } else {
      setSummaryInput(activeIssue.summary);
    }
  }

  function saveDescription() {
    if (descSyncTimerRef.current) {
      clearTimeout(descSyncTimerRef.current);
      descSyncTimerRef.current = null;
    }
    pendingDescDraftRef.current = null;
    const latestHtml = descEditorRef.current?.getHtml() ?? descriptionHtml;
    const adf = htmlToAdf(latestHtml);
    onUpdateIssue(activeIssue.key, { description: adf });
    onUpdateDraft(activeIssue.key, { description: undefined });
    setEditingDesc(false);
  }

  async function handleAttachToDescription() {
    const attachment = await uploadAttachmentMutation.mutateAsync();
    if (!attachment) return;
    descEditorRef.current?.insertText(`[^${attachment.filename}] `);
    if (descEditorRef.current) {
      onUpdateDraft(activeIssue.key, { description: descEditorRef.current.getHtml() });
    }
  }

  const isCurrentSubtask = activeIssue ? isSubtaskIssue(activeIssue) : false;
  const subtasks =
    activeIssue && !isCurrentSubtask
      ? sortSubtasksByParentOrder(
          allIssues.filter((i) => i.parentKey === activeIssue.key),
          activeIssue.subtaskKeys,
        )
      : [];

  async function handlePreviewImage(att: JiraAttachment) {
    setPreviewAttachment(att);
    setPreviewDataUrl(null);
    try {
      const url = await fetchAvatar(att.content);
      setPreviewDataUrl(url);
    } catch (err) {
      setPreviewDataUrl(null);
      onErrorToast?.(parseAppError(err).message);
    }
  }

  async function handlePreviewText(att: JiraAttachment) {
    setPreviewTextAttachment(att);
    setPreviewTextContent(null);
    setPreviewTextError(null);
    try {
      const text = await fetchAttachmentText(att.content);
      setPreviewTextContent(text);
    } catch (err) {
      setPreviewTextError(parseAppError(err).message);
    }
  }

  // Inline attachment references in descriptions/comments/worklogs (wiki `[^file]`,
  // markdown images, or ADF media) can point to any file type, not just images.
  function handleOpenAttachment(att: JiraAttachment) {
    if (att.mimeType.startsWith("image/")) {
      void handlePreviewImage(att);
    } else if (isTextPreviewable(att)) {
      void handlePreviewText(att);
    } else {
      saveAttachment(att.content, att.filename).catch((err: unknown) => {
        onErrorToast?.(parseAppError(err).message);
      });
    }
  }

  return (
    <aside
      data-testid="task-panel"
      className={`absolute inset-y-0 right-0 z-20 flex min-h-0 w-full max-w-110 flex-col overflow-hidden rounded-xl border border-black/8 bg-white shadow-[0_12px_32px_rgba(0,0,0,0.12)] transition-transform duration-150 ease-in xl:max-w-130 dark:border-white/10 dark:bg-[#232325] ${
        closing
          ? "pointer-events-none translate-x-full"
          : "animate-[task-panel-in_180ms_cubic-bezier(0.16,1,0.3,1)]"
      }`}
    >
      {/* Tab Bar */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto px-2.5 pt-2 pb-1">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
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
                className={`group flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 font-mono text-sm transition-colors ${
                  isActive
                    ? "bg-black/6 font-medium text-black/90 dark:bg-white/10 dark:text-white"
                    : "text-black/50 hover:bg-black/4 hover:text-black/80 dark:text-white/50 dark:hover:bg-white/6 dark:hover:text-white/85"
                }`}
              >
                <IssueTypeIcon issueType={issue.issueType} className="h-3 w-3 shrink-0" />
                <span>{issue.key}</span>
                {hasUnsaved && (
                  <span title="Unsaved draft" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                )}
                <button
                  type="button"
                  aria-label={`Close ${issue.key}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(issue.key);
                  }}
                  className="rounded p-0.5 text-black/40 transition-colors hover:bg-black/6 hover:text-black/80 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white/85"
                >
                  <IconX size={12} stroke={1.65} className="h-3 w-3" />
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
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-black/45 transition-colors hover:bg-black/6 hover:text-black/85 dark:text-white/45 dark:hover:bg-white/8 dark:hover:text-white/85"
        >
          <IconX size={16} stroke={1.65} className="h-4 w-4" />
        </button>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 pt-2.5 pb-1">
        <div className="flex min-w-0 items-center gap-2">
          {activeIssue.parentKey && (
            <>
              <button
                type="button"
                onClick={() => onOpenParent(activeIssue.parentKey!)}
                title={
                  activeIssue.parentSummary ? activeIssue.parentSummary : activeIssue.parentKey
                }
                className="-ml-1.5 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 font-mono text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <IssueTypeIcon
                  issueType={activeIssue.parentIssueType}
                  className="h-3.5 w-3.5 shrink-0 opacity-70"
                />
                <span>{activeIssue.parentKey}</span>
              </button>
              <span
                aria-hidden="true"
                className="text-xs text-slate-300 select-none dark:text-slate-600"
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
            className="inline-flex shrink-0 items-center gap-2 font-mono text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white"
          >
            {activeIssue.key}
            {copiedKey === activeIssue.key ? (
              <IconCheck size={12} stroke={2} className="h-3 w-3 text-emerald-500" />
            ) : (
              <IconCopy size={12} stroke={1.65} className="h-3 w-3 opacity-60" />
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
          aria-label="Open in Jira"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-black/55 transition-colors hover:bg-black/6 hover:text-black/85 focus-visible:outline-none dark:text-white/55 dark:hover:bg-white/8 dark:hover:text-white/90"
        >
          <IconArrowUpRight size={14} stroke={1.65} className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Sub-tabs: Details | Attachments | Comments | Worklog */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto px-3 pt-1 pb-2 text-sm">
        {(
          [
            {
              id: "details",
              label: "Details",
              icon: <IconFileText size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0" />,
            },
            {
              id: "attachments",
              label: "Attachments",
              icon: <IconPaperclip size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0" />,
              count: detailsQuery.data?.attachments.length,
            },
            {
              id: "comments",
              label: "Comments",
              icon: <IconMessageCircle size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0" />,
              count: detailsQuery.data?.comments.length,
            },
            {
              id: "worklogs",
              label: "Worklog",
              icon: <IconClock size={14} stroke={1.65} className="h-3.5 w-3.5 shrink-0" />,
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
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-black/7 text-black/90 dark:bg-white/10 dark:text-white"
                  : "text-black/55 hover:bg-black/4 hover:text-black/85 dark:text-white/55 dark:hover:bg-white/6 dark:hover:text-white/90"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {"count" in tab && tab.count !== undefined && tab.count > 0 && (
                <span className="text-xs text-black/35 tabular-nums dark:text-white/35">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {panelTab === "details" ? (
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* Editable Summary */}
          {editingSummary ? (
            <div className="-mx-2.5 grid w-[calc(100%+1.25rem)]">
              <div
                aria-hidden="true"
                className="invisible col-start-1 row-start-1 rounded-lg border border-transparent px-2.5 py-1.5 text-lg leading-snug font-semibold wrap-break-word whitespace-pre-wrap"
              >
                {`${summaryInput}\u200b`}
              </div>
              <textarea
                rows={1}
                autoFocus
                aria-label="Edit summary"
                value={summaryInput}
                onChange={(e) => setSummaryInput(e.target.value)}
                onBlur={commitSummary}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    commitSummary();
                  }
                  if (e.key === "Escape") {
                    setSummaryInput(activeIssue.summary);
                    setEditingSummary(false);
                  }
                }}
                className="col-start-1 row-start-1 h-full w-full resize-none overflow-hidden rounded-lg border border-transparent bg-black/4 px-2.5 py-1.5 text-lg leading-snug font-semibold text-black/85 transition-colors outline-none hover:bg-black/6 dark:bg-white/6 dark:text-white/90 dark:hover:bg-white/8"
              />
            </div>
          ) : (
            <h2
              onClick={() => {
                setSummaryInput(activeIssue.summary);
                setEditingSummary(true);
              }}
              title="Click to edit summary"
              className="-mx-2.5 w-[calc(100%+1.25rem)] cursor-text rounded-lg border border-transparent px-2.5 py-1.5 text-lg leading-snug font-semibold wrap-break-word text-slate-900 hover:bg-slate-100/70 dark:text-slate-100 dark:hover:bg-slate-800/50"
            >
              {activeIssue.summary}
            </h2>
          )}

          {/* Properties Grid */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="mb-1 text-slate-500 dark:text-slate-400">Status</div>
              <Select
                ariaLabel="Issue Status"
                triggerClassName="h-9 rounded-lg bg-black/4 hover:bg-black/7 dark:bg-white/5 dark:hover:bg-white/8 border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent shadow-none"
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
              <div className="mb-1 text-slate-500 dark:text-slate-400">Priority</div>
              <Select
                ariaLabel="Issue Priority"
                triggerClassName="h-9 rounded-lg bg-black/4 hover:bg-black/7 dark:bg-white/5 dark:hover:bg-white/8 border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent shadow-none"
                value={activeIssue.priority?.name ?? ""}
                onChange={(name) => {
                  if (!name) return;
                  const prioObj = availablePriorities.find((p) => p.name === name);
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
                          icon: (
                            <IconMinus
                              size={14}
                              stroke={1.65}
                              className="h-3.5 w-3.5 text-slate-400"
                            />
                          ),
                        },
                      ]
                    : []),
                  ...availablePriorities.map((p) => ({
                    value: p.name,
                    label: p.name,
                    icon: <PriorityBadge priority={p} showLabel={false} />,
                  })),
                  ...(activeIssue.priority &&
                  !availablePriorities.some((p) => p.name === activeIssue.priority?.name)
                    ? [
                        {
                          value: activeIssue.priority.name,
                          label: activeIssue.priority.name,
                          icon: <PriorityBadge priority={activeIssue.priority} showLabel={false} />,
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            <div>
              <div className="mb-1 text-slate-500 dark:text-slate-400">Assignee</div>
              <AssigneePicker
                projectKey={projectKey}
                triggerClassName="h-9 rounded-lg bg-black/4 hover:bg-black/7 dark:bg-white/5 dark:hover:bg-white/8 border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent shadow-none"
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
              <div className="mb-1 text-slate-500 dark:text-slate-400">Reporter</div>
              <div className="inline-flex h-9 w-full items-center gap-1.5 rounded-lg border border-transparent bg-black/4 px-3 text-sm font-medium text-black/80 dark:bg-white/5 dark:text-white/85">
                <span className="inline-flex shrink-0 items-center justify-center">
                  <UserAvatar user={activeIssue.reporter} sizeClass="h-4 w-4" />
                </span>
                <span className="truncate">{activeIssue.reporter?.displayName ?? "Unknown"}</span>
              </div>
            </div>

            <div>
              <div className="mb-1 text-slate-500 dark:text-slate-400">Sprint</div>
              <Select
                ariaLabel="Issue Sprint"
                triggerClassName="h-9 rounded-lg bg-black/4 hover:bg-black/7 dark:bg-white/5 dark:hover:bg-white/8 border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent shadow-none"
                value={activeIssue.sprint ? String(activeIssue.sprint.id) : ""}
                onChange={(val) => {
                  const sid = val ? Number(val) : null;
                  const sprintObj = sid ? availableSprints.find((s) => s.id === sid) : undefined;
                  onUpdateIssue(activeIssue.key, { sprintId: sid }, { sprint: sprintObj });
                }}
                options={[
                  {
                    value: "",
                    label: "Backlog",
                    icon: (
                      <IconInbox size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                    ),
                  },
                  ...availableSprints.map((s) => ({
                    value: String(s.id),
                    label: s.name,
                    icon: (
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          s.state === "active" ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                      />
                    ),
                  })),
                ]}
              />
            </div>

            <div>
              <div className="mb-1 text-slate-500 dark:text-slate-400">Story Points</div>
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
                className="h-9 rounded-lg border-transparent bg-black/4 font-medium hover:bg-black/7 dark:bg-white/5 dark:hover:bg-white/8"
              />
            </div>
          </div>

          {/* Epic */}
          {!isCurrentSubtask && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Epic</span>
                {activeIssue.epicKey && (
                  <button
                    type="button"
                    onClick={() => onOpenParent(activeIssue.epicKey!)}
                    className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-400"
                  >
                    Open {activeIssue.epicKey}
                  </button>
                )}
              </div>
              <Select
                ariaLabel="Epic"
                searchable
                searchPlaceholder="Search epic..."
                emptyMessage="No matching epics"
                triggerClassName="h-9 rounded-lg bg-black/4 hover:bg-black/7 dark:bg-white/5 dark:hover:bg-white/8 border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent shadow-none"
                value={activeIssue.epicKey ?? ""}
                onChange={(val) => {
                  const chosen = availableEpics.find((e) => e.key === val);
                  onUpdateIssue(
                    activeIssue.key,
                    { epicKey: val || null },
                    {
                      epicKey: val || undefined,
                      epicSummary: chosen?.summary ?? undefined,
                    },
                  );
                }}
                options={[
                  {
                    value: "",
                    label: "None",
                    icon: (
                      <IconMinus size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                    ),
                  },
                  ...availableEpics.map((ep) => ({
                    value: ep.key,
                    label: ep.summary || ep.key,
                    keywords: ep.key,
                    icon: (
                      <IconBolt size={14} stroke={1.65} className="h-3.5 w-3.5 text-violet-500" />
                    ),
                  })),
                ]}
              />
            </div>
          )}

          {/* Editable Description */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Description
              </span>
              {editingDesc ? (
                <div className="flex items-center gap-3 text-xs font-medium">
                  {descMode === "edit" && (
                    <button
                      type="button"
                      disabled={uploadAttachmentMutation.isPending}
                      onClick={() => void handleAttachToDescription()}
                      className="flex items-center gap-1 text-slate-500 hover:underline disabled:opacity-50 dark:text-slate-400"
                    >
                      {uploadAttachmentMutation.isPending ? (
                        <IconLoader2 size={12} stroke={1.65} className="h-3 w-3 animate-spin" />
                      ) : (
                        <IconPaperclip size={12} stroke={1.65} className="h-3 w-3" />
                      )}
                      Attach
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (descMode === "edit") {
                        flushPendingDescDraft();
                        if (descEditorRef.current) {
                          onUpdateDraft(activeIssue.key, {
                            description: descEditorRef.current.getHtml(),
                          });
                        }
                        setDescMode("preview");
                      } else {
                        setDescMode("edit");
                      }
                    }}
                    className="text-brand-700 hover:underline dark:text-brand-400"
                  >
                    {descMode === "edit" ? "Preview" : "Write"}
                  </button>
                </div>
              ) : !(
                  !hasDescriptionContent &&
                  detailsQuery.isLoading &&
                  activeIssue.description === undefined
                ) ? (
                <button
                  type="button"
                  onClick={() => {
                    setDescMode("edit");
                    setEditingDesc(true);
                  }}
                  className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-400"
                >
                  Edit
                </button>
              ) : null}
            </div>

            {editingDesc ? (
              <div className="space-y-2">
                {descMode === "edit" ? (
                  <RichTextEditor
                    ref={descEditorRef}
                    editorKey={`${activeIssue.key}-${descMode}`}
                    initialHtml={descriptionHtml}
                    ariaLabel="Description editor"
                    onChange={(html) => scheduleDescDraftSync(activeIssue.key, html)}
                    onBlur={(html) => {
                      if (
                        pendingDescDraftRef.current?.key === activeIssue.key ||
                        html !== baseDescriptionHtml
                      ) {
                        if (descSyncTimerRef.current) {
                          clearTimeout(descSyncTimerRef.current);
                          descSyncTimerRef.current = null;
                        }
                        pendingDescDraftRef.current = null;
                        if (html !== descriptionHtml) {
                          onUpdateDraft(activeIssue.key, {
                            description: html,
                          });
                        }
                      }
                    }}
                  />
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/30">
                    {descriptionHtml && descriptionHtml !== "<p><br></p>" ? (
                      <RichTextView
                        adf={htmlToAdf(descriptionHtml)}
                        attachments={detailsQuery.data?.attachments}
                        onOpenAttachment={handleOpenAttachment}
                      />
                    ) : (
                      <span className="text-xs text-slate-400 italic">Nothing to preview.</span>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (descSyncTimerRef.current) {
                        clearTimeout(descSyncTimerRef.current);
                        descSyncTimerRef.current = null;
                      }
                      pendingDescDraftRef.current = null;
                      onUpdateDraft(activeIssue.key, {
                        description: undefined,
                      });
                      setEditingDesc(false);
                      setDescMode("edit");
                    }}
                  >
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" onClick={saveDescription}>
                    Save
                  </Button>
                </div>
              </div>
            ) : hasDescriptionContent ? (
              <div className="rounded-lg border border-transparent bg-slate-50/50 p-3 text-slate-700 dark:bg-slate-950/30 dark:text-slate-300">
                {isAdfDocument(effectiveDescription) ? (
                  <RichTextView
                    adf={effectiveDescription}
                    attachments={detailsQuery.data?.attachments}
                    onOpenAttachment={handleOpenAttachment}
                  />
                ) : (
                  <RichTextView
                    text={baseDescriptionMd}
                    attachments={detailsQuery.data?.attachments}
                    onOpenAttachment={handleOpenAttachment}
                  />
                )}
              </div>
            ) : !hasDescriptionContent &&
              detailsQuery.isLoading &&
              activeIssue.description === undefined ? (
              <div className="flex items-center gap-2 py-2 text-sm text-slate-400">
                <IconLoader2 size={14} stroke={1.65} className="h-3.5 w-3.5 animate-spin" />
                Loading description...
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDescMode("edit");
                  setEditingDesc(true);
                }}
                className="text-sm text-slate-400 italic hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
              >
                Add a description...
              </button>
            )}
          </div>

          {/* Subtasks */}
          {!isCurrentSubtask && (
            <TaskSubtasksSection
              activeIssue={activeIssue}
              projectKey={projectKey}
              subtasks={subtasks}
              onOpenIssue={onOpenParent}
              onCreateSubtask={onCreateSubtask}
              onOpenCreateSubtaskModal={onOpenCreateSubtaskModal}
            />
          )}
        </div>
      ) : panelTab === "attachments" ? (
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {detailsQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
              <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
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
                onPreviewText={(a) => void handlePreviewText(a)}
                onErrorToast={onErrorToast}
              />
            ))
          ) : (
            <p className="text-sm text-slate-400">No attachments.</p>
          )}
        </div>
      ) : panelTab === "comments" ? (
        <TaskCommentsTab
          issueKey={activeIssue.key}
          projectKey={projectKey}
          isLoading={detailsQuery.isLoading}
          isError={detailsQuery.isError}
          errorMessage={detailsQuery.error?.message}
          comments={detailsQuery.data?.comments ?? []}
          attachments={detailsQuery.data?.attachments}
          currentUser={currentUser}
          draftComment={commentValue}
          onUpdateDraft={(next) =>
            onUpdateDraft(activeIssue.key, {
              comment: next || undefined,
            })
          }
          onPreviewAttachment={handleOpenAttachment}
          onAddComment={async (bodyAdf) => {
            if (onAddComment) {
              await onAddComment(activeIssue.key, bodyAdf);
            } else {
              await addCommentMutation.mutateAsync(bodyAdf);
            }
          }}
          onUpdateComment={async (commentId, bodyAdf) => {
            if (onUpdateComment) {
              await onUpdateComment(activeIssue.key, commentId, bodyAdf);
            } else {
              await updateCommentMutation.mutateAsync({ commentId, bodyAdf });
            }
          }}
          onDeleteComment={async (commentId) => {
            if (onDeleteComment) {
              await onDeleteComment(activeIssue.key, commentId);
            } else {
              await deleteCommentMutation.mutateAsync(commentId);
            }
          }}
          onUploadAttachment={() => uploadAttachmentMutation.mutateAsync()}
        />
      ) : (
        <WorklogTab
          key={activeIssue.key}
          isLoading={detailsQuery.isLoading}
          isError={detailsQuery.isError}
          errorMessage={detailsQuery.error?.message}
          worklogs={detailsQuery.data?.worklogs ?? []}
          timeTracking={detailsQuery.data?.timeTracking}
          attachments={detailsQuery.data?.attachments}
          draftTime={currentDraft.worklogTime ?? ""}
          onUpdateDraft={(patch) => onUpdateDraft(activeIssue.key, patch)}
          onPreviewAttachment={handleOpenAttachment}
          onUpdateTimeTracking={(fields) => onUpdateIssue(activeIssue.key, fields)}
          onAddWorklog={async (payload) => {
            if (onAddWorklog) {
              await onAddWorklog(activeIssue.key, payload);
            } else {
              await addWorklogMutation.mutateAsync(payload);
            }
          }}
          onUpdateWorklog={async (worklogId, payload) => {
            if (onUpdateWorklog) {
              await onUpdateWorklog(activeIssue.key, worklogId, payload);
            } else {
              await updateWorklogMutation.mutateAsync({ worklogId, payload });
            }
          }}
          onDeleteWorklog={async (worklogId) => {
            if (onDeleteWorklog) {
              await onDeleteWorklog(activeIssue.key, worklogId);
            } else {
              await deleteWorklogMutation.mutateAsync(worklogId);
            }
          }}
        />
      )}

      {previewAttachment && (
        <ImagePreviewModal
          attachment={previewAttachment}
          dataUrl={previewDataUrl}
          onClose={() => setPreviewAttachment(null)}
        />
      )}

      {previewTextAttachment && (
        <TextPreviewModal
          attachment={previewTextAttachment}
          content={previewTextContent}
          error={previewTextError}
          onClose={() => setPreviewTextAttachment(null)}
        />
      )}
    </aside>
  );
}
