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
      className="h-11 w-full rounded-xl text-sm font-medium text-red-600 active:bg-red-50"
    >
      התנתקות
    </button>
  );
}
