import { useEffect, useState } from "react";

function readStorage<T>(key: string | null, defaultValue: T): T {
  if (!key) return defaultValue;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

/** Persist React state in localStorage when a storage key is provided. */
export function usePersistedState<T>(key: string | null, defaultValue: T) {
  const [prevKey, setPrevKey] = useState(key);
  const [state, setState] = useState<T>(() => readStorage(key, defaultValue));

  if (key !== prevKey) {
    setPrevKey(key);
    setState(readStorage(key, defaultValue));
  }

  useEffect(() => {
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Ignore storage quota / test environment errors
    }
  }, [key, state]);

  return [state, setState] as const;
}
