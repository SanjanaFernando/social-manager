"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * Minimal shared fetch cache: components asking for the same URL share one request and one result,
 * so the top bar's notifications and the overview don't fetch /api/stats twice.
 */
type Entry<T> = { data?: T; error?: string; loading: boolean; promise?: Promise<void>; at?: number };

const cache = new Map<string, Entry<unknown>>();
const listeners = new Map<string, Set<() => void>>();
const EMPTY: Entry<unknown> = { loading: true };

function emit(url: string) {
  listeners.get(url)?.forEach((l) => l());
}

function set(url: string, patch: Partial<Entry<unknown>>) {
  cache.set(url, { ...(cache.get(url) ?? EMPTY), ...patch });
  emit(url);
}

export function revalidate(url: string) {
  const cur = cache.get(url);
  if (cur?.promise) return cur.promise;
  const promise = fetch(url)
    .then(async (res) => {
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      set(url, { data: json, error: undefined, loading: false, promise: undefined, at: Date.now() });
    })
    .catch((e) => set(url, { error: e instanceof Error ? e.message : String(e), loading: false, promise: undefined }));
  set(url, { loading: true, promise });
  return promise;
}

/** Re-fetch every cached URL that starts with the prefix (e.g. after publishing). */
export function revalidatePrefix(prefix: string) {
  for (const url of cache.keys()) if (url.startsWith(prefix)) revalidate(url);
}

export function useApi<T>(url: string | null, { maxAgeMs = 15_000 }: { maxAgeMs?: number } = {}) {
  const subscribe = useCallback(
    (cb: () => void) => {
      if (!url) return () => {};
      let set = listeners.get(url);
      if (!set) listeners.set(url, (set = new Set()));
      set.add(cb);
      return () => set!.delete(cb);
    },
    [url],
  );
  const entry = useSyncExternalStore(
    subscribe,
    () => (url ? (cache.get(url) ?? EMPTY) : EMPTY),
    () => EMPTY,
  ) as Entry<T>;

  useEffect(() => {
    if (!url) return;
    const cur = cache.get(url);
    if (!cur || (!cur.promise && (!cur.at || Date.now() - cur.at > maxAgeMs))) revalidate(url);
  }, [url, maxAgeMs]);

  const reload = useCallback(() => (url ? revalidate(url) : Promise.resolve()), [url]);
  return { data: entry.data, error: entry.error, loading: entry.loading, reload };
}
