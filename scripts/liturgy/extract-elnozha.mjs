// scripts/liturgy/extract-elnozha.mjs — rebuilds public/liturgy-data/ from the St. Mary Elnozha decks.
//
//   node scripts/liturgy/extract-elnozha.mjs ["<path to 'St.Mary Elnozha Liturgy Powerpoint'>"]
//
// The decks (≈265 MB, git-ignored) are the source of truth for the Mass, Tasbeha, Agpeya and seasonal
// rites. Output (committed): one JSON per deck + catalog.json. Every verse carries Unicode Coptic
// (converted from the legacy CS/Athanasius fonts), Coptic in Arabic letters, and the Arabic text; every
// section carries its liturgical role (priest / deacon / people / reader / all).
// ELNOZHA_OUT writes somewhere else (to compare before replacing the data), ELNOZHA_CACHE holds the converted decks.
// Legacy .ppt decks are converted with LibreOffice (soffice) into node_modules/.cache/elnozha-pptx.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { readPptx } from "./pptx-reader.mjs";
import { structureDeck } from "./structure.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.resolve(process.argv[2] || path.join(ROOT, "St.Mary Elnozha Liturgy Powerpoint"));
const OUT = process.env.ELNOZHA_OUT ? path.resolve(process.env.ELNOZHA_OUT) : path.join(ROOT, "public", "liturgy-data");
const CACHE = process.env.ELNOZHA_CACHE ? path.resolve(process.env.ELNOZHA_CACHE) : path.join(ROOT, "node_modules", ".cache", "elnozha-pptx");
const SOFFICE = [process.env.SOFFICE, "C:/Program Files/LibreOffice/program/soffice.exe", "/usr/bin/soffice", "/usr/bin/libreoffice"]
  .filter(Boolean)
  .find((p) => fs.existsSync(p));

if (!fs.existsSync(SRC)) {
  console.error(`Source folder not found: ${SRC}`);
  process.exit(1);
}

const rel = (p) => path.relative(SRC, p).split(path.sep).join("/");
const deckId = (relPath) => "d" + crypto.createHash("sha1").update(relPath.replace(/\.pptx?$/i, "")).digest("hex").slice(0, 10);
const prettyTitle = (relPath) =>
  path.posix.basename(relPath).replace(/\.pptx?$/i, "").replace(/^\d+\s*-?\s*/, "").replace(/\s+/g, " ").trim();

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.pptx?$/i.test(e.name) && !e.name.startsWith("~$")) out.push(p);
  }
  return out;
}

// 1. Inventory: prefer .pptx; convert a .ppt only when no .pptx twin exists.
const files = walk(SRC).sort((a, b) => a.localeCompare(b, "ar"));
const byStem = new Map();
for (const f of files) {
  const stem = rel(f).replace(/\.pptx?$/i, "");
  const prev = byStem.get(stem);
  if (!prev || /\.pptx$/i.test(f)) byStem.set(stem, f);
}
fs.mkdirSync(CACHE, { recursive: true });
const legacy = [...byStem.values()].filter((f) => /\.ppt$/i.test(f));
if (legacy.length) {
  if (!SOFFICE) {
    console.warn(`! ${legacy.length} legacy .ppt decks skipped: LibreOffice (soffice) not found`);
  } else {
    for (const f of legacy) {
      const target = path.join(CACHE, deckId(rel(f)) + ".pptx");
      if (fs.existsSync(target)) continue;
      const tmp = path.join(CACHE, "tmp");
      fs.mkdirSync(tmp, { recursive: true });
      const tmpIn = path.join(tmp, "in.ppt");
      fs.copyFileSync(f, tmpIn); // ASCII path: soffice + Arabic paths are unreliable on Windows
      execFileSync(SOFFICE, ["--headless", "--convert-to", "pptx", "--outdir", tmp, tmpIn], { stdio: "ignore", timeout: 180_000 });
      fs.renameSync(path.join(tmp, "in.pptx"), target);
      console.log(`  converted ${rel(f)}`);
    }
  }
}

// 2. Extract.
fs.rmSync(path.join(OUT, "decks"), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "decks"), { recursive: true });
const catalog = [];
const totals = { decks: 0, sections: 0, verses: 0, coptic: 0, legacyLeft: 0, roles: {} };
for (const [stem, file] of byStem) {
  const relPath = rel(file);
  const id = deckId(relPath);
  const source = /\.ppt$/i.test(file) ? path.join(CACHE, id + ".pptx") : file;
  if (!fs.existsSync(source)) continue;
  let deck;
  try {
    deck = await readPptx(fs.readFileSync(source));
  } catch (err) {
    console.warn(`! cannot read ${relPath}: ${err.message}`);
    continue;
  }
  const title = prettyTitle(relPath);
  const folder = path.posix.dirname(stem);
  const { sections, links } = structureDeck(deck, { deckTitle: title, deckId: id });

  // Resolve links to other decks into deck ids.
  const resolved = [];
  for (const l of links) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(relPath), l.target.split("#")[0]));
    const targetStem = target.replace(/\.pptx?$/i, "");
    if (!byStem.has(targetStem)) continue;
    resolved.push({ label: l.label || prettyTitle(target), deck: deckId(target), afterSection: l.afterSection });
  }

  const roles = {};
  let verses = 0;
  for (const s of sections) {
    roles[s.speaker] = (roles[s.speaker] ?? 0) + 1;
    totals.roles[s.speaker] = (totals.roles[s.speaker] ?? 0) + 1;
    for (const v of s.verses) {
      verses++;
      if (v.coptic) totals.coptic++;
      if (v.coptic && /[A-Za-z]{3,}/.test(v.coptic)) totals.legacyLeft++;
    }
  }
  totals.decks++;
  totals.sections += sections.length;
  totals.verses += verses;
  const doc = { id, title, folder, path: relPath, slides: deck.slides.length, sections, links: resolved };
  fs.writeFileSync(path.join(OUT, "decks", `${id}.json`), JSON.stringify(doc));
  catalog.push({ id, title, folder, path: relPath, slides: deck.slides.length, sections: sections.length, verses, roles });
}

catalog.sort((a, b) => a.path.localeCompare(b.path, "ar"));
const version = crypto.createHash("sha1").update(JSON.stringify(catalog)).digest("hex").slice(0, 12);
fs.writeFileSync(path.join(OUT, "catalog.json"), JSON.stringify({ version, generatedFrom: "St. Mary Elnozha (Cairo) liturgy decks", decks: catalog }, null, 1));
console.log(JSON.stringify(totals, null, 1));
