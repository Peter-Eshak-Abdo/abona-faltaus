/** @jest-environment jsdom */
import fs from "node:fs";
import path from "node:path";
import splash from "@/lib/apple-splash.json";
import { soundElement, unlockAtFirstTap } from "@/lib/audio/first-tap";
import { closeInstallMessage, installMessageAway } from "@/lib/install-prompt";

const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
const png = (f: string) => {
  const b = fs.readFileSync(path.join(process.cwd(), "public", f));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

describe("the app on an iPhone", () => {
  it("every splash picture has exactly the pixels of its screen: iOS ignores any other", () => {
    for (const { url, media } of splash) {
      const [w, h, r] = ["device-width", "device-height", "device-pixel-ratio"].map((k) => Number(new RegExp(`${k}: (\\d+)`).exec(media)![1]));
      expect([url, ...png(url)]).toEqual([url, w! * r!, h! * r!]);
    }
    // iPhone SE, 13 mini, 14, 15, 16 Pro and 17, Air, 17 Pro Max
    for (const size of ["375px", "390px", "393px", "402px", "420px", "430px", "440px"]) expect(splash.some((s) => s.media.includes(`device-width: ${size}`))).toBe(true);
  });
  it("has the four touch icons in their sizes, and Apple's own name for the app mode", () => {
    const layout = read("app/[locale]/layout.tsx");
    for (const n of [120, 152, 167, 180]) {
      expect(layout).toContain(`apple-touch-icon-${n}x${n}.png`);
      expect(png(`images/icons/apple-touch-icon-${n}x${n}.png`)).toEqual([n, n]);
    }
    for (const word of ['"apple-mobile-web-app-capable": "yes"', '"black-translucent"', 'viewportFit: "cover"', "startupImage: appleSplash"]) expect(layout).toContain(word);
  });
  it("no page or dialog is as tall as 100vh, which on an iPhone reaches under Safari's bar", () => {
    const walk = (dir: string): string[] => fs.readdirSync(path.join(process.cwd(), dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith(".tsx") ? [`${dir}/${e.name}`] : []));
    const bad = [...walk("app"), ...walk("components")].filter((f) => !f.endsWith("TestClient.tsx") && /\b(?:min-|max-)?h-screen\b|max-h-\[\d+vh\]|100vh/.test(read(f)));
    expect(bad).toEqual([]);
  });
});

describe("a closed install message", () => {
  const DAY = 86_400_000;
  beforeEach(() => localStorage.clear());
  it("stays away for 14 days, then 60, then 180", () => {
    let now = 1_000_000_000_000;
    expect(installMessageAway(now)).toBe(false);
    for (const days of [14, 60, 180, 180]) {
      closeInstallMessage(now);
      expect(installMessageAway(now + days * DAY - 1)).toBe(true);
      now += days * DAY;
      expect(installMessageAway(now)).toBe(false);
    }
  });
  it("closed in an older version: away for 60 days from now", () => {
    localStorage.setItem("pwa_message_closed", "true");
    expect(installMessageAway(5 * DAY)).toBe(true);
    expect(installMessageAway(64 * DAY)).toBe(true);
    expect(installMessageAway(65 * DAY)).toBe(false);
  });
  it("broken storage shows it again, without an error", () => {
    localStorage.setItem("pwa_message_closed", "{");
    expect(installMessageAway()).toBe(false);
  });
});

it("sounds that start by themselves use elements started in the first tap", () => {
  const play = jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  const before = soundElement("/a.mp3");
  const off = unlockAtFirstTap(2);
  expect(play).not.toHaveBeenCalled();
  window.dispatchEvent(new Event("touchend"));
  expect(play).toHaveBeenCalledTimes(2);
  window.dispatchEvent(new Event("touchend"));
  expect(play).toHaveBeenCalledTimes(2);
  const sound = soundElement("/sounds/tick.mp3");
  expect(sound).not.toBe(before);
  expect(play.mock.contexts).toContain(sound);
  expect(sound.src).toMatch(/tick\.mp3$/);
  off();
});
