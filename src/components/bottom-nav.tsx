"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const items = [
  {
    href: "/",
    label: "בית",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />
      </svg>
    ),
  },
  {
    href: "/stats",
    label: "סטטיסטיקה",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M5 20V13M12 20V5M19 20v-9" />
      </svg>
    ),
  },
  {
    href: "/patur",
    label: "עוסק פטור",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M6 3.5h12V20l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3L6 20z" />
        <path d="M9 8h6M9 11.5h6M9 15h3" />
      </svg>
    ),
  },
  {
    href: "/account",
    label: "חשבון",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="8.5" r="3.5" />
        <path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5" />
      </svg>
    ),
  },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/90 backdrop-blur-md">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {items.map((item) => {
          const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 pt-2 text-[11px] transition-colors ${
                  active ? "font-semibold text-ink" : "text-ink-3"
                }`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-brand/20 text-brand-dark" : ""}`}>
                  <span className="block size-[22px]">{item.icon}</span>
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
