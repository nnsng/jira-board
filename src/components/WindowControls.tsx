import { IconMinus, IconSquare, IconCopy, IconX } from "@tabler/icons-react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";

import { isMacOS } from "../lib/platform";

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

  if (!isTauri() || isMacOS()) return null;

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
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={handleMinimize}
        title="Minimize"
        aria-label="Minimize window"
        className="inline-flex h-7 w-9 cursor-pointer items-center justify-center rounded-md text-black/55 transition-colors hover:bg-black/6 hover:text-black/85 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none dark:text-white/55 dark:hover:bg-white/8 dark:hover:text-white/90"
      >
        <IconMinus size={14} stroke={1.65} />
      </button>
      <button
        type="button"
        onClick={handleToggleMaximize}
        title={maximized ? "Restore" : "Maximize"}
        aria-label={maximized ? "Restore window" : "Maximize window"}
        className="inline-flex h-7 w-9 cursor-pointer items-center justify-center rounded-md text-black/55 transition-colors hover:bg-black/6 hover:text-black/85 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none dark:text-white/55 dark:hover:bg-white/8 dark:hover:text-white/90"
      >
        {maximized ? <IconCopy size={12} stroke={1.65} /> : <IconSquare size={12} stroke={1.65} />}
      </button>
      <button
        type="button"
        onClick={handleClose}
        title="Close"
        aria-label="Close window"
        className="inline-flex h-7 w-9 cursor-pointer items-center justify-center rounded-md text-black/55 transition-colors hover:bg-red-500 hover:text-white focus-visible:ring-2 focus-visible:ring-red-500/40 focus-visible:outline-none dark:text-white/55"
      >
        <IconX size={14} stroke={1.65} />
      </button>
    </div>
  );
}
