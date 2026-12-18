// lib/inline-script.ts — values written into an inline <script>.
const ESCAPES: Record<string, string> = { "<": "\\u003C", ">": "\\u003E", "/": "\\u002F", "\u2028": "\\u2028", "\u2029": "\\u2029" };

/**
 * JSON that is safe inside <script>…</script>: JSON.stringify alone leaves "</script>", "<!--" and the two Unicode line
 * separators as they are, so a value could end the script element (or the statement) and start its own.
 */
export const scriptJson = (value: unknown): string => JSON.stringify(value).replace(/[<>/\u2028\u2029]/g, (c) => ESCAPES[c]);
