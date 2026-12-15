import { useEffect, useRef, useState } from "react";
import {
  X,
  ExternalLink,
  Copy,
  Check,
  MessageSquare,
  Loader2,
  Paperclip,
  Download,
  FileText,
  Minus,
  Inbox,
  Clock,
  Zap,
} from "lucide-react";
import { sortStatusesForDropdown } from "../hooks/useIssueFilters";
import { useIssueDetails } from "../hooks/useIssueDetails";
import {
  useAddComment,
  useAddWorklog,
  useDeleteComment,
  useDeleteWorklog,
  useUpdateComment,
  useUpdateWorklog,
} from "../hooks/useIssueMutations";
import { useIssueTransitions } from "../hooks/useIssueQueries";
import { useJiraAvatar } from "../hooks/useJiraAvatar";
import {
  adfToHtml,
  adfToMarkdown,
  htmlToAdf,
  isAdfDocument,
  type AdfDocument,
} from "../lib/adf";
import {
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
import { isSubtaskIssue } from "./IssueCard";
import { sortSubtasksByParentOrder } from "../lib/issue";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { RichTextEditor, type RichTextEditorHandle } from "./RichTextEditor";
import { RichTextView } from "./RichTextView";
import { StatusIcon, formatStatusTitleCase } from "./StatusBadge";
import { PriorityBadge } from "./PriorityBadge";
import { TaskCommentsTab } from "./TaskCommentsTab";
import { TaskSubtasksSection } from "./TaskSubtasksSection";
import { UserAvatar } from "./UserAvatar";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { ImagePreviewModal } from "./ImagePreviewModal";
import { Select } from "./ui/Select";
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
  onUpdateComment?: (
    issueKey: string,
    commentId: string,
    bodyAdf: AdfDocument,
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
  onErrorToast?: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AttachmentCard({
  attachment,
  onPreviewImage,
  onErrorToast,
}: {
  attachment: JiraAttachment;
  onPreviewImage: (att: JiraAttachment) => void;
  onErrorToast?: (message: string) => void;
}) {
  const isImage = attachment.mimeType.startsWith("image/");
  const thumbDataUrl = useJiraAvatar(
    isImage ? attachment.thumbnail : undefined,
  );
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
        <div className="h-10 w-10 shrink-0 rounded bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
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
  availableEpics = [],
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
  onErrorToast = () => {},
}: TaskPanelProps) {
  const activeIssue =
    openIssues.find((i) => i.key === activeKey) ?? openIssues[0];
  const activeIssueKey = activeIssue?.key ?? "";

  const [panelTab, setPanelTab] = useState<
    "details" | "attachments" | "comments" | "worklogs"
  >("details");
  const [previewAttachment, setPreviewAttachment] =
    useState<JiraAttachment | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Inline Summary editing
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryInput, setSummaryInput] = useState("");

  // Description editing
  const [editingDesc, setEditingDesc] = useState(false);
  const [descMode, setDescMode] = useState<"edit" | "preview">("edit");
  const descEditorRef = useRef<RichTextEditorHandle | null>(null);
  const descSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDescDraftRef = useRef<{ key: string; value: string } | null>(
    null,
  );

  const detailsQuery = useIssueDetails(
    activeIssue?.key,
    Boolean(activeIssue),
  );
  const { data: transitions = [] } = useIssueTransitions(activeIssue?.key);

  const addCommentMutation = useAddComment(activeIssueKey, onErrorToast);
  const updateCommentMutation = useUpdateComment(activeIssueKey, onErrorToast);
  const deleteCommentMutation = useDeleteComment(activeIssueKey, onErrorToast);
  const addWorklogMutation = useAddWorklog(activeIssueKey, onErrorToast);
  const updateWorklogMutation = useUpdateWorklog(activeIssueKey, onErrorToast);
  const deleteWorklogMutation = useDeleteWorklog(activeIssueKey, onErrorToast);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (descSyncTimerRef.current) clearTimeout(descSyncTimerRef.current);
    };
  }, []);

  function flushPendingDescDraft() {
    if (descSyncTimerRef.current) {
      clearTimeout(descSyncTimerRef.current);
      descSyncTimerRef.current = null;
    }
    const pending = pendingDescDraftRef.current;
    if (pending) {
      pendingDescDraftRef.current = null;
      onUpdateDraft(pending.key, { description: pending.value });
    }
  }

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

  useEffect(() => {
    if (!activeIssue) return;
    setEditingSummary(false);
    setSummaryInput(activeIssue.summary);
    // If there is a saved draft for description on this tab, keep edit mode open
    const hasDraftDesc = draftsByKey[activeIssue.key]?.description !== undefined;
    setEditingDesc(hasDraftDesc);
    setDescMode("edit");
    return () => {
      flushPendingDescDraft();
    };
  }, [activeIssue?.key]);

  if (!activeIssue) return null;

  const effectiveDescription =
    detailsQuery.data?.description ?? activeIssue.description;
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

  return (
    <aside
      data-testid="task-panel"
      className="absolute inset-y-0 right-0 z-20 w-full max-w-[440px] xl:max-w-[520px] border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl flex flex-col min-h-0 overflow-hidden"
    >
      {/* Tab Bar */}
      <div className="h-12 shrink-0 flex items-center border-b border-slate-200/60 dark:border-slate-800/60 bg-slate-50 dark:bg-slate-950 overflow-x-auto">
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
                className={`group flex items-center gap-1.5 h-full px-3 text-sm font-mono cursor-pointer shrink-0 transition-colors ${
                  isActive
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60"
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
      <div className="px-4 pt-2.5 pb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeIssue.parentKey && (
            <>
              <button
                type="button"
                onClick={() => onOpenParent(activeIssue.parentKey!)}
                title={
                  activeIssue.parentSummary
                    ? activeIssue.parentSummary
                    : activeIssue.parentKey
                }
                className="inline-flex items-center gap-1.5 px-1.5 py-0.5 -ml-1.5 rounded text-xs font-mono text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 transition-colors cursor-pointer"
              >
                <IssueTypeIcon
                  issueType={activeIssue.parentIssueType}
                  className="h-3.5 w-3.5 shrink-0 opacity-70"
                />
                <span>{activeIssue.parentKey}</span>
              </button>
              <span
                aria-hidden="true"
                className="text-xs text-slate-300 dark:text-slate-600 select-none"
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
            className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white shrink-0"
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
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 shrink-0 transition-colors"
        >
          <ExternalLink className="h-3 w-3" />
          Open in Jira
        </a>
      </div>

      {/* Sub-tabs: Details | Attachments | Comments | Worklog */}
      <div className="px-3 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center gap-2 text-sm font-medium">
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
                }
              }}
              className="w-full rounded-lg border border-brand-500 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/25 transition-colors"
            />
          ) : (
            <h2
              onClick={() => {
                setSummaryInput(activeIssue.summary);
                setEditingSummary(true);
              }}
              title="Click to edit summary"
              className="text-lg font-semibold leading-snug text-slate-900 dark:text-slate-100 cursor-text rounded px-1 -mx-1 hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
            >
              {activeIssue.summary}
            </h2>
          )}

          {/* Properties Grid */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Status</div>
              <Select
                ariaLabel="Issue Status"
                triggerClassName="h-9 rounded-lg"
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
                triggerClassName="h-9 rounded-lg"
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
                triggerClassName="h-9 rounded-lg"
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
              <div className="text-slate-500 dark:text-slate-400 mb-1">Reporter</div>
              <div className="h-9 w-full inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                <span className="shrink-0 inline-flex items-center justify-center">
                  <UserAvatar user={activeIssue.reporter} sizeClass="h-4 w-4" />
                </span>
                <span className="truncate">
                  {activeIssue.reporter?.displayName ?? "Unknown"}
                </span>
              </div>
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1">Sprint</div>
              <Select
                ariaLabel="Issue Sprint"
                triggerClassName="h-9 rounded-lg"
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
                className="h-9 rounded-lg font-medium"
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
                    className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline"
                  >
                    Open {activeIssue.epicKey}
                  </button>
                )}
              </div>
              <Select
                ariaLabel="Epic"
                triggerClassName="h-9 rounded-lg"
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
                    icon: <Minus className="h-3.5 w-3.5 text-slate-400" />,
                  },
                  ...availableEpics.map((ep) => ({
                    value: ep.key,
                    label: ep.summary || ep.key,
                    icon: <Zap className="h-3.5 w-3.5 text-violet-500" />,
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
                <div className="flex items-center gap-2 text-xs font-medium">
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
                    className="text-brand-700 dark:text-brand-400 hover:underline"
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
                  className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline"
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
                    onChange={(html) =>
                      scheduleDescDraftSync(activeIssue.key, html)
                    }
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
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-3">
                    {descriptionHtml && descriptionHtml !== "<p><br></p>" ? (
                      <RichTextView
                        adf={htmlToAdf(descriptionHtml)}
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
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={saveDescription}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ) : hasDescriptionContent ? (
              <div className="rounded-lg border border-transparent bg-slate-50/50 dark:bg-slate-950/30 p-3 text-slate-700 dark:text-slate-300">
                {isAdfDocument(effectiveDescription) ? (
                  <RichTextView
                    adf={effectiveDescription}
                    attachments={detailsQuery.data?.attachments}
                    onOpenAttachment={(att) => void handlePreviewImage(att)}
                  />
                ) : (
                  <RichTextView
                    text={baseDescriptionMd}
                    attachments={detailsQuery.data?.attachments}
                    onOpenAttachment={(att) => void handlePreviewImage(att)}
                  />
                )}
              </div>
            ) : !hasDescriptionContent &&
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
                className="text-sm italic text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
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
          onPreviewAttachment={(att) => void handlePreviewImage(att)}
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
        />
      ) : (
        <WorklogTab
          isLoading={detailsQuery.isLoading}
          isError={detailsQuery.isError}
          errorMessage={detailsQuery.error?.message}
          worklogs={detailsQuery.data?.worklogs ?? []}
          timeTracking={detailsQuery.data?.timeTracking}
          attachments={detailsQuery.data?.attachments}
          draftTime={currentDraft.worklogTime ?? ""}
          onUpdateDraft={(patch) => onUpdateDraft(activeIssue.key, patch)}
          onPreviewAttachment={(att) => void handlePreviewImage(att)}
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
    </aside>
  );
}
