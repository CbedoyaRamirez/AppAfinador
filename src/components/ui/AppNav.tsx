"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSettings } from "@/state/settings";

const ITEMS = [
  { href: "/tuner", label: "Afinador" },
  { href: "/harmonica", label: "Armónica" },
  { href: "/settings", label: "Ajustes" },
] as const;

/** Main navigation (RF-U08). Fits 360 px without horizontal overflow (RF-U02). */
export function AppNav() {
  const pathname = usePathname();
  const stageMode = useSettings((s) => s.stageMode);
  // Stage mode (RF-U03) applies to the tuner only.
  if (stageMode && pathname === "/tuner") return null;
  return (
    <header className="border-b border-line">
      <nav aria-label="Principal" className="mx-auto flex max-w-5xl items-center gap-0.5 px-4 py-2 sm:gap-3">
        <Link
          href="/"
          className="mr-auto flex min-h-12 min-w-12 items-center font-display text-2xl font-black tracking-[0.18em] uppercase"
        >
          {/* Compact gauge mark on phones; the wordmark from sm up. */}
          <svg viewBox="0 0 32 24" aria-hidden="true" className="h-6 w-8 sm:hidden" fill="none" strokeLinecap="round">
            <path d="M3 21 A14 14 0 0 1 29 21" stroke="var(--ink)" strokeWidth="3" />
            <path d="M16 21 V6" stroke="var(--in-tune)" strokeWidth="3" />
          </svg>
          <span className="sr-only sm:not-sr-only">Afinador</span>
        </Link>
        {ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
            className="min-h-12 rounded px-2 py-3 text-xs font-semibold tracking-[0.12em] uppercase text-muted aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8 sm:px-3 sm:text-sm sm:tracking-widest"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
