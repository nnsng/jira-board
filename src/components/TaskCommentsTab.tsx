import { IconLoader2, IconPaperclip, IconPencil, IconSend, IconTrash } from "@tabler/icons-react";
import { useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from "react";

import { useAssignableUsers } from "../hooks/useIssueQueries";
import { adfToMarkdown, extractAdfMentions, isAdfDocument, markdownToAdf } from "../lib/adf";
import type { AdfDocument } from "../lib/adf";
import { formatShortcut, isModKey } from "../lib/platform";
import { formatDisplayDateTime } from "../lib/worklog";
import type { JiraAttachment, JiraComment, JiraUser } from "../types/jira";
import { RichTextView } from "./RichTextView";
import { Button } from "./ui/Button";
import { ConfirmModal } from "./ui/ConfirmModal";
import { Textarea } from "./ui/Input";
import { UserAvatar } from "./UserAvatar";

interface TaskCommentsTabProps {
  issueKey: string;
  projectKey: string;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  comments: JiraComment[];
  attachments?: JiraAttachment[];
  currentUser?: JiraUser | null;
  draftComment: string;
  onUpdateDraft: (comment: string) => void;
  onPreviewAttachment: (att: JiraAttachment) => void;
  onAddComment: (bodyAdf: AdfDocument) => Promise<void>;
  onUpdateComment?: (commentId: string, bodyAdf: AdfDocument) => Promise<void>;
  onDeleteComment?: (commentId: string) => Promise<void>;
  onUploadAttachment?: () => Promise<JiraAttachment | null>;
}

interface MentionMatch {
  start: number;
  end: number;
  query: string;
}

function detectMentionAtCursor(text: string, cursorPos: number): MentionMatch | null {
  const before = text.slice(0, cursorPos);
  const match = /(?:^|\s)@([^\s@]*)$/.exec(before);
  if (!match) return null;
  const query = match[1];
  const atIndex = before.lastIndexOf("@");
  return { start: atIndex, end: cursorPos, query };
}

/** Shared `@mention` autocomplete for a plain textarea: new comments and comment edits both use it. */
function useMentionAutocomplete({
  projectKey,
  currentUser,
  text,
  setText,
  textareaRef,
}: {
  projectKey: string;
  currentUser?: JiraUser | null;
  text: string;
  setText: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const [match, setMatch] = useState<MentionMatch | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [mentions, setMentions] = useState<JiraUser[]>([]);

  const { users: results, loading } = useAssignableUsers({
    projectKey,
    query: match?.query ?? "",
    enabled: Boolean(match),
    currentUser,
    debounceMs: 150,
  });

  const [prevQuery, setPrevQuery] = useState(match?.query);
  if (match?.query !== prevQuery) {
    setPrevQuery(match?.query);
    setActiveIdx(0);
  }

  function onTextChange(e: ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value;
    setText(next);
    setMatch(detectMentionAtCursor(next, e.target.selectionStart ?? next.length));
  }

  function insertMention(user: JiraUser) {
    if (!match) return;
    const token = `@${user.displayName} `;
    setText(text.slice(0, match.start) + token + text.slice(match.end));
    setMentions((prev) =>
      prev.some((m) => m.accountId === user.accountId) ? prev : [...prev, user],
    );
    const nextCursor = match.start + token.length;
    setMatch(null);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  /** Returns true when the keystroke was for the mention dropdown, so the caller should stop. */
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!match || results.length === 0 || isModKey(e)) return false;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const selected = results[activeIdx];
      if (selected) insertMention(selected);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setMatch(null);
    } else {
      return false;
    }
    return true;
  }

  return {
    match,
    setMatch,
    results,
    loading,
    activeIdx,
    mentions,
    setMentions,
    onTextChange,
    onKeyDown,
    insertMention,
  };
}

function MentionDropdown({
  match,
  loading,
  results,
  activeIdx,
  currentUser,
  onSelect,
  className,
}: {
  match: MentionMatch | null;
  loading: boolean;
  results: JiraUser[];
  activeIdx: number;
  currentUser?: JiraUser | null;
  onSelect: (user: JiraUser) => void;
  className: string;
}) {
  if (!match) return null;
  return (
    <div role="listbox" aria-label="Mention user" className={className}>
      {loading && results.length === 0 ? (
        <div className="px-2.5 py-1.5 text-xs text-slate-400">Searching users...</div>
      ) : results.length === 0 ? (
        <div className="px-2.5 py-1.5 text-xs text-slate-400">No matching users</div>
      ) : (
        results.map((u, idx) => {
          const isActive = idx === activeIdx;
          return (
            <button
              key={u.accountId}
              type="button"
              role="option"
              aria-selected={isActive}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(u);
              }}
              className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                isActive
                  ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                  : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              <UserAvatar user={u} sizeClass="h-4 w-4" />
              <span className="truncate">{u.displayName}</span>
              {currentUser?.accountId === u.accountId && (
                <span className="shrink-0 text-xs text-slate-400">(Me)</span>
              )}
            </button>
          );
        })
      )}
    </div>
  );
}

