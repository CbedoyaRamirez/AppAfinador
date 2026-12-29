"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/tuner", label: "Afinador", ready: true },
  { href: "/harmonica", label: "Armónica", ready: true },
  { href: "/settings", label: "Ajustes", ready: false },
] as const;

/** Main navigation (RF-U08). Unbuilt sections are shown but disabled. */
export function AppNav() {
  const pathname = usePathname();
  return (
    <header className="border-b border-line">
      <nav
        aria-label="Principal"
        className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-2 sm:gap-3"
      >
        <Link href="/" className="mr-auto font-display text-2xl font-black tracking-[0.18em] uppercase">
          Afinador
        </Link>
        {ITEMS.map((item) =>
          item.ready ? (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              className="min-h-12 rounded px-3 py-3 text-sm font-semibold tracking-widest uppercase text-muted aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
            >
              {item.label}
            </Link>
          ) : (
            <span
              key={item.href}
              aria-disabled="true"
              title="Disponible próximamente"
              className="hidden min-h-12 cursor-not-allowed px-3 py-3 text-sm tracking-widest uppercase text-muted/70 sm:inline"
            >
              {item.label}
            </span>
          ),
        )}
      </nav>
    </header>
  );
}
