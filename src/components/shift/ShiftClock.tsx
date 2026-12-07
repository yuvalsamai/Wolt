"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { endShift, getActiveShift, listApps, saveShift, startShift } from "@/lib/shifts";
import { formatDuration } from "@/lib/stats";
import ShiftForm from "./ShiftForm";
import { errorMessage } from "@/lib/errors";

type Mode = "loading" | "idle" | "running" | "finishing" | "saved";

export default function ShiftClock() {
  const [mode, setMode] = useState<Mode>("loading");
  const [apps, setApps] = useState<DeliveryApp[]>([]);
  const [shift, setShift] = useState<Shift | null>(null);
  const [now, setNow] = useState(0); // set on the client, avoids prerender time access
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [a, active] = await Promise.all([listApps(), getActiveShift()]);
        setApps(a);
        setShift(active);
        setNow(Date.now());
        setMode(active ? "running" : "idle");
      } catch (e) {
        setError(msg(e));
        setMode("idle");
      }
    })();
  }, []);

  useEffect(() => {
    if (mode !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mode]);

  async function onStart() {
    setBusy(true);
    setError(null);
    try {
      const s = await startShift();
      setShift(s);
      setNow(Date.now());
      setMode("running");
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }

  async function onStop() {
    if (!shift) return;
    setBusy(true);
    setError(null);
    try {
      const s = await endShift(shift.id);
      setShift(s);
      setMode("finishing");
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }

  if (mode === "loading") {
    return <p className="py-20 text-center text-gray-400">טוען…</p>;
  }

  if (mode === "finishing" && shift) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl bg-emerald-50 p-4 text-emerald-900">
          <p className="text-lg font-bold">המשמרת הסתיימה 👏</p>
          <p className="text-sm">עכשיו נמלא כמה נתונים. אפשר לתקן את הזמנים אם צריך.</p>
        </div>
        <ShiftForm
          apps={apps}
          initial={shift}
          submitLabel="שמירת משמרת"
          onSubmit={async (row) => {
            await saveShift(shift.id, row);
            setShift(null);
            setMode("saved");
          }}
        />
      </div>
    );
  }

  if (mode === "saved") {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-5xl">✅</p>
        <p className="text-xl font-bold">המשמרת נשמרה</p>
        <div className="flex gap-3">
          <Link href="/stats" className="rounded-2xl bg-sky-600 px-6 py-3 font-bold text-white">
            לסטטיסטיקה
          </Link>
          <button onClick={() => setMode("idle")} className="rounded-2xl border border-gray-300 px-6 py-3">
            חזרה
          </button>
        </div>
      </div>
    );
  }

  const running = mode === "running" && shift;
  const elapsed = running ? now - new Date(shift.started_at).getTime() : 0;

  return (
    <div className="flex flex-col items-center gap-8 pt-4">
      {running ? (
        <div className="text-center">
          <p className="text-gray-500">
            במשמרת מאז{" "}
            {new Date(shift.started_at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
          </p>
          <p className="mt-2 font-mono text-5xl font-bold tabular-nums text-gray-900" dir="ltr">
            {formatDuration(elapsed)}
          </p>
        </div>
      ) : (
        <p className="text-center text-lg font-semibold text-gray-700">מוכנים לצאת לדרך?</p>
      )}

      <button
        onClick={running ? onStop : onStart}
        disabled={busy}
        className="flex h-56 w-56 flex-col items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 disabled:opacity-60"
        style={{ backgroundColor: running ? "#dc2626" : "#0284c7" }}
        aria-label={running ? "סיום משמרת" : "התחלת משמרת"}
      >
        <span className="text-4xl">{running ? "■" : "▶"}</span>
        <span className="mt-2 text-2xl font-bold">{running ? "סיום משמרת" : "התחלת משמרת"}</span>
      </button>

      {/* the apps this shift covers (chosen in the account page) */}
      <div className="flex flex-col items-center gap-2">
        <p className="text-sm text-gray-500">{running ? "עובדים עכשיו עם" : "המשמרת תכלול את"}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {apps.map((a) => (
            <span key={a.id} className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: a.color ?? "#9ca3af" }} />
              {a.name}
            </span>
          ))}
          {apps.length === 0 && <span className="text-sm text-amber-700">לא נבחרו אפליקציות</span>}
        </div>
        <Link href="/account" className="text-xs text-sky-700 underline underline-offset-4">
          שינוי האפליקציות שלי
        </Link>
      </div>

      {error && <p className="w-full rounded-lg bg-red-50 p-3 text-center text-red-700">{error}</p>}

      {!running && (
        <Link href="/shift/new" className="text-sky-700 underline underline-offset-4">
          שכחתי להפעיל? הוספת משמרת ידנית
        </Link>
      )}
    </div>
  );
}

function msg(e: unknown) {
  return errorMessage(e);
}
