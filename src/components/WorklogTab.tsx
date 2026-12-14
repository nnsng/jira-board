import { useState } from "react";
import { Clock, Loader2, Pencil, Plus, Trash2, Check, X } from "lucide-react";
import { adfToMarkdown } from "../lib/adf";
import {
  formatDisplayDateTime,
  formatSecondsToDuration,
  isValidJiraDuration,
  toJiraStartedTimestamp,
  toLocalDateTimeInputValue,
} from "../lib/worklog";
import type {
  JiraAttachment,
  JiraTimeTracking,
  JiraWorklog,
  WorklogPayload,
} from "../types/jira";
import { RichTextView } from "./RichTextView";
import { UserAvatar } from "./UserAvatar";
import { Button } from "./ui/Button";
import { FormattedDateInput, Input } from "./ui/Input";

const QUICK_DURATIONS = ["15m", "30m", "1h", "2h", "4h"] as const;

interface WorklogTabProps {
  issueKey: string;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  worklogs: JiraWorklog[];
  timeTracking?: JiraTimeTracking;
  attachments?: JiraAttachment[];
  draftTime: string;
  onUpdateDraft: (patch: { worklogTime?: string }) => void;
  onPreviewAttachment: (att: JiraAttachment) => void;
  onAddWorklog?: (payload: WorklogPayload) => Promise<void>;
  onUpdateWorklog?: (worklogId: string, payload: WorklogPayload) => Promise<void>;
  onDeleteWorklog?: (worklogId: string) => Promise<void>;
}

