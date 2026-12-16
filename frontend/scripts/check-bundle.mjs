import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const dist = new URL("../dist/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL(".vite/manifest.json", dist)));
const entry = Object.keys(manifest).find((key) => manifest[key].isEntry);
if (!entry) throw new Error("No application entry in Vite manifest");

function javascript(key, files = new Set()) {
  const chunk = manifest[key];
  if (files.has(chunk.file)) return files;
  files.add(chunk.file);
  for (const child of chunk.imports ?? []) javascript(child, files);
  return files;
}

function budget(label, files, limit) {
  const size =
    [...files].reduce(
      (total, file) =>
        total + gzipSync(readFileSync(new URL(file, dist))).length,
      0,
    ) / 1024;
  console.log(`${label} ${size.toFixed(1)} / ${limit} KiB gzip`);
  if (size > limit) process.exitCode = 1;
}

const initial = javascript(entry);
budget("Initial JavaScript", initial, 165);
for (const key of Object.keys(manifest).filter(
  (key) => manifest[key].isDynamicEntry,
)) {
  const extra = [...javascript(key)].filter((file) => !initial.has(file));
  budget(key, extra, key.endsWith("/IDS.tsx") ? 525 : 35);
}
