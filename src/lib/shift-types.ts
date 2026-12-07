// Shared types for shifts and delivery apps.
// Table/column names live in src/lib/shifts.ts only.

export type DeliveryApp = {
  id: string;
  name: string; // e.g. "Wolt", "תן ביס", "משלוחה"
  color: string | null; // hex, used in stats
  archived?: boolean; // true = the user doesn't work with this app
};

/** Money and deliveries for one app inside a shift (table shift_apps). */
export type AppEntry = {
  app_id: string;
  deliveries: number;
  earnings: number; // base pay from the app (₪)
  tips_card: number; // tips paid in the app / by card (₪)
  tips_cash: number; // cash tips (₪)
};

/** One shift can cover several apps at the same time. */
export type Shift = {
  id: string;
  started_at: string; // ISO
  ended_at: string | null; // null = shift is running now
  km: number;
  notes: string | null;
  entries: AppEntry[];
  paused_seconds: number; // finished pauses, not counted as work time
  paused_at: string | null; // set while the clock is paused right now
};

/** What the shift form saves. Pause fields are kept as they are. */
export type ShiftInput = Omit<Shift, "id" | "paused_seconds" | "paused_at">;
