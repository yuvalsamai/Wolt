"use client";

import { OPEN_INSTALL_GUIDE } from "@/components/install-guide";

export function InstallButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_INSTALL_GUIDE))}
      className="flex w-full items-center justify-between rounded-2xl bg-white p-4 text-right shadow-sm"
    >
      <span>
        <span className="block font-medium">📲 הוספה למסך הבית</span>
        <span className="mt-1 block text-sm text-gray-500">לפתוח את האתר כמו אפליקציה</span>
      </span>
      <span className="text-gray-400">‹</span>
    </button>
  );
}
