interface TimeTrackingBarProps {
  progressPct: number;
  isOverEstimate: boolean;
}

export function TimeTrackingBar({
  progressPct,
  isOverEstimate,
}: TimeTrackingBarProps) {
  return (
    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
      <div
        className={`h-full rounded-full transition-all ${
          isOverEstimate ? "bg-amber-500" : "bg-brand-500"
        }`}
        style={{ width: `${progressPct}%` }}
      />
    </div>
  );
}
