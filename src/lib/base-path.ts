/**
 * Sub-path the app is served from (e.g. "/AppAfinador" on GitHub Pages; empty
 * locally). Next's basePath only prefixes next/link and /_next/*: every other
 * absolute URL to public/ must go through withBase() (ARCHITECTURE §8).
 */
export const BASE_PATH = normalize(process.env.NEXT_PUBLIC_BASE_PATH ?? "");

export function normalize(base: string): string {
  const trimmed = base.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

/** Prefixes an absolute app path ("/sw.js") with the base path. */
export function withBase(path: string, base: string = BASE_PATH): string {
  if (!path.startsWith("/")) throw new Error(`withBase expects an absolute path, got "${path}"`);
  return `${base}${path}`;
}
