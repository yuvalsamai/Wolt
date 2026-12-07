"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { endShift, getActiveShift, listApps, pauseShift, resumeShift, saveShift, startShift } from "@/lib/shifts";
import { formatDuration, workedMs } from "@/lib/stats";
import ShiftForm from "./ShiftForm";
import { errorMessage } from "@/lib/errors";

type Mode = "loading" | "idle" | "running" | "finishing" | "saved";

const LONG_PRESS_MS = 1000;

export default function ShiftClock() {
  const router = useRouter();
  const autoStart = useSearchParams().get("start") === "1"; // from the home button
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
        setNow(Date.now());
        if (active) {
          setShift(active);
          setMode("running");
        } else if (autoStart) {
          // "התחלת משמרת" on the home page starts right away, no second tap
          setShift(await startShift());
          setNow(Date.now());
          setMode("running");
        } else {
          setMode("idle");
        }
        if (autoStart) router.replace("/shift");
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

  async function onTogglePause() {
    if (!shift) return;
    setBusy(true);
    setError(null);
    try {
      const s = shift.paused_at ? await resumeShift(shift) : await pauseShift(shift);
      setShift(s);
      setNow(Date.now());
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
      const s = await endShift(shift);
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
          {shift.paused_seconds > 0 && (
            <p className="mt-1 text-sm">
              נרשמו {Math.round(shift.paused_seconds / 60)} דק׳ הפסקה, והן לא נספרות בזמן העבודה.
            </p>
          )}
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

  const running = mode === "running" && shift ? shift : null;
  const paused = !!running?.paused_at;
  const elapsed = running ? workedMs(running, now) : 0;
  const pauseTotalMin = running
    ? Math.round(((running.paused_seconds ?? 0) * 1000 + (paused ? now - new Date(running.paused_at!).getTime() : 0)) / 60000)
    : 0;

  return (
    <div className="flex flex-col items-center gap-8 pt-4">
      {running ? (
        <div className="text-center">
          <p className="text-gray-500">
            {paused ? "בהפסקה" : "במשמרת"} · התחלתם ב-
            {new Date(running.started_at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
          </p>
          <p className={`mt-2 font-mono text-5xl font-bold tabular-nums ${paused ? "text-amber-600" : "text-gray-900"}`} dir="ltr">
            {formatDuration(elapsed)}
          </p>
          {pauseTotalMin > 0 && <p className="mt-1 text-sm text-gray-500">הפסקות: {pauseTotalMin} דק׳ (לא נספרות)</p>}
        </div>
      ) : (
        <p className="text-center text-lg font-semibold text-gray-700">מוכנים לצאת לדרך?</p>
      )}

      {running ? (
        <PressButton
          disabled={busy}
          color={paused ? "#d97706" : "#16a34a"}
          onTap={onTogglePause}
          onLongPress={onStop}
          label={paused ? "המשך" : "הפסקה"}
          icon={paused ? "▶" : "❚❚"}
          hint="לחיצה ארוכה לסיום משמרת"
        />
      ) : (
        <button
          onClick={onStart}
          disabled={busy}
          className="flex h-56 w-56 flex-col items-center justify-center rounded-full bg-sky-600 text-white shadow-xl transition active:scale-95 disabled:opacity-60"
          aria-label="התחלת משמרת"
        >
          <span className="text-4xl">▶</span>
          <span className="mt-2 text-2xl font-bold">התחלת משמרת</span>
        </button>
      )}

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

/**
 * Round button: a tap calls onTap, holding it for LONG_PRESS_MS calls onLongPress.
 * A ring fills up while holding so it's clear what is about to happen.
 */
function PressButton({
  onTap,
  onLongPress,
  label,
  icon,
  hint,
  color,
  disabled,
}: {
  onTap: () => void;
  onLongPress: () => void;
  label: string;
  icon: string;
  hint: string;
  color: string;
  disabled?: boolean;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const [holding, setHolding] = useState(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };

  function down(e: React.PointerEvent) {
    if (disabled) return;
    e.preventDefault();
    fired.current = false;
    setHolding(true);
    timer.current = setTimeout(() => {
      fired.current = true;
      setHolding(false);
      if (navigator.vibrate) navigator.vibrate(60);
      onLongPress();
    }, LONG_PRESS_MS);
  }

  function up() {
    const wasHolding = timer.current !== null;
    cancel();
    if (wasHolding && !fired.current) onTap();
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        disabled={disabled}
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onTap();
          }
        }}
        className="relative flex h-56 w-56 touch-none select-none flex-col items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 disabled:opacity-60"
        style={{ backgroundColor: color, WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
        aria-label={`${label}. ${hint}`}
      >
        {/* fills up while holding */}
        <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden>
          <circle
            cx="50"
            cy="50"
            r="48"
            fill="none"
            stroke="#dc2626"
            strokeWidth="4"
            strokeDasharray="301.6"
            strokeDashoffset={holding ? 0 : 301.6}
            style={{ transition: holding ? `stroke-dashoffset ${LONG_PRESS_MS}ms linear` : "none" }}
          />
        </svg>
        <span className="text-4xl">{icon}</span>
        <span className="mt-2 text-2xl font-bold">{label}</span>
      </button>
      <p className="text-sm text-gray-500">{holding ? "ממשיכים להחזיק… מסיים משמרת" : hint}</p>
    </div>
  );
}
