"use client";

import { useState } from "react";
import type { AppEntry, DeliveryApp, Shift, ShiftInput } from "@/lib/shift-types";
import { errorMessage } from "@/lib/errors";
import type { ScreenshotData } from "@/lib/screenshot-schema";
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
              tips_cash: s(d.cash_tips) ?? e.tips_cash,
            },
      ),
    );
    const notes = ["מולא מצילום המסך. בדקו שהמספרים נכונים לפני השמירה."];
    if (d.km != null && d.km > 0) {
      if (!km) setKm(String(d.km));
      else if (parseNum(km) !== d.km) notes.push(`בצילום ${d.km} ק״מ, אבל כבר רשום ${km} ק״מ ולא שינינו.`);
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
      setError("שעת הסיום צריכה להיות אחרי שעת ההתחלה");
      return;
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

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Section title="זמנים">
        <div className="grid grid-cols-2 gap-3">
          <Field label="תאריך" className="col-span-2">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} required />
          </Field>
          <Field label="התחלה">
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} required />
          </Field>
          <Field label="סיום">
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} required />
          </Field>
          <NumField label="קילומטרים במשמרת" suffix="ק״מ" value={km} onChange={setKm} className="col-span-2" />
        </div>
      </Section>

      <Section title="כמה הרווחתם בכל אפליקציה?">
        {entries.length === 0 && (
          <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
            לא נבחרו אפליקציות. אפשר לבחור אותן בעמוד החשבון.
          </p>
        )}
        <div className="flex flex-col gap-3">
          {entries.map((e, i) => {
            const app = appById(e.app_id);
            const color = app?.color ?? "#9ca3af";
            return (
              <div key={e.app_id} className="rounded-2xl border border-gray-200 bg-white p-3" style={{ borderInlineStartWidth: 4, borderInlineStartColor: color }}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold">{app?.name ?? "אפליקציה"}</span>
                  <span className="text-sm font-semibold tabular-nums text-gray-600">₪{fmt(draftIncome(e))}</span>
                </div>
                <ScreenshotFill onData={(d) => fillFromScreenshot(i, d)} />
                {notices[e.app_id] && (
                  <ul className="mb-2 list-disc rounded-xl bg-sky-50 px-6 py-2 text-sm text-sky-900">
                    {notices[e.app_id].map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <NumField label="תשלום מהאפליקציה" suffix="₪" value={e.earnings} onChange={(v) => setField(i, "earnings", v)} />
                  <NumField label="משלוחים" value={e.deliveries} onChange={(v) => setField(i, "deliveries", v)} integer />
                  <NumField label="טיפים באשראי" suffix="₪" value={e.tips_card} onChange={(v) => setField(i, "tips_card", v)} />
                  <NumField label="טיפים במזומן" suffix="₪" value={e.tips_cash} onChange={(v) => setField(i, "tips_cash", v)} />
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-gray-500">אפליקציה שלא עבדתם בה במשמרת הזאת אפשר להשאיר ריקה.</p>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">
          <span>סה״כ למשמרת</span>
          <span className="text-xl font-bold tabular-nums">₪{fmt(total)}</span>
        </div>
      </Section>

      <Field label="הערות (לא חובה)">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputCls} />
      </Field>

      {error && <p className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="flex-1 rounded-2xl bg-sky-600 py-4 text-lg font-bold text-white active:scale-[0.98] disabled:opacity-60"
        >
          {saving ? "שומר…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-2xl border border-gray-300 px-5 py-4 text-gray-700">
            ביטול
          </button>
        )}
      </div>
    </form>
  );
}

const fmt = (v: number) => v.toLocaleString("he-IL", { maximumFractionDigits: 2 });

const inputCls =
  "w-full rounded-xl border border-gray-300 bg-white px-3 py-3 text-lg text-gray-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-gray-500">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-sm text-gray-700">{label}</span>
      {children}
    </label>
  );
}

function NumField({
  label,
  value,
  onChange,
  suffix,
  integer,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  integer?: boolean;
  className?: string;
}) {
  return (
    <Field label={label} className={className}>
      <div className="relative">
        <input
          inputMode={integer ? "numeric" : "decimal"}
          placeholder="0"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputCls} ${suffix ? "pl-10" : ""}`}
        />
        {suffix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">{suffix}</span>}
      </div>
    </Field>
  );
}
