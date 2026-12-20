"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  addReceipt,
  deleteReceipt,
  getCeiling,
  listReceipts,
  officialCeiling,
  receiptFileUrl,
  saveCeiling,
  type Receipt,
} from "@/lib/receipts";
import { listShifts } from "@/lib/shifts";
import { ils, shiftIncome } from "@/lib/stats";
import { errorMessage } from "@/lib/errors";
import { Bone } from "@/components/skeleton";

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];

type Draft = {
  key: string;
  file: File | null;
  status: "reading" | "ready" | "saving" | "error";
  error?: string;
  amount: string;
  issued_on: string;
  client: string;
  number: string;
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function PaturView() {
  const [year, setYear] = useState<number | null>(null);
  const [rows, setRows] = useState<{ year: number; list: Receipt[] } | null>(null);
  const [ownCeiling, setOwnCeiling] = useState<number | null | undefined>(undefined);
  const [shiftsIncome, setShiftsIncome] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clock read on the client only
    setYear(new Date().getFullYear());
    getCeiling().then(setOwnCeiling).catch(() => setOwnCeiling(null));
  }, []);

  useEffect(() => {
    if (year == null) return;
    let alive = true;
    setError(null);
    listReceipts(year)
      .then((list) => alive && setRows({ year, list }))
      .catch((e) => alive && setError(errorMessage(e, "טעינת הקבלות נכשלה")));
    setShiftsIncome(null);
    listShifts(new Date(year, 0, 1), new Date(year + 1, 0, 1))
      .then((s) => alive && setShiftsIncome(s.reduce((a, x) => a + shiftIncome(x), 0)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [year, reload]);

  const list = rows && rows.year === year ? rows.list : null;

  if (year == null) return <PaturSkeleton />;
  const ceiling = ownCeiling || officialCeiling(year);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <button type="button" onClick={() => setYear(year - 1)} className="flex size-9 items-center justify-center rounded-full text-xl text-ink-2 active:bg-ink/5" aria-label="שנה קודמת">
          ›
        </button>
        <p className="num text-lg font-semibold">{year}</p>
        <button
          type="button"
          onClick={() => setYear(year + 1)}
          disabled={year >= new Date().getFullYear()}
          className="flex size-9 items-center justify-center rounded-full text-xl text-ink-2 active:bg-ink/5 disabled:opacity-20"
          aria-label="שנה הבאה"
        >
          ‹
        </button>
      </div>

      {list == null && !error ? (
        <PaturSkeleton />
      ) : (
        <CeilingCard
          year={year}
          total={(list ?? []).reduce((a, r) => a + r.amount, 0)}
          first={list?.length ? list[list.length - 1].issued_on : null}
          ceiling={ceiling}
          own={!!ownCeiling}
          shiftsIncome={shiftsIncome}
          onCeiling={async (v) => {
            await saveCeiling(v);
            setOwnCeiling(v);
          }}
        />
      )}

      {error && (
        <p className="card px-4 py-3 text-sm text-red-700">
          {error}{" "}
          <button type="button" className="font-semibold underline" onClick={() => setReload((x) => x + 1)}>
            לנסות שוב
          </button>
        </p>
      )}

      <AddReceipts drafts={drafts} setDrafts={setDrafts} saved={list ?? []} onSaved={() => setReload((x) => x + 1)} />

      {list && <ReceiptList list={list} onDeleted={() => setReload((x) => x + 1)} />}
    </div>
  );
}

function CeilingCard({
  year,
  total,
  first,
  ceiling,
  own,
  shiftsIncome,
  onCeiling,
}: {
  year: number;
  total: number;
  first: string | null; // date of the earliest receipt this year
  ceiling: number;
  own: boolean;
  shiftsIncome: number | null;
  onCeiling: (v: number | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const pct = total / ceiling;
  const left = ceiling - total;
  const tone = pct >= 1 ? "bg-red-600" : pct >= 0.8 ? "bg-pause" : "bg-money";

  // Pace: current year only. Counted from the month of the first receipt (couriers may start using the app
  // mid-year), once there is at least a month of data. Projection = what is in + the same pace until Dec 31.
  const now = new Date();
  let forecast: { total: number; month: number | null } | null = null;
  if (year === now.getFullYear() && first) {
    const day = 86_400_000;
    const from = new Date(year, Number(first.slice(5, 7)) - 1, 1).getTime();
    const end = new Date(year + 1, 0, 1).getTime();
    const days = (now.getTime() - from) / day;
    if (days >= 30) {
      const perDay = total / days;
      const crossDate = new Date(now.getTime() + ((ceiling - total) / perDay) * day);
      forecast = {
        total: total + perDay * ((end - now.getTime()) / day),
        month: total < ceiling && crossDate.getFullYear() === year ? crossDate.getMonth() : null,
      };
    }
  }

  async function save(v: number | null) {
    setSaving(true);
    try {
      await onCeiling(v);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card p-4" aria-label="תקרת עוסק פטור">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">הכנסות לפי קבלות · {year}</p>
        <button type="button" onClick={() => { setEditing(!editing); setValue(String(ceiling)); }} className="text-xs font-medium text-brand-dark">
          {editing ? "סגירה" : "שינוי תקרה"}
        </button>
      </div>
      <p className="num mt-1 text-3xl font-semibold text-money">{ils(total)}</p>
      <p className="num mt-0.5 text-sm text-ink-3">
        מתוך תקרה של {ils(ceiling)}
        {own ? " (שלכם)" : ""}
      </p>

      <div
        className="mt-3 h-3 overflow-hidden rounded-full bg-ink/[0.06]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={ceiling}
        aria-valuenow={Math.round(total)}
      >
        <div className={`h-full rounded-full transition-[width] duration-700 ${tone}`} style={{ width: `${Math.min(1, pct) * 100}%` }} />
      </div>
      <p className={`mt-2 text-sm ${pct >= 1 ? "font-semibold text-red-700" : pct >= 0.8 ? "font-medium text-pause" : "text-ink-2"}`}>
        {pct >= 1
          ? `עברתם את התקרה ב-${ils(-left)}. כדאי לדבר עם רואה חשבון על מעבר לעוסק מורשה.`
          : `נשארו ${ils(left)} עד התקרה (${Math.round(pct * 100)}% נוצלו)`}
      </p>

      {forecast && (
        <p className="mt-1 text-xs text-ink-3">
          בקצב הנוכחי: בערך {ils(forecast.total)} עד סוף השנה
          {forecast.month != null ? `, והתקרה תיגמר בערך ב${MONTHS[forecast.month]}` : ""}.
        </p>
      )}
      {shiftsIncome != null && shiftsIncome > 0 && (
        <p className="mt-1 text-xs text-ink-3">
          לפי המשמרות שהזנתם השנה: {ils(shiftsIncome)}
          {shiftsIncome - total > 1 ? ` (עוד ${ils(shiftsIncome - total)} בלי קבלה)` : ""}
        </p>
      )}

      {editing && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <p className="text-xs text-ink-3">התקרה הרשמית ל-{year}: {ils(officialCeiling(year))}. אפשר לשים מספר משלכם.</p>
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">תקרה שנתית</span>
              <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-ink-3">₪</span>
              <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))} className="input num ps-8" />
            </label>
            <button type="button" disabled={saving || !(Number(value) > 0)} onClick={() => save(Number(value) === officialCeiling(year) ? null : Number(value))} className="btn-primary h-11 w-24">
              {saving ? "שומר…" : "שמירה"}
            </button>
          </div>
          {own && (
            <button type="button" disabled={saving} onClick={() => save(null)} className="text-xs font-medium text-ink-2 underline">
              חזרה לתקרה הרשמית
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function AddReceipts({
  drafts,
  setDrafts,
  saved,
  onSaved,
}: {
  saved: Receipt[];
  drafts: Draft[];
  setDrafts: React.Dispatch<React.SetStateAction<Draft[]>>;
  onSaved: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const update = (key: string, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    const added: Draft[] = [...files].map((file) => ({
      key: crypto.randomUUID(),
      file,
      status: "reading",
      amount: "",
      issued_on: today(),
      client: "",
      number: "",
    }));
    setDrafts((ds) => [...ds, ...added]);
    if (input.current) input.current.value = "";
    const { readReceipt } = await import("@/lib/receipt-reader");
    for (const d of added) {
      try {
        const r = await readReceipt(d.file!);
        update(d.key, {
          status: "ready",
          amount: r.amount != null ? String(r.amount) : "",
          issued_on: r.issued_on ?? today(),
          client: r.client ?? "",
          number: r.number ?? "",
          error: r.amount == null ? "לא מצאנו סכום, הקלידו אותו" : undefined,
        });
      } catch {
        update(d.key, { status: "ready", error: "לא הצלחנו לקרוא את הקובץ, מלאו ידנית" });
      }
    }
  }

  // Same receipt uploaded twice (already saved, or twice in this batch): warn, the courier decides
  const duplicate = (d: Draft) => {
    const same = (r: { number: string | null; amount: number; issued_on: string; client?: string | null }) =>
      d.number.trim() ? r.number === d.number.trim() && (!r.client || !d.client || r.client === d.client.trim()) : r.amount === Number(d.amount) && r.issued_on === d.issued_on;
    return (
      saved.some(same) ||
      drafts.some((o) => o.key !== d.key && o.status !== "reading" && same({ number: o.number.trim() || null, amount: Number(o.amount), issued_on: o.issued_on, client: o.client.trim() || null }) && drafts.indexOf(o) < drafts.indexOf(d))
    );
  };

  const valid = (d: Draft) => d.status === "ready" && Number(d.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.issued_on);
  const ready = drafts.filter(valid);
  const total = ready.reduce((a, d) => a + Number(d.amount), 0);

  async function saveAll() {
    setSaving(true);
    let ok = 0;
    for (const d of ready) {
      update(d.key, { status: "saving" });
      try {
        await addReceipt(
          {
            amount: Math.round(Number(d.amount) * 100) / 100,
            issued_on: d.issued_on,
            client: d.client.trim() || null,
            number: d.number.trim() || null,
            notes: null,
          },
          d.file,
        );
        setDrafts((ds) => ds.filter((x) => x.key !== d.key));
        ok++;
      } catch (e) {
        update(d.key, { status: "ready", error: errorMessage(e, "השמירה נכשלה") });
      }
    }
    setSaving(false);
    if (ok) onSaved();
  }

  return (
    <section className="card p-4">
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => pick(e.target.files)}
      />
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-primary flex-1 gap-2"
          onClick={() => {
            import("@/lib/receipt-reader").then((m) => m.warmUpReceipts()).catch(() => {});
            input.current?.click();
          }}
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
          </svg>
          העלאת קבלות
        </button>
        <button
          type="button"
          className="btn-ghost px-4"
          onClick={() =>
            setDrafts((ds) => [...ds, { key: crypto.randomUUID(), file: null, status: "ready", amount: "", issued_on: today(), client: "", number: "" }])
          }
        >
          ידנית
        </button>
      </div>
      <p className="mt-2 text-xs text-ink-3">PDF או צילום. הסכום, התאריך ומספר הקבלה נקראים אוטומטית בטלפון, ואפשר לתקן לפני שמירה.</p>

      {drafts.length > 0 && (
        <div className="mt-3 space-y-2">
          {drafts.map((d) => (
            <div key={d.key} className="rounded-xl border border-line p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="truncate text-xs text-ink-2">{d.file ? d.file.name : "קבלה ידנית"}</p>
                <button
                  type="button"
                  disabled={d.status === "saving"}
                  onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}
                  className="shrink-0 text-xs text-ink-3"
                  aria-label="הסרה"
                >
                  ✕
                </button>
              </div>
              {d.status === "reading" ? (
                <div className="flex items-center gap-2 py-2 text-sm text-ink-2">
                  <span className="size-4 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden />
                  קורא את הקבלה…
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="field-label">סכום</span>
                    <span className="relative block">
                      <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-ink-3">₪</span>
                      <input inputMode="decimal" value={d.amount} onChange={(e) => update(d.key, { amount: e.target.value.replace(/[^\d.]/g, ""), error: undefined })} className="input num ps-8" />
                    </span>
                  </label>
                  <label className="space-y-1">
                    <span className="field-label">תאריך</span>
                    <input type="date" value={d.issued_on} onChange={(e) => update(d.key, { issued_on: e.target.value })} className="input num" />
                  </label>
                  <label className="space-y-1">
                    <span className="field-label">לקוח</span>
                    <input value={d.client} onChange={(e) => update(d.key, { client: e.target.value })} placeholder="וולט" className="input" maxLength={120} />
                  </label>
                  <label className="space-y-1">
                    <span className="field-label">מס׳ קבלה</span>
                    <input inputMode="numeric" value={d.number} onChange={(e) => update(d.key, { number: e.target.value })} className="input num" maxLength={40} />
                  </label>
                </div>
              )}
              {d.error && <p className="mt-2 text-xs text-pause">{d.error}</p>}
              {d.status !== "reading" && duplicate(d) && (
                <p className="mt-2 text-xs font-medium text-pause">נראה שהקבלה הזו כבר נשמרה (אותו מספר או אותו סכום ותאריך)</p>
              )}
            </div>
          ))}
          <button type="button" disabled={saving || !ready.length} onClick={saveAll} className="btn-primary w-full">
            {saving ? "שומר…" : ready.length > 1 ? `שמירת ${ready.length} קבלות · ${ils(total, 2)}` : `שמירה · ${ils(total, 2)}`}
          </button>
        </div>
      )}
    </section>
  );
}

function ReceiptList({ list, onDeleted }: { list: Receipt[]; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const months = useMemo(() => {
    const m = new Map<number, Receipt[]>();
    for (const r of list) {
      const k = Number(r.issued_on.slice(5, 7)) - 1;
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [list]);

  if (!list.length) {
    return <p className="px-1 py-4 text-center text-sm text-ink-3">עוד אין קבלות בשנה הזו.</p>;
  }

  async function open(r: Receipt) {
    if (!r.file_path) return;
    const w = window.open("", "_blank"); // open now, inside the tap, so the phone doesn't block it
    try {
      const url = await receiptFileUrl(r.file_path);
      if (w) w.location.href = url;
      else window.location.href = url;
    } catch (e) {
      w?.close();
      setError(errorMessage(e, "פתיחת הקובץ נכשלה"));
    }
  }

  async function remove(r: Receipt) {
    setBusy(r.id);
    setError(null);
    try {
      await deleteReceipt(r);
      onDeleted();
    } catch (e) {
      setError(errorMessage(e, "המחיקה נכשלה"));
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  return (
    <section className="space-y-3">
      {error && <p className="px-1 text-sm text-red-700">{error}</p>}
      {months.map(([m, rs]) => (
        <div key={m} className="card divide-y divide-line">
          <div className="flex items-baseline justify-between px-4 py-2.5">
            <p className="font-display text-sm font-semibold">{MONTHS[m]}</p>
            <p className="num text-sm font-semibold text-money">{ils(rs.reduce((a, r) => a + r.amount, 0), 2)}</p>
          </div>
          {rs.map((r) => (
            <div key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <button type="button" onClick={() => open(r)} disabled={!r.file_path} className="min-w-0 flex-1 text-start">
                <p className="truncate text-sm font-medium">
                  {r.client || "קבלה"}
                  {r.number ? <span className="num text-ink-3"> · #{r.number}</span> : null}
                </p>
                <p className="num text-xs text-ink-3">
                  {r.issued_on.split("-").reverse().join(".")}
                  {r.file_path ? " · צפייה בקובץ" : ""}
                </p>
              </button>
              <p className="num shrink-0 text-sm font-semibold">{ils(r.amount, 2)}</p>
              {confirm === r.id ? (
                <button type="button" disabled={busy === r.id} onClick={() => remove(r)} className="shrink-0 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white">
                  {busy === r.id ? "…" : "למחוק"}
                </button>
              ) : (
                <button type="button" onClick={() => setConfirm(r.id)} className="shrink-0 px-1 text-ink-3" aria-label="מחיקת קבלה">
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function PaturSkeleton() {
  return (
    <div className="card space-y-3 p-4" aria-busy="true" aria-label="טוען">
      <Bone className="h-3 w-28" />
      <Bone className="h-8 w-40" />
      <Bone className="h-3 w-full rounded-full" />
      <Bone className="h-4 w-52" />
    </div>
  );
}
