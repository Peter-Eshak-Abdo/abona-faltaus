// scripts/liturgy/pptx-reader.mjs — reads a .pptx into positioned text shapes (no rendering).
// Minimal, dependency-light: jszip (already a dependency via pptxgenjs/docx) + a tiny XML tree parser.
import JSZip from "jszip";
import path from "node:path";

// ── tiny XML → tree ────────────────────────────────────────────────────────────────────────────
const ENT = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
export function unescapeXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (m, e) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] ?? m;
  });
}

export function parseXml(xml) {
  const root = { name: "#root", attrs: {}, children: [], text: "" };
  const stack = [root];
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const top = stack[stack.length - 1];
    if (m[6] !== undefined) { top.text += unescapeXml(m[6]); continue; }
    if (m[5] !== undefined) { top.text += m[5]; continue; }
    if (!m[2]) continue; // PI / comment
    if (m[1]) { stack.pop(); continue; }
    const attrs = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unescapeXml(a[2] ?? a[3] ?? "");
    const el = { name: m[2], attrs, children: [], text: "" };
    top.children.push(el);
    if (!m[4]) stack.push(el);
  }
  return root;
}
export const kids = (el, name) => (el?.children ?? []).filter((c) => !name || c.name === name);
export const kid = (el, name) => (el?.children ?? []).find((c) => c.name === name);
export function find(el, name) {
  if (!el) return undefined;
  for (const c of el.children) {
    if (c.name === name) return c;
    const f = find(c, name);
    if (f) return f;
  }
  return undefined;
}
export function findAll(el, name, out = []) {
  for (const c of el?.children ?? []) {
    if (c.name === name) out.push(c);
    findAll(c, name, out);
  }
  return out;
}

// ── helpers ────────────────────────────────────────────────────────────────────────────────────
function relsMap(xml) {
  const map = {};
  if (!xml) return map;
  for (const r of findAll(parseXml(xml), "Relationship")) map[r.attrs.Id] = { target: r.attrs.Target, type: r.attrs.Type, mode: r.attrs.TargetMode };
  return map;
}
function resolvePart(base, target) {
  return path.posix.normalize(path.posix.join(path.posix.dirname(base), target));
}
function xfrmOf(spPr) {
  const x = find(spPr, "a:xfrm");
  if (!x) return null;
  const off = kid(x, "a:off");
  const ext = kid(x, "a:ext");
  const chOff = kid(x, "a:chOff");
  const chExt = kid(x, "a:chExt");
  if (!off || !ext) return null;
  const r = { x: +off.attrs.x, y: +off.attrs.y, w: +ext.attrs.cx, h: +ext.attrs.cy };
  if (chOff && chExt) Object.assign(r, { chX: +chOff.attrs.x, chY: +chOff.attrs.y, chW: +chExt.attrs.cx || 1, chH: +chExt.attrs.cy || 1 });
  return r;
}
function phKey(ph) {
  if (!ph) return null;
  return { type: ph.attrs.type || "body", idx: ph.attrs.idx ?? null };
}
function placeholderBoxes(xml) {
  const boxes = [];
  if (!xml) return boxes;
  for (const sp of findAll(parseXml(xml), "p:sp")) {
    const ph = find(find(sp, "p:nvSpPr"), "p:ph");
    const box = xfrmOf(kid(sp, "p:spPr"));
    if (ph && box) boxes.push({ ...phKey(ph), box });
  }
  return boxes;
}
function matchPlaceholder(boxes, key) {
  if (!key) return null;
  return (
    boxes.find((b) => key.idx != null && b.idx === key.idx) ||
    boxes.find((b) => b.type === key.type) ||
    (["title", "ctrTitle"].includes(key.type) ? boxes.find((b) => ["title", "ctrTitle"].includes(b.type)) : null) ||
    null
  )?.box ?? null;
}

