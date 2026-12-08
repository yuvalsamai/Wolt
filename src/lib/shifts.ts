"use client";

// Data access for shifts and apps. All Supabase table/column names live here.
// When Supabase env vars are missing (local dev), data is kept in localStorage
// so the screens can still be tried out.

import { createClient } from "@/lib/supabase/client";
import type { AppEntry, DeliveryApp, Shift, ShiftInput } from "@/lib/shift-types";
import { cached, invalidate } from "@/lib/cache";

// How long cached reads stay fresh. Our own writes clear them right away.
const APPS_TTL = 5 * 60_000;
const SHIFTS_TTL = 60_000;

const useDemo = !process.env.NEXT_PUBLIC_SUPABASE_URL;

const SHIFT_SELECT =
  "id, started_at, ended_at, km, notes, paused_at, paused_seconds, app_id, deliveries, earnings, tips_card, tips_cash, " +
  "shift_apps(app_id, deliveries, earnings, tips_card, tips_cash)";

type ShiftRow = {
  id: string;
  started_at: string;
  ended_at: string | null;
  km: number | string | null;
  notes: string | null;
  paused_at: string | null;
  paused_seconds: number | null;
  // legacy single-app columns (shifts saved before shift_apps existed)
  app_id: string | null;
  deliveries: number | null;
  earnings: number | string | null;
  tips_card: number | string | null;
  tips_cash: number | string | null;
  shift_apps: AppEntry[] | null;
};

const n = (v: unknown) => Number(v) || 0;

function fromRow(r: ShiftRow): Shift {
  let entries = (r.shift_apps ?? []).map((e) => ({
    app_id: e.app_id,
    deliveries: n(e.deliveries),
    earnings: n(e.earnings),
    tips_card: n(e.tips_card),
    tips_cash: n(e.tips_cash),
  }));
  const legacy = n(r.earnings) + n(r.tips_card) + n(r.tips_cash) + n(r.deliveries);
  if (!entries.length && r.app_id && legacy > 0) {
    entries = [
      { app_id: r.app_id, deliveries: n(r.deliveries), earnings: n(r.earnings), tips_card: n(r.tips_card), tips_cash: n(r.tips_cash) },
    ];
  }
  return {
    id: r.id,
    started_at: r.started_at,
    ended_at: r.ended_at,
    km: n(r.km),
    notes: r.notes,
    entries,
    paused_seconds: n(r.paused_seconds),
    paused_at: r.paused_at ?? null,
  };
}

const hasValue = (e: AppEntry) => e.deliveries + e.earnings + e.tips_card + e.tips_cash > 0;

// ---------- demo (localStorage) ----------
const LS_SHIFTS = "wolt-tracker-demo-shifts-v2";
const LS_APPS = "wolt-tracker-demo-apps";
const DEMO_APPS: DeliveryApp[] = [
  { id: "wolt", name: "Wolt", color: "#00C2E8", archived: false },
  { id: "tenbis", name: "תן ביס", color: "#F57C00", archived: false },
  { id: "mishloha", name: "משלוחה", color: "#7B1FA2", archived: false },
];
function lsRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
const lsWrite = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v));
const demoShifts = () => lsRead<Shift[]>(LS_SHIFTS, []);

// ---------- apps ----------
/** All the user's apps, including ones they turned off (archived). */
export function listAllApps(): Promise<DeliveryApp[]> {
  return cached("apps", APPS_TTL, fetchAllApps);
}

async function fetchAllApps(): Promise<DeliveryApp[]> {
  if (useDemo) return lsRead(LS_APPS, DEMO_APPS);
  const { data, error } = await createClient()
    .from("apps")
    .select("id, name, color, archived")
    .order("is_default", { ascending: false })
    .order("created_at");
  if (error) throw error;
  return (data as DeliveryApp[]) ?? [];
}

/** Apps the user works with (chosen in the account page). */
export async function listApps(): Promise<DeliveryApp[]> {
  return (await listAllApps()).filter((a) => !a.archived);
}

export async function setAppActive(id: string, active: boolean): Promise<void> {
  invalidate("apps");
  if (useDemo) {
    lsWrite(LS_APPS, (await listAllApps()).map((a) => (a.id === id ? { ...a, archived: !active } : a)));
    return;
  }
  const { error } = await createClient().from("apps").update({ archived: !active }).eq("id", id);
  if (error) throw error;
}

export async function addApp(name: string, color: string): Promise<DeliveryApp> {
  invalidate("apps");
  if (useDemo) {
    const app = { id: crypto.randomUUID(), name, color, archived: false };
    lsWrite(LS_APPS, [...(await listAllApps()), app]);
    return app;
  }
  const { data, error } = await createClient()
    .from("apps")
    .insert({ name, color })
    .select("id, name, color, archived")
    .single();
  if (error) {
    if (error.code === "23505") throw new Error("כבר יש אפליקציה בשם הזה");
    throw error;
  }
  return data as DeliveryApp;
}

