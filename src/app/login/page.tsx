import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand text-2xl text-white">
          🛵
        </div>
        <h1 className="font-display text-2xl font-semibold">מעקב שליח</h1>
        <p className="mt-1 text-ink-3">כמה נכנס, כמה לקילומטר, הכל במקום אחד</p>
      </div>

      {!configured && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          האתר עוד לא מחובר ל-Supabase. צריך למלא את הקובץ ‎.env.local (ראו README).
        </p>
      )}
      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          ההתחברות לא הצליחה. נסו שוב.
        </p>
      )}

      <LoginForm />
    </main>
  );
}
