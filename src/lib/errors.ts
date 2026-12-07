/** Readable Hebrew message for any thrown value, including Supabase errors (plain objects, not Error). */
export function errorMessage(e: unknown, fallback = "משהו השתבש, נסו שוב"): string {
  if (e instanceof Error && e.message) return e.message;
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
    const m = (e as { message: string }).message;
    if (/fetch|network/i.test(m)) return "אין חיבור לאינטרנט, נסו שוב";
    return `${fallback} (${m})`;
  }
  return fallback;
}
