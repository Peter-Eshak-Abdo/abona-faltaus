/** @jest-environment jsdom */
import fs from "node:fs";
import path from "node:path";
import { serverMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { parseLastReading } from "@/lib/last-reading";
import { normalizeEmail, normalizePastedText, normalizeQuizCode, toLatinDigits } from "@/lib/normalize-input";
import { fitWithin, imageProblem, MAX_IMAGE_INPUT } from "@/lib/prepare-image";
import { STORAGE_FULL, storageGuardScript } from "@/lib/storage-guard";

describe("typed and pasted input", () => {
  it.each([" ٤٨٥٨-٣٦٨١ ", "4858 3681", "‏۴۸۵۸۳۶۸۱", "4858–3681\n"])("reads the quiz code in %j", (raw) => {
    expect(normalizeQuizCode(raw)).toBe("48583681");
  });

  it("limits a quiz code to the longest valid one", () => {
    expect(normalizeQuizCode("1234567890123")).toBe("1234567890");
  });

  it("converts Arabic-Indic and Persian digits only", () => {
    expect(toLatinDigits("مزمور ٢٣:۴")).toBe("مزمور 23:4");
  });

  it("cleans e-mail addresses", () => {
    expect(normalizeEmail("  Mina@Example.COM​ ")).toBe("mina@example.com");
  });

  it("removes invisible characters and odd spaces from pasted text, keeps line breaks, emoji and tashkeel", () => {
    expect(normalizePastedText("﻿سلام ونعمة​  \r\n\r\n\r\n\r\nلكم")).toBe("سلام ونعمة\n\nلكم");
    expect(normalizePastedText("👨‍👩‍👧 قُدُّوسٌ")).toBe("👨‍👩‍👧 قُدُّوسٌ");
    expect(normalizePastedText(" a\n b ", { singleLine: true })).toBe("a b");
  });
});

describe("pictures", () => {
  it("refuses other file types, SVG included, and oversized files", () => {
    expect(imageProblem({ type: "image/svg+xml", size: 10 })).toBe("type");
    expect(imageProblem({ type: "application/pdf", size: 10 })).toBe("type");
    expect(imageProblem({ type: "image/jpeg", size: MAX_IMAGE_INPUT + 1 })).toBe("size");
    expect(imageProblem({ type: "image/jpeg", size: 0 })).toBe("size");
    expect(imageProblem({ type: "image/png", size: 1000 })).toBeNull();
  });

  it("shrinks to fit and never enlarges", () => {
    expect(fitWithin(4000, 3000, 512)).toEqual({ width: 512, height: 384 });
    expect(fitWithin(100, 50, 512)).toEqual({ width: 100, height: 50 });
  });
});

describe("fetchWithTimeout", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  // A connection that never answers, like captive or dead Wi-Fi.
  const hang = () =>
    jest.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));

  it("gives up on a request that never answers", async () => {
    global.fetch = hang() as unknown as typeof fetch;
    await expect(fetchWithTimeout("/x", {}, 10)).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("still honours the caller's own abort", async () => {
    global.fetch = hang() as unknown as typeof fetch;
    const c = new AbortController();
    const p = fetchWithTimeout("/x", { signal: c.signal }, 5_000);
    c.abort(new Error("left the page"));
    await expect(p).rejects.toThrow("left the page");
  });
});

describe("error texts", () => {
  it.each(["Failed to fetch", "Load failed", "Timed out", "Unexpected token < in JSON", 'null value violates not-null constraint', undefined])("never shows %j", (m) => {
    expect(serverMessage(m, "تعذّر")).toBe("تعذّر");
  });
  it("shows the server's Arabic text to Arabic readers and the translation to others", () => {
    expect(serverMessage("النص طويل", "x")).toBe("النص طويل");
    window.history.pushState({}, "", "/en/chat");
    expect(serverMessage("النص طويل", "Too long")).toBe("Too long");
    window.history.pushState({}, "", "/");
  });
});

describe("continue reading", () => {
  it("accepts only same-site paths", () => {
    expect(parseLastReading('{"href":"/bible","title":"التكوين","detail":"3"}')).toEqual({ href: "/bible", title: "التكوين", detail: "3" });
    for (const href of ["https://evil.example", "//evil.example", "javascript:alert(1)"]) {
      expect(parseLastReading(JSON.stringify({ href, title: "x" }))).toBeNull();
    }
  });
});

describe("blocked storage", () => {
  const run = (win: object) => new Function("window", storageGuardScript)(win);

  it("replaces a localStorage that throws with an in-memory one", () => {
    const win = {} as Window;
    for (const n of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(win, n, { configurable: true, get: () => { throw new DOMException("denied", "SecurityError"); } });
    }
    run(win);
    win.localStorage.setItem("a", "1");
    expect(win.localStorage.getItem("a")).toBe("1");
    expect(win.localStorage.getItem("b")).toBeNull();
    win.localStorage.removeItem("a");
    expect(win.localStorage.length).toBe(0);
  });

  it("leaves a working storage alone", () => {
    const store = { getItem: () => null };
    const win = { localStorage: store, sessionStorage: store };
    run(win);
    expect(win.localStorage).toBe(store);
  });

  it("drops a write when it is full, says so, and still throws what is not about room", async () => {
    let wrong = new DOMException("full", "QuotaExceededError");
    class Storage {
      getItem() {
        return null;
      }
      setItem() {
        throw wrong;
      }
    }
    const store = new Storage();
    const said: string[] = [];
    run({ Storage, localStorage: store, sessionStorage: store, dispatchEvent: (e: Event) => said.push(e.type) });
    expect(() => (store.setItem as (k: string, v: string) => void)("a", "1")).not.toThrow();
    await new Promise((r) => setTimeout(r, 5));
    expect(said).toEqual([STORAGE_FULL]);
    wrong = new DOMException("no", "SecurityError");
    expect(() => store.setItem()).toThrow("no");
  });
});

describe("source rules", () => {
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? walk(p) : p.endsWith(".tsx") ? [p] : [];
    });
  const files = [...walk(path.join(process.cwd(), "app")), ...walk(path.join(process.cwd(), "components"))];

  it("copying and sharing go through lib/share (clipboard fallback, honest messages)", () => {
    expect(files.filter((f) => /navigator\.(share\(|clipboard)/.test(fs.readFileSync(f, "utf8")))).toEqual([]);
  });

  it("no blocking alert() dialogs", () => {
    expect(files.filter((f) => /^(?!\s*(\/\/|\*)).*(?<![\w.])alert\(/m.test(fs.readFileSync(f, "utf8")))).toEqual([]);
  });
});

test("no page waits for ever: requests from pages and components have a time limit", () => {
  // Each of these passes its own signal, or nobody waits for it.
  const OWN_LIMIT = new Set(["components/auth/SocialSignIn.tsx", "components/ChatBot.tsx", "components/reviews/ReviewsShowcase.tsx"]);
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) return p === "app/api" ? [] : files(p);
      return /\.tsx?$/.test(e.name) ? [p] : [];
    });
  const bare = [...files("app"), ...files("components")].filter((f) => !OWN_LIMIT.has(f) && /(?:await|return|^|=|\()\s*fetch\(/m.test(fs.readFileSync(f, "utf8")));
  expect(bare).toEqual([]);
});
