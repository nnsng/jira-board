import { useEffect, useState } from "react";
import { Minus, Square, Copy, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "@tauri-apps/api/core";

export function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    try {
      const appWindow = getCurrentWindow();
      appWindow
        .isMaximized()
        .then(setMaximized)
        .catch(() => {});
      appWindow
        .onResized(() => {
          appWindow
            .isMaximized()
            .then(setMaximized)
            .catch(() => {});
        })
        .then((fn) => {
          unlisten = fn;
        })
        .catch(() => {});
    } catch {
      // Ignore outside Tauri runtime (tests / browser)
    }
    return () => {
      unlisten?.();
    };
  }, []);

  if (!isTauri()) return null;

  function handleMinimize() {
    try {
      void getCurrentWindow().minimize();
    } catch {
      // Ignore
    }
  }

  function handleToggleMaximize() {
    try {
      void getCurrentWindow().toggleMaximize();
    } catch {
      // Ignore
    }
  }

  function handleClose() {
    try {
      void getCurrentWindow().close();
    } catch {
      // Ignore
    }
  }

  return (
    <div className="flex items-center shrink-0 h-12 -mr-4 ml-1 border-l border-slate-200/80 dark:border-slate-800">
      <button
        type="button"
        onClick={handleMinimize}
        title="Minimize"
        aria-label="Minimize window"
        className="h-12 w-11 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/40 transition-colors cursor-pointer"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={handleToggleMaximize}
        title={maximized ? "Restore" : "Maximize"}
        aria-label={maximized ? "Restore window" : "Maximize window"}
        className="h-12 w-11 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/40 transition-colors cursor-pointer"
      >
        {maximized ? (
          <Copy className="h-3 w-3" />
        ) : (
          <Square className="h-3 w-3" />
        )}
      </button>
      <button
        type="button"
        onClick={handleClose}
        title="Close"
        aria-label="Close window"
        className="h-12 w-11 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-red-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500/40 transition-colors cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
