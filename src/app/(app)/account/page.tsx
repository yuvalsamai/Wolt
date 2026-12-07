import { createClient } from "@/lib/supabase/server";
import AppsSettings from "@/components/settings/AppsSettings";
import { SignOutButton } from "./sign-out-button";
import { VehicleSettings } from "@/components/settings/VehicleSettings";
import { InstallButton } from "./install-button";
import { ProfitGoalSettings } from "@/components/settings/ProfitGoalSettings";
import { ExportExcel } from "@/components/settings/ExportExcel";

export default async function AccountPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined) ?? "";

  return (
    <main className="mx-auto w-full max-w-md space-y-3 px-4 pb-6 pt-7">
      <h1 className="mb-4 px-1 font-display text-2xl font-semibold">חשבון</h1>

      <section className="card p-4">
        <p className="eyebrow">מחובר/ת בתור</p>
        <p className="mt-0.5 text-sm font-medium" dir="ltr">
          {email}
        </p>
      </section>

      <AppsSettings />

      <VehicleSettings />

      <ProfitGoalSettings />

      <ExportExcel />

      <InstallButton />

      <SignOutButton />
    </main>
  );
}
