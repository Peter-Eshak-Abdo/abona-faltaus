// After `next build`: how much each server function carries. Vercel refuses one above 250 MB, and only when it deploys.
// One path.join(process.cwd(), "public", <variable>) is enough to pack a whole folder, so the limit here is lower.
import fs from "node:fs";
import path from "node:path";

const LIMIT_MB = 150;
const ROOT = path.join(".next", "server", "app");

const sizes = fs
  .readdirSync(ROOT, { recursive: true })
  .filter((name) => name.endsWith(".nft.json"))
  .map((name) => {
    const manifest = path.join(ROOT, name);
    const folders = {};
    let total = 0;
    for (const file of JSON.parse(fs.readFileSync(manifest, "utf8")).files) {
      const full = path.resolve(path.dirname(manifest), file);
      const size = fs.statSync(full, { throwIfNoEntry: false })?.size ?? 0;
      const folder = path.relative(process.cwd(), full).split(path.sep).slice(0, 3).join("/");
      folders[folder] = (folders[folder] ?? 0) + size;
      total += size;
    }
    const heaviest = Object.entries(folders).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return { route: name.replace(".js.nft.json", "").replaceAll("\\", "/"), mb: total / 1e6, heaviest };
  })
  .sort((a, b) => b.mb - a.mb);

const line = ({ route, mb, heaviest }) => `${mb.toFixed(0)} MB  ${route}  (${heaviest.map(([f, s]) => `${f} ${(s / 1e6).toFixed(0)}`).join(", ")})`;
const over = sizes.filter((s) => s.mb > LIMIT_MB);
if (over.length) {
  console.error(`Server functions above ${LIMIT_MB} MB (Vercel's limit is 250):\n${over.map(line).join("\n")}`);
  process.exit(1);
}
console.log(`Largest server function: ${line(sizes[0])}`);
