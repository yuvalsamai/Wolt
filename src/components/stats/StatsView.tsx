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
  shiftPeriod,
  totals,
} from "@/lib/stats";
import DailyBars from "./DailyBars";
import { errorMessage } from "@/lib/errors";
import { StatsSkeleton } from "@/components/skeleton";
import { loadMoney, netMissingVehicle, shiftFuel, shiftValue, type Money } from "@/lib/prefs";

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
  const [money, setMoney] = useState<Money | null>(null);

  const [from, to] = useMemo(() => (anchor ? periodRange(anchor, period) : [null, null]), [anchor, period]);

  useEffect(() => {
    // Reading the clock once on mount is intentional (not during prerender).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAnchor(new Date());
    listAllApps().then(setApps).catch(() => {});
    loadMoney().then(setMoney).catch(() => {});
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
  const net = !!money?.net;
  const fuel = money ? visible.reduce((a, s) => a + shiftFuel(s, money), 0) : 0;
  const value = net ? t.income - fuel : t.income;
  const per = (d: number) => (d > 0 ? value / d : null);
  if (!from || !to) return <StatsSkeleton />;
  const isCurrent = to > new Date();

  return (
    <div className="flex flex-col gap-3">
      <div className="segmented">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            aria-pressed={period === p.id}
            onClick={() => {
              setPeriod(p.id);
              setAnchor(new Date());
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <button onClick={() => setAnchor(shiftPeriod(from, period, -1))} className="flex size-9 items-center justify-center rounded-full text-xl text-ink-2 active:bg-ink/5" aria-label="הקודם">
          ›
        </button>
        <p className="text-sm font-semibold">{periodLabel(from, period)}</p>
        <button
          onClick={() => setAnchor(shiftPeriod(from, period, 1))}
          disabled={isCurrent}
          className="flex size-9 items-center justify-center rounded-full text-xl text-ink-2 active:bg-ink/5 disabled:opacity-20"
          aria-label="הבא"
        >
          ‹
        </button>
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {shifts === null ? (
        <StatsSkeleton />
      ) : visible.length === 0 ? (
        <div className="card border-dashed px-6 py-12 text-center">
          <p className="font-display text-lg font-semibold">עדיין מחכים למשמרת הראשונה שלכם, סעו בזהירות (:</p>
          <p className="mt-1 text-sm text-ink-2">כשתסיימו משמרת, הנתונים יופיעו כאן.</p>
          <Link href="/shift/new" className="btn-ghost mx-auto mt-4 inline-flex h-10 text-sm">
            הוספת משמרת
          </Link>
        </div>
      ) : (
        <>
          {/* hero */}
          <div className="card p-4">
            <p className="eyebrow">{net ? "רווח נקי" : "הכנסה"}</p>
            <p className="num mt-1 text-[40px] font-semibold leading-none text-money">{ils(value)}</p>
            {net && (
              <p className="num mt-1.5 text-xs text-ink-2">
                הכנסה {ils(t.income)} · דלק {minus(fuel)}
              </p>
            )}
            <p className="mt-2 text-xs text-ink-2">
              {t.shifts} משמרות · {num(t.hours, 1)} שעות · {num(t.deliveries)} משלוחים · {num(t.km, 1)} ק״מ
            </p>
            <div className="mt-4 grid grid-cols-3 border-t border-line pt-3 [&>*+*]:border-s [&>*+*]:border-line">
              <Tile label="לשעה" value={ils(per(t.hours))} />
              <Tile label="לק״מ" value={ils(per(t.km), 1)} />
              <Tile label="למשלוח" value={ils(per(t.deliveries), 1)} />
            </div>
          </div>

          <div className="card px-4 py-3">
            <h2 className="eyebrow mb-1.5">פירוט</h2>
            <Row label="תשלום מהאפליקציה" value={ils(t.earnings)} />
            <Row label="טיפים באשראי" value={ils(t.tipsCard)} />
            <Row label="טיפים במזומן" value={ils(t.tipsCash)} />
            {net && (
              <>
                <Row label="עלות דלק" value={minus(fuel)} />
                <div className="mt-1 flex justify-between border-t border-line pt-2 text-sm font-semibold">
                  <span>רווח נקי</span>
                  <span className="num text-money">{ils(value)}</span>
                </div>
                {netMissingVehicle(money) && (
                  <p className="mt-1 text-[11px] text-pause">
                    כדי לחשב דלק, הגדירו צריכת דלק ב<Link href="/account" className="underline">חשבון</Link>.
                  </p>
                )}
              </>
            )}
          </div>

          {period !== "day" && (
            <div className="card p-4">
              <h2 className="eyebrow mb-2">{net ? "רווח נקי לפי יום" : "הכנסה לפי יום"}</h2>
              <DailyBars data={dailyIncome(visible, from, to, (s) => shiftValue(s, money))} compact={period === "month"} />
            </div>
          )}

          {breakdown.length > 0 && (
            <div className="card p-4">
              <h2 className="eyebrow mb-3">לפי אפליקציה</h2>
              <div className="flex flex-col gap-3.5">
                {breakdown.map((b) => (
                  <div key={b.app.id}>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: b.app.color ?? "#9ca3af" }} />
                        {b.app.name}
                      </span>
                      <span className="num text-sm font-semibold">
                        {ils(b.income)} <span className="text-xs font-normal text-ink-3">{Math.round(b.share * 100)}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                      <div className="h-full rounded-full" style={{ width: `${b.share * 100}%`, backgroundColor: b.app.color ?? "#9ca3af" }} />
                    </div>
                    <p className="mt-1 text-[11px] text-ink-3">
                      {num(b.deliveries)} משלוחים · {ils(b.perDelivery, 1)} למשלוח · טיפים {ils(b.tips)} · {b.shifts} משמרות
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h2 className="eyebrow mb-1.5 mt-2 px-1">משמרות</h2>
            <ul className="card flex flex-col divide-y divide-line overflow-hidden">
              {visible.map((s) => {
                const names = s.entries.map((e) => apps.find((a) => a.id === e.app_id)?.name).filter(Boolean).join(" + ");
                return (
                  <li key={s.id}>
                    <Link href={`/shift/new?id=${s.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 active:bg-ink/[0.03]">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex flex-col gap-0.5">
                          {s.entries.map((e) => (
                            <span
                              key={e.app_id}
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: apps.find((a) => a.id === e.app_id)?.color ?? "#9ca3af" }}
                            />
                          ))}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {new Date(s.started_at).toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" })}
                            {names ? <span className="font-normal text-ink-3"> · {names}</span> : null}
                          </span>
                          <span className="block text-[11px] text-ink-3">
                            {num(shiftHours(s), 1)} שעות · {num(s.km, 1)} ק״מ · {shiftDeliveries(s)} משלוחים
                          </span>
                        </span>
                      </span>
                      <span className="num shrink-0 font-semibold">{ils(shiftValue(s, money))}</span>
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
    <div className="text-center">
      <p className="num text-lg font-semibold leading-tight">{value}</p>
      <p className="text-[11px] text-ink-3">{label}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-1 text-sm">
      <span className="text-ink-2">{label}</span>
      <span className="num font-medium">{value}</span>
    </div>
  );
}

/** "−₪36" that stays in this order inside Hebrew text. */
const minus = (v: number) => `\u2066−${ils(v)}\u2069`;
