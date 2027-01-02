// lib/csv.ts — tables as CSV files that Excel opens in Arabic.

/** One cell. A cell that starts like a formula gets a quote mark first: Excel would run what a stranger typed. */
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = typeof value === "string" && /^[\s]*[=+\-@\t\r]/.test(text) && !/^[+-]?[\d\s().-]+$/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** With the byte order mark: without it Excel shows Arabic as scrambled letters. */
export const toCsv = (rows: readonly (readonly unknown[])[]): string => `\ufeff${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;

/** A name for a file, in any language, without the characters that Windows refuses. */
export const fileName = (title: string, ending: string): string => `${title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "abona-faltaus"}.${ending}`;

export const csvFile = (title: string, rows: readonly (readonly unknown[])[]): File => new File([toCsv(rows)], fileName(title, "csv"), { type: "text/csv;charset=utf-8" });
