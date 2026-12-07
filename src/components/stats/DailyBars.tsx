"use client";

import { useState } from "react";
import { ils } from "@/lib/stats";

/** Single-series bar chart of income per day. Tap a bar to see its value. */
export default function DailyBars({ data, compact }: { data: { date: Date; income: number }[]; compact?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.income));
  const sel = active != null ? data[active] : null;
  const best = data.reduce((b, d, i) => (d.income > data[b].income ? i : b), 0);

  return (
    <div>
      <p className="mb-2 h-5 text-sm text-gray-700">
        {sel
          ? `${sel.date.toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" })}: ${ils(sel.income)}`
          : data[best].income > 0
            ? `היום הכי טוב: ${data[best].date.toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" })} · ${ils(data[best].income)}`
            : ""}
      </p>
      <div className="flex h-32 items-end gap-[2px] border-b border-gray-200" role="img" aria-label="הכנסה לפי יום">
        {data.map((d, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setActive(active === i ? null : i)}
            className="flex h-full flex-1 items-end"
            aria-label={`${d.date.toLocaleDateString("he-IL")}: ${ils(d.income)}`}
          >
            <span
              className={`w-full rounded-t-[4px] ${active === i ? "bg-sky-800" : "bg-sky-500"}`}
              style={{ height: `${(d.income / max) * 100}%`, minHeight: d.income > 0 ? 2 : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-center text-[10px] text-gray-500">
        {data.map((d, i) => (
          <span key={i} className="flex-1">
            {compact
              ? d.date.getDate() % 5 === 1 ? d.date.getDate() : ""
              : d.date.toLocaleDateString("he-IL", { weekday: "narrow" })}
          </span>
        ))}
      </div>
    </div>
  );
}
