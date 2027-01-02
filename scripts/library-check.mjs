// scripts/library-check.mjs — npm run library:check: does every outside link of the servants' library still open? YouTube is asked through its
// oEmbed address, which answers 404 for a film that was removed. A site that refuses programs (403, 429) is listed, not counted as dead.
import fs from "node:fs";

const source = fs.readFileSync("lib/servant-library.ts", "utf8");
// The file shortens its addresses: `${ST}/…` with a constant, and YT("id") for a film.
const constants = Object.fromEntries([...source.matchAll(/^const (\w+) = "(https:[^"]+)"/gm)].map((m) => [m[1], m[2]]));
const whole = source.replace(/\$\{(\w+)\}/g, (all, name) => constants[name] ?? all).replace(/\bYT\("([\w-]+)"\)/g, '"https://www.youtube.com/watch?v=$1"');
const urls = [...new Set(whole.match(/https:\/\/[^\s"'`)]+/g))].filter((u) => !u.includes("${"));
const results = await Promise.all(
  urls.map(async (url) => {
    const film = /youtube\.com\/watch|youtu\.be\//.test(url);
    try {
      const res = await fetch(film ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}` : url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "Mozilla/5.0 (link check)" } });
      return [res.status, url];
    } catch (e) {
      return [e.name, url];
    }
  }),
);
const refused = results.filter(([s]) => [401, 403, 429, 999].includes(s));
const dead = results.filter(([s]) => !(s < 400) && ![401, 403, 429, 999].includes(s));
for (const [s, url] of refused) console.log(`?  ${s} ${url}`);
for (const [s, url] of dead) console.log(`✗  ${s} ${url}`);
console.log(`${urls.length} links: ${urls.length - dead.length - refused.length} open, ${refused.length} refuse programs, ${dead.length} dead`);
process.exitCode = dead.length ? 1 : 0;