// ---------- shifts ----------
export async function getActiveShift(): Promise<Shift | null> {
  if (useDemo) return demoShifts().find((s) => !s.ended_at) ?? null;
  const { data, error } = await createClient()
    .from("shifts")
    .select(SHIFT_SELECT)
    .is("ended_at", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? fromRow(data as unknown as ShiftRow) : null;
}

export async function startShift(): Promise<Shift> {
  const started_at = new Date().toISOString();
  if (useDemo) {
    const s: Shift = {
      id: crypto.randomUUID(), started_at, ended_at: null, km: 0, notes: null, entries: [], paused_seconds: 0, paused_at: null,
    };
    lsWrite(LS_SHIFTS, [...demoShifts(), s]);
    return s;
  }
  const { data, error } = await createClient().from("shifts").insert({ started_at }).select(SHIFT_SELECT).single();
  if (error) {
    // 23505 = an active shift already exists (one per user). Return it.
    if (error.code === "23505") {
      const active = await getActiveShift();
      if (active) return active;
    }
    throw error;
  }
  return fromRow(data as unknown as ShiftRow);
}

async function patchShift(id: string, patch: Partial<Shift>): Promise<Shift> {
  if (useDemo) {
    const rows = demoShifts().map((s) => (s.id === id ? { ...s, ...patch } : s));
    lsWrite(LS_SHIFTS, rows);
    return rows.find((s) => s.id === id)!;
  }
  const { data, error } = await createClient().from("shifts").update(patch).eq("id", id).select(SHIFT_SELECT).single();
  if (error) throw error;
  return fromRow(data as unknown as ShiftRow);
}

/** Seconds of the pause that is running now (0 if not paused). */
const openPauseSeconds = (s: Shift, at = Date.now()) =>
  s.paused_at ? Math.max(0, Math.round((at - new Date(s.paused_at).getTime()) / 1000)) : 0;

/** Pause the clock (tap during a shift). */
export async function pauseShift(s: Shift): Promise<Shift> {
  if (s.paused_at) return s;
  return patchShift(s.id, { paused_at: new Date().toISOString() });
}

/** Resume after a pause: the pause is added to paused_seconds. */
export async function resumeShift(s: Shift): Promise<Shift> {
  if (!s.paused_at) return s;
  return patchShift(s.id, { paused_at: null, paused_seconds: s.paused_seconds + openPauseSeconds(s) });
}

/** Stop the clock now (long press). The money is filled in afterwards with saveShift. */
export async function endShift(s: Shift): Promise<Shift> {
  // cleared before and after, so a read that runs meanwhile can't keep the old list
  invalidate("shifts:");
  try {
    return await endShiftNow(s);
  } finally {
    invalidate("shifts:");
  }
}

async function endShiftNow(s: Shift): Promise<Shift> {
  const now = Date.now();
  return patchShift(s.id, {
    ended_at: new Date(now).toISOString(),
    paused_at: null,
    paused_seconds: s.paused_seconds + openPauseSeconds(s, now),
  });
}

/** Create (id = null) or update a finished shift, replacing its per-app entries. */
export async function saveShift(id: string | null, input: ShiftInput): Promise<void> {
  // cleared before and after, so a read that runs meanwhile can't keep the old list
  invalidate("shifts:");
  try {
    return await saveShiftNow(id, input);
  } finally {
    invalidate("shifts:");
  }
}

async function saveShiftNow(id: string | null, input: ShiftInput): Promise<void> {
  const entries = input.entries.filter(hasValue);
  if (useDemo) {
    const prev = id ? demoShifts().find((x) => x.id === id) : undefined;
    const s: Shift = {
      ...input, entries, id: id ?? crypto.randomUUID(), paused_seconds: prev?.paused_seconds ?? 0, paused_at: null,
    };
    lsWrite(LS_SHIFTS, id ? demoShifts().map((x) => (x.id === id ? s : x)) : [...demoShifts(), s]);
    return;
  }
  const sb = createClient();
  const shiftCols = { started_at: input.started_at, ended_at: input.ended_at, km: input.km, notes: input.notes };
  let shiftId = id;
  if (shiftId) {
    // both at once: one round trip instead of two
    const [upd, del] = await Promise.all([
      sb.from("shifts").update(shiftCols).eq("id", shiftId),
      sb.from("shift_apps").delete().eq("shift_id", shiftId),
    ]);
    if (upd.error) throw upd.error;
    if (del.error) throw del.error;
  } else {
    const { data, error } = await sb.from("shifts").insert(shiftCols).select("id").single();
    if (error) throw error;
    shiftId = (data as { id: string }).id;
  }
  if (entries.length) {
    const { error } = await sb.from("shift_apps").insert(entries.map((e) => ({ ...e, shift_id: shiftId })));
    if (error) throw error;
  }
}

export async function deleteShift(id: string): Promise<void> {
  // cleared before and after, so a read that runs meanwhile can't keep the old list
  invalidate("shifts:");
  try {
    return await deleteShiftNow(id);
  } finally {
    invalidate("shifts:");
  }
}

async function deleteShiftNow(id: string): Promise<void> {
  if (useDemo) {
    lsWrite(LS_SHIFTS, demoShifts().filter((s) => s.id !== id));
    return;
  }
  const { error } = await createClient().from("shifts").delete().eq("id", id);
  if (error) throw error;
}

export async function getShift(id: string): Promise<Shift | null> {
  if (useDemo) return demoShifts().find((s) => s.id === id) ?? null;
  const { data, error } = await createClient().from("shifts").select(SHIFT_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? fromRow(data as unknown as ShiftRow) : null;
}

/** Finished shifts that started in [from, to), newest first. */
export function listShifts(from: Date, to: Date): Promise<Shift[]> {
  return cached(`shifts:${from.toISOString()}:${to.toISOString()}`, SHIFTS_TTL, () => fetchShifts(from, to));
}

async function fetchShifts(from: Date, to: Date): Promise<Shift[]> {
  if (useDemo) {
    return demoShifts()
      .filter((s) => s.ended_at && s.started_at >= from.toISOString() && s.started_at < to.toISOString())
      .sort((a, b) => b.started_at.localeCompare(a.started_at));
  }
  const { data, error } = await createClient()
    .from("shifts")
    .select(SHIFT_SELECT)
    .not("ended_at", "is", null)
    .gte("started_at", from.toISOString())
    .lt("started_at", to.toISOString())
    .order("started_at", { ascending: false });
  if (error) throw error;
  return ((data as unknown as ShiftRow[]) ?? []).map(fromRow);
}
