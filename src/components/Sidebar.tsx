import {
  Kanban,
  Layers,
  UserCheck,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  FolderKanban,
  Keyboard,
} from "lucide-react";
import type { ProjectConfig } from "../types/config";
import type { JiraUser } from "../types/jira";
import { Select } from "./ui/Select";
import { UserAvatar } from "./UserAvatar";

export type WorkspaceView = "board" | "sprint" | "my-issues";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
  projects: ProjectConfig[];
  activeProjectKey: string;
  onSwitchProject: (projectKey: string) => void;
  currentUser?: JiraUser;
}

const NAV_ITEMS: { id: WorkspaceView; label: string; icon: typeof Kanban }[] = [
  { id: "board", label: "Board", icon: Kanban },
  { id: "sprint", label: "Sprint & Backlog", icon: Layers },
  { id: "my-issues", label: "My Issues", icon: UserCheck },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  activeView,
  onSelectView,
  onOpenSettings,
  onOpenShortcuts,
  projects,
  activeProjectKey,
  onSwitchProject,
  currentUser,
}: SidebarProps) {
  return (
    <aside
      data-testid="sidebar"
      className={`shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col transition-all duration-150 ${
        collapsed ? "w-14" : "w-56"
      }`}
    >
      <div
        data-tauri-drag-region
        className="h-12 px-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
      >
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
          <Select
            ariaLabel="Project Switcher"
            value={activeProjectKey}
            onChange={onSwitchProject}
            options={projects.map((p, idx) => ({
              value: p.projectKey,
              label: `${p.label ? `${p.label} (${p.projectKey})` : p.projectKey}${
                idx < 9 ? ` · Ctrl+${idx + 1}` : ""
              }`,
              icon: <FolderKanban className="h-3.5 w-3.5 text-brand-500" />,
            }))}
          />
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
                  ? "bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
        {onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            title={collapsed ? "Keyboard Shortcuts (?)" : undefined}
            className={`w-full flex items-center ${
              collapsed ? "justify-center" : "justify-between"
            } gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer`}
          >
            <span className="flex items-center gap-2.5">
              <Keyboard className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Shortcuts</span>}
            </span>
            {!collapsed && (
              <kbd className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                ?
              </kbd>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          title={collapsed ? "Settings" : undefined}
          className={`w-full flex items-center ${
            collapsed ? "justify-center" : ""
          } gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer`}
        >
          <Settings className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Settings</span>}
        </button>

        {currentUser && (
          <div
            title={currentUser.displayName}
            className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${
              collapsed ? "justify-center" : ""
            }`}
          >
            <UserAvatar user={currentUser} sizeClass="h-6 w-6" />
            {!collapsed && (
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                {currentUser.displayName}
              </span>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
