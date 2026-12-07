"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { listAllApps, listShifts } from "@/lib/shifts";
import {
  byApp,
  dailyIncome,
  ils,
  num,
  type Period,
  periodLabel,
  periodRange,
  shiftDeliveries,
  shiftHours,
  shiftIncome,
  shiftPeriod,
  totals,
} from "@/lib/stats";
import DailyBars from "./DailyBars";
import { errorMessage } from "@/lib/errors";

const PERIODS: { id: Period; label: string }[] = [
  { id: "day", label: "יום" },
  { id: "week", label: "שבוע" },
  { id: "month", label: "חודש" },
];

export default function StatsView() {
  const [period, setPeriod] = useState<Period>("week");
  // Set on the client only (avoids reading the clock during prerender).
  const [anchor, setAnchor] = useState<Date | null>(null);
  const [apps, setApps] = useState<DeliveryApp[]>([]);
  const [loaded, setLoaded] = useState<{ key: string; rows: Shift[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [from, to] = useMemo(() => (anchor ? periodRange(anchor, period) : [null, null]), [anchor, period]);

  useEffect(() => {
    // Reading the clock once on mount is intentional (not during prerender).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAnchor(new Date());
    listAllApps().then(setApps).catch(() => {});
  }, []);

  useEffect(() => {
    if (!from || !to) return;
    let alive = true;
    listShifts(from, to)
      .then((rows) => alive && setLoaded({ key: from.toISOString(), rows }))
      .catch((e) => alive && setError(errorMessage(e, "טעינה נכשלה")));
    return () => {
      alive = false;
    };
  }, [from, to]);

  // null while the current period is still loading
  const shifts = loaded && from && loaded.key === from.toISOString() ? loaded.rows : null;

  const visible = useMemo(() => shifts ?? [], [shifts]);
  const t = totals(visible);
  const breakdown = byApp(visible, apps);
  if (!from || !to) return <p className="py-16 text-center text-gray-400">טוען…</p>;
  const isCurrent = to > new Date();

  return (
    <div className="flex flex-col gap-5">
      {/* filters: one row */}
      <div className="flex rounded-xl bg-gray-100 p-1">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              setPeriod(p.id);
              setAnchor(new Date());
            }}
            className={`flex-1 rounded-lg py-2 font-medium ${period === p.id ? "bg-white shadow" : "text-gray-500"}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <button onClick={() => setAnchor(shiftPeriod(from, period, -1))} className="px-3 py-2 text-2xl" aria-label="הקודם">
          ›
        </button>
        <p className="font-semibold">{periodLabel(from, period)}</p>
        <button
          onClick={() => setAnchor(shiftPeriod(from, period, 1))}
          disabled={isCurrent}
          className="px-3 py-2 text-2xl disabled:opacity-20"
          aria-label="הבא"
        >
          ‹
        </button>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}

      {shifts === null ? (
        <p className="py-16 text-center text-gray-400">טוען…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 py-12 text-center text-gray-500">
          <p className="text-lg">עדיין מחכים למשמרת הראשונה שלכם, סעו בזהירות (:</p>
          <p className="mt-1 text-sm">כשתסיימו משמרת, הנתונים יופיעו כאן.</p>
          <Link href="/shift/new" className="mt-2 inline-block text-sky-700 underline">
            הוספת משמרת
          </Link>
        </div>
      ) : (
        <>
          {/* hero */}
          <div className="rounded-2xl bg-gray-900 p-5 text-white">
            <p className="text-sm text-gray-300">סה״כ הכנסה</p>
            <p className="text-4xl font-bold tabular-nums">{ils(t.income)}</p>
            <p className="mt-1 text-sm text-gray-300">
              {t.shifts} משמרות · {num(t.hours, 1)} שעות · {num(t.deliveries)} משלוחים · {num(t.km, 1)} ק״מ
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Tile label="לשעה" value={ils(t.perHour)} />
            <Tile label="לק״מ" value={ils(t.perKm, 1)} />
            <Tile label="למשלוח" value={ils(t.perDelivery, 1)} />
          </div>

          <div className="rounded-2xl border border-gray-200 p-4">
            <h2 className="mb-3 text-sm font-semibold text-gray-500">פירוט הכנסה</h2>
            <Row label="תשלום מהאפליקציה" value={ils(t.earnings)} />
            <Row label="טיפים באשראי" value={ils(t.tipsCard)} />
            <Row label="טיפים במזומן" value={ils(t.tipsCash)} />
          </div>

          {period !== "day" && (
            <div className="rounded-2xl border border-gray-200 p-4">
              <h2 className="mb-3 text-sm font-semibold text-gray-500">הכנסה לפי יום</h2>
              <DailyBars data={dailyIncome(visible, from, to)} compact={period === "month"} />
            </div>
          )}

          {breakdown.length > 0 && (
            <div className="rounded-2xl border border-gray-200 p-4">
              <h2 className="mb-3 text-sm font-semibold text-gray-500">לפי אפליקציה</h2>
              <div className="flex flex-col gap-3">
                {breakdown.map((b) => (
                  <div key={b.app.id}>
                    <div className="mb-1 flex items-baseline justify-between">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: b.app.color ?? "#9ca3af" }} />
                        {b.app.name}
                      </span>
                      <span className="font-bold tabular-nums">
                        {ils(b.income)} <span className="text-xs font-normal text-gray-500">({Math.round(b.share * 100)}%)</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full" style={{ width: `${b.share * 100}%`, backgroundColor: b.app.color ?? "#9ca3af" }} />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {num(b.deliveries)} משלוחים · {ils(b.perDelivery, 1)} למשלוח · טיפים {ils(b.tips)} · {b.shifts} משמרות
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h2 className="mb-2 text-sm font-semibold text-gray-500">משמרות</h2>
            <ul className="flex flex-col divide-y divide-gray-100 rounded-2xl border border-gray-200">
              {visible.map((s) => {
                const names = s.entries.map((e) => apps.find((a) => a.id === e.app_id)?.name).filter(Boolean).join(" + ");
                return (
                  <li key={s.id}>
                    <Link href={`/shift/new?id=${s.id}`} className="flex items-center justify-between px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="flex -space-x-1 rtl:space-x-reverse">
                          {s.entries.map((e) => (
                            <span
                              key={e.app_id}
                              className="h-2.5 w-2.5 rounded-full ring-2 ring-white"
                              style={{ backgroundColor: apps.find((a) => a.id === e.app_id)?.color ?? "#9ca3af" }}
                            />
                          ))}
                        </span>
                        <span>
                          <span className="block text-sm font-medium">
                            {new Date(s.started_at).toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" })}
                            {names ? ` · ${names}` : ""}
                          </span>
                          <span className="block text-xs text-gray-500">
                            {num(shiftHours(s), 1)} שעות · {num(s.km, 1)} ק״מ · {shiftDeliveries(s)} משלוחים
                          </span>
                        </span>
                      </span>
                      <span className="font-bold tabular-nums">{ils(shiftIncome(s))}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 p-3 text-center">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-1">
      <span className="text-gray-700">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}
