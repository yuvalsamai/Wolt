"use client";

import { useEffect, useState } from "react";
import type { DeliveryApp } from "@/lib/shift-types";
import { addApp, listAllApps, setAppActive } from "@/lib/shifts";
import { errorMessage } from "@/lib/errors";
import { Bone } from "@/components/skeleton";

const COLORS = ["#16A34A", "#DC2626", "#CA8A04", "#DB2777", "#4F46E5", "#0D9488"];

/** Pick which delivery apps you work with. Every shift covers all of them. */
export default function AppsSettings() {
  const [apps, setApps] = useState<DeliveryApp[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listAllApps()
      .then(setApps)
      .catch((e) => setError(errorMessage(e, "טעינה נכשלה")));
  }, []);

  const activeCount = apps?.filter((a) => !a.archived).length ?? 0;

  async function toggle(app: DeliveryApp) {
    if (!app.archived && activeCount <= 1) {
      setError("צריך לבחור לפחות אפליקציה אחת");
      return;
    }
    setError(null);
    const next = !!app.archived; // archived -> becomes active
    setApps((list) => list?.map((a) => (a.id === app.id ? { ...a, archived: !next } : a)) ?? null);
    try {
      await setAppActive(app.id, next);
    } catch (e) {
      setApps((list) => list?.map((a) => (a.id === app.id ? app : a)) ?? null);
      setError(errorMessage(e, "שמירה נכשלה"));
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    setError(null);
    try {
      const app = await addApp(n, COLORS[(apps?.length ?? 0) % COLORS.length]);
      setApps((list) => [...(list ?? []), app]);
      setName("");
    } catch (err) {
      setError(errorMessage(err, "הוספה נכשלה"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-4">
      <p className="font-display font-semibold">האפליקציות שלי</p>
      <p className="mt-1 text-xs text-ink-3">
        סמנו עם אילו אפליקציות אתם עובדים. כל משמרת תכלול את כולן, ובסיום תרשמו כמה הרווחתם בכל אחת.
      </p>

      {apps === null ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          <Bone className="h-11 rounded-xl" />
          <Bone className="h-11 rounded-xl" />
          <Bone className="h-11 rounded-xl" />
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {apps.map((a) => {
            const on = !a.archived;
            return (
              <li key={a.id}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => toggle(a)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-start text-sm ${
                    on ? "border-brand bg-brand/5" : "border-line bg-white text-ink-3"
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: a.color ?? "#9ca3af" }} />
                    {a.name}
                  </span>
                  <span
                    className={`flex size-5 items-center justify-center rounded-md text-xs text-ink ${on ? "bg-brand" : "border-2 border-line bg-white"}`}
                  >
                    {on ? "✓" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="אפליקציה אחרת…"
          className="input h-10 min-w-0 flex-1"
        />
        <button type="submit" disabled={busy || !name.trim()} className="rounded-xl bg-ink px-4 text-sm font-medium text-white disabled:opacity-40">
          הוספה
        </button>
      </form>

      {error && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}
