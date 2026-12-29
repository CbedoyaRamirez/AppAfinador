// Minimal static server for the exported app (out/), used by Playwright and for
// local checks. Mirrors the rewrites a host needs (Next static-export guide):
// /ruta → ruta.html, and the RSC segment path quirk documented in PLAN §6.
// Usage: PORT=4320 node scripts/serve-out.mjs
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const ROOT = path.resolve("out");
const PORT = Number(process.env.PORT ?? 4320);
// Serve under a sub-path like GitHub Pages does (BASE_PATH=/AppAfinador).
const BASE = (process.env.BASE_PATH ?? "").replace(/\/+$/, "");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function resolveFile(pathname) {
  const base = path.join(ROOT, pathname);
  if (!base.startsWith(ROOT)) return null;
  const name = path.basename(pathname);
  const segment = /^(__next\..+)\.([^.]+\.txt)$/.exec(name);
  const tries = [base, `${base}.html`, path.join(base, "index.html")];
  if (segment) tries.push(path.join(path.dirname(base), segment[1], segment[2]));
  return tries.find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
}

http
  .createServer((req, res) => {
    let pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    if (BASE) {
      if (pathname === "/" || pathname === BASE) {
        res.writeHead(302, { location: `${BASE}/` });
        res.end();
        return;
      }
      pathname = pathname.startsWith(`${BASE}/`) ? pathname.slice(BASE.length) : "/__outside_base__";
    }
    const file = resolveFile(pathname);
    if (!file) {
      const notFound = path.join(ROOT, "404.html");
      res.writeHead(404, { "content-type": TYPES[".html"] });
      res.end(fs.existsSync(notFound) ? fs.readFileSync(notFound) : "Not found");
      return;
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "no-cache",
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`serving out/ on http://localhost:${PORT}${BASE}/`));
