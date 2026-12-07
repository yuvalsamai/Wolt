import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ScreenshotData } from "@/lib/screenshot-schema";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof TYPES)[number];

const PROMPT = `This is a screenshot from a food-delivery courier app in Israel (for example Wolt, תן ביס / 10bis, משלוחה).
The courier took it at the end of a shift to record what they earned. The text is usually Hebrew.
Read the numbers exactly as shown. Common Wolt labels:
- "משלוחים שנמסרו" = deliveries
- "מרחק" = km
- "תשלום (הערכה)" = total including tips
- "תשלומים ללא טיפים" = earnings without tips
- "טיפים" = tips
- "מתאריך" / "לתאריך" = date range (format D.M.YYYY)
- A single date like "7 בדצמבר" on the "היום" tab = date_from and date_to; take the year from today's date.
The clock at the very top of the phone (status bar) is the time the screenshot was taken, not a shift time: ignore it.
Leave a field null when it is not on the screen. Do not compute missing values yourself.`;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "קריאת צילומי מסך עוד לא הופעלה באתר" }, { status: 503 });
  }

  // Only signed-in users may use this (each call costs money). Demo mode (no Supabase) is open.
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return NextResponse.json({ error: "צריך להתחבר קודם" }, { status: 401 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File)) return NextResponse.json({ error: "לא התקבלה תמונה" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "התמונה גדולה מדי" }, { status: 413 });
  if (!TYPES.includes(file.type as ImageType)) {
    return NextResponse.json({ error: "סוג קובץ לא נתמך, שלחו צילום מסך (PNG או JPG)" }, { status: 415 });
  }

  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const client = new Anthropic();
  try {
    const res = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(ScreenshotData) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: file.type as ImageType, data } },
            { type: "text", text: `${PROMPT}\n\nToday is ${new Date().toISOString().slice(0, 10)}.` },
          ],
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) {
      return NextResponse.json({ error: "לא הצלחנו לקרוא את התמונה" }, { status: 422 });
    }
    return NextResponse.json(res.parsed_output);
  } catch (e) {
    console.error("parse-screenshot", e);
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "יותר מדי בקשות, נסו שוב בעוד דקה" }, { status: 429 });
    }
    return NextResponse.json({ error: "קריאת התמונה נכשלה, נסו שוב" }, { status: 502 });
  }
}
