"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  const callbackUrl = () => `${window.location.origin}/auth/callback`;

  async function signInWithGoogle() {
    setBusy(true);
    setMessage(null);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl() },
    });
    if (error) {
      setMessage({ kind: "error", text: "לא הצלחנו להתחבר עם גוגל." });
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const supabase = createClient();

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage({ kind: "error", text: "אימייל או סיסמה שגויים." });
        setBusy(false);
        return;
      }
      router.replace("/");
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: callbackUrl() },
    });
    setBusy(false);
    if (error) {
      setMessage({
        kind: "error",
        text: error.message.includes("Password") ? "הסיסמה צריכה להיות לפחות 6 תווים." : "ההרשמה לא הצליחה.",
      });
      return;
    }
    if (data.session) {
      router.replace("/");
      router.refresh();
    } else {
      setMessage({ kind: "info", text: "שלחנו לך מייל לאישור. אחרי האישור תחזור/י לכאן מחובר/ת." });
    }
  }

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={signInWithGoogle}
        disabled={busy}
        className="flex h-14 w-full items-center justify-center gap-3 rounded-2xl border border-gray-200 bg-white text-lg font-medium shadow-sm active:scale-[0.99] disabled:opacity-60"
      >
        <GoogleIcon />
        כניסה עם Google
      </button>

      <div className="flex items-center gap-3 text-sm text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />
        או עם אימייל
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          dir="ltr"
          placeholder="אימייל"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-14 w-full rounded-2xl border border-gray-200 bg-white px-4 text-lg outline-none placeholder:text-right focus:border-brand"
        />
        <input
          type="password"
          required
          minLength={6}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          dir="ltr"
          placeholder="סיסמה"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-14 w-full rounded-2xl border border-gray-200 bg-white px-4 text-lg outline-none placeholder:text-right focus:border-brand"
        />
        <button
          type="submit"
          disabled={busy}
          className="h-14 w-full rounded-2xl bg-brand text-lg font-bold text-white shadow active:bg-brand-dark disabled:opacity-60"
        >
          {mode === "signin" ? "כניסה" : "הרשמה"}
        </button>
      </form>

      {message && (
        <p
          className={`rounded-xl p-3 text-sm ${
            message.kind === "error" ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-800"
          }`}
        >
          {message.text}
        </p>
      )}

      <button
        type="button"
        onClick={() => {
          setMode(mode === "signin" ? "signup" : "signin");
          setMessage(null);
        }}
        className="w-full text-center text-brand-dark underline-offset-4 hover:underline"
      >
        {mode === "signin" ? "אין לך חשבון? להרשמה" : "יש לך חשבון? לכניסה"}
      </button>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-6" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