/** Text runs of a <p:txBody>, grouped into paragraphs. */
function defaultFont(el) {
  const d = el ? find(el, "a:defRPr") : null;
  return kid(d, "a:latin")?.attrs.typeface || kid(d, "a:cs")?.attrs.typeface || null;
}

function readParagraphs(txBody, hyperlinkRels) {
  const paras = [];
  const bodyFont = defaultFont(kid(txBody, "a:lstStyle"));
  for (const p of kids(txBody, "a:p")) {
    const paraFont = defaultFont(kid(p, "a:pPr")) || kid(kid(p, "a:endParaRPr"), "a:latin")?.attrs.typeface || bodyFont;
    const runs = [];
    for (const r of p.children) {
      if (r.name === "a:br") { runs.push({ text: "\n" }); continue; }
      if (r.name !== "a:r" && r.name !== "a:fld") continue;
      const rPr = kid(r, "a:rPr");
      const t = kid(r, "a:t");
      const latin = kid(rPr, "a:latin")?.attrs.typeface;
      const cs = kid(rPr, "a:cs")?.attrs.typeface;
      const sym = kid(rPr, "a:sym")?.attrs.typeface;
      const color = find(kid(rPr, "a:solidFill"), "a:srgbClr")?.attrs.val ?? null;
      const hl = kid(rPr, "a:hlinkClick");
      runs.push({
        text: t?.text ?? "",
        font: latin || sym || cs || paraFont || null,
        color: color ? color.toUpperCase() : null,
        bold: rPr?.attrs.b === "1",
        size: rPr?.attrs.sz ? +rPr.attrs.sz : null,
        link: hl ? hyperlinkRels[hl.attrs["r:id"]] ?? null : null,
      });
    }
    paras.push(runs);
  }
  return paras;
}

/** A table becomes one pseudo-shape per cell, positioned on the table grid (mirrored when rtl="1"). */
function collectTable(frame, ctx, transform, out) {
  const tbl = find(frame, "a:tbl");
  if (!tbl) return;
  const fx = find(kid(frame, "p:xfrm"), "a:off");
  const fe = find(kid(frame, "p:xfrm"), "a:ext");
  const frameBox = { x: +(fx?.attrs.x ?? 0), y: +(fx?.attrs.y ?? 0), w: +(fe?.attrs.cx ?? ctx.slideW), h: +(fe?.attrs.cy ?? 0) };
  const rtl = kid(tbl, "a:tblPr")?.attrs.rtl === "1";
  const cols = findAll(kid(tbl, "a:tblGrid"), "a:gridCol").map((c) => +c.attrs.w || 0);
  const totalW = cols.reduce((a, b) => a + b, 0) || frameBox.w;
  let y = frameBox.y;
  for (const tr of kids(tbl, "a:tr")) {
    const h = +tr.attrs.h || 370840;
    let col = 0;
    for (const tc of kids(tr, "a:tc")) {
      const span = +(tc.attrs.gridSpan ?? 1);
      const startCol = col;
      col += 1;
      if (tc.attrs.hMerge === "1" || tc.attrs.vMerge === "1") continue;
      const before = cols.slice(0, startCol).reduce((a, b) => a + b, 0);
      const width = cols.slice(startCol, startCol + span).reduce((a, b) => a + b, 0);
      if (span > 1) col += span - 1;
      const x = rtl ? frameBox.x + (totalW - before - width) : frameBox.x + before;
      const txBody = kid(tc, "a:txBody");
      if (!txBody) continue;
      const paragraphs = readParagraphs(txBody, ctx.rels);
      if (!paragraphs.some((p) => p.some((r) => r.text.trim()))) continue;
      out.push({ name: "table-cell", placeholder: null, box: transform({ x, y, w: width, h }), paragraphs, link: null });
    }
    y += h;
  }
}

