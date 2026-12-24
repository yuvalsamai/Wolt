"use client";

// Vehicle + fuel settings and fuel cost math.
// Table/column names live here (public.profiles, public.fuel_prices).
// Without Supabase env vars, settings are kept in localStorage (demo mode).

import { createClient } from "@/lib/supabase/client";
import { invalidate } from "@/lib/cache";

export type Vehicle = "bicycle" | "motorcycle" | "car";

export const VEHICLES: { id: Vehicle; label: string; icon: string; defaultKmPerLiter: number | null }[] = [
  { id: "bicycle", label: "אופניים", icon: "🚲", defaultKmPerLiter: null },
  // GUESS: typical delivery scooter / motorcycle and small car consumption.
  { id: "motorcycle", label: "אופנוע", icon: "🛵", defaultKmPerLiter: 30 },
  { id: "car", label: "רכב", icon: "🚗", defaultKmPerLiter: 14 },
];

export type VehicleSettings = {
  vehicle: Vehicle;
  km_per_liter: number | null;
  fuel_price_override: number | null;
};

/** Used until the DB answers, and if the fuel_prices table is empty. Dec 2026, 95 self service. */
export const FALLBACK_FUEL_PRICE = 7.61;

const useDemo = !process.env.NEXT_PUBLIC_SUPABASE_URL;
const LS_KEY = "wolt-tracker-demo-vehicle";

export async function getVehicleSettings(): Promise<VehicleSettings | null> {
  if (useDemo) {
    try {
      return JSON.parse(localStorage.getItem(LS_KEY) || "null");
    } catch {
      return null;
    }
  }
  const { data, error } = await createClient()
    .from("profiles")
    .select("vehicle, km_per_liter, fuel_price_override")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    vehicle: data.vehicle as Vehicle,
    km_per_liter: data.km_per_liter == null ? null : Number(data.km_per_liter),
    fuel_price_override: data.fuel_price_override == null ? null : Number(data.fuel_price_override),
  };
}

export async function saveVehicleSettings(s: VehicleSettings): Promise<void> {
  invalidate("money");
  if (useDemo) {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
    return;
  }
  const sb = createClient();
  const { data: claims } = await sb.auth.getClaims();
  const user_id = claims?.claims?.sub as string | undefined;
  if (!user_id) throw new Error("not signed in");
  const { error } = await sb.from("profiles").upsert({ user_id, ...s });
  if (error) throw error;
  invalidate("money");
}

/** Latest official price (₪/liter) that applies on the given date. */
export async function getFuelPrice(on: Date = new Date()): Promise<{ price: number; validFrom: string | null }> {
  if (useDemo) return { price: FALLBACK_FUEL_PRICE, validFrom: null };
  const day = on.toISOString().slice(0, 10);
  const { data, error } = await createClient()
    .from("fuel_prices")
    .select("valid_from, price_per_liter")
    .lte("valid_from", day)
    .order("valid_from", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return { price: FALLBACK_FUEL_PRICE, validFrom: null };
  return { price: Number(data.price_per_liter), validFrom: data.valid_from as string };
}

/** Fuel cost in ₪ for a distance. 0 for bicycle or when consumption isn't set. */
export function fuelCost(km: number | null | undefined, s: VehicleSettings | null, pricePerLiter: number): number {
  if (!s || s.vehicle === "bicycle" || !s.km_per_liter || !km) return 0;
  const price = s.fuel_price_override ?? pricePerLiter;
  return Math.round((km / s.km_per_liter) * price * 100) / 100;
}

export type FuelPrice = { validFrom: string; price: number };

/** All official prices, oldest first (to price each shift by its own date). */
export async function listFuelPrices(): Promise<FuelPrice[]> {
  if (useDemo) return [];
  const { data, error } = await createClient()
    .from("fuel_prices")
    .select("valid_from, price_per_liter")
    .order("valid_from", { ascending: true });
  if (error || !data) return [];
  return data.map((r) => ({ validFrom: r.valid_from as string, price: Number(r.price_per_liter) }));
}

/** Price that applied on a given day, from a list returned by listFuelPrices(). */
export function priceOn(prices: FuelPrice[], on: Date): number {
  const day = on.toISOString().slice(0, 10);
  let p = FALLBACK_FUEL_PRICE;
  for (const x of prices) if (x.validFrom <= day) p = x.price;
  return p;
}
