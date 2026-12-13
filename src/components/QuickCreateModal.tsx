import { useState, type FormEvent } from "react";
import { Loader2, Plus, Minus, Inbox } from "lucide-react";
import { markdownToAdf } from "../lib/adf";
import type {
  CreateIssuePayload,
  JiraSprint,
  JiraUser,
} from "../types/jira";
import { AssigneePicker } from "./AssigneePicker";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { Button } from "./ui/Button";
import { Input, Textarea } from "./ui/Input";
import { Modal } from "./ui/Modal";
import { Select } from "./ui/Select";

interface QuickCreateModalProps {
  projectKey: string;
  availablePriorities: { id: string; name: string }[];
  availableSprints: JiraSprint[];
  currentUser?: JiraUser | null;
  parentIssue?: { key: string; summary?: string } | null;
  onClose: () => void;
  onCreate: (payload: CreateIssuePayload) => Promise<void>;
}

const ISSUE_TYPES = ["Task", "Bug", "Story"] as const;

export function QuickCreateModal({
  projectKey,
  availablePriorities,
  availableSprints,
  currentUser,
  parentIssue,
  onClose,
  onCreate,
}: QuickCreateModalProps) {
  const [issueType, setIssueType] = useState<string>("Task");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [priorityName, setPriorityName] = useState("");
  const [assignee, setAssignee] = useState<JiraUser | null>(null);
  const [sprintId, setSprintId] = useState<string>("");
  const [labelsInput, setLabelsInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!summary.trim()) return;

    const labels = labelsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      await onCreate({
        projectKey,
        issueType: parentIssue ? "Sub-task" : issueType,
        summary: summary.trim(),
        description: description.trim()
          ? markdownToAdf(description.trim())
          : undefined,
        priorityName: priorityName || undefined,
        assigneeId: assignee?.accountId,
        sprintId:
          !parentIssue && sprintId ? Number(sprintId) : undefined,
        labels: labels.length > 0 ? labels : undefined,
        parentKey: parentIssue?.key,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={
        parentIssue
          ? `Create Subtask (${projectKey})`
          : `Create Issue (${projectKey})`
      }
      icon={<Plus className="h-4 w-4 text-brand-500 shrink-0" />}
      onClose={onClose}
      closeLabel={
        parentIssue ? "Close Create Subtask modal" : "Close Create Issue modal"
      }
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[75vh] overflow-y-auto p-4 space-y-3.5"
      >
          {parentIssue && (
            <div className="flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-medium text-slate-500 dark:text-slate-400 shrink-0">
                Parent:
              </span>
              <span className="font-mono font-medium text-slate-800 dark:text-slate-100 shrink-0">
                {parentIssue.key}
              </span>
              {parentIssue.summary && (
                <span className="truncate text-slate-500 dark:text-slate-400">
                  {parentIssue.summary}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Issue Type
              </label>
              {parentIssue ? (
                <div className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-3 text-sm text-slate-700 dark:text-slate-200">
                  <IssueTypeIcon
                    issueType={{ id: "Sub-task", name: "Sub-task", subtask: true }}
                  />
                  <span>Subtask</span>
                </div>
              ) : (
                <Select
                  ariaLabel="Issue Type"
                  size="md"
                  value={issueType}
                  onChange={setIssueType}
                  options={ISSUE_TYPES.map((t) => ({
                    value: t,
                    label: t,
                    icon: <IssueTypeIcon issueType={{ id: t, name: t }} />,
                  }))}
                />
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Priority
              </label>
              <Select
                ariaLabel="Priority"
                size="md"
                value={priorityName}
                onChange={setPriorityName}
                options={[
                  {
                    value: "",
                    label: "Default",
                    icon: <Minus className="h-3.5 w-3.5 text-slate-400" />,
                  },
                  ...availablePriorities.map((p) => ({
                    value: p.name,
                    label: p.name,
                    icon: <PriorityBadge priority={p} showLabel={false} />,
                  })),
                ]}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Summary *
            </label>
            <Input
              type="text"
              required
              autoFocus
              placeholder="Short summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Description (Markdown)
            </label>
            <Textarea
              rows={3}
              placeholder="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Assignee
              </label>
              <AssigneePicker
                projectKey={projectKey}
                size="md"
                value={assignee}
                currentUser={currentUser}
                onSelect={setAssignee}
              />
            </div>

            {parentIssue ? (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Labels (comma-separated)
                </label>
                <Input
                  type="text"
                  placeholder="frontend, bugfix"
                  value={labelsInput}
                  onChange={(e) => setLabelsInput(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Sprint
                </label>
                <Select
                  ariaLabel="Sprint"
                  size="md"
                  value={sprintId}
                  onChange={setSprintId}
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
            )}
          </div>

          {!parentIssue && (
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Labels (comma-separated)
              </label>
              <Input
                type="text"
                placeholder="frontend, bugfix"
                value={labelsInput}
                onChange={(e) => setLabelsInput(e.target.value)}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={submitting || !summary.trim()}
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {parentIssue ? "Create Subtask" : "Create Issue"}
            </Button>
          </div>
        </form>
    </Modal>
  );
}
