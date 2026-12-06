// lib/sanitize-html.ts — single entry point for rendering HTML strings with
// dangerouslySetInnerHTML. Allow-list based; safe on both server and client.
import DOMPurify from "dompurify";

const ALLOWED_TAGS = [
  "p", "br", "b", "strong", "i", "em", "u", "span", "div", "ul", "ol", "li",
  "blockquote", "code", "pre", "table", "thead", "tbody", "tr", "th", "td", "h1", "h2", "h3", "h4", "h5", "h6", "sub", "sup", "hr", "a",
];
const ALLOWED_ATTR = ["href", "target", "rel", "dir", "lang"];

/** Strips every tag; used where no DOM is available (SSR). */
function stripTags(html: string): string {
  return html.replace(/<[^>]*>?/g, "");
}

export function sanitizeHtml(html: unknown): string {
  if (typeof html !== "string" || html.length === 0) return "";
  if (typeof window === "undefined" || !DOMPurify.isSupported) {
    // No DOM => cannot run DOMPurify. Fail closed (plain text) instead of returning raw HTML.
    return stripTags(html);
  }
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|\/|#)/i,
  });
}
