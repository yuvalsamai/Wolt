"use client";

import { useEffect, useState } from "react";
import {
  VEHICLES,
  FALLBACK_FUEL_PRICE,
  fuelCost,
  saveVehicleSettings,
  type Vehicle,
} from "@/lib/fuel";
import { loadMoney } from "@/lib/prefs";

const num = (v: string) => (v.trim() === "" ? null : Number(v));

/** Account page section: how I deliver + fuel consumption. */
export function VehicleSettings() {
  const [vehicle, setVehicle] = useState<Vehicle>("car");
  const [kmPerLiter, setKmPerLiter] = useState("");
  const [priceOverride, setPriceOverride] = useState("");
  const [price, setPrice] = useState(FALLBACK_FUEL_PRICE);
  const [validFrom, setValidFrom] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">("loading");

  useEffect(() => {
    // same cached profile read as the home and stats screens: usually instant here
    loadMoney()
      .then(({ vehicle: s, prices }) => {
        const today = new Date().toISOString().slice(0, 10);
        const cur = prices.filter((x) => x.validFrom <= today).at(-1);
        const p = { price: cur?.price ?? FALLBACK_FUEL_PRICE, validFrom: cur?.validFrom ?? null };
        if (s) {
          setVehicle(s.vehicle);
          setKmPerLiter(s.km_per_liter?.toString() ?? "");
          setPriceOverride(s.fuel_price_override?.toString() ?? "");
        }
        setPrice(p.price);
        setValidFrom(p.validFrom);
        setStatus("idle");
      })
      .catch(() => setStatus("error"));
  }, []);

  function pick(v: Vehicle) {
    setVehicle(v);
    const def = VEHICLES.find((x) => x.id === v)?.defaultKmPerLiter;
    if (def && kmPerLiter === "") setKmPerLiter(String(def));
    setStatus("idle");
  }

  async function save() {
    const kpl = num(kmPerLiter);
    const po = num(priceOverride);
    if ((kpl != null && !(kpl > 0)) || (po != null && !(po > 0))) {
      setStatus("error");
      return;
    }
    setStatus("saving");
    try {
      await saveVehicleSettings({
        vehicle,
        km_per_liter: vehicle === "bicycle" ? null : kpl,
        fuel_price_override: vehicle === "bicycle" ? null : po,
      });
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  const needsFuel = vehicle !== "bicycle";
  const kpl = num(kmPerLiter);
  const per100 = fuelCost(100, { vehicle, km_per_liter: kpl, fuel_price_override: num(priceOverride) }, price);

  return (
    <section className="space-y-4 card p-4">
      <div>
        <p className="font-display font-semibold">איך אני עושה משלוחים</p>
        <p className="mt-1 text-xs text-ink-3">משמש לחישוב עלות הדלק והרווח נטו בכל משמרת.</p>
      </div>

      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="כלי רכב">
        {VEHICLES.map((v) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={vehicle === v.id}
            onClick={() => pick(v.id)}
            className={`flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl border text-xs font-medium ${
              vehicle === v.id ? "border-brand bg-brand/10 text-brand-dark" : "border-line text-ink-2"
            }`}
          >
            <span className="text-xl" aria-hidden>
              {v.icon}
            </span>
            {v.label}
          </button>
        ))}
      </div>

      {needsFuel ? (
        <>
          <label className="block">
            <span className="field-label text-xs">צריכה ממוצעת (ק״מ לליטר)</span>
            <input
              inputMode="decimal"
              value={kmPerLiter}
              onChange={(e) => {
                setKmPerLiter(e.target.value);
                setStatus("idle");
              }}
              placeholder={String(VEHICLES.find((x) => x.id === vehicle)?.defaultKmPerLiter ?? "")}
              className="input num mt-1"
            />
          </label>

          <label className="block">
            <span className="field-label text-xs">
              מחיר ליטר (₪), ריק = מחיר רשמי: {price.toFixed(2)} ₪
              {validFrom ? ` מ-${validFrom.split("-").reverse().join("/")}` : ""}
            </span>
            <input
              inputMode="decimal"
              value={priceOverride}
              onChange={(e) => {
                setPriceOverride(e.target.value);
                setStatus("idle");
              }}
              placeholder={price.toFixed(2)}
              className="input num mt-1"
            />
          </label>

          {kpl && kpl > 0 ? (
            <p className="rounded-xl bg-paper px-3 py-2 text-xs text-ink-2">
              בערך <b>{(per100 / 100).toFixed(2)} ₪</b> דלק לכל ק״מ ({per100.toFixed(0)} ₪ ל-100 ק״מ)
            </p>
          ) : null}
        </>
      ) : (
        <p className="rounded-xl bg-paper px-3 py-2 text-xs text-ink-2">באופניים אין עלות דלק 🙂</p>
      )}

      <button
        type="button"
        onClick={save}
        disabled={status === "saving" || status === "loading"}
        className="btn-primary h-11 w-full"
      >
        {status === "saving" ? "שומר…" : status === "saved" ? "נשמר ✓" : "שמירה"}
      </button>
      {status === "error" ? <p className="text-sm text-red-600">משהו לא הסתדר. בדקו את המספרים ונסו שוב.</p> : null}
    </section>
  );
}
