import { z } from "zod";

/** What we read from an end-of-shift screenshot of a courier app. null = not shown in the image. */
export const ScreenshotData = z.object({
  app_name: z.string().nullable().describe("Name of the courier app if recognisable, e.g. Wolt, תן ביס, משלוחה"),
  date_from: z.string().nullable().describe("Start of the period shown, as YYYY-MM-DD"),
  date_to: z.string().nullable().describe("End of the period shown, as YYYY-MM-DD"),
  start_time: z.string().nullable().describe("Shift start time HH:MM if shown"),
  end_time: z.string().nullable().describe("Shift end time HH:MM if shown"),
  deliveries: z.number().nullable().describe("Number of completed deliveries"),
  km: z.number().nullable().describe("Distance driven in km"),
  total: z.number().nullable().describe("Total payment including tips, in ILS"),
  earnings: z.number().nullable().describe("Payment without tips, in ILS"),
  tips: z.number().nullable().describe("Tips paid through the app, in ILS"),
  cash_tips: z.number().nullable().describe("Cash tips, only if the screenshot shows them separately, in ILS"),
  is_shift_summary: z.boolean().describe("false if the image is not an earnings or shift summary screen"),
});
export type ScreenshotData = z.infer<typeof ScreenshotData>;
