"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { createShift, deleteShift, getShift, listApps, updateShift } from "@/lib/shifts";
import ShiftForm from "./ShiftForm";

/** Add a past shift, or edit one with ?id=… */
export default function ManualShift() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [apps, setApps] = useState<DeliveryApp[] | null>(null);
  const [shift, setShift] = useState<Shift | null>(null);

  useEffect(() => {
    (async () => {
      const [a, s] = await Promise.all([listApps(), id ? getShift(id) : Promise.resolve(null)]);
      setShift(s);
      setApps(a);
    })();
  }, [id]);

  if (!apps) return <p className="py-20 text-center text-gray-400">טוען…</p>;

  return (
    <>
      <ShiftForm
        apps={apps}
        initial={shift ?? undefined}
        submitLabel={shift ? "עדכון משמרת" : "הוספת משמרת"}
        onSubmit={async (row) => {
          if (shift) await updateShift(shift.id, row);
          else await createShift(row);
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
          className="mt-6 w-full py-3 text-red-600"
        >
          מחיקת משמרת
        </button>
      )}
    </>
  );
}
