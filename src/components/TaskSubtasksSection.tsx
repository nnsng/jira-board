import { useEffect, useState } from "react";
import { CornerDownRight, Loader2, Plus } from "lucide-react";
import { isDoneStatus } from "../lib/status";
import type { CreateIssuePayload, JiraIssue } from "../types/jira";
import { StatusIcon } from "./StatusBadge";
import { UserAvatar } from "./UserAvatar";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { SubtaskProgressPill } from "./ui/SubtaskProgressPill";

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
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [newSubtaskSummary, setNewSubtaskSummary] = useState("");
  const [creatingSubtask, setCreatingSubtask] = useState(false);

  useEffect(() => {
    setAddingSubtask(false);
    setNewSubtaskSummary("");
  }, [activeIssue.key]);

  if (
    subtasks.length === 0 &&
    !onOpenCreateSubtaskModal &&
    !onCreateSubtask
  ) {
    return null;
  }

  const doneSubtaskCount = subtasks.filter((s) => isDoneStatus(s.status)).length;

  async function handleCreateInlineSubtask() {
    if (!onCreateSubtask) return;
    const trimmed = newSubtaskSummary.trim();
    if (!trimmed) return;
    setCreatingSubtask(true);
    try {
      await onCreateSubtask({
        projectKey,
        issueType: "Sub-task",
        summary: trimmed,
        parentKey: activeIssue.key,
      });
      setNewSubtaskSummary("");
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
            <SubtaskProgressPill
              doneCount={doneSubtaskCount}
              totalCount={subtasks.length}
            />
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
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline"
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
              onClick={() => onOpenIssue(sub.key)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left bg-white dark:bg-slate-950/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <CornerDownRight className="h-3.5 w-3.5 text-sky-500 shrink-0" />
              <StatusIcon status={sub.status} />
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                {sub.key}
              </span>
              <span className="text-sm text-slate-700 dark:text-slate-200 truncate flex-1">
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
  );
}
