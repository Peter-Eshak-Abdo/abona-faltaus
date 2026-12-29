#!/usr/bin/env node
// Builds public/data/katameros.json (references only, no text) from the open-source Katameros database.
//
//   git clone --depth 1 https://github.com/pierresaid/katameros-api <dir>      (MIT)
//   node scripts/katameros/build-lectionary.mjs <dir>/Core/KatamerosDatabase.db <dir>/Core/Factories/Feasts
//
// Tables in the output, all keyed by strings ("month-day", "month-nthSunday", "week-weekday", feast id):
//   annual, sunday, lent, pentecost, feast  -> { v:[psalm,gospel]?, m:[psalm,gospel]?, l:[pauline,catholic,acts,psalm,gospel], p?, vp? }
//   pascha                                  -> { day: [{ hour, eve, ot:[…], nt:[…], ps:[…], go:[…] }] }
// Reference syntax: "book.chapter:verses", verses = "3", "3-9", "3-end", "5,7"; "4:16-5:9" crosses chapters;
// "+" continues the same reading, "|" separates readings (prophecies). Book ids 1-66 = the usual canon, then BOOKS.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const [dbFile, feastsDir] = process.argv.slice(2);
if (!dbFile || !feastsDir) {
  console.error("usage: build-lectionary.mjs <KatamerosDatabase.db> <Factories/Feasts dir>");
  process.exit(1);
}
const db = new DatabaseSync(dbFile, { readOnly: true });
const norm = (r) => (r ? r.replaceAll("*@+", "+").replaceAll("@", "|").replace(/\s+/g, "") : null);
const pair = (a, b) => (a && b ? [norm(a), norm(b)] : undefined);
const row = (r) => {
  const out = {
    v: pair(r.V_Psalm_Ref, r.V_Gospel_Ref),
    m: pair(r.M_Psalm_Ref, r.M_Gospel_Ref),
    l: [r.P_Gospel_Ref, r.C_Gospel_Ref, r.X_Gospel_Ref, r.L_Psalm_Ref, r.L_Gospel_Ref].map(norm),
  };
  if (r.Prophecy) out.p = norm(r.Prophecy);
  return out;
};
const table = (sql, key) => {
  const out = {};
  for (const r of db.prepare(sql).all()) if (!(key(r) in out)) out[key(r)] = row(r);
  return out;
};

