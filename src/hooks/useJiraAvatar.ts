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
  const [resolved, setResolved] = useState<{
    url: string;
    dataUrl: string | null;
  } | null>(null);

  useEffect(() => {
    if (!avatarUrl || avatarCache.has(avatarUrl)) return;

    let active = true;
    void loadAvatar(avatarUrl).then((dataUrl) => {
      if (active) setResolved({ url: avatarUrl, dataUrl });
    });
    return () => {
      active = false;
    };
  }, [avatarUrl]);

  if (!avatarUrl) return null;
  if (avatarCache.has(avatarUrl)) return avatarCache.get(avatarUrl) ?? null;
  return resolved?.url === avatarUrl ? resolved.dataUrl : null;
}