export function WorklogTab({
  isLoading,
  isError,
  errorMessage,
  worklogs,
  timeTracking,
  attachments,
  draftTime,
  onUpdateDraft,
  onPreviewAttachment,
  onAddWorklog,
  onUpdateWorklog,
  onDeleteWorklog,
}: WorklogTabProps) {
  const [startedInput, setStartedInput] = useState(() =>
    toLocalDateTimeInputValue(new Date()),
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTime, setEditTime] = useState("");
  const [editStarted, setEditStarted] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const totalLoggedSeconds =
    timeTracking?.timeSpentSeconds ??
    worklogs.reduce((acc, w) => acc + w.timeSpentSeconds, 0);
  const loggedLabel =
    timeTracking?.timeSpent ?? formatSecondsToDuration(totalLoggedSeconds);
  const originalSeconds = timeTracking?.originalEstimateSeconds ?? 0;
  const remainingSeconds = timeTracking?.remainingEstimateSeconds ?? 0;
  const denomSeconds =
    originalSeconds > 0
      ? originalSeconds
      : totalLoggedSeconds + remainingSeconds;
  const progressPct =
    denomSeconds > 0
      ? Math.min(100, Math.round((totalLoggedSeconds / denomSeconds) * 100))
      : totalLoggedSeconds > 0
        ? 100
        : 0;
  const isOverEstimate =
    originalSeconds > 0 && totalLoggedSeconds > originalSeconds;

  async function handleSubmitNew() {
    if (!onAddWorklog) return;
    const trimmedTime = draftTime.trim();
    if (!isValidJiraDuration(trimmedTime)) {
      setFormError("Use Jira format like 1h 30m, 45m, or 1d.");
      return;
    }
    if (!startedInput) {
      setFormError("Please select a valid date and time.");
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await onAddWorklog({
        timeSpent: trimmedTime,
        started: toJiraStartedTimestamp(startedInput),
      });
      onUpdateDraft({ worklogTime: "" });
      setStartedInput(toLocalDateTimeInputValue(new Date()));
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(wl: JiraWorklog) {
    setEditingId(wl.id);
    setEditTime(wl.timeSpent);
    setEditStarted(toLocalDateTimeInputValue(wl.started));
  }

  async function handleSaveEdit(worklogId: string) {
    if (!onUpdateWorklog) return;
    const trimmedTime = editTime.trim();
    if (!isValidJiraDuration(trimmedTime) || !editStarted) return;
    setSavingEdit(true);
    try {
      await onUpdateWorklog(worklogId, {
        timeSpent: trimmedTime,
        started: toJiraStartedTimestamp(editStarted),
      });
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(worklogId: string) {
    if (!onDeleteWorklog) return;
    setDeletingId(worklogId);
    try {
      await onDeleteWorklog(worklogId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Time Tracking Summary */}
      <div className="px-4 pt-3 pb-3 bg-slate-50/70 dark:bg-slate-950/40 space-y-2">
        <div className="flex items-center justify-between text-sm text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
            <Clock className="h-4 w-4 text-brand-500" />
            Logged:{" "}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {loggedLabel}
            </strong>
          </span>
          <div className="flex items-center gap-3">
            {timeTracking?.remainingEstimate && (
              <span>
                Remaining:{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {timeTracking.remainingEstimate}
                </strong>
              </span>
            )}
            {timeTracking?.originalEstimate && (
              <span>
                Estimate:{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {timeTracking.originalEstimate}
                </strong>
              </span>
            )}
          </div>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isOverEstimate ? "bg-amber-500" : "bg-brand-500"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Worklog List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {isLoading ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 py-8 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading work logs...
          </div>
        ) : isError ? (
          <div className="text-xs text-red-600 dark:text-red-400">
            {errorMessage}
          </div>
        ) : worklogs.length === 0 ? (
          <p className="text-sm text-slate-400">No work logged yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {worklogs.map((wl) => {
              const isEditing = editingId === wl.id;
              const isConfirmingDelete = confirmDeleteId === wl.id;
              const commentMd = wl.comment ? adfToMarkdown(wl.comment) : "";

              return (
                <div
                  key={wl.id}
                  className="group py-3.5 first:pt-0 last:pb-0 space-y-1.5"
                >
                  {isEditing ? (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          size="sm"
                          aria-label="Edit time spent"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          placeholder="e.g. 1h 30m"
                        />
                        <FormattedDateInput
                          type="datetime-local"
                          size="sm"
                          ariaLabel="Edit started time"
                          value={editStarted}
                          onChange={setEditStarted}
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="h-3 w-3" />
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={
                            savingEdit ||
                            !isValidJiraDuration(editTime) ||
                            !editStarted
                          }
                          onClick={() => void handleSaveEdit(wl.id)}
                        >
                          <Check className="h-3 w-3" />
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <UserAvatar user={wl.author} sizeClass="h-6 w-6" />
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {wl.author.displayName}
                          </span>
                          <span className="inline-flex items-center rounded-md bg-brand-50 dark:bg-brand-950/50 border border-brand-200 dark:border-brand-800/60 px-1.5 py-0.5 text-xs font-medium text-brand-700 dark:text-brand-300 shrink-0 tabular-nums">
                            {wl.timeSpent}
                          </span>
                          <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                            {formatDisplayDateTime(wl.started)}
                          </span>
                        </div>
                        {(onUpdateWorklog || onDeleteWorklog) && (
                          <div
                            className={`ml-auto flex items-center gap-0.5 shrink-0 transition-opacity ${
                              isConfirmingDelete
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                            }`}
                          >
                            {onUpdateWorklog && (
                              <button
                                type="button"
                                title="Edit work log"
                                aria-label={`Edit work log ${wl.id}`}
                                onClick={() => startEdit(wl)}
                                className="rounded p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeleteWorklog &&
                              (isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1 ml-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === wl.id}
                                    onClick={() => void handleDelete(wl.id)}
                                    className="rounded bg-rose-600 px-1.5 py-0.5 text-xs text-white hover:bg-rose-700 disabled:opacity-50"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  title="Delete work log"
                                  aria-label={`Delete work log ${wl.id}`}
                                  onClick={() => setConfirmDeleteId(wl.id)}
                                  className="rounded p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                      {commentMd && (
                        <div className="pl-8 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          <RichTextView
                            text={commentMd}
                            attachments={attachments}
                            onOpenAttachment={onPreviewAttachment}
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Log Work Composer */}
      {onAddWorklog && (
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_DURATIONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setFormError(null);
                  onUpdateDraft({ worklogTime: preset });
                }}
                className={`rounded-md px-2 py-0.5 text-xs font-medium border transition-colors ${
                  draftTime.trim() === preset
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Input
              size="sm"
              aria-label="Time spent"
              placeholder="e.g. 1h 30m"
              value={draftTime}
              onChange={(e) => {
                setFormError(null);
                onUpdateDraft({ worklogTime: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSubmitNew();
                }
              }}
              className="dark:bg-slate-900"
            />
            <FormattedDateInput
              type="datetime-local"
              size="sm"
              ariaLabel="Started at"
              value={startedInput}
              onChange={(val) => {
                setFormError(null);
                setStartedInput(val);
              }}
              className="dark:bg-slate-900"
            />
          </div>

          {formError && (
            <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>
          )}

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">
              Format: 2w 4d 6h 45m
            </span>
            <Button
              variant="primary"
              size="sm"
              disabled={submitting || !draftTime.trim()}
              onClick={() => void handleSubmitNew()}
            >
              {submitting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Plus className="h-3 w-3" />
              )}
              Log Work
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
