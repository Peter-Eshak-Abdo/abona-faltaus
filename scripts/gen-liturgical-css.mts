// Regenerates app/liturgical-themes.css from lib/liturgical-themes.ts.
//   node scripts/gen-liturgical-css.mts      (Node >= 22.18 runs TypeScript by type stripping)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { liturgicalThemeCss } from "../lib/liturgical-themes.ts";

const out = fileURLToPath(new URL("../app/liturgical-themes.css", import.meta.url));
writeFileSync(out, liturgicalThemeCss());
console.log(`wrote ${out}`);
