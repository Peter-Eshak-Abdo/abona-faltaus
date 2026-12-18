/**
 * Opening the site without a connection. The installed app starts at "/": it used to show the offline page although
 * the home page was saved (next-pwa's own start-url rule), and English readers got it for every unprefixed address.
 */
import { answerNavigation, assetsOf, candidates, CORE_PAGES, findPage, isPageAddress, keepCorePages, keepOpened, keepPage, normalize, PAGES_CACHE, pageReady, preferredPrefix, savePage, STATIC_CACHE } from "@/lib/offline/pages";

const ORIGIN = "https://site.example";
const SCRIPT = "/_next/static/chunks/main-1.js";
const page = (title: string, script = SCRIPT) => `<!doctype html><html><head><script src="${script}"></script></head><body><h1>${title}</h1>${"x".repeat(600)}</body></html>`;

class MemoryCache {
  entries = new Map<string, Response>();
  private key = (r: string | Request) => new URL(typeof r === "string" ? r : r.url, ORIGIN).href;
  async match(r: string | Request) {
    return this.entries.get(this.key(r))?.clone();
  }
  async put(r: string | Request, res: Response) {
    this.entries.set(this.key(r), res);
  }
  async delete(r: string | Request) {
    return this.entries.delete(this.key(r));
  }
  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }) as Request);
  }
}
const store = new Map<string, MemoryCache>();
const open = async (name: string) => {
  if (!store.has(name)) store.set(name, new MemoryCache());
  return store.get(name)!;
};
const html = (body: string, url: string) => Object.defineProperty(new Response(body, { headers: { "content-type": "text/html; charset=utf-8", vary: "rsc" } }), "url", { value: new URL(url, ORIGIN).href });

/** What the network answers; missing = no connection. */
let network: (path: string) => Response | undefined;
const asked: string[] = [];

beforeAll(() => {
  Object.assign(globalThis, {
    self: { location: { origin: ORIGIN } },
    caches: { open, keys: async () => [...store.keys()], match: async (r: string) => (await Promise.all([...store.values()].map((c) => c.match(r)))).find(Boolean) },
  });
});
beforeEach(() => {
  store.clear();
  asked.length = 0;
  network = () => undefined;
  globalThis.fetch = (async (input: string | Request) => {
    const url = new URL(typeof input === "string" ? input : input.url, ORIGIN);
    asked.push(url.pathname + url.search);
    const res = network(url.pathname + url.search);
    if (!res) throw new TypeError("Failed to fetch");
    return res;
  }) as typeof fetch;
});
const navigate = (path: string) => ({ url: ORIGIN + path, mode: "navigate", method: "GET" }) as Request;
const offline = (path: string) => answerNavigation(navigate(path), { online: false });
const text = async (res: Response) => /<h1>(.*?)<\/h1>/.exec(await res.text())?.[1];

describe("which stored page answers an address", () => {
  it.each([
    ["/ar", "", "/", ""],
    ["/ar/bible/", "", "/bible", ""],
    ["/en/", "/en", "/", ""],
    ["/cop/agpeya?_rsc=1x2", "/cop", "/agpeya", ""],
    ["/?source=pwa&utm_medium=push", "", "/", ""],
    ["/bible?book=3&fbclid=z", "", "/bible", "?book=3"],
    ["/mass", "", "/liturgies", ""],
    ["/en/katamaros/", "/en", "/readings", ""],
    ["/english-lessons", "", "/english-lessons", ""],
  ])("%s", (address, prefix, path, query) => {
    expect(normalize(new URL(address, ORIGIN))).toEqual({ prefix, path, query });
  });

  it("prefers the reader's language for an address without one, and never changes a language that was asked for", () => {
    expect(candidates(new URL("/bible", ORIGIN), "/en")[0]).toBe("/en/bible");
    expect(candidates(new URL("/bible", ORIGIN), "")[0]).toBe("/bible");
    expect(candidates(new URL("/cop/bible", ORIGIN), "/en")).toEqual(["/cop/bible"]);
  });

  it("leaves the API, files and the sign-in callback to the network", () => {
    for (const path of ["/api/reviews", "/auth/callback?code=1", "/sw.js", "/_next/static/a.js", "/images/eagle.svg"]) expect(isPageAddress(new URL(path, ORIGIN), ORIGIN)).toBe(false);
    for (const path of ["/", "/ar", "/auth/signin", "/forms/1b4e28ba-2fa1-11d2"]) expect(isPageAddress(new URL(path, ORIGIN), ORIGIN)).toBe(true);
    expect(isPageAddress(new URL("https://other.example/"), ORIGIN)).toBe(false);
  });
});

