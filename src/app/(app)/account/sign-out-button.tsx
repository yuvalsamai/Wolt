"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await createClient().auth.signOut();
        router.replace("/login");
        router.refresh();
      }}
      className="h-12 w-full rounded-2xl border border-red-200 bg-white font-medium text-red-600"
    >
      התנתקות
    </button>
  );
}
