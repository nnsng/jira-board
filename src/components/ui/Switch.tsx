import { cn } from "../../lib/cn";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

export function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex cursor-pointer items-center gap-2 rounded-md text-xs font-medium text-slate-700 select-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none dark:text-slate-300"
    >
      <span
        className={cn(
          "relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-brand-500" : "bg-slate-300 dark:bg-slate-700",
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform",
            checked ? "translate-x-4" : "translate-x-0.5",
          )}
        />
      </span>
      {label && <span>{label}</span>}
    </button>
  );
}
