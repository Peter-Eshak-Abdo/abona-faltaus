/**
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useModalA11y } from "@/lib/use-modal-a11y";
import { useWakeLock } from "@/lib/use-wake-lock";
import { clampScaleIndex, FONT_SCALES } from "@/lib/reading-comfort";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = path.resolve(__dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

// jsdom has no layout: every element reports no client rects. Pretend everything is rendered.
beforeAll(() => {
  Element.prototype.getClientRects = function () {
    return [{}] as unknown as DOMRectList;
  };
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0) as unknown as number;
  globalThis.cancelAnimationFrame = (id: number) => clearTimeout(id);
});

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const tick = () => act(() => new Promise((r) => setTimeout(r, 5)));
const key = (k: string, shiftKey = false) =>
  act(() => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true }));
  });

describe("useModalA11y", () => {
  let closed = 0;
  function Harness() {
    const [open, setOpen] = useState(false);
    const ref = useModalA11y(() => {
      closed++;
      setOpen(false);
    }, "حوار تجريبي");
    return createElement(
      "div",
      null,
      createElement("button", { id: "opener", onClick: () => setOpen(true) }, "open"),
      open &&
        createElement(
          "div",
          { ref, id: "dlg" },
          createElement("button", { id: "first" }, "a"),
          createElement("input", { id: "mid" }),
          createElement("button", { id: "last" }, "b"),
        ),
    );
  }

  it("is a labelled modal dialog that traps Tab, closes on Escape and restores focus", async () => {
    closed = 0;
    act(() => root.render(createElement(Harness)));
    const opener = document.getElementById("opener") as HTMLButtonElement;
    opener.focus();
    act(() => opener.click());
    await tick();

    const dlg = document.getElementById("dlg")!;
    expect(dlg.getAttribute("role")).toBe("dialog");
    expect(dlg.getAttribute("aria-modal")).toBe("true");
    expect(dlg.getAttribute("aria-label")).toBe("حوار تجريبي");
    expect(document.activeElement?.id).toBe("first");

    document.getElementById("last")!.focus();
    key("Tab");
    expect(document.activeElement?.id).toBe("first");
    key("Tab", true);
    expect(document.activeElement?.id).toBe("last");

    key("Escape");
    await tick();
    expect(closed).toBe(1);
    expect(document.getElementById("dlg")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe("useWakeLock", () => {
  function Probe({ on }: { on: boolean }) {
    const s = useWakeLock(on);
    return createElement("span", { id: "wl" }, `${s.supported}:${s.active}`);
  }

  it("requests the screen lock when enabled, re-requests after the page is shown again, releases on disable", async () => {
    const sentinels: Array<{ released: boolean; release: jest.Mock; listeners: Array<() => void> }> = [];
    const request = jest.fn(async () => {
      const s = {
        released: false,
        listeners: [] as Array<() => void>,
        release: jest.fn(async () => {
          s.released = true;
          s.listeners.forEach((l) => l());
        }),
        addEventListener: (_: string, cb: () => void) => s.listeners.push(cb),
      };
      sentinels.push(s);
      return s;
    });
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });

    act(() => root.render(createElement(Probe, { on: true })));
    await tick();
    expect(request).toHaveBeenCalledWith("screen");
    expect(document.getElementById("wl")!.textContent).toBe("true:true");

    // The browser drops the lock when the tab is hidden; coming back acquires a new one.
    await act(async () => {
      await sentinels[0].release();
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await tick();
    expect(request).toHaveBeenCalledTimes(2);

    act(() => root.render(createElement(Probe, { on: false })));
    await tick();
    expect(sentinels[1].release).toHaveBeenCalled();
    expect(document.getElementById("wl")!.textContent).toBe("true:false");
    Reflect.deleteProperty(navigator, "wakeLock");
  });

  it("reports unsupported browsers without throwing", async () => {
    act(() => root.render(createElement(Probe, { on: true })));
    await tick();
    expect(document.getElementById("wl")!.textContent).toBe("false:false");
  });
});

describe("reading comfort toolbar", () => {
  it("clamps any stored (possibly corrupt) scale index into range", () => {
    expect(clampScaleIndex(-5)).toBe(0);
    expect(clampScaleIndex(99)).toBe(FONT_SCALES.length - 1);
    expect(clampScaleIndex(2.4)).toBe(2);
  });

  it("is mounted on the Mass, Tasbeha, Agpeya and Bible readers", () => {
    // The Mass and the Tasbeha share one reader.
    for (const page of ["liturgies", "tasbeha"]) expect(read(`app/[locale]/${page}/page.tsx`)).toContain("<LiturgyReader");
    for (const file of ["components/liturgy-reader/LiturgyReader.tsx", "app/[locale]/agpeya/page.tsx", "app/[locale]/bible/page.tsx", "app/[locale]/readings/page.tsx", "app/[locale]/synaxarium/page.tsx"]) {
      expect({ file, mounted: read(file).includes("<ReadingComfortToolbar") }).toEqual({ file, mounted: true });
    }
  });
});

describe("site-wide a11y guards", () => {
  const layout = read("app/[locale]/layout.tsx");
  const css = read("app/globals.css");

  it("renders a skip link to the single focusable <main> and no bottom bar", () => {
    expect(layout).toMatch(/<a href="#main-content" className="skip-link">/);
    expect(read("components/ClientLayoutAnimation.tsx")).toMatch(/id="main-content"\s+tabIndex=\{-1\}/);
    // The links that were in the old bottom bar are in the menu of every page header.
    expect(layout).not.toContain("SiteFooter");
    expect(read("components/shell/PageHeader.tsx")).toContain("<SiteMenu");
  });

  it("styles keyboard focus and honours reduced motion (CSS and framer-motion)", () => {
    expect(css).toContain(":focus-visible");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(read("app/providers.tsx")).toContain('<MotionConfig reducedMotion={motionLevel === "full" ? "user" : "always"}>');
  });

  it("gives every custom overlay dialog semantics, a focus trap and Escape", () => {
    const files = [
      "components/shell/Modal.tsx",
      "components/navigation/GlobalSearchModal.tsx",
      "components/quiz/CreateQuizDialog.tsx",
      "components/quiz/QuizCard.tsx",
      "components/quiz/QRCodeSection.tsx",
      "components/notes/LessonsSidebar.tsx",
      "components/slides/PresentationBuilderClient.tsx",
      "components/home/MysteriousExperience.tsx",
      "app/[locale]/al7an/page.tsx",
      "app/[locale]/articles/ArticlesClient.tsx",
      "app/[locale]/calendar/page.tsx",
      "app/[locale]/forms/page.tsx",
      "app/[locale]/preparation/page.tsx",
      "app/[locale]/saraha/page.tsx",
      "app/[locale]/synaxarium/page.tsx",
    ];
    for (const f of files) {
      const src = read(f);
      expect({ f, hook: src.includes("useModalA11y(") && /ref=\{\w+(Ref)\}/.test(src) }).toEqual({ f, hook: true });
    }
  });

  it("the Bible and icon dialogs use the shared modal", () => {
    for (const f of ["components/bible/BibleSearch.tsx", "components/bible/DayModal.tsx", "components/bible/VerseTranslationModal.tsx", "components/icon-generator/IconDetails.tsx"])
      expect({ f, shared: /<(Modal|SheetContent|DialogContent)\b/.test(read(f)) }).toEqual({ f, shared: true });
  });

  it("announces quiz verdicts, chat streaming and connectivity changes", () => {
    expect(read("app/[locale]/exam/individual-questions/exam-individual/page.tsx")).toMatch(/role="status" aria-live="polite"/);
    expect(read("components/ChatBot.tsx")).toMatch(/role="log"[^>]*\saria-live="polite"/);
    expect(read("components/OfflineNotification.tsx")).toContain('role="status"');
  });

  it("has the same A11y strings in every locale", () => {
    const keys = (l: string) => Object.keys(JSON.parse(read(`messages/${l}.json`)).A11y ?? {}).sort();
    expect(keys("ar").length).toBeGreaterThan(10);
    expect(keys("en")).toEqual(keys("ar"));
    expect(keys("cop")).toEqual(keys("ar"));
  });

  it("documents the accessibility statement and links it from the README", () => {
    const doc = read("ACCESSIBILITY.md");
    for (const h of ["WCAG 2.1", "Keyboard", "Screen reader", "Contrast", "Reduced motion", "Known limitations", "Feedback"]) {
      expect({ h, present: doc.includes(h) }).toEqual({ h, present: true });
    }
    expect(read("README.md")).toContain("ACCESSIBILITY.md");
  });
});
