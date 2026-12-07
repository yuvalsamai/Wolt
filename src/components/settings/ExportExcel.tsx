"use client";

import { useEffect, useState } from "react";
import { listAllApps, listShifts } from "@/lib/shifts";
import { loadMoney, shiftFuel } from "@/lib/prefs";
import { shiftDeliveries, shiftHours, shiftIncome } from "@/lib/stats";
import { errorMessage } from "@/lib/errors";

const day = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Account page: download shifts in a date range as an .xlsx file. */
export function ExportExcel() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "empty" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    // default: this month so far
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFrom(day(new Date(now.getFullYear(), now.getMonth(), 1)));
    setTo(day(now));
  }, []);

  async function run() {
    if (!from || !to || from > to) {
      setStatus("error");
      setError("בחרו טווח תאריכים תקין");
      return;
    }
    setStatus("busy");
    setError(null);
    try {
      const start = new Date(from + "T00:00:00");
      const end = new Date(to + "T00:00:00");
      end.setDate(end.getDate() + 1);
      const [shifts, apps, money, { default: writeXlsxFile }] = await Promise.all([
        listShifts(start, end),
        listAllApps(),
        loadMoney(),
        import("write-excel-file/browser"),
      ]);
      if (!shifts.length) {
        setStatus("empty");
        return;
      }
      shifts.sort((a, b) => a.started_at.localeCompare(b.started_at));
      // only apps that appear in the range, in the user's order
      const used = apps.filter((a) => shifts.some((s) => s.entries.some((e) => e.app_id === a.id)));
      const hasFuel = shifts.some((s) => shiftFuel(s, money) > 0);

      const bold = { fontWeight: "bold" as const };
      const header = [
        "תאריך",
        "התחלה",
        "סיום",
        "שעות",
        "ק״מ",
        "משלוחים",
        ...used.flatMap((a) => [`${a.name} תשלום`, `${a.name} טיפ אשראי`, `${a.name} טיפ מזומן`]),
        "סה״כ הכנסה",
        ...(hasFuel ? ["דלק", "רווח נקי"] : []),
        "₪ לשעה",
        "₪ לק״מ",
      ].map((value) => ({ value, ...bold }));

      const time = (iso: string | null) =>
        iso ? new Date(iso).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }) : "";
      const sum = { hours: 0, km: 0, del: 0, income: 0, fuel: 0, apps: used.map(() => [0, 0, 0]) };

      const rows = shifts.map((s) => {
        const hours = round2(shiftHours(s));
        const income = shiftIncome(s);
        const fuel = shiftFuel(s, money);
        const val = hasFuel ? income - fuel : income;
        sum.hours += hours;
        sum.km += s.km;
        sum.del += shiftDeliveries(s);
        sum.income += income;
        sum.fuel += fuel;
        const perApp = used.flatMap((a, i) => {
          const e = s.entries.find((x) => x.app_id === a.id);
          const v = [e?.earnings ?? 0, e?.tips_card ?? 0, e?.tips_cash ?? 0];
          v.forEach((x, j) => (sum.apps[i][j] += x));
          return v;
        });
        return [
          { value: new Date(s.started_at), type: Date, format: "dd/mm/yyyy" },
          time(s.started_at),
          time(s.ended_at),
          hours,
          s.km,
          shiftDeliveries(s),
          ...perApp,
          income,
          ...(hasFuel ? [round2(fuel), round2(income - fuel)] : []),
          hours > 0 ? round2(val / hours) : null,
          s.km > 0 ? round2(val / s.km) : null,
        ];
      });

      const sumVal = hasFuel ? sum.income - sum.fuel : sum.income;
      const total = [
        "סה״כ",
        "",
        "",
        round2(sum.hours),
        round2(sum.km),
        sum.del,
        ...sum.apps.flat(),
        round2(sum.income),
        ...(hasFuel ? [round2(sum.fuel), round2(sumVal)] : []),
        sum.hours > 0 ? round2(sumVal / sum.hours) : null,
        sum.km > 0 ? round2(sumVal / sum.km) : null,
      ].map((value) => ({ value, ...bold }));

      const blob = await writeXlsxFile([header, ...rows, total] as never, {
        sheet: "משמרות",
        rightToLeft: true,
        stickyRowsCount: 1,
        columns: header.map((_, i) => ({ width: i === 0 ? 12 : i < 6 ? 9 : 14 })),
      }).toBlob();
      // own download link: keeps the file name on every browser
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `shifts_${from}_${to}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("idle");
    } catch (e) {
      setStatus("error");
      setError(errorMessage(e, "הייצוא נכשל"));
    }
  }

  return (
    <section className="card space-y-3 p-4">
      <div>
        <p className="font-display font-semibold">ייצוא לאקסל</p>
        <p className="mt-1 text-xs text-ink-3">כל המשמרות בטווח: שעות, ק״מ, משלוחים, תשלום וטיפים לכל אפליקציה.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="field-label">מתאריך</span>
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="input num mt-1" />
        </label>
        <label className="block">
          <span className="field-label">עד תאריך</span>
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="input num mt-1" />
        </label>
      </div>
      <button type="button" onClick={run} disabled={status === "busy"} className="btn-ghost h-11 w-full gap-2">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />
        </svg>
        {status === "busy" ? "מכין קובץ…" : "הורדת קובץ אקסל"}
      </button>
      {status === "empty" && <p className="text-sm text-ink-2">אין משמרות בטווח הזה.</p>}
      {status === "error" && error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
