"use client";

import { useState } from "react";
import type { AppEntry, DeliveryApp, Shift, ShiftInput } from "@/lib/shift-types";
import { errorMessage } from "@/lib/errors";
import type { ScreenshotData } from "@/lib/screenshot-ocr";
import ScreenshotFill from "./ScreenshotFill";

type Props = {
  apps: DeliveryApp[]; // apps the user works with
  allApps?: DeliveryApp[]; // to show apps of old shifts that were turned off since
  initial?: Partial<Shift>;
  submitLabel?: string;
  onSubmit: (row: ShiftInput) => Promise<void>;
  onCancel?: () => void;
};

type EntryDraft = { app_id: string; deliveries: string; earnings: string; tips_card: string; tips_cash: string };

const pad = (x: number) => String(x).padStart(2, "0");
const toDate = (iso?: string | null) => {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const toTime = (iso?: string | null, fallback = "") => {
  if (!iso) return fallback;
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const numStr = (v?: number | null) => (v ? String(v) : "");
const parseNum = (v: string) => {
  const x = parseFloat(v.replace(",", "."));
  return isFinite(x) && x > 0 ? x : 0;
};
const draftIncome = (e: EntryDraft) => parseNum(e.earnings) + parseNum(e.tips_card) + parseNum(e.tips_cash);

export default function ShiftForm({ apps, allApps, initial, submitLabel = "שמירה", onSubmit, onCancel }: Props) {
  // One card per app the user works with, plus apps already recorded on this shift.
  const [entries, setEntries] = useState<EntryDraft[]>(() => {
    const ids = [...new Set([...apps.map((a) => a.id), ...(initial?.entries ?? []).map((e) => e.app_id)])];
    return ids.map((id) => {
      const e = initial?.entries?.find((x) => x.app_id === id);
      return {
        app_id: id,
        deliveries: numStr(e?.deliveries),
        earnings: numStr(e?.earnings),
        tips_card: numStr(e?.tips_card),
        tips_cash: numStr(e?.tips_cash),
      };
    });
  });
  const [date, setDate] = useState(toDate(initial?.started_at));
  const [start, setStart] = useState(toTime(initial?.started_at, "12:00"));
  const [end, setEnd] = useState(toTime(initial?.ended_at, "16:00"));
  const [km, setKm] = useState(numStr(initial?.km));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notices, setNotices] = useState<Record<string, string[]>>({});

  /** Prefill one app card (and km, if still empty) from a read screenshot. The user checks before saving. */
  function fillFromScreenshot(i: number, d: ScreenshotData) {
    const tips = d.tips ?? null;
    const earnings = d.earnings ?? (d.total != null ? d.total - (tips ?? 0) : null);
    const s = (v: number | null) => (v != null && v > 0 ? String(Math.round(v * 100) / 100) : undefined);
    setEntries((list) =>
      list.map((e, j) =>
        j !== i
          ? e
          : {
              ...e,
              deliveries: s(d.deliveries) ?? e.deliveries,
              earnings: s(earnings) ?? e.earnings,
              tips_card: s(tips) ?? e.tips_card,
            },
      ),
    );
    const notes = ["מולא מצילום המסך. בדקו שהמספרים נכונים לפני השמירה, הקריאה לא תמיד מדויקת."];
    if (d.km != null && d.km > 0) {
      if (!km) setKm(String(d.km));
      else if (parseNum(km) !== d.km) notes.push(`בצילום ${d.km} ק״מ, אבל כבר רשום ${km} ק״מ ולא שינינו.`);
    } else {
      // e.g. תן ביס: its earnings screen has no distance
      notes.push("בצילום הזה לא רשומים קילומטרים. הזינו את הק״מ של המשמרת ידנית.");
    }
    if (d.date_from && d.date_to && d.date_from !== d.date_to) {
      notes.push("שימו לב: הצילום מסכם כמה ימים, לא משמרת אחת.");
    } else if (d.date_from && d.date_from !== date) {
      notes.push(`שימו לב: התאריך בצילום (${d.date_from.split("-").reverse().join(".")}) שונה מתאריך המשמרת.`);
    }
    if (tips == null) notes.push("בצילום אין שורת טיפים, אז כל הסכום נרשם כתשלום.");
    setNotices((n) => ({ ...n, [entries[i].app_id]: notes }));
  }

  const appById = (id: string) => (allApps ?? apps).find((a) => a.id === id);
  const total = entries.reduce((a, e) => a + draftIncome(e), 0);
  const setField = (i: number, k: keyof EntryDraft, v: string) =>
    setEntries((list) => list.map((e, j) => (j === i ? { ...e, [k]: v } : e)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const s = new Date(`${date}T${start}`);
    const en = new Date(`${date}T${end}`);
    if (en.getTime() === s.getTime()) {
      // a clocked shift shorter than a minute shows the same time twice: keep it, as one minute
      if (initial?.ended_at) en.setMinutes(en.getMinutes() + 1);
      else {
        setError("שעת הסיום צריכה להיות אחרי שעת ההתחלה");
        return;
      }
    }
    if (en < s) en.setDate(en.getDate() + 1); // shift crossed midnight
    if (en.getTime() - s.getTime() > 24 * 3_600_000) {
      setError("משמרת לא יכולה להיות יותר מ-24 שעות");
      return;
    }
    const out: AppEntry[] = entries.map((x) => ({
      app_id: x.app_id,
      deliveries: Math.round(parseNum(x.deliveries)),
      earnings: parseNum(x.earnings),
      tips_card: parseNum(x.tips_card),
      tips_cash: parseNum(x.tips_cash),
    }));
    setSaving(true);
    try {
      await onSubmit({
        started_at: s.toISOString(),
        ended_at: en.toISOString(),
        km: parseNum(km),
        notes: notes.trim() || null,
        entries: out,
      });
    } catch (err) {
      setError(errorMessage(err, "שמירה נכשלה, נסו שוב"));
      setSaving(false);
    }
  }

  const [showNotes, setShowNotes] = useState(!!notes);
  const today = toDate();
  const yesterday = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toDate(d.toISOString());
  })();

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {/* when */}
      <section className="card p-3.5">
        <div className="flex items-center gap-1.5">
          <DateChip active={date === today} onClick={() => setDate(today)}>
            היום
          </DateChip>
          <DateChip active={date === yesterday} onClick={() => setDate(yesterday)}>
            אתמול
          </DateChip>
          <PickerChip type="date" value={date} onChange={setDate} active={date !== today && date !== yesterday} label="תאריך אחר">
            {date !== today && date !== yesterday ? fmtDate(date) : "תאריך אחר"}
          </PickerChip>
        </div>

        <TimeRoute start={start} end={end} onStart={setStart} onEnd={setEnd} />

        <label className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="text-sm font-medium text-ink-2">קילומטרים</span>
          <span className="relative w-32">
            <input
              inputMode="decimal"
              placeholder="0"
              value={km}
              onChange={(e) => setKm(e.target.value)}
              className="input num h-10 pl-10 text-center"
            />
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-3">ק״מ</span>
          </span>
        </label>
      </section>

      {/* money per app */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="eyebrow">כמה הרווחתם בכל אפליקציה</h2>
          <span className="text-[11px] text-ink-3">אפשר להשאיר ריק</span>
        </div>
        {entries.length === 0 && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">לא נבחרו אפליקציות. אפשר לבחור אותן בעמוד החשבון.</p>
        )}
        {entries.map((e, i) => {
          const app = appById(e.app_id);
          const color = app?.color ?? "#9ca3af";
          const sum = draftIncome(e);
          return (
            <div key={e.app_id} className="card overflow-hidden">
              <div className="flex items-center gap-2 px-3.5 pb-2 pt-3">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="font-display text-[15px] font-semibold">{app?.name ?? "אפליקציה"}</span>
                <ScreenshotFill
                  onData={(d) => fillFromScreenshot(i, d)}
                  onError={(m) => setNotices((n) => ({ ...n, [e.app_id]: [m] }))}
                />
                <span className={`num ms-auto text-[15px] font-semibold ${sum > 0 ? "text-money" : "text-ink-3"}`}>₪{fmt(sum)}</span>
              </div>
              {notices[e.app_id] && (
                <ul className="mx-3.5 mb-2 space-y-0.5 rounded-lg bg-brand/8 px-3 py-2 text-xs leading-relaxed text-brand-dark">
                  {notices[e.app_id].map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-4 gap-1.5 px-3.5 pb-3.5">
                <MiniField label="תשלום" value={e.earnings} onChange={(v) => setField(i, "earnings", v)} />
                <MiniField label="טיפ אשראי" value={e.tips_card} onChange={(v) => setField(i, "tips_card", v)} />
                <MiniField label="טיפ מזומן" value={e.tips_cash} onChange={(v) => setField(i, "tips_cash", v)} />
                <MiniField label="משלוחים" value={e.deliveries} onChange={(v) => setField(i, "deliveries", v)} integer />
              </div>
            </div>
          );
        })}
      </section>

      {showNotes ? (
        <label className="flex flex-col gap-1">
          <span className="eyebrow px-1">הערות</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="input h-auto py-2" autoFocus />
        </label>
      ) : (
        <button type="button" onClick={() => setShowNotes(true)} className="self-start px-1 text-sm font-medium text-brand-dark">
          + הוספת הערה
        </button>
      )}

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {/* total + save, stays above the bottom nav */}
      <div className="bottom-above-nav sticky z-10 -mx-1 mt-1 flex items-center gap-2 rounded-2xl border border-line bg-white/95 p-2 shadow-[0_8px_30px_-12px_rgb(14_26_36/0.25)] backdrop-blur">
        <div className="px-2">
          <p className="text-[11px] leading-none text-ink-3">סה״כ</p>
          <p className="num mt-1 text-xl font-semibold leading-none text-money">₪{fmt(total)}</p>
        </div>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost ms-auto h-11 px-4">
            ביטול
          </button>
        )}
        <button type="submit" disabled={saving} className={`btn-primary h-11 flex-1 ${onCancel ? "" : "ms-auto"}`}>
          {saving ? "שומר…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

const fmt = (v: number) => v.toLocaleString("he-IL", { maximumFractionDigits: 2 });
const fmtDate = (d: string) =>
  new Date(`${d}T12:00`).toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" });

function DateChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-8 rounded-full px-3.5 text-sm font-medium transition ${
        active ? "bg-ink text-white" : "bg-ink/[0.05] text-ink-2"
      }`}
    >
      {children}
    </button>
  );
}

/** Looks like a chip/text, opens the phone's own date or time picker on tap. */
function PickerChip({
  type,
  value,
  onChange,
  active,
  label,
  className,
  children,
}: {
  type: "date" | "time";
  value: string;
  onChange: (v: string) => void;
  active?: boolean;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={
        className ??
        `relative flex h-8 items-center gap-1 rounded-full px-3.5 text-sm font-medium transition ${
          active ? "bg-ink text-white" : "bg-ink/[0.05] text-ink-2"
        }`
      }
    >
      {children}
      <input
        type={type}
        value={value}
        required
        aria-label={label}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {}
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  );
}

/**
 * Start and end time drawn as a little route: pickup dot, line, drop-off dot,
 * with the shift length riding on the line. Each time opens the native picker.
 */
function TimeRoute({
  start,
  end,
  onStart,
  onEnd,
}: {
  start: string;
  end: string;
  onStart: (v: string) => void;
  onEnd: (v: string) => void;
}) {
  const mins = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  let diff = mins(end) - mins(start);
  const overnight = diff < 0;
  if (overnight) diff += 24 * 60;
  const len = diff === 0 ? "—" : `${Math.floor(diff / 60)}:${pad(diff % 60)} ש׳`;

  return (
    <div className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-x-3">
      <span className="eyebrow">התחלה</span>
      <span />
      <span className="eyebrow text-end">סיום{overnight ? " · למחרת" : ""}</span>

      <PickerChip type="time" value={start} onChange={onStart} label="שעת התחלה" className="relative rounded-lg px-1 -mx-1 active:bg-ink/5">
        <span className="num text-[28px] font-semibold leading-tight" dir="ltr">
          {start}
        </span>
      </PickerChip>
      <span className="relative flex items-center" aria-hidden>
        <span className="size-2 rounded-full bg-brand" />
        <span className="h-0 flex-1 border-t-2 border-dashed border-brand/40" />
        <span className="num absolute left-1/2 -translate-x-1/2 rounded-full bg-white px-2 text-xs font-medium text-ink-2 ring-1 ring-line">
          {len}
        </span>
        <span className="size-2 rounded-full border-2 border-brand bg-white" />
      </span>
      <PickerChip type="time" value={end} onChange={onEnd} label="שעת סיום" className="relative rounded-lg px-1 -mx-1 text-end active:bg-ink/5">
        <span className="num text-[28px] font-semibold leading-tight" dir="ltr">
          {end}
        </span>
      </PickerChip>
    </div>
  );
}

function MiniField({
  label,
  value,
  onChange,
  integer,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  integer?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="field-label truncate text-center">{label}</span>
      <input
        inputMode={integer ? "numeric" : "decimal"}
        placeholder={integer ? "0" : "₪0"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input num h-10 px-1 text-center"
      />
    </label>
  );
}
