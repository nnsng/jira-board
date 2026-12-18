import { IconCheck } from "@tabler/icons-react";

interface SubtaskProgressPillProps {
  doneCount: number;
  totalCount: number;
  label?: string;
  title?: string;
  onClick?: () => void;
  expanded?: boolean;
}

export function SubtaskProgressPill({
  doneCount,
  totalCount,
  label,
  title,
  onClick,
  expanded,
}: SubtaskProgressPillProps) {
  const allDone = totalCount > 0 && doneCount === totalCount;
  const pct = totalCount > 0 ? doneCount / totalCount : 0;
  const r = 4.5;
  const c = 2 * Math.PI * r;

  const content = (
    <>
      {allDone ? (
        <IconCheck size={12} stroke={2} className="h-3 w-3 shrink-0" />
      ) : (
        <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0 -rotate-90">
          <circle
            cx="6"
            cy="6"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="1.75"
          />
          <circle
            cx="6"
            cy="6"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            strokeLinecap="round"
          />
        </svg>
      )}
      <span className="tabular-nums">{label ?? `${doneCount}/${totalCount}`}</span>
    </>
  );

  const colorClass = allDone
    ? "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
    : "bg-black/5 text-black/60 dark:bg-white/8 dark:text-white/65";

  if (onClick) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        title={`${doneCount}/${totalCount} subtasks done — ${
          expanded ? "Hide subtasks" : "Show subtasks"
        }`}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors hover:brightness-95 dark:hover:brightness-110 ${colorClass}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      title={title ?? `${doneCount}/${totalCount} subtasks done`}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap select-none ${colorClass}`}
    >
      {content}
    </span>
  );
}
