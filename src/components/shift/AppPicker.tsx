"use client";

import type { DeliveryApp } from "@/lib/shift-types";

export default function AppPicker({
  apps,
  value,
  onChange,
}: {
  apps: DeliveryApp[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="אפליקציה">
      {apps.map((a) => {
        const selected = a.id === value;
        return (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(a.id)}
            className={`flex items-center gap-2 rounded-full border-2 px-4 py-2 text-base font-medium transition ${
              selected ? "text-white" : "border-gray-200 bg-white text-gray-800"
            }`}
            style={selected ? { backgroundColor: a.color ?? "#0284c7", borderColor: a.color ?? "#0284c7" } : undefined}
          >
            {!selected && <span className="h-3 w-3 rounded-full" style={{ backgroundColor: a.color ?? "#9ca3af" }} />}
            {a.name}
          </button>
        );
      })}
    </div>
  );
}
