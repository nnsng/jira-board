import { IconCalendar } from "@tabler/icons-react";
import type { InputHTMLAttributes, Ref, TextareaHTMLAttributes } from "react";

import { cn } from "../../lib/cn";
import { formatDisplayDate, formatDisplayDateTime } from "../../lib/worklog";

export type InputSize = "sm" | "md";

const BASE_INPUT_CLASS =
  "rounded-lg border border-transparent bg-black/4 hover:bg-black/6 dark:bg-white/6 dark:hover:bg-white/8 placeholder:text-black/40 dark:placeholder:text-white/40 focus:outline-none transition-colors";

const INPUT_SIZE_CLASSES: Record<InputSize, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-3 text-sm",
};

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: InputSize;
}

export function Input({ size = "md", className, ...props }: InputProps) {
  return (
    <input
      {...props}
      className={cn(
        "w-full text-black/85 dark:text-white/90",
        BASE_INPUT_CLASS,
        INPUT_SIZE_CLASSES[size],
        className,
      )}
    />
  );
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  ref?: Ref<HTMLTextAreaElement>;
}) {
  return (
    <textarea
      {...props}
      className={cn(
        "w-full px-3 py-2 text-sm text-black/85 dark:text-white/90",
        BASE_INPUT_CLASS,
        className,
      )}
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
  className,
}: FormattedDateInputProps) {
  const displayValue = value
    ? type === "datetime-local"
      ? formatDisplayDateTime(value, { alwaysIncludeYear: true })
      : formatDisplayDate(value, { alwaysIncludeYear: true })
    : (placeholder ?? (type === "datetime-local" ? "Select date & time" : "Set due date"));

  return (
    <div
      className={cn(
        "relative inline-flex w-full items-center justify-between gap-2",
        BASE_INPUT_CLASS,
        INPUT_SIZE_CLASSES[size],
        className,
      )}
    >
      <span
        className={cn(
          "truncate",
          value ? "text-black/85 dark:text-white/90" : "text-black/40 dark:text-white/40",
        )}
      >
        {displayValue}
      </span>
      <IconCalendar
        size={14}
        stroke={1.65}
        className="pointer-events-none h-3.5 w-3.5 shrink-0 text-slate-400"
      />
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
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
