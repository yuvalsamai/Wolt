// Pure helpers for income statistics. No Supabase here, so it is easy to test.

import type { AppEntry, DeliveryApp, Shift } from "@/lib/shift-types";

export type Period = "day" | "week" | "month";

export type Totals = {
  shifts: number;
  hours: number;
  km: number;
  deliveries: number;
  earnings: number;
  tipsCard: number;
  tipsCash: number;
  income: number; // earnings + tips
  perHour: number | null;
  perKm: number | null;
  perDelivery: number | null;
};

/** Worked hours: from start to end, minus pauses. */
export function shiftHours(s: Shift): number {
  if (!s.ended_at) return 0;
  const ms = new Date(s.ended_at).getTime() - new Date(s.started_at).getTime() - (s.paused_seconds ?? 0) * 1000;
  return Math.max(0, ms / 3_600_000);
}

/** Worked milliseconds of a running shift at time `now` (pauses excluded). */
export function workedMs(s: Shift, now: number): number {
  const openPause = s.paused_at ? now - new Date(s.paused_at).getTime() : 0;
  return Math.max(0, now - new Date(s.started_at).getTime() - (s.paused_seconds ?? 0) * 1000 - openPause);
}

const entryIncome = (e: AppEntry) => e.earnings + e.tips_card + e.tips_cash;

export function shiftIncome(s: Shift): number {
  return s.entries.reduce((a, e) => a + entryIncome(e), 0);
}

export function shiftDeliveries(s: Shift): number {
  return s.entries.reduce((a, e) => a + e.deliveries, 0);
}

export function totals(shifts: Shift[]): Totals {
  const t = { hours: 0, km: 0, deliveries: 0, earnings: 0, tipsCard: 0, tipsCash: 0 };
  for (const s of shifts) {
    t.hours += shiftHours(s);
    t.km += s.km;
    for (const e of s.entries) {
      t.deliveries += e.deliveries;
      t.earnings += e.earnings;
      t.tipsCard += e.tips_card;
      t.tipsCash += e.tips_cash;
    }
  }
  const income = t.earnings + t.tipsCard + t.tipsCash;
  return {
    ...t,
    shifts: shifts.length,
    income,
    perHour: t.hours > 0 ? income / t.hours : null,
    perKm: t.km > 0 ? income / t.km : null,
    perDelivery: t.deliveries > 0 ? income / t.deliveries : null,
  };
}

/** Start of the period containing `d`. Weeks start on Sunday (Israel). */
export function periodStart(d: Date, p: Period): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (p === "week") x.setDate(x.getDate() - x.getDay());
  if (p === "month") x.setDate(1);
  return x;
}

export function shiftPeriod(start: Date, p: Period, by: number): Date {
  const x = new Date(start);
  if (p === "day") x.setDate(x.getDate() + by);
  if (p === "week") x.setDate(x.getDate() + 7 * by);
  if (p === "month") x.setMonth(x.getMonth() + by);
  return x;
}

export function periodRange(d: Date, p: Period): [Date, Date] {
  const from = periodStart(d, p);
  return [from, shiftPeriod(from, p, 1)];
}

export function periodLabel(from: Date, p: Period): string {
  if (p === "day")
    return from.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" });
  if (p === "month") return from.toLocaleDateString("he-IL", { month: "long", year: "numeric" });
  const to = shiftPeriod(from, "week", 1);
  to.setDate(to.getDate() - 1);
  const f = (x: Date) => x.toLocaleDateString("he-IL", { day: "numeric", month: "numeric" });
  return `${f(from)} – ${f(to)}`;
}

export type AppBreakdown = {
  app: DeliveryApp;
  shifts: number;
  deliveries: number;
  earnings: number;
  tips: number;
  income: number;
  perDelivery: number | null;
  share: number; // 0..1 of all income in the period
};

/** Income per app. Hours and km belong to the whole shift, so they are not split per app. */
export function byApp(shifts: Shift[], apps: DeliveryApp[]): AppBreakdown[] {
  const map = new Map<string, AppBreakdown>();
  let all = 0;
  for (const s of shifts) {
    for (const e of s.entries) {
      const app = apps.find((a) => a.id === e.app_id) ?? { id: e.app_id, name: "אפליקציה", color: "#9ca3af" };
      const b = map.get(e.app_id) ?? { app, shifts: 0, deliveries: 0, earnings: 0, tips: 0, income: 0, perDelivery: null, share: 0 };
      b.shifts += 1;
      b.deliveries += e.deliveries;
      b.earnings += e.earnings;
      b.tips += e.tips_card + e.tips_cash;
      b.income += entryIncome(e);
      all += entryIncome(e);
      map.set(e.app_id, b);
    }
  }
  return [...map.values()]
    .map((b) => ({ ...b, perDelivery: b.deliveries > 0 ? b.income / b.deliveries : null, share: all > 0 ? b.income / all : 0 }))
    .sort((a, b) => b.income - a.income);
}

/** Income per day inside [from, to), for the bar chart (week/month views). */
export function dailyIncome(
  shifts: Shift[],
  from: Date,
  to: Date,
  value: (s: Shift) => number = shiftIncome, // e.g. net profit
): { date: Date; income: number }[] {
  const days: { date: Date; income: number }[] = [];
  for (let d = new Date(from); d < to; d.setDate(d.getDate() + 1)) days.push({ date: new Date(d), income: 0 });
  for (const s of shifts) {
    const sd = new Date(s.started_at);
    const day = days.find(
      (x) => x.date.getFullYear() === sd.getFullYear() && x.date.getMonth() === sd.getMonth() && x.date.getDate() === sd.getDate(),
    );
    if (day) day.income += value(s);
  }
  return days;
}

export const ils = (v: number | null, digits = 0) =>
  v == null
    ? "—"
    : "₪" + v.toLocaleString("he-IL", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const num = (v: number, digits = 0) =>
  v.toLocaleString("he-IL", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