export function TaskCommentsTab({
  issueKey,
  projectKey,
  isLoading,
  isError,
  errorMessage,
  comments,
  attachments,
  currentUser,
  draftComment,
  onUpdateDraft,
  onPreviewAttachment,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onUploadAttachment,
}: TaskCommentsTabProps) {
  const [submittingComment, setSubmittingComment] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const commentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const commentMention = useMentionAutocomplete({
    projectKey,
    currentUser,
    text: draftComment,
    setText: onUpdateDraft,
    textareaRef: commentTextareaRef,
  });

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const editingTextareaRef = useRef<HTMLTextAreaElement>(null);
  const editMention = useMentionAutocomplete({
    projectKey,
    currentUser,
    text: editingCommentText,
    setText: setEditingCommentText,
    textareaRef: editingTextareaRef,
  });
  const [savingCommentId, setSavingCommentId] = useState<string | null>(null);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  const [prevIssueKey, setPrevIssueKey] = useState(issueKey);
  if (issueKey !== prevIssueKey) {
    setPrevIssueKey(issueKey);
    commentMention.setMatch(null);
    setEditingCommentId(null);
    editMention.setMatch(null);
    setConfirmDeleteCommentId(null);
  }

  async function handleSubmitComment() {
    const trimmed = draftComment.trim();
    if (!trimmed) return;
    setSubmittingComment(true);
    try {
      await onAddComment(markdownToAdf(trimmed, commentMention.mentions));
      onUpdateDraft("");
      commentMention.setMentions([]);
      commentMention.setMatch(null);
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleSaveEditedComment(commentId: string) {
    if (!onUpdateComment) return;
    const trimmed = editingCommentText.trim();
    if (!trimmed) return;
    setSavingCommentId(commentId);
    try {
      await onUpdateComment(commentId, markdownToAdf(trimmed, editMention.mentions));
      setEditingCommentId(null);
      setEditingCommentText("");
      editMention.setMentions([]);
      editMention.setMatch(null);
    } finally {
      setSavingCommentId(null);
    }
  }

  async function handleConfirmDeleteComment() {
    if (!onDeleteComment || !confirmDeleteCommentId) return;
    const id = confirmDeleteCommentId;
    setDeletingCommentId(id);
    try {
      await onDeleteComment(id);
      setConfirmDeleteCommentId(null);
    } finally {
      setDeletingCommentId(null);
    }
  }

  async function handleUploadAttachment() {
    if (!onUploadAttachment) return;
    setUploadingAttachment(true);
    try {
      const attachment = await onUploadAttachment();
      if (!attachment) return;
      const token = `[^${attachment.filename}] `;
      const needsSpace = draftComment.length > 0 && !draftComment.endsWith(" ");
      onUpdateDraft(`${draftComment}${needsSpace ? " " : ""}${token}`);
    } finally {
      setUploadingAttachment(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500 dark:text-slate-400">
            <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
            Loading comments...
          </div>
        ) : isError ? (
          <div className="text-xs text-red-600 dark:text-red-400">{errorMessage}</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {comments.map((c) => {
              const isEditing = editingCommentId === c.id;
              const isOwnComment = Boolean(
                currentUser && c.author.accountId === currentUser.accountId,
              );
              const isEdited = Boolean(c.updated && c.updated !== c.created);
              return (
                <div key={c.id} className="group space-y-1.5 py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <UserAvatar user={c.author} sizeClass="h-6 w-6" />
                      <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {c.author.displayName}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                        {formatDisplayDateTime(c.created)}
                      </span>
                      {isEdited && (
                        <span className="shrink-0 text-xs text-slate-400/80">(edited)</span>
                      )}
                    </div>
                    {isOwnComment && !isEditing && (
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        {onUpdateComment && (
                          <button
                            type="button"
                            title="Edit comment"
                            aria-label={`Edit comment ${c.id}`}
                            onClick={() => {
                              setConfirmDeleteCommentId(null);
                              setEditingCommentId(c.id);
                              setEditingCommentText(adfToMarkdown(c.body));
                              editMention.setMentions(extractAdfMentions(c.body));
                              editMention.setMatch(null);
                            }}
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <IconPencil size={14} stroke={1.65} className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {onDeleteComment && (
                          <button
                            type="button"
                            title="Delete comment"
                            aria-label={`Delete comment ${c.id}`}
                            onClick={() => setConfirmDeleteCommentId(c.id)}
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <IconTrash size={14} stroke={1.65} className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {isEditing ? (
                    <div className="relative space-y-2 pt-1 pl-8">
                      <MentionDropdown
                        match={editMention.match}
                        loading={editMention.loading}
                        results={editMention.results}
                        activeIdx={editMention.activeIdx}
                        currentUser={currentUser}
                        onSelect={editMention.insertMention}
                        className="absolute right-0 bottom-full left-8 z-30 mb-1 max-h-48 space-y-0.5 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                      />
                      <Textarea
                        ref={editingTextareaRef}
                        rows={3}
                        aria-label="Edit comment"
                        value={editingCommentText}
                        onChange={editMention.onTextChange}
                        onKeyDown={(e) => {
                          if (editMention.onKeyDown(e)) return;
                          if (isModKey(e) && e.key === "Enter") {
                            e.preventDefault();
                            void handleSaveEditedComment(c.id);
                          } else if (e.key === "Escape") {
                            setEditingCommentId(null);
                            setEditingCommentText("");
                            editMention.setMatch(null);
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
                            editMention.setMatch(null);
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={savingCommentId === c.id || !editingCommentText.trim()}
                          onClick={() => void handleSaveEditedComment(c.id)}
                        >
                          {savingCommentId === c.id ? (
                            <IconLoader2 size={12} stroke={1.65} className="h-3 w-3 animate-spin" />
                          ) : null}
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="pl-8 leading-relaxed text-slate-700 dark:text-slate-300">
                      {isAdfDocument(c.body) ? (
                        <RichTextView
                          adf={c.body}
                          attachments={attachments}
                          onOpenAttachment={onPreviewAttachment}
                        />
                      ) : (
                        <RichTextView
                          text={adfToMarkdown(c.body)}
                          attachments={attachments}
                          onOpenAttachment={onPreviewAttachment}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {comments.length === 0 && <p className="text-sm text-slate-400">No comments yet.</p>}
          </div>
        )}
      </div>

      {/* Add Comment Box */}
      <div className="relative space-y-2 border-t border-black/6 bg-black/2 p-3 dark:border-white/8 dark:bg-white/2">
        <MentionDropdown
          match={commentMention.match}
          loading={commentMention.loading}
          results={commentMention.results}
          activeIdx={commentMention.activeIdx}
          currentUser={currentUser}
          onSelect={commentMention.insertMention}
          className="absolute right-3 bottom-full left-3 z-30 mb-1 max-h-48 space-y-0.5 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        />

        <Textarea
          ref={commentTextareaRef}
          rows={2}
          aria-label="Add a comment"
          placeholder="Write a comment (Markdown, @ to mention)..."
          value={draftComment}
          className="rounded-xl border border-transparent bg-black/4 dark:bg-white/6"
          onChange={commentMention.onTextChange}
          onKeyDown={(e) => {
            if (commentMention.onKeyDown(e)) return;
            if (isModKey(e) && e.key === "Enter") {
              e.preventDefault();
              void handleSubmitComment();
            }
          }}
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {formatShortcut("Enter")} to send · @ to mention
          </span>
          <div className="flex items-center gap-1.5">
            {onUploadAttachment && (
              <Button
                variant="secondary"
                size="sm"
                disabled={uploadingAttachment}
                onClick={() => void handleUploadAttachment()}
                title="Attach a file"
              >
                {uploadingAttachment ? (
                  <IconLoader2 size={12} stroke={1.65} className="h-3 w-3 animate-spin" />
                ) : (
                  <IconPaperclip size={12} stroke={1.65} className="h-3 w-3" />
                )}
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={submittingComment || !draftComment.trim()}
              onClick={() => void handleSubmitComment()}
            >
              <IconSend size={12} stroke={1.65} className="h-3 w-3" />
              Comment
            </Button>
          </div>
        </div>
      </div>

      {confirmDeleteCommentId && (
        <ConfirmModal
          title="Delete comment"
          message="Are you sure you want to delete this comment? This action cannot be undone."
          loading={deletingCommentId === confirmDeleteCommentId}
          onConfirm={() => void handleConfirmDeleteComment()}
          onCancel={() => setConfirmDeleteCommentId(null)}
        />
      )}
    </div>
  );
}
