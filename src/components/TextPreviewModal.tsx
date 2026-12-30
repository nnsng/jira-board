import {
  IconAlertTriangle,
  IconDownload,
  IconLoader2,
  IconPaperclip,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { saveAttachment } from "../lib/tauri";
import type { JiraAttachment } from "../types/jira";

interface TextPreviewModalProps {
  attachment: JiraAttachment;
  content: string | null;
  error: string | null;
  onClose: () => void;
}

export function TextPreviewModal({ attachment, content, error, onClose }: TextPreviewModalProps) {
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleDownload() {
    if (saving) return;
    setSaving(true);
    try {
      await saveAttachment(attachment.content, attachment.filename);
    } finally {
      setSaving(false);
    }
  }

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={attachment.filename}
      className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/65 p-4 select-none dark:bg-black/70"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[88vh] w-[92vw] max-w-[92vw] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/60">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2">
            <IconPaperclip size={16} stroke={1.65} className="h-4 w-4 shrink-0 text-slate-400" />
            <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {attachment.filename}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={saving}
              aria-label="Download attachment"
              title="Download"
              className="cursor-pointer rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {saving ? (
                <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
              ) : (
                <IconDownload size={16} stroke={1.65} className="h-4 w-4" />
              )}
            </button>

            <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close attachment preview"
              className="cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <IconX size={16} stroke={1.65} className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-auto bg-slate-50 p-4 dark:bg-slate-950">
          {error ? (
            <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
              <IconAlertTriangle size={16} stroke={1.65} className="h-4 w-4 shrink-0" />
              {error}
            </div>
          ) : content === null ? (
            <div className="flex h-full items-center justify-center">
              <IconLoader2
                size={24}
                stroke={1.65}
                className="h-6 w-6 animate-spin text-slate-400"
              />
            </div>
          ) : (
            <pre className="min-h-full w-full overflow-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs break-all whitespace-pre-wrap text-slate-800 select-text dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
              {content}
            </pre>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}
