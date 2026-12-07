"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

const DONE_KEY = "install-guide-done";
export const OPEN_INSTALL_GUIDE = "open-install-guide";

type Platform = "ios" | "android" | "other";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/i.test(ua) || iPadOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Full-screen, animated "add to home screen" guide.
 * Opens by itself once on a phone after the first login (until done/dismissed),
 * and again whenever something dispatches the OPEN_INSTALL_GUIDE event.
 */
export function InstallGuide() {
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("other");
  const [canPrompt, setCanPrompt] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setPlatform(detectPlatform());
    setCanPrompt(Boolean(window.__installPrompt));

    const onReady = () => setCanPrompt(true);
    const onOpen = () => setOpen(true);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("install-prompt-ready", onReady);
    window.addEventListener(OPEN_INSTALL_GUIDE, onOpen);
    window.addEventListener("appinstalled", onInstalled);

    const phone = window.matchMedia("(pointer: coarse)").matches;
    if (phone && !isStandalone() && !localStorage.getItem(DONE_KEY)) {
      const t = setTimeout(() => setOpen(true), 400);
      return () => {
        clearTimeout(t);
        window.removeEventListener("install-prompt-ready", onReady);
        window.removeEventListener(OPEN_INSTALL_GUIDE, onOpen);
        window.removeEventListener("appinstalled", onInstalled);
      };
    }
    return () => {
      window.removeEventListener("install-prompt-ready", onReady);
      window.removeEventListener(OPEN_INSTALL_GUIDE, onOpen);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const close = useCallback(() => {
    localStorage.setItem(DONE_KEY, "dismissed");
    setOpen(false);
  }, []);

  const installNow = useCallback(async () => {
    const prompt = window.__installPrompt;
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    window.__installPrompt = null;
    setCanPrompt(false);
    if (outcome === "accepted") setInstalled(true);
  }, []);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-title"
      className="install-fade-in fixed inset-0 z-50 flex flex-col overflow-y-auto bg-gradient-to-b from-brand to-brand-dark text-white"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        <div className="flex justify-start">
          <button
            type="button"
            onClick={close}
            className="rounded-full px-3 py-1 text-sm text-white/85 active:bg-white/10"
          >
            אחר כך
          </button>
        </div>

        <PhoneAnimation />

        {installed ? (
          <div className="mt-6 text-center">
            <h2 id="install-title" className="text-2xl font-bold">
              מעולה, האפליקציה על המסך! 🎉
            </h2>
            <p className="mt-2 text-white/90">מעכשיו פותחים את מעקב שליח ישר ממסך הבית.</p>
            <button
              type="button"
              onClick={close}
              className="mt-6 h-14 w-full rounded-2xl bg-white text-lg font-bold text-brand-dark"
            >
              יאללה, מתחילים
            </button>
          </div>
        ) : (
          <>
            <div className="mt-6 text-center">
              <h2 id="install-title" className="text-2xl font-bold">
                שימו את מעקב שליח על מסך הבית
              </h2>
              <p className="mt-2 text-white/90">
                נפתח במסך מלא, בלי שורת כתובת, בלחיצה אחת. בדיוק כמו אפליקציה.
              </p>
            </div>

            <div className="mt-6 flex-1">
              {platform === "android" && canPrompt ? (
                <button
                  type="button"
                  onClick={installNow}
                  className="install-pulse h-16 w-full rounded-2xl bg-white text-xl font-bold text-brand-dark shadow-xl"
                >
                  📲 להתקנה עכשיו
                </button>
              ) : platform === "ios" ? (
                <Steps
                  steps={[
                    { icon: <ShareIcon />, text: "לחצו על כפתור השיתוף בסרגל של הדפדפן (לפעמים הוא מתחת ל-⋯)" },
                    { icon: <AddIcon />, text: "גללו ובחרו ״הוספה למסך הבית״" },
                    { icon: <span className="text-sm font-bold">הוסף</span>, text: "לחצו ״הוסף״ למעלה, וזהו" },
                  ]}
                />
              ) : (
                <Steps
                  steps={[
                    { icon: <span className="text-2xl leading-none">⋮</span>, text: "פתחו את התפריט של הדפדפן (שלוש נקודות)" },
                    { icon: <AddIcon />, text: "בחרו ״התקנת אפליקציה״ או ״הוספה למסך הבית״" },
                    { icon: <span className="text-sm font-bold">אישור</span>, text: "אשרו, והאייקון יופיע במסך הבית" },
                  ]}
                />
              )}
            </div>

            {platform === "ios" && (
              <div className="install-bounce mt-6 text-center text-3xl" aria-hidden>
                ⬇️
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** A phone home screen where our icon drops into the last free slot. */
function PhoneAnimation() {
  return (
    <div className="mt-2 flex justify-center" aria-hidden>
      <div className="relative h-44 w-28 rounded-[1.5rem] border-4 border-white/90 bg-white/10 p-3 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/70" />
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-lg bg-white/25" />
          ))}
          <div className="install-drop relative aspect-square">
            <Image
              src="/icons/icon-192.png"
              alt=""
              fill
              sizes="32px"
              className="rounded-lg shadow-lg ring-2 ring-white"
            />
          </div>
        </div>
        <div className="install-sparkle absolute -top-3 -left-3 text-2xl">✨</div>
      </div>
    </div>
  );
}

type Step = { icon: React.ReactNode; text: string };

/** Steps that light up one after another, on a loop. */
function Steps({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setActive((a) => (a + 1) % steps.length), 2200);
    return () => clearInterval(t);
  }, [steps.length]);

  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li
          key={i}
          className={`flex items-center gap-4 rounded-2xl p-3 transition-all duration-500 ${
            i === active ? "scale-[1.03] bg-white text-gray-900 shadow-xl" : "bg-white/15 text-white"
          }`}
        >
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
              i === active ? "bg-brand/10 text-brand-dark" : "bg-white/15"
            }`}
          >
            {s.icon}
          </span>
          <span className="text-base leading-snug">
            <b className="ml-1">{i + 1}.</b>
            {s.text}
          </span>
        </li>
      ))}
    </ol>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
      <path d="M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2" />
    </svg>
  );
}

function AddIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}
