// lib/liturgical-theme-boot.ts — server side: the tiny inline script that applies the liturgical
// theme before first paint (no flash of the wrong colours, even on a first visit).
//
// The layout is static, so "today" cannot be decided on the server. Instead the script carries a
// compact table of theme *transitions* (start date → theme) for the next two years, computed with
// the real liturgical engine at build time, and picks the entry for today's date in Cairo. The
// client provider then recomputes with the engine, so the site stays correct even past the table.
import { scriptJson } from "./inline-script";
import { getLiturgicalDay } from "./coptic-liturgical-engine";
import { themeKeyForDay, type LiturgicalThemeKey } from "./liturgical-themes";

export const THEME_MODE_KEY = "liturgical-theme";
export const THEME_CACHE_KEY = "liturgical-theme-cache";

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** [yyyy-mm-dd, key] whenever the theme changes, starting at `from`. */
export function themeTransitions(from: Date, days: number): Array<[string, LiturgicalThemeKey]> {
  const out: Array<[string, LiturgicalThemeKey]> = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
  let last: LiturgicalThemeKey | null = null;
  for (let i = 0; i < days; i++) {
    const key = themeKeyForDay(getLiturgicalDay(d));
    if (key !== last) {
      out.push([iso(d), key]);
      last = key;
    }
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Inline, dependency-free, wrapped in try/catch: a storage error must never break the page. */
export function liturgicalBootScript(now: Date = new Date()): string {
  const start = new Date(now.getTime() - 7 * 86_400_000);
  const table = scriptJson(themeTransitions(start, 760));
  return `(function(){try{var d=document.documentElement,s=window.localStorage,m=s.getItem(${scriptJson(
    THEME_MODE_KEY,
  )})||"auto";if(m==="off")return;var k=null;if(m!=="auto"&&/^[a-z_]+$/.test(m)){k=m}else{var t=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo"}).format(new Date());var c=JSON.parse(s.getItem(${scriptJson(
    THEME_CACHE_KEY,
  )})||"null");if(c&&c.date===t){k=c.key}else{var T=${table};for(var i=0;i<T.length&&T[i][0]<=t;i++)k=T[i][1]}}if(k)d.setAttribute("data-liturgical",k)}catch(e){}})();`;
}
