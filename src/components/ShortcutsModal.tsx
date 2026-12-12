import { X, Keyboard } from "lucide-react";

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string[]; description: string }[];
}[] = [
  {
    title: "Global & Navigation",
    items: [
      { keys: ["Ctrl", "K"], description: "Open / close Command Palette" },
      { keys: ["Ctrl", "R"], description: "Sync / refresh Jira board" },
      { keys: ["Ctrl", "S"], description: "Toggle Sidebar" },
      { keys: ["Ctrl", "1..9"], description: "Switch configured Jira project" },
      { keys: ["?"], description: "Show keyboard shortcuts" },
      { keys: ["Esc"], description: "Close modal / clear selection" },
    ],
  },
  {
    title: "Board & Issues",
    items: [
      { keys: ["↑", "↓"], description: "Select previous / next issue" },
      { keys: ["Enter"], description: "Open selected issue in Task Panel" },
      { keys: ["Ctrl", "Click"], description: "Open issue in a new tab" },
      { keys: ["C", "/", "Ctrl+N"], description: "Quick Create Issue" },
      { keys: ["[", "]"], description: "Move issue to previous / next status" },
      { keys: ["S"], description: "Change Status of selected issue" },
      { keys: ["P"], description: "Change Priority of selected issue" },
      { keys: ["A"], description: "Change Assignee of selected issue" },
      { keys: ["Ctrl", "Enter"], description: "Transition selected issue to Done" },
    ],
  },
  {
    title: "Task Panel Tabs",
    items: [
      { keys: ["Ctrl", "W"], description: "Close active tab" },
      { keys: ["Ctrl", "Tab"], description: "Switch to next tab" },
      { keys: ["Ctrl", "Shift", "Tab"], description: "Switch to previous tab" },
    ],
  },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4 select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-brand-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="max-h-[70vh] overflow-y-auto p-4 space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                {group.items.map((item) => (
                  <div
                    key={item.description}
                    className="flex items-center justify-between gap-4 px-3 py-2 text-xs"
                  >
                    <span className="text-slate-700 dark:text-slate-300">
                      {item.description}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) =>
                        k === "/" ? (
                          <span key={idx} className="text-slate-400 text-[10px]">
                            /
                          </span>
                        ) : (
                          <kbd
                            key={idx}
                            className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] font-mono font-medium text-slate-600 dark:text-slate-300 shadow-2xs"
                          >
                            {k}
                          </kbd>
                        ),
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
