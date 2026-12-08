"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { DeliveryApp, Shift } from "@/lib/shift-types";
import { deleteShift, getShift, listAllApps, saveShift } from "@/lib/shifts";
import { errorMessage } from "@/lib/errors";
import { FormSkeleton } from "@/components/skeleton";
import ShiftForm from "./ShiftForm";

/** Add a past shift, or edit one with ?id=… */
export default function ManualShift() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [allApps, setAllApps] = useState<DeliveryApp[] | null>(null);
  const [shift, setShift] = useState<Shift | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [a, s] = await Promise.all([listAllApps(), id ? getShift(id) : Promise.resolve(null)]);
        if (!alive) return;
        if (id && !s) {
          setLoadError("המשמרת לא נמצאה. אולי היא נמחקה.");
          return;
        }
        setShift(s);
        setAllApps(a);
        setLoadError(null);
      } catch (e) {
        if (alive) setLoadError(errorMessage(e, "טעינה נכשלה"));
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, attempt]);

  if (loadError) {
    return (
      <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center">
        <p className="text-sm text-ink-2">{loadError}</p>
        <div className="flex gap-2">
          <button onClick={() => setAttempt((n) => n + 1)} className="btn-primary h-10 text-sm">
            לנסות שוב
          </button>
          <button onClick={() => router.push("/stats")} className="btn-ghost h-10 text-sm">
            לסטטיסטיקה
          </button>
        </div>
      </div>
    );
  }

  if (!allApps) return <FormSkeleton />;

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
        <>
          <button
            disabled={deleting}
            onClick={async () => {
              if (!window.confirm("למחוק את המשמרת?")) return;
              setDeleting(true);
              setDeleteError(null);
              try {
                await deleteShift(shift.id);
                router.push("/stats");
              } catch (e) {
                setDeleteError(errorMessage(e, "המחיקה נכשלה"));
                setDeleting(false);
              }
            }}
            className="mt-4 w-full py-3 text-sm font-medium text-red-600 disabled:opacity-50"
          >
            {deleting ? "מוחק…" : "מחיקת משמרת"}
          </button>
          {deleteError && <p className="rounded-xl bg-red-50 p-3 text-center text-sm text-red-700">{deleteError}</p>}
        </>
      )}
    </>
  );
}
