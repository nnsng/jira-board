import { IconLoader2 } from "@tabler/icons-react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { AppShell } from "./components/AppShell";
import { SetupScreen } from "./components/SetupScreen";
import { getConfig } from "./lib/tauri";
import { applyTheme } from "./lib/theme";
import type { AppConfig } from "./types/config";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
    },
  },
});

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((cfg) => {
        if (active) {
          setConfig(cfg);
          if (cfg) applyTheme(cfg.theme, false);
        }
      })
      .catch(() => {
        if (active) setConfig(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!config) return;
    applyTheme(config.theme, true);

    if (config.theme !== "system" || typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;

    const onChange = () => applyTheme("system", true);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [config]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-slate-500">
        <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
        Starting JiraBoard...
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      {config ? (
        <AppShell config={config} onConfigUpdated={setConfig} />
      ) : (
        <SetupScreen onConfigured={setConfig} />
      )}
    </QueryClientProvider>
  );
}

export default App;
