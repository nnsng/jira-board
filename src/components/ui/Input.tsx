import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

const BASE_INPUT_CLASS =
  "rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 transition-colors";

export function Input({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const widthClass = /\bw-/.test(className) ? "" : "w-full";
  return (
    <input
      {...props}
      className={`${widthClass} ${BASE_INPUT_CLASS} h-10 px-3 text-sm ${className}`}
    />
  );
}

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const widthClass = /\bw-/.test(className) ? "" : "w-full";
  return (
    <textarea
      {...props}
      className={`${widthClass} ${BASE_INPUT_CLASS} px-3 py-2 text-sm ${className}`}
    />
  );
}
