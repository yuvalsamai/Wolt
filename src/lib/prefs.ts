"use client";

// Profile options: net profit toggle and income goal (columns on public.profiles).
// Demo mode (no Supabase env vars) keeps them in localStorage.

import { createClient } from "@/lib/supabase/client";
import type { Shift } from "@/lib/shift-types";
import type { Period } from "@/lib/stats";
import { shiftIncome } from "@/lib/stats";
import { fuelCost, getVehicleSettings, listFuelPrices, priceOn, type FuelPrice, type Vehicle, type VehicleSettings } from "@/lib/fuel";
import { cached, invalidate } from "@/lib/cache";

export type Prefs = {
  show_net_profit: boolean;
  goal_amount: number | null;
  goal_period: Period;
};

export const DEFAULT_PREFS: Prefs = { show_net_profit: false, goal_amount: null, goal_period: "week" };

const useDemo = !process.env.NEXT_PUBLIC_SUPABASE_URL;
const LS_KEY = "wolt-tracker-demo-prefs";

export async function getPrefs(): Promise<Prefs> {
  if (useDemo) {
    try {
      return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") };
    } catch {
      return DEFAULT_PREFS;
    }
  }
  const { data, error } = await createClient()
    .from("profiles")
    .select("show_net_profit, goal_amount, goal_period")
    .maybeSingle();
  if (error) throw error;
  if (!data) return DEFAULT_PREFS;
  return {
    show_net_profit: !!data.show_net_profit,
    goal_amount: data.goal_amount == null ? null : Number(data.goal_amount),
    goal_period: (data.goal_period as Period) ?? "week",
  };
}

/** Saves only the given fields; the vehicle settings on the same row are kept. */
export async function savePrefs(p: Partial<Prefs>): Promise<void> {
  invalidate("money");
  if (useDemo) {
    localStorage.setItem(LS_KEY, JSON.stringify({ ...(await getPrefs()), ...p }));
    return;
  }
  const sb = createClient();
  const { data: claims } = await sb.auth.getClaims();
  const user_id = claims?.claims?.sub as string | undefined;
  if (!user_id) throw new Error("not signed in");
  const { error } = await sb.from("profiles").upsert({ user_id, ...p });
  if (error) throw error;
  invalidate("money");
}

/** Everything needed to turn income into net profit. */
export type Money = {
  net: boolean; // user turned net profit on
  vehicle: VehicleSettings | null;
  prices: FuelPrice[];
};

/** Cached for the tab (cleared when the profile is saved), so every screen doesn't ask again. */
export function loadMoney(): Promise<Money & { prefs: Prefs }> {
  return cached("money", 5 * 60_000, fetchMoney);
}

async function fetchMoney(): Promise<Money & { prefs: Prefs }> {
  const [{ prefs, vehicle }, prices] = await Promise.all([readProfile(), listFuelPrices()]);
  return { prefs, net: prefs.show_net_profit, vehicle, prices };
}

/** Prefs and vehicle live on the same profiles row: read it once. */
async function readProfile(): Promise<{ prefs: Prefs; vehicle: VehicleSettings | null }> {
  if (useDemo) {
    const [prefs, vehicle] = await Promise.all([getPrefs().catch(() => DEFAULT_PREFS), getVehicleSettings().catch(() => null)]);
    return { prefs, vehicle };
  }
  const { data, error } = await createClient()
    .from("profiles")
    .select("show_net_profit, goal_amount, goal_period, vehicle, km_per_liter, fuel_price_override")
    .maybeSingle();
  if (error) throw error; // not cached: the next screen tries again
  if (!data) return { prefs: DEFAULT_PREFS, vehicle: null };
  return {
    prefs: {
      show_net_profit: !!data.show_net_profit,
      goal_amount: data.goal_amount == null ? null : Number(data.goal_amount),
      goal_period: (data.goal_period as Period) ?? "week",
    },
    vehicle: data.vehicle
      ? {
          vehicle: data.vehicle as Vehicle,
          km_per_liter: data.km_per_liter == null ? null : Number(data.km_per_liter),
          fuel_price_override: data.fuel_price_override == null ? null : Number(data.fuel_price_override),
        }
      : null,
  };
}

/** Fuel cost of one shift, priced by the shift's date. */
export function shiftFuel(s: Shift, m: Pick<Money, "vehicle" | "prices">): number {
  return fuelCost(s.km, m.vehicle, priceOn(m.prices, new Date(s.started_at)));
}

/** Income, or income minus fuel when net profit is on. */
export function shiftValue(s: Shift, m: Money | null): number {
  const income = shiftIncome(s);
  return m?.net ? income - shiftFuel(s, m) : income;
}

/** True when net profit is on but there is nothing to subtract yet (no consumption set). */
export function netMissingVehicle(m: Money | null): boolean {
  return !!m?.net && (!m.vehicle || (m.vehicle.vehicle !== "bicycle" && !m.vehicle.km_per_liter));
}
