"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { endShift, getActiveShift, listApps, pauseShift, resumeShift, saveShift, startShift } from "@/lib/shifts";
import { formatDuration, ils, num, shiftDeliveries, shiftHours, shiftIncome, workedMs } from "@/lib/stats";
import ShiftForm from "./ShiftForm";
import { errorMessage } from "@/lib/errors";
import { ClockSkeleton } from "@/components/skeleton";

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
  const [saved, setSaved] = useState<Shift | null>(null); // the shift just saved, for the summary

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
        if (autoStart) router.replace("/");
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
    return <ClockSkeleton />;
  }

  if (mode === "finishing" && shift) {
    return (
      <div className="flex flex-col gap-4">
        <div className="px-1">
          <h1 className="font-display text-2xl font-semibold">סיימתם משמרת 👏</h1>
          <p className="mt-0.5 text-sm text-ink-2">רושמים כמה נכנס, ואפשר לתקן את השעות אם צריך.</p>
          {shift.paused_seconds > 0 && (
            <p className="mt-1 text-xs text-ink-3">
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
            setSaved({ ...shift, ...row });
            setShift(null);
            setMode("saved");
          }}
        />
      </div>
    );
  }

  if (mode === "saved") {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-money-soft text-3xl text-money">✓</span>
        <p className="font-display text-xl font-semibold">המשמרת נשמרה</p>
        {saved && <SavedSummary s={saved} />}
        <div className="mt-2 flex gap-2">
          <Link href="/stats" className="btn-primary">
            לסטטיסטיקה
          </Link>
          <button onClick={() => setMode("idle")} className="btn-ghost">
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
    <div className="flex flex-col items-center gap-6 pt-2">
      {running ? (
        <div className="text-center">
          <p className="flex items-center justify-center gap-1.5 text-sm text-ink-2">
            <span className={`size-2 rounded-full ${paused ? "bg-pause" : "animate-pulse bg-money"}`} aria-hidden />
            {paused ? "בהפסקה" : "במשמרת"} · התחלתם ב-
            {new Date(running.started_at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
          </p>
          <p className={`num mt-1 text-[56px] font-semibold leading-none tracking-tight ${paused ? "text-pause" : "text-ink"}`} dir="ltr">
            {formatDuration(elapsed)}
          </p>
          {pauseTotalMin > 0 && <p className="mt-2 text-xs text-ink-3">הפסקות: {pauseTotalMin} דק׳ (לא נספרות)</p>}
        </div>
      ) : (
        <div className="text-center">
          <h1 className="font-display text-2xl font-semibold">מוכנים לצאת לדרך?</h1>
          <p className="mt-0.5 text-sm text-ink-2">לחיצה אחת והשעון רץ</p>
        </div>
      )}

      {running ? (
        <PressButton
          disabled={busy}
          color={paused ? "#e08a00" : "#0c8f5f"}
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
          className="flex size-40 flex-col items-center justify-center rounded-full bg-brand text-ink shadow-[0_18px_40px_-14px_rgb(62_224_90/0.8)] ring-8 ring-brand/15 transition active:scale-95 disabled:opacity-60"
          aria-label="התחלת משמרת"
        >
          <svg viewBox="0 0 24 24" className="size-9" fill="currentColor" aria-hidden>
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
          </svg>
          <span className="mt-1.5 font-display text-lg font-semibold">התחלת משמרת</span>
        </button>
      )}

      {/* the apps this shift covers (chosen in the account page) */}
      <div className="flex flex-col items-center gap-2">
        <p className="eyebrow">{running ? "עובדים עכשיו עם" : "המשמרת תכלול את"}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {apps.map((a) => (
            <span key={a.id} className="flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-xs font-medium">
              <span className="size-2 rounded-full" style={{ backgroundColor: a.color ?? "#9ca3af" }} />
              {a.name}
            </span>
          ))}
          {apps.length === 0 && <span className="text-sm text-amber-700">לא נבחרו אפליקציות</span>}
        </div>
        <Link href="/account" className="text-xs text-ink-3 underline underline-offset-4">
          שינוי האפליקציות שלי
        </Link>
      </div>

      {error && <p className="w-full rounded-xl bg-red-50 p-3 text-center text-sm text-red-700">{error}</p>}

      {!running && (
        <Link href="/shift/new" className="card flex w-full items-center justify-between px-4 py-3 text-sm">
          <span>
            <span className="block font-medium">שכחתם להפעיל?</span>
            <span className="block text-xs text-ink-3">הוספת משמרת שכבר עשיתם</span>
          </span>
          <span className="text-ink-3" aria-hidden>‹</span>
        </Link>
      )}
    </div>
  );
}

/** What the courier just earned: the first thing they want to see after a shift. */
function SavedSummary({ s }: { s: Shift }) {
  const income = shiftIncome(s);
  const hours = shiftHours(s);
  if (income <= 0) return <p className="text-sm text-ink-2">אפשר להוסיף את הסכומים אחר כך מהסטטיסטיקה.</p>;
  return (
    <div className="card mt-1 w-full max-w-xs p-4">
      <p className="num text-[34px] font-semibold leading-none text-money">{ils(income)}</p>
      <p className="mt-2 text-xs text-ink-2">
        {num(hours, 1)} שעות · {shiftDeliveries(s)} משלוחים{s.km ? ` · ${num(s.km, 1)} ק״מ` : ""}
      </p>
      <div className="mt-3 grid grid-cols-2 border-t border-line pt-3 [&>*+*]:border-s [&>*+*]:border-line">
        <div>
          <p className="num font-semibold">{ils(hours > 0 ? income / hours : null)}</p>
          <p className="text-[11px] text-ink-3">לשעה</p>
        </div>
        <div>
          <p className="num font-semibold">{ils(s.km > 0 ? income / s.km : null, 1)}</p>
          <p className="text-[11px] text-ink-3">לק״מ</p>
        </div>
      </div>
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
    <div className="flex flex-col items-center gap-4">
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
        className="relative flex size-40 touch-none select-none flex-col items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 disabled:opacity-60"
        style={{ backgroundColor: color, boxShadow: `0 18px 40px -14px ${color}b3, 0 0 0 8px ${color}1a`, WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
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
        <span className="text-3xl leading-none">{icon}</span>
        <span className="mt-2 font-display text-lg font-semibold">{label}</span>
      </button>
      <p
        className={`flex items-center gap-2 rounded-full px-4 py-2 text-base font-semibold transition-colors ${
          holding ? "bg-red-50 text-red-600" : "bg-ink/[0.06] text-ink"
        }`}
        aria-live="polite"
      >
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.7L4.2 15a1.6 1.6 0 0 1 2.6-1.8L9 15" />
        </svg>
        {holding ? "ממשיכים להחזיק… מסיים משמרת" : hint}
      </p>
    </div>
  );
}
