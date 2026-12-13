import type { InputHTMLAttributes, Ref, TextareaHTMLAttributes } from "react";

export type InputSize = "sm" | "md";

const BASE_INPUT_CLASS =
  "rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 transition-colors";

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
  return (
    <input
      {...props}
      className={`${widthClass} ${BASE_INPUT_CLASS} ${INPUT_SIZE_CLASSES[size]} ${className}`}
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
      className={`${widthClass} ${BASE_INPUT_CLASS} px-3 py-2 text-sm ${className}`}
    />
  );
}
