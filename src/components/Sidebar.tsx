import {
  IconKeyboard,
  IconLayoutKanban,
  IconSettings,
  IconStack2,
  IconUserCheck,
  type Icon,
} from "@tabler/icons-react";

import { formatShortcut, isMacOS } from "../lib/platform";
import type { JiraUser } from "../types/jira";
import { UserAvatar } from "./UserAvatar";

export type WorkspaceView = "board" | "sprint" | "my-issues";

interface SidebarProps {
  collapsed: boolean;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
  currentUser?: JiraUser;
}

const NAV_ITEMS: {
  id: WorkspaceView;
  label: string;
  shortcut: string;
  icon: Icon;
}[] = [
  { id: "board", label: "Board", shortcut: "1", icon: IconLayoutKanban },
  { id: "sprint", label: "Sprint & Backlog", shortcut: "2", icon: IconStack2 },
  { id: "my-issues", label: "My Issues", shortcut: "3", icon: IconUserCheck },
];

export function Sidebar({
  collapsed,
  activeView,
  onSelectView,
  onOpenSettings,
  onOpenShortcuts,
  currentUser,
}: SidebarProps) {
  const mac = isMacOS();
  const itemClass = `w-full h-9 px-2.5 rounded-lg flex items-center justify-start ${
    collapsed ? "gap-0" : "gap-2.5"
  } text-sm select-none cursor-pointer overflow-hidden`;
  const iconClass = "w-[18px] h-[18px] shrink-0";
  const labelClass = `overflow-hidden whitespace-nowrap transition-opacity duration-150 ${
    collapsed ? "opacity-0 w-0" : "opacity-100"
  }`;

  return (
    <aside
      data-testid="sidebar"
      data-platform={mac ? "macos" : "windows"}
      style={{
        fontFamily: mac
          ? '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif'
          : '"Segoe UI Variable", "Segoe UI", sans-serif',
      }}
      className={`flex shrink-0 flex-col overflow-hidden transition-[width] duration-200 ease-out select-none ${
        collapsed ? "w-13" : "w-57"
      }`}
    >
      {/* Navigation Items */}
      <nav className="no-scrollbar flex-1 scrollbar-gutter-auto space-y-1 overflow-y-auto px-2 pt-1">
        {NAV_ITEMS.map(({ id, label, shortcut, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              title={`${label} (${formatShortcut(shortcut)})`}
              onClick={() => onSelectView(id)}
              className={`${itemClass} ${
                active
                  ? "bg-white font-medium text-black/90 shadow-[0_1px_2px_rgba(0,0,0,0.07)] dark:bg-white/14 dark:text-white"
                  : "font-normal text-black/65 hover:bg-black/5 hover:text-black/90 dark:text-white/65 dark:hover:bg-white/6 dark:hover:text-white/90"
              }`}
            >
              <Icon size={18} stroke={1.65} className={iconClass} />
              <span className={labelClass}>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Section */}
      <div className="shrink-0 space-y-1 px-2 py-2">
        {onOpenShortcuts && (
          <button
            type="button"
            aria-label="Shortcuts"
            title={collapsed ? "Shortcuts (?)" : undefined}
            onClick={onOpenShortcuts}
            className={`${itemClass} font-normal text-black/65 hover:bg-black/5 hover:text-black/90 dark:text-white/65 dark:hover:bg-white/6 dark:hover:text-white/90`}
          >
            <IconKeyboard size={18} stroke={1.65} className={iconClass} />
            <span
              className={`overflow-hidden text-left whitespace-nowrap transition-opacity duration-150 ${
                collapsed ? "w-0 opacity-0" : "flex-1 opacity-100"
              }`}
            >
              Shortcuts
            </span>
            <kbd
              className={`shrink-0 overflow-hidden rounded-sm bg-black/5 font-mono text-xs text-black/45 transition-opacity duration-150 dark:bg-white/8 dark:text-white/45 ${
                collapsed ? "w-0 px-0 opacity-0" : "px-1.5 py-px opacity-100"
              }`}
            >
              ?
            </kbd>
          </button>
        )}

        <button
          type="button"
          aria-label="Settings"
          title={collapsed ? "Settings" : undefined}
          onClick={onOpenSettings}
          className={`${itemClass} font-normal text-black/65 hover:bg-black/5 hover:text-black/90 dark:text-white/65 dark:hover:bg-white/6 dark:hover:text-white/90`}
        >
          <IconSettings size={18} stroke={1.65} className={iconClass} />
          <span className={labelClass}>Settings</span>
        </button>

        {currentUser && (
          <div
            title={currentUser.displayName}
            className={`flex h-9 w-full items-center justify-start rounded-lg px-2 ${
              collapsed ? "gap-0" : "gap-2.5"
            } cursor-default overflow-hidden transition-colors duration-100 select-none hover:bg-black/5 dark:hover:bg-white/6`}
          >
            <UserAvatar user={currentUser} sizeClass="h-5 w-5" />
            <span
              className={`truncate text-sm font-medium text-black/85 dark:text-white/85 ${labelClass}`}
            >
              {currentUser.displayName}
            </span>
          </div>
        )}
      </div>
    </aside>
  );
}
