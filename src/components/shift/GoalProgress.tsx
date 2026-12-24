"use client";

import { useEffect, useState } from "react";
import { listShifts } from "@/lib/shifts";
import { loadMoney, shiftValue, type Prefs } from "@/lib/prefs";
import { ils, periodRange } from "@/lib/stats";

const LABEL = { day: "היום", week: "השבוע", month: "החודש" } as const;

/** Home screen: progress toward the goal set in the account page. Hidden when no goal. */
export default function GoalProgress() {
  const [state, setState] = useState<{ prefs: Prefs; done: number; net: boolean } | null>(null);

  useEffect(() => {
    (async () => {
      // Goal period is only known after the profile loads; fetch a range that covers
      // day, week and month at the same time, so it's one round trip instead of two.
      const now = new Date();
      const ranges = (["day", "week", "month"] as const).map((p) => periodRange(now, p));
      const from = new Date(Math.min(...ranges.map(([f]) => f.getTime())));
      const to = new Date(Math.max(...ranges.map(([, t]) => t.getTime())));
      const [money, all] = await Promise.all([loadMoney(), listShifts(from, to)]);
      if (!money.prefs.goal_amount) return;
      const [pf, pt] = periodRange(now, money.prefs.goal_period);
      const shifts = all.filter((s) => new Date(s.started_at) >= pf && new Date(s.started_at) < pt);
      setState({ prefs: money.prefs, net: money.net, done: shifts.reduce((a, s) => a + shiftValue(s, money), 0) });
    })().catch(() => {});
  }, []);

  if (!state || !state.prefs.goal_amount) return null;
  const goal = state.prefs.goal_amount;
  const pct = Math.max(0, Math.min(1, state.done / goal));
  const left = goal - state.done;

  return (
    <section className="card mt-3 px-4 py-3" aria-label="יעד">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">
          יעד {LABEL[state.prefs.goal_period]}
          {state.net ? " · נקי" : ""}
        </p>
        <p className="num text-sm">
          <span className="font-semibold text-money">{ils(state.done)}</span>
          <span className="text-ink-3"> / {ils(goal)}</span>
        </p>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-ink/[0.06]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={Math.round(state.done)}
      >
        <div className="h-full rounded-full bg-money transition-[width] duration-700" style={{ width: `${pct * 100}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-ink-3">
        {left > 0 ? `עוד ${ils(left)} ליעד (${Math.round(pct * 100)}%)` : "הגעתם ליעד 🎉"}
      </p>
    </section>
  );
}
