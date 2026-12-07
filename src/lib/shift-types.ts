// Shared types for shifts and delivery apps.
// Column names follow the schema agreed with the DB thread; if the real
// migration differs, only this file and src/lib/shifts.ts need to change.

export type DeliveryApp = {
  id: string;
  name: string; // e.g. "Wolt", "תן ביס", "משלוחה"
  color: string | null; // hex, used in stats
};

export type Shift = {
  id: string;
  app_id: string | null;
  started_at: string; // ISO
  ended_at: string | null; // null = shift is running now
  km: number | null;
  deliveries: number | null;
  earnings: number | null; // base pay from the app (₪)
  tips_card: number | null; // tips paid in the app / by card (₪)
  tips_cash: number | null; // cash tips (₪)
  notes: string | null;
};

export type ShiftInput = Omit<Shift, "id">;
