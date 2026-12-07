import { createClient } from "@/lib/supabase/server";
import AppsSettings from "@/components/settings/AppsSettings";
import { SignOutButton } from "./sign-out-button";
import { VehicleSettings } from "@/components/settings/VehicleSettings";
import { InstallButton } from "./install-button";

export default async function AccountPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined) ?? "";

  return (
    <main className="space-y-5 px-5 pt-8">
      <h1 className="text-2xl font-bold">חשבון</h1>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="text-sm text-gray-500">מחובר/ת בתור</p>
        <p className="mt-1 font-medium" dir="ltr">
          {email}
        </p>
      </section>

      <AppsSettings />

      <VehicleSettings />

      <InstallButton />

      <SignOutButton />
    </main>
  );
}
