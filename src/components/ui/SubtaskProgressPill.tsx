import { Check } from "lucide-react";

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
        <Check className="h-3 w-3 shrink-0" />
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
      <span className="tabular-nums">
        {label ?? `${doneCount}/${totalCount}`}
      </span>
    </>
  );

  const colorClass = allDone
    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";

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
        className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap hover:brightness-95 dark:hover:brightness-110 transition-colors cursor-pointer ${colorClass}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      title={title ?? `${doneCount}/${totalCount} subtasks done`}
      className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${colorClass}`}
    >
      {content}
    </span>
  );
}
