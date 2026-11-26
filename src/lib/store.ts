import { useSyncExternalStore } from 'react';
import { createSampleDb, DB_VERSION } from '../data/seed';
import type { Db } from './types';

/** Browser-side demo database for the platform (Main DB), persisted to localStorage. */
const KEY = 'mynages.admin.db';
const listeners = new Set<() => void>();
let db: Db = load();

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Db;
      if (parsed.version === DB_VERSION) return parsed;
    }
  } catch { /* fall back to seed */ }
  return createSampleDb();
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota */ } }
const emit = () => listeners.forEach((l) => l());

export const getDb = () => db;
export function setDb(fn: (d: Db) => Db) { db = fn(db); persist(); emit(); }
export function resetSample() { db = createSampleDb(); persist(); emit(); }
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) { db = load(); emit(); } });
export const useDb = (): Db => useSyncExternalStore(subscribe, () => db);

/** Next running number for a series, e.g. TKT-0042. */
export function nextNo(d: Db, series: string, pad = 4) {
  const n = (d.counters[series] ?? 0) + 1;
  return { no: `${series}-${String(n).padStart(pad, '0')}`, counters: { ...d.counters, [series]: n } };
}
persist();
