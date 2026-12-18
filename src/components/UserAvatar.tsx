import { useJiraAvatar } from "../hooks/useJiraAvatar";
import type { JiraUser } from "../types/jira";

const AVATAR_COLORS = [
  "bg-blue-600",
  "bg-emerald-600",
  "bg-violet-600",
  "bg-amber-600",
  "bg-rose-600",
  "bg-cyan-600",
  "bg-indigo-600",
  "bg-teal-600",
];

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function UserAvatar({
  user,
  sizeClass = "h-6 w-6",
}: {
  user?: JiraUser | null;
  sizeClass?: string;
}) {
  const avatarDataUrl = useJiraAvatar(user?.avatarUrl);

  if (!user) {
    return (
      <span
        title="Unassigned"
        className={`${sizeClass} inline-block shrink-0 rounded-full border border-dashed border-slate-300 dark:border-slate-700`}
      />
    );
  }

  if (avatarDataUrl) {
    return (
      <img
        src={avatarDataUrl}
        alt={user.displayName}
        title={user.displayName}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700`}
      />
    );
  }

  return (
    <span
      title={user.displayName}
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full text-[10px] leading-none font-medium text-white ${getAvatarColor(
        user.accountId || user.displayName,
      )}`}
    >
      {getInitials(user.displayName)}
    </span>
  );
}
