"use client";

// Tiny in-memory cache for data the screens read again and again (apps, profile, shift lists).
// It lives as long as the tab, so moving between בית / סטטיסטיקה / חשבון doesn't refetch everything.
// Every write in this app clears the keys it touches, so the cache never shows our own old data.
// Changes made on another device show up when the entry expires (ttl).

type Entry = { at: number; value: Promise<unknown> };
const store = new Map<string, Entry>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  store.set(key, { at: Date.now(), value });
  // a failed load is not kept, the next call tries again
  value.catch(() => store.get(key)?.value === value && store.delete(key));
  return value;
}

/** Drop every entry whose key starts with one of the prefixes. */
export function invalidate(...prefixes: string[]) {
  for (const k of [...store.keys()]) if (prefixes.some((p) => k.startsWith(p))) store.delete(k);
}
