"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { endShift, getActiveShift, listApps, startShift, updateShift } from "@/lib/shifts";
import { formatDuration } from "@/lib/stats";
import AppPicker from "./AppPicker";
import ShiftForm from "./ShiftForm";

type Mode = "loading" | "idle" | "running" | "finishing" | "saved";

export default function ShiftClock() {
  const [mode, setMode] = useState<Mode>("loading");
  const [apps, setApps] = useState<DeliveryApp[]>([]);
  const [appId, setAppId] = useState<string | null>(null);
  const [shift, setShift] = useState<Shift | null>(null);
  const [now, setNow] = useState(0); // set on the client, avoids prerender time access
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [a, active] = await Promise.all([listApps(), getActiveShift()]);
        setApps(a);
        setAppId(active?.app_id ?? a[0]?.id ?? null);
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
      const s = await startShift(appId);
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
            await updateShift(shift.id, row);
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
  const currentApp = apps.find((a) => a.id === (running ? shift.app_id : appId));
  const color = currentApp?.color ?? "#0284c7";

  return (
    <div className="flex flex-col items-center gap-8 pt-4">
      {running ? (
        <div className="text-center">
          <p className="text-gray-500">
            במשמרת ב<span className="font-semibold" style={{ color }}>{currentApp?.name ?? "…"}</span> מאז{" "}
            {new Date(shift.started_at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
          </p>
          <p className="mt-2 font-mono text-5xl font-bold tabular-nums text-gray-900" dir="ltr">
            {formatDuration(elapsed)}
          </p>
        </div>
      ) : (
        <div className="w-full">
          <p className="mb-2 text-center text-sm font-semibold text-gray-500">באיזו אפליקציה עובדים היום?</p>
          <div className="flex justify-center">
            <AppPicker apps={apps} value={appId} onChange={setAppId} />
          </div>
        </div>
      )}

      <button
        onClick={running ? onStop : onStart}
        disabled={busy || (!running && !appId)}
        className="flex h-56 w-56 flex-col items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 disabled:opacity-60"
        style={{ backgroundColor: running ? "#dc2626" : color }}
        aria-label={running ? "סיום משמרת" : "התחלת משמרת"}
      >
        <span className="text-4xl">{running ? "■" : "▶"}</span>
        <span className="mt-2 text-2xl font-bold">{running ? "סיום משמרת" : "התחלת משמרת"}</span>
      </button>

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
  return e instanceof Error ? e.message : "משהו השתבש, נסה שוב";
}
