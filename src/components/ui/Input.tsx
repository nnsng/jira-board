import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

const BASE_INPUT_CLASS =
  "w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors";

export function Input({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`${BASE_INPUT_CLASS} px-3 py-1.5 text-sm ${className}`}
    />
  );
}

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`${BASE_INPUT_CLASS} px-3 py-2 text-sm ${className}`}
    />
  );
}
