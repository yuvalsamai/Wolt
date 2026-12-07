"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { deleteShift, getShift, listAllApps, saveShift } from "@/lib/shifts";
import ShiftForm from "./ShiftForm";

/** Add a past shift, or edit one with ?id=… */
export default function ManualShift() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [allApps, setAllApps] = useState<DeliveryApp[] | null>(null);
  const [shift, setShift] = useState<Shift | null>(null);

  useEffect(() => {
    (async () => {
      const [a, s] = await Promise.all([listAllApps(), id ? getShift(id) : Promise.resolve(null)]);
      setShift(s);
      setAllApps(a);
    })();
  }, [id]);

  if (!allApps) return <p className="py-20 text-center text-ink-3">טוען…</p>;

  return (
    <>
      <ShiftForm
        apps={allApps.filter((a) => !a.archived)}
        allApps={allApps}
        initial={shift ?? undefined}
        submitLabel={shift ? "עדכון משמרת" : "הוספת משמרת"}
        onSubmit={async (row) => {
          await saveShift(shift?.id ?? null, row);
          router.push("/stats");
        }}
        onCancel={() => router.back()}
      />
      {shift && (
        <button
          onClick={async () => {
            if (!window.confirm("למחוק את המשמרת?")) return;
            await deleteShift(shift.id);
            router.push("/stats");
          }}
          className="mt-4 w-full py-3 text-sm font-medium text-red-600"
        >
          מחיקת משמרת
        </button>
      )}
    </>
  );
}