/** Walks a spTree (recursing into groups) and yields text shapes with absolute boxes. */
function collectShapes(tree, ctx, transform, out) {
  for (const el of tree.children) {
    if (el.name === "p:grpSp") {
      const g = xfrmOf(kid(el, "p:grpSpPr"));
      let t = transform;
      if (g && g.chW) {
        const sx = g.w / g.chW;
        const sy = g.h / g.chH;
        t = (b) => transform({ x: g.x + (b.x - g.chX) * sx, y: g.y + (b.y - g.chY) * sy, w: b.w * sx, h: b.h * sy });
      }
      collectShapes(el, ctx, t, out);
      continue;
    }
    if (el.name === "p:graphicFrame") {
      collectTable(el, ctx, transform, out);
      continue;
    }
    if (el.name !== "p:sp") continue;
    const txBody = kid(el, "p:txBody");
    if (!txBody) continue;
    const nv = kid(el, "p:nvSpPr");
    const ph = phKey(find(nv, "p:ph"));
    const name = kid(nv, "p:cNvPr")?.attrs.name ?? "";
    const shapeLink = find(kid(nv, "p:cNvPr"), "a:hlinkClick");
    let box = xfrmOf(kid(el, "p:spPr"));
    if (!box && ph) box = matchPlaceholder(ctx.layoutBoxes, ph) || matchPlaceholder(ctx.masterBoxes, ph);
    if (!box) box = { x: 0, y: out.length ? out[out.length - 1].box.y + 1 : 0, w: ctx.slideW, h: ctx.slideH / 10 };
    const paragraphs = readParagraphs(txBody, ctx.rels);
    if (!paragraphs.some((p) => p.some((r) => r.text.trim()))) continue;
    out.push({
      name,
      placeholder: ph?.type ?? null,
      box: transform(box),
      paragraphs,
      link: shapeLink ? ctx.rels[shapeLink.attrs["r:id"]] ?? null : null,
    });
  }
}

/** Reads every slide of a .pptx buffer: [{ number, shapes, links }]. */
export async function readPptx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const read = async (p) => (zip.file(p) ? zip.file(p).async("string") : null);
  const presXml = await read("ppt/presentation.xml");
  const pres = parseXml(presXml);
  const sz = find(pres, "p:sldSz");
  const slideW = +(sz?.attrs.cx ?? 9144000);
  const slideH = +(sz?.attrs.cy ?? 6858000);
  const presRels = relsMap(await read("ppt/_rels/presentation.xml.rels"));
  const order = findAll(find(pres, "p:sldIdLst"), "p:sldId").map((s) => resolvePart("ppt/presentation.xml", presRels[s.attrs["r:id"]].target));

  const layoutCache = new Map();
  const slides = [];
  for (const [i, part] of order.entries()) {
    const xml = await read(part);
    if (!xml) continue;
    const rels = relsMap(await read(part.replace(/slides\/(slide\d+\.xml)$/, "slides/_rels/$1.rels")));
    const layoutRel = Object.values(rels).find((r) => r.type?.endsWith("/slideLayout"));
    let layoutBoxes = [];
    let masterBoxes = [];
    if (layoutRel) {
      const layoutPart = resolvePart(part, layoutRel.target);
      if (!layoutCache.has(layoutPart)) {
        const lxml = await read(layoutPart);
        const lrels = relsMap(await read(layoutPart.replace(/slideLayouts\/(slideLayout\d+\.xml)$/, "slideLayouts/_rels/$1.rels")));
        const masterRel = Object.values(lrels).find((r) => r.type?.endsWith("/slideMaster"));
        const mxml = masterRel ? await read(resolvePart(layoutPart, masterRel.target)) : null;
        layoutCache.set(layoutPart, { layout: placeholderBoxes(lxml), master: placeholderBoxes(mxml) });
      }
      ({ layout: layoutBoxes, master: masterBoxes } = layoutCache.get(layoutPart));
    }
    const tree = find(parseXml(xml), "p:spTree");
    const shapes = [];
    collectShapes(tree, { rels, layoutBoxes, masterBoxes, slideW, slideH }, (b) => b, shapes);
    slides.push({ number: i + 1, shapes });
  }
  return { slideW, slideH, slides };
}
