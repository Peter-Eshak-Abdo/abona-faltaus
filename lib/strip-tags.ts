// lib/strip-tags.ts — dependency-free, linear-time HTML → plain-text helpers.
//
// Regex tag strippers such as `/<[^>]*>?/g` are both incomplete (CodeQL
// js/incomplete-multi-character-sanitization, js/bad-tag-filter) and easy to bypass with nested or
// unterminated markup. This scanner walks the string once, drops every tag, drops the *contents* of
// raw-text elements (script/style/…), and guarantees that no "<" survives in the output, so the
// result can never be parsed back into markup.

const RAW_TEXT_ELEMENTS = ["script", "style", "noscript", "iframe", "object", "template", "textarea", "title"];

function isTagStart(ch: string | undefined): boolean {
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  // a-z, A-Z, "/", "!", "?" — anything else after "<" is literal text in HTML.
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || ch === "/" || ch === "!" || ch === "?";
}

function readTagName(tag: string): string {
  let name = "";
  for (const ch of tag) {
    const c = ch.charCodeAt(0);
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57)) name += ch;
    else break;
  }
  return name.toLowerCase();
}

/** Removes every HTML tag (and the contents of script/style-like elements). Output contains no "<". */
export function stripTags(input: string): string {
  const lower = input.toLowerCase();
  const n = input.length;
  let out = "";
  let i = 0;
  while (i < n) {
    const lt = input.indexOf("<", i);
    if (lt === -1) {
      out += input.slice(i);
      break;
    }
    out += input.slice(i, lt);
    if (!isTagStart(input[lt + 1])) {
      // A bare "<" (e.g. "a < b") is text, but we still never emit it.
      i = lt + 1;
      continue;
    }
    const gt = input.indexOf(">", lt + 1);
    if (gt === -1) break; // unterminated tag: fail closed and drop the rest
    const name = readTagName(input.slice(lt + 1, gt));
    i = gt + 1;
    if (RAW_TEXT_ELEMENTS.includes(name)) {
      const close = lower.indexOf(`</${name}`, i);
      if (close === -1) break; // unterminated raw-text element: drop the rest
      const closeEnd = input.indexOf(">", close);
      i = closeEnd === -1 ? n : closeEnd + 1;
    }
  }
  return out;
}

/** HTML → plain text for clipboard/TTS/search. Decodes the few entities the datasets use. */
export function htmlToPlainText(input: string): string {
  return stripTags(input.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n"))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "‹")
    .replace(/&gt;/g, "›")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

const DANGEROUS_PROTOCOLS = /(?:javascript|vbscript|data)\s*:/gi;

/** Removes pseudo-protocol prefixes until none is left (so "javajavascript:script:" cannot reassemble). */
export function stripDangerousProtocols(input: string): string {
  let out = input;
  let prev: string;
  do {
    prev = out;
    out = out.replace(DANGEROUS_PROTOCOLS, "");
  } while (out !== prev);
  return out;
}

/**
 * Plausible e-mail check without a backtracking regex (CodeQL js/polynomial-redos):
 * one "@", non-empty local part, a dotted domain, no whitespace / , { } " characters, ≤ 254 chars.
 */
export function isPlausibleEmail(value: string): boolean {
  const email = value.trim();
  if (email.length < 3 || email.length > 254) return false;
  if (/[\s,{}"]/.test(email)) return false;
  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;
  const domain = email.slice(at + 1);
  const dot = domain.indexOf(".");
  return dot > 0 && !domain.endsWith(".") && !domain.includes("..");
}

/**
 * Normalise untrusted plain-text input before storing it: drops every HTML tag (and script/style
 * contents) with a linear scanner, then removes javascript:/vbscript:/data: prefixes until none is
 * left. React escapes text on output anyway; this keeps stored data free of markup.
 */
export function sanitizeInput(input: unknown): string {
  if (typeof input !== "string") return "";
  return stripDangerousProtocols(stripTags(input)).trim();
}
