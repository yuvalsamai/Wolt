# מעקב שליח

אתר מותאם לנייד (עברית, RTL) לשליחי Wolt ואפליקציות משלוחים אחרות: משמרות, קילומטרים, משלוחים, טיפים והכנסות.
אפשר להתקין אותו על מסך הבית של הטלפון (PWA).

**טכנולוגיות:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (התחברות + מסד נתונים)

## הרצה מקומית

```bash
npm install
cp .env.example .env.local   # ולמלא את הערכים
npm run dev
```

## הגדרת Supabase (פעם אחת)

1. ליצור פרויקט ב-[supabase.com](https://supabase.com).
2. מ-**Project Settings → API** להעתיק את `Project URL` ואת ה-`publishable key` לקובץ `.env.local`
   (ובפריסה ל-Vercel: לאותם משתני סביבה).
3. ב-**Authentication → URL Configuration**:
   - `Site URL`: כתובת האתר (למשל `https://your-app.vercel.app`)
   - `Redirect URLs`: להוסיף `http://localhost:3000/auth/callback` ו-`https://your-app.vercel.app/auth/callback`
4. התחברות עם אימייל עובדת מיד. כדי לאפשר כניסה בלי אישור מייל: **Authentication → Providers → Email → לכבות Confirm email**.

## הגדרת כניסה עם Google

1. ב-[Google Cloud Console](https://console.cloud.google.com/apis/credentials) → **Create credentials → OAuth client ID → Web application**.
2. ב-**Authorized redirect URIs** להדביק את ה-Callback URL ש-Supabase מציג תחת
   **Authentication → Providers → Google** (נראה כמו `https://<project>.supabase.co/auth/v1/callback`).
3. להעתיק את ה-Client ID וה-Client Secret ל-Supabase באותו מסך ולהפעיל את Google.

## מבנה

```
src/
  proxy.ts                 רענון התחברות בכל בקשה + הפניה ל-/login
  lib/supabase/            לקוחות Supabase (דפדפן / שרת / proxy)
  app/login/               מסך כניסה (Google + אימייל וסיסמה)
  app/auth/callback/       חזרה מגוגל / מאישור מייל
  app/(app)/               מסכים למשתמש מחובר, עם תפריט תחתון
  app/manifest.ts          הגדרות PWA
```

ההתחברות נשמרת בעוגיות ומתרעננת אוטומטית, כך שנכנסים פעם אחת ונשארים מחוברים.
