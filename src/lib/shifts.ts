"use client";

// Data access for shifts and apps. All Supabase table/column names live here.
// When Supabase env vars are missing (local dev / preview), data is kept in
// localStorage so the screens can still be tried out.

import { createClient } from "@/lib/supabase/client";
import type { DeliveryApp, Shift, ShiftInput } from "@/lib/shift-types";

const SHIFTS = "shifts";
const APPS = "apps";

const useDemo = !process.env.NEXT_PUBLIC_SUPABASE_URL;

// Used when the user has no apps yet (and in demo mode).
export const DEFAULT_APPS: DeliveryApp[] = [
  { id: "wolt", name: "Wolt", color: "#009de0" },
  { id: "tenbis", name: "תן ביס", color: "#f57c00" },
  { id: "mishloha", name: "משלוחה", color: "#7b1fa2" },
];

const SHIFT_COLS =
  "id, app_id, started_at, ended_at, km, deliveries, earnings, tips_card, tips_cash, notes";

// ---------- demo (localStorage) ----------
const LS_KEY = "wolt-tracker-demo-shifts";
function demoRead(): Shift[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  } catch {
    return [];
  }
}
function demoWrite(rows: Shift[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(rows));
}
// Numeric columns are NOT NULL DEFAULT 0 in the DB: never send null for them.
const NUM_COLS = ["km", "deliveries", "earnings", "tips_card", "tips_cash"] as const;
function clean<T extends Partial<ShiftInput>>(row: T): T {
  const out = { ...row };
  for (const k of NUM_COLS) if (k in out && out[k] == null) (out as Record<string, unknown>)[k] = 0;
  return out;
}

function uid() {
  return crypto.randomUUID();
}

// ---------- API ----------
export async function listApps(): Promise<DeliveryApp[]> {
  if (useDemo) return DEFAULT_APPS;
  const sb = createClient();
  const { data, error } = await sb
    .from(APPS)
    .select("id, name, color")
    .eq("archived", false)
    .order("is_default", { ascending: false })
    .order("created_at");
  if (error) throw error;
  // Wolt / תן ביס / משלוחה are seeded per user by a DB trigger.
  return (data as DeliveryApp[]) ?? [];
}

export async function getActiveShift(): Promise<Shift | null> {
  if (useDemo) return demoRead().find((s) => !s.ended_at) ?? null;
  const sb = createClient();
  const { data, error } = await sb
    .from(SHIFTS)
    .select(SHIFT_COLS)
    .is("ended_at", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as Shift) ?? null;
}

export async function startShift(appId: string | null): Promise<Shift> {
  const started_at = new Date().toISOString();
  if (useDemo) {
    const s: Shift = {
      id: uid(), app_id: appId, started_at, ended_at: null,
      km: 0, deliveries: 0, earnings: 0, tips_card: 0, tips_cash: 0, notes: null,
    };
    demoWrite([...demoRead(), s]);
    return s;
  }
  const sb = createClient();
  // Numeric columns default to 0 in the DB, so only send what we know.
  const { data, error } = await sb
    .from(SHIFTS)
    .insert({ app_id: appId, started_at })
    .select(SHIFT_COLS)
    .single();
  if (error) {
    // 23505 = an active shift already exists (one per user). Return it.
    if (error.code === "23505") {
      const active = await getActiveShift();
      if (active) return active;
    }
    throw error;
  }
  return data as Shift;
}

export async function endShift(id: string): Promise<Shift> {
  return updateShift(id, { ended_at: new Date().toISOString() });
}

export async function updateShift(id: string, patch: Partial<ShiftInput>): Promise<Shift> {
  patch = clean(patch);
  if (useDemo) {
    const rows = demoRead().map((s) => (s.id === id ? { ...s, ...patch } : s));
    demoWrite(rows);
    return rows.find((s) => s.id === id)!;
  }
  const sb = createClient();
  const { data, error } = await sb.from(SHIFTS).update(patch).eq("id", id).select(SHIFT_COLS).single();
  if (error) throw error;
  return data as Shift;
}

export async function createShift(row: ShiftInput): Promise<Shift> {
  row = clean(row);
  if (useDemo) {
    const s = { ...row, id: uid() };
    demoWrite([...demoRead(), s]);
    return s;
  }
  const sb = createClient();
  const { data, error } = await sb.from(SHIFTS).insert(row).select(SHIFT_COLS).single();
  if (error) throw error;
  return data as Shift;
}

export async function deleteShift(id: string): Promise<void> {
  if (useDemo) {
    demoWrite(demoRead().filter((s) => s.id !== id));
    return;
  }
  const sb = createClient();
  const { error } = await sb.from(SHIFTS).delete().eq("id", id);
  if (error) throw error;
}

export async function getShift(id: string): Promise<Shift | null> {
  if (useDemo) return demoRead().find((s) => s.id === id) ?? null;
  const sb = createClient();
  const { data, error } = await sb.from(SHIFTS).select(SHIFT_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Shift) ?? null;
}

/** Finished shifts that started in [from, to). */
export async function listShifts(from: Date, to: Date): Promise<Shift[]> {
  if (useDemo) {
    return demoRead()
      .filter((s) => s.ended_at && s.started_at >= from.toISOString() && s.started_at < to.toISOString())
      .sort((a, b) => b.started_at.localeCompare(a.started_at));
  }
  const sb = createClient();
  const { data, error } = await sb
    .from(SHIFTS)
    .select(SHIFT_COLS)
    .not("ended_at", "is", null)
    .gte("started_at", from.toISOString())
    .lt("started_at", to.toISOString())
    .order("started_at", { ascending: false });
  if (error) throw error;
  return (data as Shift[]) ?? [];
}
