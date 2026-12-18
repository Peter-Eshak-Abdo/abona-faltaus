/**
 * Layout regressions found with Lighthouse (mobile):
 * - Every page was wrapped in a framer-motion fade starting at opacity 0, so the server HTML stayed
 *   invisible until hydration (3.5-5 s of LCP render delay on every page).
 * - Pages had zero or one <main> each (al7an/prayers none): the layout now provides the single landmark.
 * - A full-screen onboarding modal opened by itself on the first visit and became the home page's LCP.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(__dirname, "..", "..");
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), "utf8");

function tsxFiles(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === "node_modules" ? [] : tsxFiles(rel);
    return d.name.endsWith(".tsx") ? [rel] : [];
  });
}

describe("layout", () => {
  const wrapper = read("components", "ClientLayoutAnimation.tsx");

  it("does not fade in the first page (server HTML paints without waiting for JS)", () => {
    // The state of the first page has no `enter`, so the server HTML carries no animation.
    expect(wrapper).toMatch(/useState<\{[^>]*\}>\(\{ path: pathname \}\)/);
  });

  it("is the page's single <main> landmark", () => {
    expect(wrapper).toMatch(/<main\b/);
    const others = [...tsxFiles("app"), ...tsxFiles("components")]
      .filter((f) => !f.endsWith("ClientLayoutAnimation.tsx"))
      // The global 404 and error pages are outside the locale layout and its wrapper.
      .filter((f) => !["app/not-found.tsx", "app/error.tsx", "app/global-error.tsx"].includes(f.replace(/\\/g, "/")))
      .filter((f) => /<main\b/.test(fs.readFileSync(path.join(ROOT, f), "utf8")));
    expect(others).toEqual([]);
  });

  it("keeps the page-container spacing rules on div[data-page-main]", () => {
    expect(read("app", "globals.css")).toContain("[data-page-main] > :first-child");
  });
});

describe("home onboarding", () => {
  it("invites instead of opening a modal by itself", () => {
    const tour = read("components", "home", "ServantOnboardingTour.tsx");
    expect(tour).not.toMatch(/setTimeout\([\s\S]{0,80}setIsOpen\(true\)/);
    expect(tour).toMatch(/aria-label=/);
  });
});
