// Coptic written with Arabic letters (قبطي معرّب), by the rules of the Bohairic pronunciation the church uses today.
// It is a reading aid made by rule, and is labelled as one wherever it is shown; a text that came written by hand
// (the hymns) is always preferred.

const VOWELS = "ⲁⲉⲏⲓⲟⲩⲱ";
const isVowel = (c: string | undefined) => c !== undefined && VOWELS.includes(c);
const FRONT = "ⲉⲏⲓⲩ";

const PLAIN: Record<string, string> = {
  ⲁ: "ا", ⲅ: "غ", ⲇ: "ذ", ⲍ: "ز", ⲏ: "ي", ⲑ: "ث", ⲓ: "ي", ⲕ: "ك", ⲗ: "ل", ⲙ: "م", ⲛ: "ن", ⲝ: "كس", ⲟ: "و",
  ⲡ: "ب", ⲣ: "ر", ⲥ: "س", ⲧ: "ت", ⲩ: "ي", ⲫ: "ف", ⲯ: "بس", ⲱ: "و", ϣ: "ش", ϥ: "ف", ϧ: "خ", ϩ: "ه", ϭ: "تش", ϯ: "تي",
};
/** Abbreviated holy names, read in full, and the small words of the Greek doxology. */
const NAMES: [RegExp, string][] = [
  [/^ⲓⲏⲥ$/, "إيسوس"], [/^(ⲡ?)ⲭⲥ$/, "$1إخرستوس"], [/^ⲥⲱⲣ$/, "سوتير"], [/^ⲡⲛⲁ$/, "إبنيفما"], [/^ⲉⲑⲩ$/, "إثؤواب"],
  [/^⳪$/, "إتشويس"], [/^ⲡ⳪$/, "إبتشويس"], [/^ⲫϯ$/, "إفنوتي"], [/^ⲕⲁⲓ$/, "كي"], [/^ⲩⲓⲱ$/, "إيو"],
];
const MARK = /[\u0300\u0305]/;

function word(raw: string): string {
  const lower = raw.toLowerCase();
  const bare = lower.replace(/[\u0300\u0305]/g, "");
  for (const [re, name] of NAMES) if (re.test(bare)) return bare.replace(re, name).replace("ⲡ", "بي");
  const letters: { c: string; marked: boolean }[] = [];
  for (const ch of lower) {
    if (MARK.test(ch)) { if (letters.length && ch === "\u0300") letters[letters.length - 1].marked = true; } else letters.push({ c: ch, marked: false });
  }
  let out = "";
  for (let i = 0; i < letters.length; i++) {
    const { c, marked } = letters[i];
    const next = letters[i + 1]?.c;
    const first = i === 0;
    // A consonant with a jinkim is a syllable of its own and begins with a short «إ»; hymn books leave a space before it.
    if (marked && !isVowel(c) && (first || i < letters.length - 1)) out += first ? "إ" : " إ";
    if (c === "⳪") { out += "تشويس"; continue; }
    if (c === "ⲟ" && next === "ⲩ") {
      out += first ? "أو" : isVowel(letters[i - 1]?.c) || isVowel(letters[i + 2]?.c) ? "ؤو" : "و";
      i++;
      continue;
    }
    if (c === "ⲁ") { out += first || (marked && isVowel(letters[i - 1]?.c)) ? "أ" : "ا"; continue; }
    if (c === "ⲉ") {
      if (next === "ⲓ") i++;
      out += !first ? "ي" : next === "ⲓ" ? "إي" : "إ";
      continue;
    }
    if (c === "ⲏ" || c === "ⲓ" || c === "ⲩ") {
      if (c === "ⲩ" && (letters[i - 1]?.c === "ⲁ" || letters[i - 1]?.c === "ⲉ")) out += "ف";
      else out += first ? "إي" : "ي";
      continue;
    }
    if (c === "ⲟ" || c === "ⲱ") { out += first ? "أو" : "و"; continue; }
    if (c === "ⲃ") { out += isVowel(next) ? "ف" : "ب"; continue; }
    if (c === "ⲅ") { out += next && "ⲅⲕⲭⲝ".includes(next) ? "ن" : next && FRONT.includes(next) ? "ج" : "غ"; continue; }
    if (c === "ⲭ") { out += next === "ⲣ" || (next && FRONT.includes(next)) ? "خ" : "ك"; continue; }
    if (c === "ϫ") { out += "ج"; continue; }
    if (c === "ⲑ") { out += letters[i - 1] && "ⲥⲧϣ".includes(letters[i - 1].c) ? "ت" : "ث"; continue; }
    out += PLAIN[c] ?? c;
  }
  return out;
}

export function copticToArabic(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u2C80-\u2CFF\u03E2-\u03EF\u0300\u0305]+/g, word)
    .replace(/,/g, "،")
    .replace(/;/g, "؛");
}
