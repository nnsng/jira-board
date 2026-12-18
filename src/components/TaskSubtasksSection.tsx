import { IconCornerDownRight, IconLoader2, IconPlus } from "@tabler/icons-react";
import { useState } from "react";

import { isDoneStatus } from "../lib/status";
import { isValidJiraDuration } from "../lib/worklog";
import type { CreateIssuePayload, JiraIssue } from "../types/jira";
import { StatusIcon } from "./StatusBadge";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";
import { UserAvatar } from "./UserAvatar";

interface TaskSubtasksSectionProps {
  activeIssue: JiraIssue;
  projectKey: string;
  subtasks: JiraIssue[];
  onOpenIssue: (issueKey: string) => void;
  onCreateSubtask?: (payload: CreateIssuePayload) => Promise<void>;
  onOpenCreateSubtaskModal?: (parentIssue: JiraIssue) => void;
}

export function TaskSubtasksSection({
  activeIssue,
  projectKey,
  subtasks,
  onOpenIssue,
  onCreateSubtask,
  onOpenCreateSubtaskModal,
}: TaskSubtasksSectionProps) {
  const [prevIssueKey, setPrevIssueKey] = useState(activeIssue.key);
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [newSubtaskSummary, setNewSubtaskSummary] = useState("");
  const [newSubtaskEstimate, setNewSubtaskEstimate] = useState("");
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [creatingSubtask, setCreatingSubtask] = useState(false);

  if (activeIssue.key !== prevIssueKey) {
    setPrevIssueKey(activeIssue.key);
    setAddingSubtask(false);
    setNewSubtaskSummary("");
    setNewSubtaskEstimate("");
    setEstimateError(null);
  }

  if (subtasks.length === 0 && !onOpenCreateSubtaskModal && !onCreateSubtask) {
    return null;
  }

  const doneSubtaskCount = subtasks.filter((s) => isDoneStatus(s.status)).length;

  async function handleCreateInlineSubtask() {
    if (!onCreateSubtask) return;
    const trimmed = newSubtaskSummary.trim();
    if (!trimmed) return;
    const trimmedEst = newSubtaskEstimate.trim();
    if (trimmedEst && !isValidJiraDuration(trimmedEst)) {
      setEstimateError("Invalid format (e.g. 2h, 30m, 1d)");
      return;
    }
    setEstimateError(null);
    setCreatingSubtask(true);
    try {
      await onCreateSubtask({
        projectKey,
        issueType: "Sub-task",
        summary: trimmed,
        parentKey: activeIssue.key,
        ...(trimmedEst ? { originalEstimate: trimmedEst } : {}),
      });
      setNewSubtaskSummary("");
      setNewSubtaskEstimate("");
      setAddingSubtask(false);
    } finally {
      setCreatingSubtask(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Subtasks</span>
          {subtasks.length > 0 && (
            <SubtaskProgressPill doneCount={doneSubtaskCount} totalCount={subtasks.length} />
          )}
        </div>
        {(onOpenCreateSubtaskModal || onCreateSubtask) && !addingSubtask && (
          <button
            type="button"
            onClick={() => {
              if (onOpenCreateSubtaskModal) {
                onOpenCreateSubtaskModal(activeIssue);
              } else {
                setAddingSubtask(true);
              }
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-400"
          >
            <IconPlus size={14} stroke={1.65} className="h-3.5 w-3.5" />
            Add subtask
          </button>
        )}
      </div>

      {subtasks.length > 0 && (
        <div className="divide-y divide-black/5 overflow-hidden rounded-xl border border-transparent bg-black/3 dark:divide-white/6 dark:bg-white/4">
          {subtasks.map((sub) => (
            <button
              key={sub.key}
              type="button"
              onClick={() => onOpenIssue(sub.key)}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-black/4 dark:hover:bg-white/6"
            >
              <IconCornerDownRight
                size={14}
                stroke={1.65}
                className="h-3.5 w-3.5 shrink-0 text-sky-500"
              />
              <StatusIcon status={sub.status} />
              <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
                {sub.key}
              </span>
              <span className="flex-1 truncate text-sm text-slate-700 dark:text-slate-200">
                {sub.summary}
              </span>
              <UserAvatar user={sub.assignee} sizeClass="h-5 w-5" />
            </button>
          ))}
        </div>
      )}

      {addingSubtask && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/40">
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
                setNewSubtaskEstimate("");
                setEstimateError(null);
                setAddingSubtask(false);
              }
            }}
          />
          <Input
            type="text"
            size="sm"
            aria-label="New subtask estimate"
            placeholder="Estimate (optional, e.g. 2h 30m)"
            value={newSubtaskEstimate}
            disabled={creatingSubtask}
            onChange={(e) => {
              setNewSubtaskEstimate(e.target.value);
              if (estimateError) setEstimateError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleCreateInlineSubtask();
              } else if (e.key === "Escape") {
                setNewSubtaskSummary("");
                setNewSubtaskEstimate("");
                setEstimateError(null);
                setAddingSubtask(false);
              }
            }}
          />
          {estimateError && (
            <p className="text-xs text-red-600 dark:text-red-400">{estimateError}</p>
          )}
          <div className="flex items-center justify-between gap-2">
            {onOpenCreateSubtaskModal ? (
              <button
                type="button"
                onClick={() => {
                  setAddingSubtask(false);
                  onOpenCreateSubtaskModal(activeIssue);
                }}
                className="text-xs text-slate-500 hover:text-slate-700 hover:underline dark:hover:text-slate-300"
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
                  <IconLoader2 size={14} stroke={1.65} className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <IconPlus size={14} stroke={1.65} className="h-3.5 w-3.5" />
                )}
                Add
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
