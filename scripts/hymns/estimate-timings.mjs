// scripts/hymns/estimate-timings.mjs — a first guess of when each phrase of a hymn is sung, for hymns nobody has timed yet.
//
//   npm run hymns:timings [-- <hymn-id> …]     (needs ffmpeg and the network; about a minute)
//
// It listens for the cantor's breaths: phrases begin after a pause, and a long phrase takes longer than a short one. The
// result is marked `exact: false` and shown to readers as approximate. Exact times, word by word, are tapped by a person at
// /admin/hymns and win over this file. A hymn with `exact: true` here is never touched.
import { spawn } from "node:child_process";
import fs from "node:fs";

const OUT = "public/data/hymn-timings.json";
const RATE = 8000;
const STEP = 400; // samples: 50 ms
const { hymns } = JSON.parse(fs.readFileSync("public/data/hymns.json", "utf8"));
const saved = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
const only = process.argv.slice(2);

const decode = (file) =>
  new Promise((done, fail) => {
    const url = `https://archive.org/download/abona-faltaus-audio/${encodeURIComponent(`${file}.mp3`)}`;
    const ffmpeg = spawn("ffmpeg", ["-v", "error", "-i", url, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"]);
    const parts = [];
    ffmpeg.stdout.on("data", (d) => parts.push(d));
    ffmpeg.on("error", fail);
    ffmpeg.on("close", (code) => {
      const all = Buffer.concat(parts);
      if (code || all.length < RATE * 16) return fail(new Error(`${file}: ffmpeg ended with ${code}`));
      done(new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + (all.length >> 2 << 2))));
    });
  });

/** Pauses of 0.3 s and more: [start, end] in seconds. Quiet = a quarter of the usual loudness. */
function pausesOf(sound) {
  const loud = [];
  for (let i = 0; i + STEP <= sound.length; i += STEP) {
    let sum = 0;
    for (let k = i; k < i + STEP; k++) sum += sound[k] ** 2;
    loud.push(Math.sqrt(sum / STEP));
  }
  const smooth = loud.map((v, i) => (v + (loud[i - 1] ?? v) + (loud[i + 1] ?? v)) / 3);
  const sorted = [...smooth].sort((a, b) => a - b);
  const quiet = sorted[Math.floor(sorted.length * 0.6)] / 4;
  const out = [];
  for (let i = 0; i < smooth.length; i++) {
    if (smooth[i] >= quiet) continue;
    let j = i;
    while (j < smooth.length && smooth[j] < quiet) j++;
    if (j - i >= 6) out.push([i / 20, j / 20]);
    i = j;
  }
  return out;
}

const weight = (row) => Math.max(4, row.cop.normalize("NFD").replace(/[^\p{L}]/gu, "").length) * (row.times ?? 1);

/** Splits [from, to] into the rows: lengths close to their weights, borders on breaths where there are any. */
function split(rows, from, to, pauses) {
  const total = rows.reduce((s, r) => s + weight(r), 0);
  const want = rows.map((r) => (weight(r) / total) * (to - from));
  const points = new Map([[from, 0], [to, 0]]);
  for (let t = from + 1; t < to; t++) points.set(Math.round(t * 20) / 20, 0);
  for (const [a, b] of pauses) if (b > from && b < to) points.set(b, Math.min(b - a, 1.5) * 0.3);
  const t = [...points.keys()].sort((a, b) => a - b);
  let cost = t.map((_, i) => (i === 0 ? 0 : Infinity));
  const came = [];
  for (const w of want) {
    const next = t.map(() => Infinity);
    const back = t.map(() => 0);
    for (let j = 1; j < t.length; j++)
      for (let i = j - 1; i >= 0; i--) {
        const long = (t[j] - t[i]) / w;
        if (long > 3) break;
        if (long < 0.3 || cost[i] === Infinity) continue;
        const c = cost[i] + (long - 1) ** 2 - points.get(t[j]);
        if (c < next[j]) [next[j], back[j]] = [c, i];
      }
    cost = next;
    came.push(back);
  }
  const ends = [];
  for (let r = rows.length - 1, j = t.length - 1; r >= 0; r--) {
    ends.unshift(t[j]);
    j = came[r][j];
  }
  return ends.map((end, i) => [Math.round((i ? ends[i - 1] : from) * 1000), Math.round(end * 1000), i]);
}

const todo = hymns.filter((h) => !saved[h.id]?.exact && (!only.length || only.includes(h.id)));
await Promise.all(todo.map(async (h) => {
  const sound = await decode(h.src);
  const length = sound.length / RATE;
  const pauses = pausesOf(sound);
  const from = pauses[0]?.[0] === 0 ? pauses[0][1] : 0;
  const last = pauses.at(-1);
  const to = last && last[1] > length - 0.3 ? last[0] : Math.floor(length);
  const marks = split(h.rows, from, to, pauses);
  saved[h.id] = { level: "row", exact: false, marks };
  const onBreath = marks.slice(1).filter(([s]) => pauses.some((p) => Math.abs(p[1] * 1000 - s) < 60)).length;
  console.log(`${h.id}: ${marks.length} phrases, ${onBreath} of ${marks.length - 1} borders on a breath`);
}));
fs.writeFileSync(OUT, `{\n${hymns.filter((h) => saved[h.id]).map(({ id }) => `${JSON.stringify(id)}: ${JSON.stringify(saved[id])}`).join(",\n")}\n}\n`);
