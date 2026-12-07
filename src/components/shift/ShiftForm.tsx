"use client";

import { useState } from "react";
import type { DeliveryApp, Shift, ShiftInput } from "@/lib/shift-types";
import AppPicker from "./AppPicker";

type Props = {
  apps: DeliveryApp[];
  initial?: Partial<Shift>;
  submitLabel?: string;
  onSubmit: (row: ShiftInput) => Promise<void>;
  onCancel?: () => void;
};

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
  return isFinite(x) ? x : 0;
};

export default function ShiftForm({ apps, initial, submitLabel = "שמירה", onSubmit, onCancel }: Props) {
  const [appId, setAppId] = useState<string | null>(initial?.app_id ?? apps[0]?.id ?? null);
  const [date, setDate] = useState(toDate(initial?.started_at));
  const [start, setStart] = useState(toTime(initial?.started_at, "12:00"));
  const [end, setEnd] = useState(toTime(initial?.ended_at, "16:00"));
  const [km, setKm] = useState(numStr(initial?.km));
  const [deliveries, setDeliveries] = useState(numStr(initial?.deliveries));
  const [earnings, setEarnings] = useState(numStr(initial?.earnings));
  const [tipsCard, setTipsCard] = useState(numStr(initial?.tips_card));
  const [tipsCash, setTipsCash] = useState(numStr(initial?.tips_cash));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = parseNum(earnings) + parseNum(tipsCard) + parseNum(tipsCash);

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
    setSaving(true);
    try {
      await onSubmit({
        app_id: appId,
        started_at: s.toISOString(),
        ended_at: en.toISOString(),
        km: parseNum(km),
        deliveries: Math.round(parseNum(deliveries)),
        earnings: parseNum(earnings),
        tips_card: parseNum(tipsCard),
        tips_cash: parseNum(tipsCash),
        notes: notes.trim() || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "שמירה נכשלה, נסה שוב");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Section title="אפליקציה">
        <AppPicker apps={apps} value={appId} onChange={setAppId} />
      </Section>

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
        </div>
      </Section>

      <Section title="נתוני משמרת">
        <div className="grid grid-cols-2 gap-3">
          <NumField label="קילומטרים" suffix="ק״מ" value={km} onChange={setKm} />
          <NumField label="משלוחים" value={deliveries} onChange={setDeliveries} integer />
        </div>
      </Section>

      <Section title="כסף">
        <div className="grid grid-cols-2 gap-3">
          <NumField label="תשלום מהאפליקציה" suffix="₪" value={earnings} onChange={setEarnings} className="col-span-2" />
          <NumField label="טיפים באשראי" suffix="₪" value={tipsCard} onChange={setTipsCard} />
          <NumField label="טיפים במזומן" suffix="₪" value={tipsCash} onChange={setTipsCash} />
        </div>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">
          <span>סה״כ למשמרת</span>
          <span className="text-xl font-bold">₪{total.toLocaleString("he-IL", { maximumFractionDigits: 2 })}</span>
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
          pattern={integer ? "[0-9]*" : "[0-9]*[.,]?[0-9]*"}
          placeholder="0"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputCls} ${suffix ? "pl-12" : ""}`}
        />
        {suffix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">{suffix}</span>}
      </div>
    </Field>
  );
}
