import {
  IconClock,
  IconLoader2,
  IconPencil,
  IconPlus,
  IconTrash,
  IconCheck,
  IconX,
} from "@tabler/icons-react";
import { useState } from "react";

import { adfToMarkdown } from "../lib/adf";
import {
  calculateTimeTrackingProgress,
  formatDisplayDateTime,
  formatSecondsToDuration,
  isValidJiraDuration,
  toJiraStartedTimestamp,
  toLocalDateTimeInputValue,
} from "../lib/worklog";
import type { JiraAttachment, JiraTimeTracking, JiraWorklog, WorklogPayload } from "../types/jira";
import { RichTextView } from "./RichTextView";
import { Button } from "./ui/Button";
import { FormattedDateInput, Input } from "./ui/Input";
import { TimeTrackingBar } from "./ui/TimeTrackingBar";
import { UserAvatar } from "./UserAvatar";

const QUICK_DURATIONS = ["15m", "30m", "1h", "2h", "4h"] as const;

interface WorklogTabProps {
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
  onUpdateTimeTracking?: (fields: {
    originalEstimate?: string | null;
    remainingEstimate?: string | null;
  }) => void;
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
  onUpdateTimeTracking,
}: WorklogTabProps) {
  const [startedInput, setStartedInput] = useState(() => toLocalDateTimeInputValue(new Date()));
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

  // Time tracking (estimate & remaining) edit state
  const [editingTimeTracking, setEditingTimeTracking] = useState(false);
  const [origEstimateInput, setOrigEstimateInput] = useState("");
  const [remEstimateInput, setRemEstimateInput] = useState("");
  const [timeTrackingError, setTimeTrackingError] = useState<string | null>(null);

  const totalLoggedSeconds =
    timeTracking?.timeSpentSeconds ?? worklogs.reduce((acc, w) => acc + w.timeSpentSeconds, 0);
  const loggedLabel = timeTracking?.timeSpent ?? formatSecondsToDuration(totalLoggedSeconds);
  const originalSeconds = timeTracking?.originalEstimateSeconds ?? 0;
  const remainingSeconds = timeTracking?.remainingEstimateSeconds ?? 0;
  const { progressPct, isOverEstimate } = calculateTimeTrackingProgress(
    originalSeconds,
    totalLoggedSeconds,
    remainingSeconds,
    true,
  );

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

  function startEditTimeTracking() {
    setOrigEstimateInput(timeTracking?.originalEstimate ?? "");
    setRemEstimateInput(timeTracking?.remainingEstimate ?? "");
    setTimeTrackingError(null);
    setEditingTimeTracking(true);
  }

  function handleSaveTimeTracking() {
    if (!onUpdateTimeTracking) return;
    const trimmedOrig = origEstimateInput.trim();
    const trimmedRem = remEstimateInput.trim();
    if (
      (trimmedOrig && !isValidJiraDuration(trimmedOrig)) ||
      (trimmedRem && !isValidJiraDuration(trimmedRem))
    ) {
      setTimeTrackingError("Use Jira format like 1h 30m, 45m, or 1d (or leave blank to clear).");
      return;
    }
    const prevOrig = timeTracking?.originalEstimate ?? "";
    const prevRem = timeTracking?.remainingEstimate ?? "";
    const patch: { originalEstimate?: string | null; remainingEstimate?: string | null } = {};
    if (trimmedOrig !== prevOrig) patch.originalEstimate = trimmedOrig || null;
    if (trimmedRem !== prevRem) patch.remainingEstimate = trimmedRem || null;
    if (Object.keys(patch).length > 0) {
      onUpdateTimeTracking(patch);
    }
    setTimeTrackingError(null);
    setEditingTimeTracking(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Time Tracking Summary */}
      <div className="space-y-2 bg-slate-50/70 px-4 pt-3 pb-3 dark:bg-slate-950/40">
        <div className="flex items-center justify-between text-sm text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
            <IconClock size={16} stroke={1.65} className="h-4 w-4 text-brand-500" />
            Logged:{" "}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {loggedLabel}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            {(timeTracking?.remainingEstimate || onUpdateTimeTracking) && (
              <span>
                Remaining:{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {timeTracking?.remainingEstimate ?? "—"}
                </strong>
              </span>
            )}
            {(timeTracking?.originalEstimate || onUpdateTimeTracking) && (
              <span>
                Estimate:{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {timeTracking?.originalEstimate ?? "—"}
                </strong>
              </span>
            )}
            {onUpdateTimeTracking && !editingTimeTracking && (
              <button
                type="button"
                title="Edit estimate and remaining"
                aria-label="Edit estimate and remaining"
                onClick={startEditTimeTracking}
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <IconPencil size={13} stroke={1.65} className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <TimeTrackingBar progressPct={progressPct} isOverEstimate={isOverEstimate} />
        {editingTimeTracking && (
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Original Estimate
                </label>
                <Input
                  size="sm"
                  aria-label="Original Estimate"
                  placeholder="e.g. 4h"
                  value={origEstimateInput}
                  onChange={(e) => {
                    setOrigEstimateInput(e.target.value);
                    if (timeTrackingError) setTimeTrackingError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSaveTimeTracking();
                    } else if (e.key === "Escape") {
                      setEditingTimeTracking(false);
                    }
                  }}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Remaining
                </label>
                <Input
                  size="sm"
                  aria-label="Remaining Estimate"
                  placeholder="e.g. 2h 30m"
                  value={remEstimateInput}
                  onChange={(e) => {
                    setRemEstimateInput(e.target.value);
                    if (timeTrackingError) setTimeTrackingError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSaveTimeTracking();
                    } else if (e.key === "Escape") {
                      setEditingTimeTracking(false);
                    }
                  }}
                />
              </div>
            </div>
            {timeTrackingError && (
              <p className="text-xs text-red-600 dark:text-red-400">{timeTrackingError}</p>
            )}
            <div className="flex justify-end gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setTimeTrackingError(null);
                  setEditingTimeTracking(false);
                }}
              >
                <IconX size={14} stroke={1.65} className="h-3.5 w-3.5" />
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleSaveTimeTracking}>
                <IconCheck size={14} stroke={1.65} className="h-3.5 w-3.5" />
                Save
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Worklog List */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500 dark:text-slate-400">
            <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
            Loading work logs...
          </div>
        ) : isError ? (
          <div className="text-xs text-red-600 dark:text-red-400">{errorMessage}</div>
        ) : worklogs.length === 0 ? (
          <p className="text-sm text-slate-400">No work logged yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {worklogs.map((wl) => {
              const isEditing = editingId === wl.id;
              const isConfirmingDelete = confirmDeleteId === wl.id;
              const commentMd = wl.comment ? adfToMarkdown(wl.comment) : "";

              return (
                <div key={wl.id} className="group space-y-1.5 py-3.5 first:pt-0 last:pb-0">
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
                        <Button variant="secondary" size="sm" onClick={() => setEditingId(null)}>
                          <IconX size={14} stroke={1.65} className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={savingEdit || !isValidJiraDuration(editTime) || !editStarted}
                          onClick={() => void handleSaveEdit(wl.id)}
                        >
                          <IconCheck size={14} stroke={1.65} className="h-3.5 w-3.5" />
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-sm">
                        <div className="flex min-w-0 items-center gap-2">
                          <UserAvatar user={wl.author} sizeClass="h-6 w-6" />
                          <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {wl.author.displayName}
                          </span>
                          <span className="inline-flex shrink-0 items-center rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 tabular-nums dark:border-brand-800/60 dark:bg-brand-950/50 dark:text-brand-300">
                            {wl.timeSpent}
                          </span>
                          <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                            {formatDisplayDateTime(wl.started)}
                          </span>
                        </div>
                        {(onUpdateWorklog || onDeleteWorklog) && (
                          <div
                            className={`ml-auto flex shrink-0 items-center gap-0.5 transition-opacity ${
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
                                className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                <IconPencil size={14} stroke={1.65} className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {onDeleteWorklog &&
                              (isConfirmingDelete ? (
                                <div className="ml-1 inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === wl.id}
                                    onClick={() => void handleDelete(wl.id)}
                                    className="rounded bg-red-600 px-1.5 py-0.5 text-xs text-white hover:bg-red-700 disabled:opacity-50"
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
                                  className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                >
                                  <IconTrash size={14} stroke={1.65} className="h-3.5 w-3.5" />
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                      {commentMd && (
                        <div className="pl-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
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
        <div className="space-y-2 border-t border-black/6 bg-black/2 p-3 dark:border-white/8 dark:bg-white/2">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_DURATIONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setFormError(null);
                  onUpdateDraft({ worklogTime: preset });
                }}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  draftTime.trim() === preset
                    ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                    : "border-transparent bg-black/4 text-black/70 hover:bg-black/7 dark:bg-white/6 dark:text-white/75 dark:hover:bg-white/10"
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
              className="rounded-lg border-transparent bg-black/4 hover:bg-black/7 dark:bg-white/6 dark:hover:bg-white/10"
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
              className="rounded-lg border-transparent bg-black/4 hover:bg-black/7 dark:bg-white/6 dark:hover:bg-white/10"
            />
          </div>

          {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Format: 2w 4d 6h 45m</span>
            <Button
              variant="primary"
              size="sm"
              disabled={submitting || !draftTime.trim()}
              onClick={() => void handleSubmitNew()}
            >
              {submitting ? (
                <IconLoader2 size={12} stroke={1.65} className="h-3 w-3 animate-spin" />
              ) : (
                <IconPlus size={12} stroke={1.65} className="h-3 w-3" />
              )}
              Log Work
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
