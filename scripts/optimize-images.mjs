#!/usr/bin/env node
// scripts/optimize-images.mjs — lossless-looking recompression of large raster assets in public/.
//
//   node scripts/optimize-images.mjs            # dry run: report savings
//   node scripts/optimize-images.mjs --write    # overwrite files that get >= 10% smaller
//
// JPEG -> mozjpeg q80 (same dimensions), PNG -> max zlib + adaptive filtering (palette only if it
// stays visually lossless: icons/screenshots are left in truecolour). Never changes a file's
// format or name, so no reference has to change. Idempotent: re-running finds nothing to do.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const WRITE = process.argv.includes("--write");
const ROOTS = ["public/al7an/hazat", "public/images", "public/exam"];
const MIN_BYTES = 100 * 1024;
const MIN_GAIN = 0.1;

const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(jpe?g|png)$/i.test(e.name) && fs.statSync(p).size >= MIN_BYTES) files.push(p);
  }
};
for (const r of ROOTS) if (fs.existsSync(r)) walk(r);

let before = 0;
let after = 0;
let changed = 0;
for (const f of files) {
  const input = fs.readFileSync(f);
  const img = sharp(input, { failOn: "none" });
  const out = /\.png$/i.test(f)
    ? await img.png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 }).toBuffer()
    : await img.jpeg({ quality: 80, mozjpeg: true, progressive: true }).toBuffer();
  before += input.length;
  if (out.length <= input.length * (1 - MIN_GAIN)) {
    after += out.length;
    changed++;
    if (WRITE) fs.writeFileSync(f, out);
  } else {
    after += input.length;
  }
}
const mb = (n) => (n / 1e6).toFixed(2);
console.log(
  `${WRITE ? "optimized" : "would optimize"} ${changed}/${files.length} files: ${mb(before)} MB -> ${mb(after)} MB (-${mb(before - after)} MB)`,
);
