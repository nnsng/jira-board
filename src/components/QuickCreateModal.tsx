import { useState, type FormEvent } from "react";
import { X, Loader2, Plus, Minus, Inbox } from "lucide-react";
import { markdownToAdf } from "../lib/adf";
import type {
  CreateIssuePayload,
  JiraSprint,
  JiraUser,
} from "../types/jira";
import { AssigneePicker } from "./AssigneePicker";
import { IssueTypeIcon } from "./IssueTypeBadge";
import { PriorityBadge } from "./PriorityBadge";
import { Input, Textarea } from "./ui/Input";
import { Select } from "./ui/Select";

interface QuickCreateModalProps {
  projectKey: string;
  availablePriorities: { id: string; name: string }[];
  availableSprints: JiraSprint[];
  onClose: () => void;
  onCreate: (payload: CreateIssuePayload) => Promise<void>;
}

const ISSUE_TYPES = ["Task", "Bug", "Story"] as const;

export function QuickCreateModal({
  projectKey,
  availablePriorities,
  availableSprints,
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
        issueType,
        summary: summary.trim(),
        description: description.trim()
          ? markdownToAdf(description.trim())
          : undefined,
        priorityName: priorityName || undefined,
        assigneeId: assignee?.accountId,
        sprintId: sprintId ? Number(sprintId) : undefined,
        labels: labels.length > 0 ? labels : undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Issue"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            Create Issue ({projectKey})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Create Issue modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Issue Type
              </label>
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
              placeholder="Short summary..."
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
              placeholder="Optional description..."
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
                onSelect={setAssignee}
              />
            </div>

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
          </div>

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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !summary.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Create Issue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
