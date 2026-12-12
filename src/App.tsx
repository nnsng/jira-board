import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { getConfig } from "./lib/tauri";
import type { AppConfig, ThemeMode } from "./types/config";
import { SetupScreen } from "./components/SetupScreen";
import { AppShell } from "./components/AppShell";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
    },
  },
});

function applyTheme(theme: ThemeMode) {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const isDark = theme === "dark" || (theme === "system" && prefersDark);
  root.classList.toggle("dark", isDark);
}

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((cfg) => {
        if (active) {
          setConfig(cfg);
          if (cfg) applyTheme(cfg.theme);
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
    if (config) applyTheme(config.theme);
  }, [config]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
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
