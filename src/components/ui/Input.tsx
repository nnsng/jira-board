import type { InputHTMLAttributes, Ref, TextareaHTMLAttributes } from "react";
import { Calendar } from "lucide-react";
import { formatDisplayDate, formatDisplayDateTime } from "../../lib/worklog";

export type InputSize = "sm" | "md";

const BASE_INPUT_CLASS =
  "rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 transition-colors";

const INPUT_SIZE_CLASSES: Record<InputSize, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-3 text-sm",
};

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: InputSize;
}

export function Input({
  size = "md",
  className = "",
  ...props
}: InputProps) {
  const widthClass = /\bw-/.test(className) ? "" : "w-full";
  const textColorClass = /\btext-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black|brand)-/.test(
    className,
  )
    ? ""
    : "text-slate-900 dark:text-slate-100";
  const sizeClass = /\bh-/.test(className)
    ? INPUT_SIZE_CLASSES[size].replace(/\bh-\S+\s*/, "")
    : INPUT_SIZE_CLASSES[size];
  return (
    <input
      {...props}
      className={`${widthClass} ${BASE_INPUT_CLASS} ${textColorClass} ${sizeClass} ${className}`}
    />
  );
}

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  ref?: Ref<HTMLTextAreaElement>;
}) {
  const widthClass = /\bw-/.test(className) ? "" : "w-full";
  return (
    <textarea
      {...props}
      className={`${widthClass} ${BASE_INPUT_CLASS} text-slate-900 dark:text-slate-100 px-3 py-2 text-sm ${className}`}
    />
  );
}

interface FormattedDateInputProps {
  type: "date" | "datetime-local";
  value: string;
  onChange: (value: string) => void;
  size?: InputSize;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Native date/datetime-local input that displays formatted text (`Dec 14, 10:20 AM` or `Dec 14`)
 * while opening the browser's native picker on click.
 */
export function FormattedDateInput({
  type,
  value,
  onChange,
  size = "sm",
  placeholder,
  ariaLabel,
  className = "",
}: FormattedDateInputProps) {
  const sizeClass = /\bh-/.test(className)
    ? INPUT_SIZE_CLASSES[size].replace(/\bh-\S+\s*/, "")
    : INPUT_SIZE_CLASSES[size];
  const displayValue = value
    ? type === "datetime-local"
      ? formatDisplayDateTime(value, { alwaysIncludeYear: true })
      : formatDisplayDate(value, { alwaysIncludeYear: true })
    : (placeholder ?? (type === "datetime-local" ? "Select date & time" : "Set due date"));

  return (
    <div
      className={`relative w-full inline-flex items-center justify-between gap-2 ${BASE_INPUT_CLASS} ${sizeClass} focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/25 ${className}`}
    >
      <span
        className={`truncate ${
          value
            ? "text-slate-900 dark:text-slate-100"
            : "text-slate-400 dark:text-slate-500"
        }`}
      >
        {displayValue}
      </span>
      <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0 pointer-events-none" />
      <input
        type={type}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            // Ignore when browser blocks programmatic showPicker
          }
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
}
