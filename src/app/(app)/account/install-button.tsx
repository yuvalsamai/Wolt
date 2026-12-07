"use client";

import { OPEN_INSTALL_GUIDE } from "@/components/install-guide";

export function InstallButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_INSTALL_GUIDE))}
      className="flex w-full items-center justify-between card px-4 py-3 text-right"
    >
      <span>
        <span className="block text-sm font-medium">📲 הוספה למסך הבית</span>
        <span className="block text-xs text-ink-3">לפתוח את האתר כמו אפליקציה</span>
      </span>
      <span className="text-ink-3">‹</span>
    </button>
  );
}
