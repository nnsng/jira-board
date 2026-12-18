import { IconKeyboard } from "@tabler/icons-react";

import { formatShortcut, getModLabel } from "../lib/platform";
import { Modal } from "./ui/Modal";

interface ShortcutsModalProps {
  onClose: () => void;
}

function getShortcutGroups(): {
  title: string;
  items: { keys: string[]; description: string }[];
}[] {
  const mod = getModLabel();
  return [
    {
      title: "Global & Navigation",
      items: [
        { keys: [mod, "K"], description: "Open / close Command Palette" },
        { keys: [mod, "R"], description: "Sync / refresh Jira board" },
        { keys: [mod, "S"], description: "Toggle Sidebar" },
        { keys: [mod, "1"], description: "Switch to Board" },
        { keys: [mod, "2"], description: "Switch to Sprint & Backlog" },
        { keys: [mod, "3"], description: "Switch to My Issues" },
        { keys: ["?"], description: "Show keyboard shortcuts" },
        { keys: ["Esc"], description: "Close modal / clear selection" },
      ],
    },
    {
      title: "Board & Issues",
      items: [
        { keys: ["↑", "↓"], description: "Select previous / next issue" },
        { keys: ["Enter"], description: "Open selected issue in Task Panel" },
        { keys: [mod, "Click"], description: "Open issue in a new tab" },
        { keys: ["C", "/", formatShortcut("N")], description: "Quick Create Issue" },
        { keys: ["[", "]"], description: "Move issue to previous / next status" },
        { keys: ["S"], description: "Change Status of selected issue" },
        { keys: ["P"], description: "Change Priority of selected issue" },
        { keys: ["A"], description: "Change Assignee of selected issue" },
        { keys: [mod, "Enter"], description: "Transition selected issue to Done" },
      ],
    },
    {
      title: "Task Panel & Comments",
      items: [
        { keys: [mod, "W"], description: "Close active tab" },
        { keys: ["Ctrl", "Tab"], description: "Switch to next tab" },
        { keys: ["Ctrl", "Shift", "Tab"], description: "Switch to previous tab" },
        { keys: [mod, "Enter"], description: "Submit / save comment" },
      ],
    },
    {
      title: "Command Palette & Preview",
      items: [
        { keys: [mod, "Enter"], description: "Open issue in new tab (Command Palette)" },
        { keys: ["+", "/", "-"], description: "Zoom in / out (Image Preview)" },
        { keys: ["0"], description: "Reset zoom (Image Preview)" },
      ],
    },
  ];
}

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  const shortcutGroups = getShortcutGroups();
  return (
    <Modal
      title="Keyboard Shortcuts"
      icon={<IconKeyboard size={16} stroke={1.65} className="h-4 w-4 shrink-0 text-brand-500" />}
      onClose={onClose}
      closeLabel="Close shortcuts"
    >
      <div className="max-h-[70vh] space-y-5 overflow-y-auto p-4 select-none">
        {shortcutGroups.map((group) => (
          <section key={group.title} className="space-y-2">
            <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {group.title}
            </h3>
            <div className="divide-y divide-black/5 rounded-xl border border-transparent bg-black/3 dark:divide-white/6 dark:bg-white/4">
              {group.items.map((item) => (
                <div
                  key={item.description}
                  className="flex items-center justify-between gap-4 px-3 py-2 text-sm"
                >
                  <span className="text-slate-700 dark:text-slate-300">{item.description}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {item.keys.map((k, idx) =>
                      k === "/" ? (
                        <span key={idx} className="text-xs text-slate-400 dark:text-slate-500">
                          /
                        </span>
                      ) : (
                        <kbd
                          key={idx}
                          className="rounded-sm border border-transparent bg-black/6 px-1.5 py-0.5 font-mono text-xs font-medium text-black/55 dark:bg-white/10 dark:text-white/60"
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
    </Modal>
  );
}
