"use client";

import { useEffect, useState } from "react";
import {
  VEHICLES,
  FALLBACK_FUEL_PRICE,
  fuelCost,
  getFuelPrice,
  getVehicleSettings,
  saveVehicleSettings,
  type Vehicle,
} from "@/lib/fuel";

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
    Promise.all([getVehicleSettings(), getFuelPrice()])
      .then(([s, p]) => {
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
    <section className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
      <div>
        <p className="font-medium">איך אני עושה משלוחים</p>
        <p className="mt-1 text-sm text-gray-500">משמש לחישוב עלות הדלק והרווח נטו בכל משמרת.</p>
      </div>

      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="כלי רכב">
        {VEHICLES.map((v) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={vehicle === v.id}
            onClick={() => pick(v.id)}
            className={`flex h-20 flex-col items-center justify-center rounded-xl border text-sm font-medium ${
              vehicle === v.id ? "border-brand bg-brand/10 text-brand-dark" : "border-gray-200 text-gray-700"
            }`}
          >
            <span className="text-2xl" aria-hidden>
              {v.icon}
            </span>
            {v.label}
          </button>
        ))}
      </div>

      {needsFuel ? (
        <>
          <label className="block">
            <span className="text-sm text-gray-600">צריכה ממוצעת (ק״מ לליטר)</span>
            <input
              inputMode="decimal"
              value={kmPerLiter}
              onChange={(e) => {
                setKmPerLiter(e.target.value);
                setStatus("idle");
              }}
              placeholder={String(VEHICLES.find((x) => x.id === vehicle)?.defaultKmPerLiter ?? "")}
              className="mt-1 h-12 w-full rounded-xl border border-gray-200 px-3 text-lg"
            />
          </label>

          <label className="block">
            <span className="text-sm text-gray-600">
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
              className="mt-1 h-12 w-full rounded-xl border border-gray-200 px-3 text-lg"
            />
          </label>

          {kpl && kpl > 0 ? (
            <p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-700">
              בערך <b>{(per100 / 100).toFixed(2)} ₪</b> דלק לכל ק״מ ({per100.toFixed(0)} ₪ ל-100 ק״מ)
            </p>
          ) : null}
        </>
      ) : (
        <p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-700">באופניים אין עלות דלק 🙂</p>
      )}

      <button
        type="button"
        onClick={save}
        disabled={status === "saving" || status === "loading"}
        className="h-12 w-full rounded-2xl bg-brand font-medium text-white disabled:opacity-50"
      >
        {status === "saving" ? "שומר…" : status === "saved" ? "נשמר ✓" : "שמירה"}
      </button>
      {status === "error" ? <p className="text-sm text-red-600">משהו לא הסתדר. בדקו את המספרים ונסו שוב.</p> : null}
    </section>
  );
}