describe("opening without a connection", () => {
  it("shows the saved page at its own address, and leads other spellings to it", async () => {
    await keepPage("/", html(page("Home"), "/"));
    await keepPage("/prayers", html(page("Prayers"), "/prayers"));
    expect(await text(await offline("/"))).toBe("Home");
    expect(await text(await offline("/prayers?utm_source=x"))).toBe("Prayers");
    for (const [from, to] of [["/ar", "/"], ["/prayers/", "/prayers"], ["/ar/prayers", "/prayers"]]) {
      const res = await offline(from);
      expect([res.status, res.headers.get("location")]).toEqual([302, ORIGIN + to]);
    }
  });

  it("opens the English pages for an English reader who starts at /", async () => {
    // The server redirected "/" to "/en": the response carries the final address.
    await keepPage("/", html(page("Home (en)"), "/en"));
    expect(await preferredPrefix()).toBe("/en");
    const res = await offline("/");
    expect([res.status, res.headers.get("location")]).toEqual([302, `${ORIGIN}/en`]);
    expect(await text(await offline("/en"))).toBe("Home (en)");
  });

  it("falls back to the offline page only for an address that was never saved", async () => {
    await keepPage("/~offline", html(page("Offline"), "/~offline"));
    await keepPage("/", html(page("Home"), "/"));
    expect(await text(await offline("/never-seen"))).toBe("Offline");
  });

  it("never keeps account or administration pages", async () => {
    await keepPage("/admin", html(page("Admin"), "/admin"));
    await keepPage("/auth/signin", html(page("Sign in"), "/auth/signin"));
    expect((await open(PAGES_CACHE)).entries.size).toBe(0);
  });
});

describe("opening with a connection", () => {
  it("shows the live page and keeps it", async () => {
    await keepPage("/", html(page("Old"), "/"));
    network = () => html(page("New"), "/");
    const tasks: Promise<unknown>[] = [];
    expect(await text(await answerNavigation(navigate("/"), { keep: (t) => tasks.push(t) }))).toBe("New");
    await Promise.all(tasks);
    expect(await text((await findPage(new URL("/", ORIGIN)))!.response)).toBe("New");
  });

  it("uses the saved page when the server is broken or too slow", async () => {
    await keepPage("/", html(page("Saved"), "/"));
    network = () => new Response("down", { status: 503 });
    expect(await text(await answerNavigation(navigate("/")))).toBe("Saved");
    globalThis.fetch = () => new Promise(() => undefined);
    expect(await text(await answerNavigation(navigate("/"), { patience: 20 }))).toBe("Saved");
  });

  it("passes the server's own error page on when nothing is saved", async () => {
    network = () => new Response("down", { status: 503 });
    expect((await answerNavigation(navigate("/new"))).status).toBe(503);
  });
});

describe("a page counts as ready only with its scripts", () => {
  it("finds scripts, styles and fonts in the HTML and in the React data", () => {
    const found = assetsOf(`<link href="/_next/static/css/a.css?x=1"><script src="/_next/static/chunks/app/%5Blocale%5D/page-2.js"></script><script>self.__next_f.push([1,"static/chunks/99-b.js"])</script><link href="/_next/static/media/f.woff2"><img src="/images/a.png">`);
    expect(found).toEqual(["/_next/static/css/a.css", "/_next/static/chunks/app/%5Blocale%5D/page-2.js", "/_next/static/chunks/99-b.js", "/_next/static/media/f.woff2"]);
  });

  it("fetches what is missing, counts files already in Workbox's precache, and fails when one cannot be had", async () => {
    network = (p) => (p === "/a" ? html(page("A"), "/a") : undefined);
    await expect(savePage("/a")).rejects.toThrow();
    expect(await pageReady("/a")).toBe(false);

    network = (p) => (p === "/a" ? html(page("A"), "/a") : new Response("js"));
    expect((await savePage("/a")).files).toBe(1);
    expect(await pageReady("/a")).toBe(true);

    store.delete(STATIC_CACHE);
    expect(await pageReady("/a")).toBe(false);
    await (await open("workbox-precache-v2")).put(`${SCRIPT}?__WB_REVISION__=1`, new Response("js"));
    expect(await pageReady("/a")).toBe(true);
  });
});

describe("the main pages", () => {
  const site = (version: string, prefix = "") => (path: string) =>
    path.startsWith("/_next/") ? new Response("js") : html(page(`${version} ${path}`, `/_next/static/chunks/${version}.js`), path === "/" && prefix ? prefix : path);

  it("are kept in the reader's language, and a new version replaces them all, visited pages too", async () => {
    network = site("v1", "/en");
    await keepCorePages();
    await keepOpened("/en/articles/7");
    const cache = await open(PAGES_CACHE);
    for (const p of CORE_PAGES) expect(cache.entries.has(`${ORIGIN}/en${p === "/" ? "" : p}`)).toBe(true);

    network = site("v2", "/en");
    await keepCorePages({ refresh: true });
    for (const [, res] of cache.entries) expect(await res.clone().text()).toContain("v2.js");
    expect(cache.entries.has(`${ORIGIN}/en/articles/7`)).toBe(true);
    expect(await preferredPrefix()).toBe("/en");
  });

  it("are not fetched again while they are ready", async () => {
    network = site("v1");
    await keepCorePages();
    asked.length = 0;
    await keepCorePages();
    expect(asked).toEqual(["/"]); // only asks which language the visitor gets
  });

  it("drops an old page that the new version could not replace, and touches nothing without a connection", async () => {
    network = site("v1");
    await keepCorePages();
    const cache = await open(PAGES_CACHE);
    network = () => undefined;
    const before = cache.entries.size;
    await keepCorePages({ refresh: true });
    expect(cache.entries.size).toBe(before);
    network = (p) => (p === "/bible" ? new Response("no", { status: 500 }) : site("v2")(p));
    await keepCorePages({ refresh: true });
    expect(cache.entries.has(`${ORIGIN}/bible`)).toBe(false);
    expect(cache.entries.size).toBe(before - 1);
  });
});
