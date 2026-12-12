import { useEffect, useState } from "react";
import { fetchAvatar } from "../lib/tauri";

const avatarCache = new Map<string, string | null>();
const inflightRequests = new Map<string, Promise<string | null>>();

function loadAvatar(url: string): Promise<string | null> {
  const existing = inflightRequests.get(url);
  if (existing) return existing;

  const promise = fetchAvatar(url)
    .then((dataUrl) => {
      avatarCache.set(url, dataUrl);
      inflightRequests.delete(url);
      return dataUrl;
    })
    .catch(() => {
      avatarCache.set(url, null);
      inflightRequests.delete(url);
      return null;
    });

  inflightRequests.set(url, promise);
  return promise;
}

export function useJiraAvatar(avatarUrl?: string): string | null {
  const [dataUrl, setDataUrl] = useState<string | null>(() =>
    avatarUrl ? (avatarCache.get(avatarUrl) ?? null) : null,
  );

  useEffect(() => {
    if (!avatarUrl) {
      setDataUrl(null);
      return;
    }
    if (avatarCache.has(avatarUrl)) {
      setDataUrl(avatarCache.get(avatarUrl) ?? null);
      return;
    }

    let active = true;
    void loadAvatar(avatarUrl).then((resolved) => {
      if (active) setDataUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [avatarUrl]);

  return dataUrl;
}
