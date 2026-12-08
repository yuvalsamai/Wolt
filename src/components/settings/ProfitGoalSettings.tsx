"use client";

import { useEffect, useState } from "react";
import { DEFAULT_PREFS, loadMoney, savePrefs, type Prefs } from "@/lib/prefs";
import type { Period } from "@/lib/stats";

const PERIODS: { id: Period; label: string }[] = [
  { id: "day", label: "יומי" },
  { id: "week", label: "שבועי" },
  { id: "month", label: "חודשי" },
];

/** Account page: net profit switch + income goal. */
export function ProfitGoalSettings() {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [goal, setGoal] = useState("");
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">("loading");

  useEffect(() => {
    loadMoney()
      .then(({ prefs: p }) => {
        setPrefs(p);
        setGoal(p.goal_amount?.toString() ?? "");
        setStatus("idle");
      })
      .catch(() => setStatus("error"));
  }, []);

  async function toggleNet() {
    const next = !prefs.show_net_profit;
    setPrefs((p) => ({ ...p, show_net_profit: next }));
    try {
      await savePrefs({ show_net_profit: next });
    } catch {
      setPrefs((p) => ({ ...p, show_net_profit: !next }));
      setStatus("error");
    }
  }

  async function saveGoal() {
    const v = goal.trim() === "" ? null : Math.round(Number(goal));
    if (v != null && !(v > 0)) {
      setStatus("error");
      return;
    }
    setStatus("saving");
    try {
      await savePrefs({ goal_amount: v, goal_period: prefs.goal_period });
      setPrefs((p) => ({ ...p, goal_amount: v }));
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="card divide-y divide-line">
      {/* net profit */}
      <div className="flex items-center justify-between gap-4 p-4">
        <div>
          <p className="font-display font-semibold">רווח נקי</p>
          <p className="mt-1 text-xs text-ink-3">מוריד את עלות הדלק מההכנסה בסטטיסטיקה, ביעד ובייצוא.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.show_net_profit}
          aria-label="רווח נקי"
          disabled={status === "loading"}
          onClick={toggleNet}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
            prefs.show_net_profit ? "bg-money" : "bg-ink/15"
          }`}
        >
          <span
            className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${
              prefs.show_net_profit ? "start-[22px]" : "start-0.5"
            }`}
          />
        </button>
      </div>

      {/* goal */}
      <div className="space-y-3 p-4">
        <div>
          <p className="font-display font-semibold">יעד הכנסה</p>
          <p className="mt-1 text-xs text-ink-3">כשיש יעד, יופיע פס התקדמות במסך הבית. ריק = בלי יעד.</p>
        </div>
        <div className="segmented">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={prefs.goal_period === p.id}
              onClick={() => {
                setPrefs((x) => ({ ...x, goal_period: p.id }));
                setStatus("idle");
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <label className="relative flex-1">
            <span className="sr-only">סכום היעד</span>
            <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-ink-3">₪</span>
            <input
              inputMode="numeric"
              value={goal}
              onChange={(e) => {
                setGoal(e.target.value);
                setStatus("idle");
              }}
              placeholder={prefs.goal_period === "day" ? "500" : prefs.goal_period === "week" ? "3000" : "12000"}
              className="input num ps-8"
            />
          </label>
          <button
            type="button"
            onClick={saveGoal}
            disabled={status === "saving" || status === "loading"}
            className="btn-primary h-11 w-24"
          >
            {status === "saving" ? "שומר…" : status === "saved" ? "נשמר ✓" : "שמירה"}
          </button>
        </div>
        {status === "error" ? <p className="text-sm text-red-600">משהו לא הסתדר. נסו שוב.</p> : null}
      </div>
    </section>
  );
}
