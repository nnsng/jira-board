import {
  Kanban,
  List,
  Layers,
  UserCheck,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { ProjectConfig } from "../types/config";

export type WorkspaceView = "board" | "list" | "sprint" | "my-issues";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onOpenSettings: () => void;
  projects: ProjectConfig[];
  activeProjectKey: string;
  onSwitchProject: (projectKey: string) => void;
}

const NAV_ITEMS: { id: WorkspaceView; label: string; icon: typeof Kanban }[] = [
  { id: "board", label: "Board", icon: Kanban },
  { id: "list", label: "List", icon: List },
  { id: "sprint", label: "Sprint & Backlog", icon: Layers },
  { id: "my-issues", label: "My Issues", icon: UserCheck },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  activeView,
  onSelectView,
  onOpenSettings,
  projects,
  activeProjectKey,
  onSwitchProject,
}: SidebarProps) {
  return (
    <aside
      data-testid="sidebar"
      className={`shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col transition-all duration-150 ${
        collapsed ? "w-14" : "w-56"
      }`}
    >
      <div className="h-12 px-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        {!collapsed && (
          <span className="font-semibold text-sm tracking-tight truncate">
            JiraBoard
          </span>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? "Expand Sidebar (Ctrl+S)" : "Collapse Sidebar (Ctrl+S)"}
          aria-label="Toggle Sidebar"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {!collapsed && projects.length > 1 && (
        <div className="p-2.5 border-b border-slate-200 dark:border-slate-800">
          <label className="block text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1 px-1">
            Project
          </label>
          <select
            aria-label="Project Switcher"
            value={activeProjectKey}
            onChange={(e) => onSwitchProject(e.target.value)}
            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-medium"
          >
            {projects.map((p, idx) => (
              <option key={p.projectKey} value={p.projectKey}>
                {p.label ? `${p.label} (${p.projectKey})` : p.projectKey}
                {idx < 9 ? ` · Ctrl+${idx + 1}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <nav className="flex-1 p-2 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectView(id)}
              title={collapsed ? label : undefined}
              className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-2 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onOpenSettings}
          title={collapsed ? "Settings" : undefined}
          className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Settings className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Settings</span>}
        </button>
      </div>
    </aside>
  );
}
