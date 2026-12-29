// Post-build: writes out/sw.js from the public/sw.js template with the list of
// every exported file and a content hash as cache version (ARCHITECTURE §8).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const OUT = "out";
const TEMPLATE = "public/sw.js";
const EXCLUDE = new Set(["/sw.js", "/.nojekyll"]);
// Same base path the app was built with (GitHub Pages: /AppAfinador).
const BASE = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

if (!fs.existsSync(OUT)) {
  console.error("build-sw: out/ not found — run `next build` first");
  process.exit(1);
}

const files = walk(OUT)
  .map((f) => "/" + path.relative(OUT, f).split(path.sep).join("/"))
  .filter((url) => !EXCLUDE.has(url) && !url.endsWith(".map"))
  .sort();

const hash = crypto.createHash("sha256");
for (const url of files) {
  hash.update(url);
  hash.update(fs.readFileSync(path.join(OUT, url)));
}
const version = hash.digest("hex").slice(0, 12);

const template = fs.readFileSync(TEMPLATE, "utf8");
if (!template.includes("/*__PRECACHE__*/ []") || !template.includes("__VERSION__")) {
  console.error("build-sw: template placeholders missing in public/sw.js");
  process.exit(1);
}
const urls = files.map((url) => BASE + url);
const sw = template.replace("/*__PRECACHE__*/ []", JSON.stringify(urls)).replace("__VERSION__", version);
fs.writeFileSync(path.join(OUT, "sw.js"), sw);
console.log(`build-sw: ${urls.length} files precached under "${BASE || "/"}", version ${version}`);