const src = (name) => fs.readFileSync(path.join(feastsDir, `${name}.cs`), "utf8").replace(/^\s*\/\/.*$/gm, "");
const args = (code, fn) =>
  [...code.matchAll(new RegExp(`${fn}\\(([^;]*?)\\)(?=[,;\\s)])`, "g"))].map((m) => [...m[1].matchAll(/"([^"]*)"|\bnull\b/g)].map((x) => x[1] ?? null));

/** The services of a feast written in code: MakeVespers / MakeMatins / MakeLitugy calls, in order. */
function feast(code) {
  const [v] = args(code, "MakeVespers");
  const [m] = args(code, "MakeMatins");
  const [l] = args(code, "MakeLitugy");
  const out = {};
  if (v) out.v = pair(v[0], v[1]);
  if (v?.[2]) out.vp = norm(v[2]);
  if (m) out.m = pair(m[0], m[1]);
  if (m?.[2]) out.p = norm(m[2]);
  out.l = l.map(norm);
  return out;
}
const method = (code, name) => {
  const at = code.search(new RegExp(`> ${name}\\(`));
  if (at < 0) throw new Error(`no ${name}`);
  const next = code.indexOf("async Task", at + 10);
  return code.slice(at, next < 0 ? undefined : next);
};

const feasts = {
  nativity: feast(src("Christmas")),
  annunciation: feast(src("Annunciation")),
  entry_egypt: feast(src("EgyptEntrance")),
  presentation: feast(src("TempleEntrance")),
  theophany_paramoun: feast(src("ParamounTheophany")),
  cross_1: feast(method(src("Cross"), "ConstructFeastOfTheCross")),
  cross_2: feast(method(src("Cross"), "ConstructFeastOfTheCross2")),
  cross_3: feast(method(src("Cross"), "ConstructFeastOfTheCross3")),
  nineveh_1: feast(method(src("Ninevah"), "ConstructFastOfNinevah1")),
  nineveh_2: feast(method(src("Ninevah"), "ConstructFastOfNinevah2")),
  nineveh_3: feast(method(src("Ninevah"), "ConstructFastOfNinevah3")),
  jonah_passover: feast(src("Jonas")),
  lent_eve_saturday: feast(src("GreatLentPreparationSaturday")),
  lent_eve_sunday: feast(src("GreatLentPreparationSunday")),
  lazarus_saturday: feast(src("LazarusSaturday")),
  joyous_saturday: feast(src("PaschaSaturday")),
};
{
  // Palm Sunday: four Gospels in the Liturgy; the first and last have a psalm.
  const code = src("PalmSunday");
  const g = args(code, "MakePsalmAndGospel");
  const f = feast(code);
  f.l = [...f.l.slice(0, 3), norm(g[0][0]), g.map((x) => x[1]).join("|")];
  f.l2 = norm(g[3][0]);
  feasts.palm_sunday = f;
}
{
  const code = src("Easter");
  const v = (n) => norm(new RegExp(`${n} = "([^"]+)"`).exec(code)[1]);
  feasts.easter = {
    m: args(code, "MakeMatins")[0].slice(0, 2).map(norm),
    l: ["paulineRef", "catholicRef", "actsRef", "psalmRef", "gospelRef"].map(v),
  };
}

const HOURS = { First: 1, Third: 3, Sixth: 6, Ninth: 9, Eleventh: 11, Twelfth: 12 };
function pascha(name) {
  const code = src(name);
  return code
    .split(/new Section\(SectionType\./)
    .slice(1)
    .map((s) => {
      const [, eve, hour] = /^(Eve)?(\w+?)Hour/.exec(s);
      const out = { hour: HOURS[hour], eve: !!eve, ot: args(s, "MakeOldTestament").map((a) => norm(a[0])), nt: [], ps: [], go: [] };
      for (const fn of ["MakeActs", "MakePauline"]) out.nt.push(...args(s, fn).map((a) => norm(a[0])));
      const lists = [...s.matchAll(/Tk\.A\(([^)]*)\)/g)].map((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => norm(x[1])));
      if (lists.length) [out.ps, out.go] = lists;
      else {
        const [a] = args(s, "MakePsalmAndGospelLent");
        out.ps = [norm(a[0])];
        out.go = [norm(a[1])];
      }
      return out;
    });
}

const out = {
  source: "https://github.com/pierresaid/katameros-api (MIT)",
  annual: table("select * from AnnualReadings order by Id", (r) => `${r.Month_Number}-${r.Day}`),
  sunday: table("select * from SundayReadings order by Id", (r) => `${r.Month_Number}-${r.Day}`),
  lent: table("select * from GreatLentReadings where Week < 10 order by Id", (r) => `${r.Week}-${r.DayOfWeek}`),
  pentecost: table("select * from PentecostReadings order by Id", (r) => `${r.Week}-${r.DayOfWeek}`),
  feast: feasts,
  pascha: Object.fromEntries(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((d) => [d.toLowerCase(), pascha(`Pascha${d}`)])),
};
// Rows where the database disagrees with St-Takla's Katameros and the Coptish datastore (and, for the first three,
// with the published readings of the Metropolis of the Southern United States, suscopts.org). Checked December 2026.
out.annual["4-13"] = out.annual["3-11"];
out.annual["4-23"] = out.annual["1-4"];
out.annual["11-26"] = out.annual["1-4"];
out.lent["4-5"].l[2] = "44.22:17-24";

// Services the database lacks (its authors left the first two commented out as unchecked). References and the wording of
// the psalms checked against the Holy Week slides of the parish (public/liturgy-data: decks d3a993bef46, d20574b677a,
// d5786220aa7 and d68e1235eaf); psalms here are in the numbers of our Bible. At the basin the Church also reads abridged
// passages of Exodus 14-15 and Joshua 1 and 3, which no reference can give.
const hour = (hour, eve, ot, ps, go, more = {}) => ({ hour, eve, ot, nt: [], ps: [ps], go: [go], ...more });
out.pascha.sunday = [
  hour(9, false, ["25.1:1-4", "36.3:11-20"], "19.8:2,3", "40.21:10-17"),
  hour(11, false, ["23.48:12-22", "34.1:2-8"], "19.8:2,1", "40.20:20-28"),
  hour(1, true, ["36.1:2-12"], "19.27:6-8", "43.12:20-36"),
  hour(3, true, ["36.1:14-2:2"], "19.28:9,2", "42.9:18-22"),
  hour(6, true, ["29.1:5-15"], "19.29:1-2", "41.10:32-34"),
  hour(9, true, ["33.2:3-10"], "19.17:6,1", "41.8:27-33"),
  hour(11, true, ["33.3:1-4"], "19.18:17-18", "40.17:19-23"),
];
const eleventh = out.pascha.thursday.findIndex((h) => h.hour === 11 && !h.eve);
out.pascha.thursday.splice(
  eleventh,
  0,
  hour(0, false, ["1.18:1-22", "20.9:1-11", "23.4:2-4", "23.55:1-56:1", "26.36:25-28", "26.47:1-9"], "19.51:7,10", "43.13:1-17", { nt: ["54.4:9-5:10"], service: "basin" }),
  hour(0, false, [], "19.23:5+19.41:9", "40.26:20-29", { nt: ["46.11:23-34"], service: "liturgy" }),
);

// References written with the verse numbers of the Septuagint or the Hebrew Bible, in the numbers of our Arabic Bible.
const RENUMBER = { "49.2:1-23": "49.2:1-22", "26.21:33-37": "26.21:28-32", "19.101:1,9": "19.102:1,8" };
let json = JSON.stringify(out);
for (const [from, to] of Object.entries(RENUMBER)) json = json.replaceAll(`"${from}"`, `"${to}"`);

fs.writeFileSync(path.join("public", "data", "katameros.json"), json + "\n");
for (const k of Object.keys(out)) if (k !== "source") console.log(k, Object.keys(out[k]).length);
console.log(fs.statSync("public/data/katameros.json").size, "bytes");
