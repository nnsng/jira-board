import {
  IconAlertCircle,
  IconLoader2,
  IconPlus,
  IconMinus,
  IconInbox,
  IconBolt,
} from "@tabler/icons-react";
import { useState, type FormEvent } from "react";

import { markdownToAdf } from "../lib/adf";
import { parseAppError } from "../lib/tauri";
import { isValidJiraDuration } from "../lib/worklog";
import type {
  CreateIssuePayload,
  JiraEpic,
  JiraIssueType,
  JiraPriority,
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
  availablePriorities: JiraPriority[];
  availableSprints: JiraSprint[];
  availableEpics?: JiraEpic[];
  currentUser?: JiraUser | null;
  parentIssue?: {
    key: string;
    summary?: string;
    issueType?: JiraIssueType;
  } | null;
  onClose: () => void;
  onCreate: (payload: CreateIssuePayload) => Promise<void>;
}

const ISSUE_TYPES = ["Task", "Bug", "Story"] as const;

export function QuickCreateModal({
  projectKey,
  availablePriorities,
  availableSprints,
  availableEpics = [],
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
  const [epicKey, setEpicKey] = useState<string>("");
  const [originalEstimate, setOriginalEstimate] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!summary.trim()) return;

    const trimmedEstimate = originalEstimate.trim();
    if (parentIssue && trimmedEstimate && !isValidJiraDuration(trimmedEstimate)) {
      setError("Invalid estimate format. Use e.g. 2h, 1h 30m, 45m, 1d.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        projectKey,
        issueType: parentIssue ? "Sub-task" : issueType,
        summary: summary.trim(),
        description: description.trim() ? markdownToAdf(description.trim()) : undefined,
        priorityName: priorityName || undefined,
        assigneeId: assignee?.accountId,
        sprintId: !parentIssue && sprintId ? Number(sprintId) : undefined,
        epicKey: !parentIssue && epicKey ? epicKey : undefined,
        parentKey: parentIssue?.key,
        originalEstimate: parentIssue && trimmedEstimate ? trimmedEstimate : undefined,
      });
      onClose();
    } catch (err) {
      setError(parseAppError(err).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={parentIssue ? `Create Subtask (${projectKey})` : `Create Issue (${projectKey})`}
      icon={<IconPlus size={16} stroke={1.65} className="h-4 w-4 shrink-0 text-brand-500" />}
      onClose={onClose}
      closeLabel={parentIssue ? "Close Create Subtask modal" : "Close Create Issue modal"}
    >
      <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-3.5 overflow-y-auto p-4">
        {parentIssue && (
          <div
            title={parentIssue.summary}
            className="flex h-10 items-center gap-2 rounded-lg border border-transparent bg-black/4 px-3 dark:bg-white/6"
          >
            <IssueTypeIcon issueType={parentIssue.issueType} />
            <span className="shrink-0 font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
              {parentIssue.key}
            </span>
            {parentIssue.summary && (
              <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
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
              <div className="flex h-10 items-center gap-2 rounded-lg border border-transparent bg-black/4 px-3 text-sm text-slate-700 dark:bg-white/6 dark:text-slate-200">
                <IssueTypeIcon issueType={{ id: "Sub-task", name: "Sub-task", subtask: true }} />
                <span>Subtask</span>
              </div>
            ) : (
              <Select
                ariaLabel="Issue Type"
                size="md"
                triggerClassName="bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8 border border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent rounded-lg shadow-none"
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
              triggerClassName="bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8 border border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent rounded-lg shadow-none"
              value={priorityName}
              onChange={setPriorityName}
              options={[
                {
                  value: "",
                  label: "Default",
                  icon: (
                    <IconMinus size={14} stroke={1.65} className="h-3.5 w-3.5 text-slate-400" />
                  ),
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
            className="rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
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
            className="rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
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
              triggerClassName="bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8 border border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent rounded-lg shadow-none"
              value={assignee}
              currentUser={currentUser}
              onSelect={setAssignee}
            />
          </div>

          {parentIssue ? (
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Original Estimate
              </label>
              <Input
                type="text"
                aria-label="Original Estimate"
                placeholder="e.g. 2h 30m"
                value={originalEstimate}
                onChange={(e) => setOriginalEstimate(e.target.value)}
                className="rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8"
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
                triggerClassName="bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8 border border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent rounded-lg shadow-none"
                value={sprintId}
                onChange={setSprintId}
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
          )}
        </div>

        {!parentIssue && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Epic
            </label>
            <Select
              ariaLabel="Epic"
              size="md"
              searchable
              searchPlaceholder="Search epic..."
              emptyMessage="No matching epics"
              triggerClassName="bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8 border border-transparent hover:border-transparent dark:border-transparent dark:hover:border-transparent rounded-lg shadow-none"
              value={epicKey}
              onChange={setEpicKey}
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

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
          >
            <IconAlertCircle size={14} stroke={1.65} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-black/6 pt-2 dark:border-white/8">
          <Button
            variant="secondary"
            size="md"
            onClick={onClose}
            className="rounded-lg border-transparent bg-black/5 hover:bg-black/8 dark:bg-white/6 dark:hover:bg-white/10"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={submitting || !summary.trim()}
          >
            {submitting ? (
              <IconLoader2 size={14} stroke={1.65} className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <IconPlus size={14} stroke={1.65} className="h-3.5 w-3.5" />
            )}
            {parentIssue ? "Create Subtask" : "Create Issue"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
