// scripts/add-messages.mjs <file.json> — merges new interface strings into messages/{ar,en,cop}.json.
// The file: { "Namespace": { "key": ["عربي", "English"] | ["عربي", "English", "Coptic"] | { nested } } }. Without a Coptic
// string the Coptic interface shows the English one, as in the rest of the file. null removes a key.
import { readFileSync, writeFileSync } from "node:fs";
const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
["ar", "en", "cop"].forEach((locale, i) => {
  const path = new URL(`../messages/${locale}.json`, import.meta.url);
  const before = readFileSync(path, "utf8");
  const messages = JSON.parse(before);
  const merge = (to, from) => {
    for (const [key, value] of Object.entries(from)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      if (value === null) delete to[key];
      else if (Array.isArray(value)) to[key] = value[i] ?? value[1];
      else merge((to[key] = typeof to[key] === "object" ? to[key] : {}), value);
    }
  };
  merge(messages, input);
  const after = `${JSON.stringify(messages, null, 2)}\n`;
  writeFileSync(path, before.includes("\r\n") ? after.replaceAll("\n", "\r\n") : after);
});
