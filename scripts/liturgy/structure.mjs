// scripts/liturgy/structure.mjs — turns positioned slide shapes into liturgical sections:
// role (priest / deacon / people / reader / all), heading, rubric, and verses with three aligned
// columns (Unicode Coptic, Coptic in Arabic letters, Arabic translation).
import { finalizeLegacyCoptic, legacyLayoutForFont, mapLegacyRun } from "../../lib/coptic-legacy.ts";

const COPTIC_CHARS = /[Ⲁ-⳿Ϣ-ϯ]/;
const ARABIC_CHARS = /[؀-ۿ]/;
const TATWEEL_RUN = /ـ+/g;

// Colour convention of the St. Mary Elnozha decks (text colour → role).
const COLOR_ROLE = {
  CCECFF: "deacon", "99CCFF": "deacon", "66CCFF": "deacon", "00FFFF": "deacon", "33CCCC": "deacon", "0070C0": "deacon",
  FFFF99: "people", FFFF00: "people", FFFF66: "people", FFFFCC: "people", FFC000: "people",
};

const ROLE_WORDS = [
  ["priest", /(?:الكاهن|الكهنة|الأب البطريرك|الأب الأسقف|الأسقف|البطريرك|الأب الكاهن|الكاهن الخديم|رئيس الكهنة)/],
  ["deacon", /(?:الشماس|الشمامسة|الإيبودياكون|الأرشيدياكون)/],
  ["people", /(?:الشعب|المرتلون|المرتلين|الخورس|المصلون|المصلين|الحاضرون)/],
  ["reader", /(?:القارئ|القارىء|القراء)/],
  ["all", /(?:الجميع|الكل)/],
];
const SPEECH_VERB = /^(?:ثم\s+|و\s*)?(?:يقول|يقولون|يرد|يردون|يجاوب|يجاوبه|يجاوبون|يرتل|يرتلون|يُرتل|يُرَتِّل|يرد عليه|ينادي|يصرخ|يصلي|يصلى|يقرأ|يبدأ|يكمل|يختم|يرشم|يلتفت|يقف|يسجد)/;
const ENDS_WITH_SAYING = /(?:قائل(?:اً|ا|ًا|ين|ون|ة)?|بصوت عال|بصوت مرتفع)\s*[:：]?\s*$/;
// Instructions to the reader (never hymn text): parenthesised notes, "ثم …", passive "يُقال/يُرتل", or a
// liturgical action verb within the first three words. Generic openers such as "في" / "وإن" are hymn text.
const RUBRIC_START = /^(?:\(.*\)$|ثم\s|و?بعد ذلك|و?بعدها\s|تقال\s|تُقال|يقال\s|يُقال|يُرتَّ?ل|تُرتَّ?ل|يرتل\s|ترتل\s|ملحوظة|ملاحظة|تنبيه|(?:\S+\s+){0,2}(?:يقول|يصلي|يصلى|يرتل|يُرتل|يقرأ|يُقرأ|يرشم|يسجد|يطوف|يبخر|يقبّ?ل|يرفع|يضع|يأخذ|يمسك|يلتفت|يقف|يغسل|يناول|يوزع)\s)/;

function cleanArabic(s) {
  return s
    .replace(TATWEEL_RUN, "")
    .replace(/[​‎‏﻿]/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Converts one shape into { coptic, arabicText, color, bold, size, links }. */
function shapeText(shape) {
  let coptic = "";
  let other = "";
  const colors = new Map();
  let bold = 0;
  let total = 0;
  let maxSize = 0;
  const links = [];
  for (const para of shape.paragraphs) {
    let cLine = "";
    let oLine = "";
    for (const run of para) {
      if (run.text === "\n") { cLine += " "; oLine += "\n"; continue; }
      const layout = legacyLayoutForFont(run.font);
      const t = run.text;
      if (!t) continue;
      const weight = t.trim().length;
      if (weight) {
        total += weight;
        if (run.bold) bold += weight;
        if (run.color) colors.set(run.color, (colors.get(run.color) ?? 0) + weight);
        if (run.size) maxSize = Math.max(maxSize, run.size);
      }
      if (run.link) links.push({ text: t, ...run.link });
      // Legacy Coptic fonts render Latin keys as Coptic; Arabic chars inside such runs are Arabic.
      if (layout && !ARABIC_CHARS.test(t)) cLine += mapLegacyRun(t.replace(/[$#%*]/g, ""), layout);
      // Font inherited from a theme/placeholder we cannot see: Latin letters in these decks are
      // always legacy CS Coptic (the decks contain no English).
      else if (!layout && /[A-Za-z]/.test(t) && !ARABIC_CHARS.test(t) && !COPTIC_CHARS.test(t)) cLine += mapLegacyRun(t, "cs");
      else if (COPTIC_CHARS.test(t) && !ARABIC_CHARS.test(t)) cLine += t;
      else oLine += t;
    }
    if (cLine.trim()) coptic += (coptic ? "\n" : "") + finalizeLegacyCoptic(cLine).trim();
    if (oLine.trim()) other += (other ? "\n" : "") + oLine;
  }
  if (shape.link) links.push({ text: other || coptic, ...shape.link });
  let color = null;
  let best = 0;
  for (const [c, n] of colors) if (n > best) { best = n; color = c; }
  return { coptic: coptic.trim(), text: cleanArabic(other), color, bold: total > 0 && bold / total > 0.6, size: maxSize, links };
}

// Coptic written in Arabic letters vs. Arabic translation.
const TRANSLIT_TOKENS = new Set(
  ("إفنوتي افنوتي إبتشويس ابتشويس بتشويس إيسوس ايسوس بيخريستوس إبخرستوس بخرستوس نيم خين اووه أووه أوووه إن إم ني بي تي إنتي إنتيه " +
    "إمفيوت إفيوت إبشيري إبنيفما إبنيڤما إثؤواب اثؤواب أمين آمين إيليسون ليسون كيريه كيرياليسون هيريني إيريني تين شيبئهموت إيڤول إيفول إيهوؤو " +
    "إتشويس انشويس إنثوك انثوك إنثوف ماريا إمماريا ثيئوطوكوس ذوكصاسي تيرو تيرين إيهري إبشوي ني إيهوؤو أنون آريه بي إخريستوس إخرستوس سوتير " +
    "باندوكراطور إكليسيا إككليسيا ذوكصا ابسالين إبؤورو ابؤورو أوجاي أوه أووي ڤاي فاي إمباي إمبي إمبين إنطيه ناي نان نيك ثيك ثو إيروف إيرون ثنوك أفئير").split(/\s+/),
);
const ARABIC_TOKENS = new Set(
  ("الله الرب يا في من على إلى الذي التي هذا هذه لأن لكي كل نحن أنت أنتم لنا لك لنا ربنا إلهنا ومخلصنا يسوع المسيح السلام المجد والروح القدس " +
    "مع عن قد لا ما هو هي كان كما أيضا أيضاً الآن وكل اوان أوان دهر الدهور ارحم ارحمنا نسجد نسبحك نباركك عبيدك شعبك القديسين").split(/\s+/),
);
export function translitScore(text) {
  const words = text.replace(/[^؀-ۿ\s]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  let t = 0;
  let a = 0;
  for (const w of words) {
    if (TRANSLIT_TOKENS.has(w)) t++;
    if (ARABIC_TOKENS.has(w) || w.startsWith("ال")) a++;
    if (/[ڤچ]/.test(w)) t += 0.5; // ڤ / چ are almost only used for Coptic sounds
  }
  return (t - a) / words.length;
}

const SPEECH_ANYWHERE = /(?:^|\s)و?(?:يقول|يقولون|يكمل|يكملون|يرد|يردون|يجاوب\S*|يرتل|يرتلون|يُرتل|يُرَتِّل|ينادي|يصلي|يصلى|يقرأ|يبدأ|يختم|قائل\S*)(?:\s|$)/;
// A cue written in the same box as its words: "يكمل الكاهن: وإجعلنا مستحقين…". → [who, words]
const INLINE_CUE = /^((?:ثم\s+|و\s*)?(?:يقول|يكمل|يرد|يجاوب|يجاوبه|يصرخ|يصيح|ينادي|يرتل|يقرأ)(?:ون)?\s+(?:الأب\s+)?(?:الكاهن|الكهنة|الشماس|الشمامسة|الشعب|القارئ|الجميع|المرتلون|البطريرك|الأسقف)(?:\s+(?:سر|جهر)[ًا]*)?)\s*[:：]\s*(\S[\s\S]*)$/;
export function splitCue(text) {
  const m = INLINE_CUE.exec(text);
  const who = m && roleFromText(m[1]);
  return who ? { who, words: m[2].trim() } : null;
}

// Where the uncoloured words are the priest's: his prayers and litanies, not hymns, psalms or readings.
const PRIEST_HEADING = /صلح|[أا]وشي|طلبة|القسمة|الترحيم|مشارق الشمس|رشوم|قداس المؤمن|تحليل|صلاة الشكر|^فى? وجود الأسقف|ختام (?:المجمع|الصلاة|العظة)|^المجمع|من \d+ \S+ إلى \d+/;
const PRAYER_HEADING = /^(?:صلاة (?:الشكر|ال?صلح|البركة)|[أا]وشي|الثلاث [أا]واشي|القسمة|قسمة|تحليل)/;
const PEOPLE_WORDS = /^[(\s]*(?:كيري|يا ر[بّ]|[أآا]مين|هل+يلويا|الليلويا|ولروحك|و?مع روحك|المجد لك|ارحمنا|إرحمنا|بالحقيق|نؤمن|بصلوات|كما كان|بركت|يا ملك السلام|أبانا الذي|نسجد لك|بالمسيح يسوع|خل[صّ]ت)/;
const plain = (t) => t.replace(/[\u064B-\u065F\u0670]/g, "");
// Hymns that follow a litany without a heading of their own: the angels' praise and "O true Light" of matins.
const HYMN_WORDS = /^[(\s]*(?:أيها\s+الرب\s+الإله،?\s+حمل|أيها\s+النور\s+الحقيقي|أتيت\s+إلى\s+العالم|فلنسبح\s+مع|المجد\s+لله\s+في\s+الأعالي|(?:هل+يلويا[.،\s]+)?(?:فكر\s+الإنسان|وبقية\s+الفكر)|سبحوا\s+الله|سبحوه|مديح\s)/;
// Hymns that follow a lesson of the prophets without a heading of their own.
const AFTER_LESSON = /^[(\s]*(?:قوموا\s+يا\s+بني\s+النور|ياربي\s+يسوع|قدوس\s+الله|مبارك\s+أنت\s+بالحقيقة|نسجد\s+لك\s+أيها\s+المسيح|لنسبح|فلنسبح)/;
// The litany of the Gospel: the Anaphora's slides keep its heading; elsewhere the Psalm and the Gospel come after it.
const isPrayer = (heading, deckTitle) => !/أخر[يى]/.test(heading) && (!/وشيه? الأ?إ?نجيل/.test(heading) || /قداس المؤمن|خميس العهد|لقان/.test(deckTitle));
const priestTurn = (heading, words, deckTitle) => PRIEST_HEADING.test(plain(heading)) && isPrayer(heading, deckTitle) &&
  !PEOPLE_WORDS.test(plain(words)) && !/نؤمن بإله|قيامة الأموات/.test(plain(words));

function roleFromText(text) {
  const t = text.replace(/[():\-–—"«»]/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 90) return null;
  const isMarker = SPEECH_VERB.test(t) || ENDS_WITH_SAYING.test(t) || SPEECH_ANYWHERE.test(t) || /^(?:الكاهن|الشماس|الشعب|الشمامسة|القارئ|الجميع|المرتلون)\s*:?$/.test(t);
  if (!isMarker) return null;
  // The actor is the first role noun after the verb: "ويرشم الكاهن الشعب" → priest.
  let best = null;
  let bestIdx = Infinity;
  for (const [role, re] of ROLE_WORDS) {
    const m = re.exec(t);
    if (m && m.index < bestIdx) { best = role; bestIdx = m.index; }
  }
  if (best && /سر[اًا]/.test(t) && best === "priest") return "priest";
  return best;
}

function rowsOf(items) {
  // Group shapes whose vertical extents overlap substantially into one visual row.
  const sorted = [...items].sort((a, b) => a.box.y - b.box.y);
  const rows = [];
  for (const it of sorted) {
    const top = it.box.y;
    const bottom = it.box.y + it.box.h;
    const row = rows.find((r) => {
      const ov = Math.min(bottom, r.bottom) - Math.max(top, r.top);
      return ov > 0.45 * Math.min(it.box.h, r.bottom - r.top);
    });
    if (row) { row.items.push(it); row.top = Math.min(row.top, top); row.bottom = Math.max(row.bottom, bottom); }
    else rows.push({ top, bottom, items: [it] });
  }
  rows.sort((a, b) => a.top - b.top);
  return rows;
}

const SECTION_TYPES = [
  ["litany", /أوشية|اوشية|أواشي|طلبة/],
  ["creed", /قانون الإيمان|الأمانة/],
  ["fraction", /القسمة|قسمة/],
  ["communion", /التوزيع|المزمور ١٥٠|التناول/],
  ["anaphora", /الأنافورا|التقديس|قداس المؤمنين|الصلح/],
  ["hymn", /لحن|ألحان|ذكصولوجية|ذكصولوجيات|مديح|مدائح|إبصالية|ابصالية|ثيئوطوكية|هوس|الهوس|أسبسمس|مرد|طاي شوري|تين ثينو|أجيوس|البركة/],
  ["instruction", /^\(.*\)$/],
];
const BOOK_HEADING = /^(?:و\s*)?(?:[أا]يضا\S*\s+)?(?:فصل\s+)?من\s/;
const HYMN_HEADING = /^(?:(?:مقدمة|ختام) الذكصولوجيات|لأجل |ثم يُ?رتل|إكسمار|تسبحة الملائكة|لحن|ألحان|مرد|ذكصولوجية|الذكصولوجيات|إبصالية|ابصالية|ثيئوطوكية|الهوس|هوس|مديح|طرح|الأسبسمس|أسبسمس|الهيتينيات|أرباع|ربع|رُبع)/;
const READING_HEADING = /^(?:مقدمة\s+)?(?:من (?:أمثال|سفر|[إا]شعيا|[إأا]رميا|أيوب|يوئيل|زكريا|حزقيال|ميخا|دانيال|يشوع|سليمان)|البولس|الكاثوليكون|الإبركسيس|الابركسيس|السنكسار|القراءات|قراءة|المزمور|مزمور|الإنجيل|انجيل)/;
const RUBRIC_STRONG = /^(?:ثم\s|و?أثناء|يُرتَّ?ل|تُرتَّ?ل|يرتل\s|ترتل\s|يُقال|تُقال|يقال\s|تقال\s|ملحوظة|ملاحظة|تنبيه|و?يرشم\s|و?يسجد\s|و?يطوف|و?يضع\s|و?يأخذ\s|و?بعد ذلك|و?بعدها|\*)/;
const HEADING_WORDS = /^(?:صلاة|صلوات|أوشية|أوشيه|اوشية|اوشيه|لحن|ألحان|مرد|مزمور|تحليل|قانون|الثلاث تقديسات|رشومات|الإنجيل|البولس|الكاثوليكون|الإبركسيس|السنكسار|الذكصولوجيات|ذكصولوجية|إبصالية|ابصالية|ثيئوطوكية|الهوس|هوس|القسمة|قسمة|التوزيع|المجمع|الترحيم|البركة|الختام|ختام|تسبحة|طرح|مديح|قطعة|قطع|الأسبسمس|أسبسمس|الأواشي|الساعة)/;
function sectionType(title) {
  for (const [type, re] of SECTION_TYPES) if (re.test(title)) return type;
  return "prayer";
}

/**
 * Builds sections from the slides of one deck.
 * @returns {{sections: object[], links: object[]}}
 */
export function structureDeck(deck, { deckTitle, deckId, defaultRole = "all" }) {
  const sections = [];
  const deckLinks = [];
  // The decks write the deacon in blue and the people in yellow; the priest has no colour of his own.
  const coloured = new Set(deck.slides.flatMap((s) => s.shapes.map((x) => COLOR_ROLE[shapeText(x).color] ?? "")).filter(Boolean));
  const codedByColour = coloured.has("deacon") && coloured.has("people");
  let role = defaultRole;
  let cueColour = false; // the last cue was written in the colour of the one it calls
  let cueSlide = -99;
  let before = null; // the role before an inline cue: such a cue calls for its own words, not for the rest of the book
  let roleFromColor = false;
  let heading = deckTitle;
  let pendingRubric = [];
  let current = null;
  let seq = 0;

  const open = (speaker, slide) => {
    current = {
      id: `${deckId}-${++seq}`,
      title: { arabic: heading },
      speaker,
      type: sectionType(heading),
      verses: [],
      start_slide: slide,
    };
    if (pendingRubric.length) { current.rubric = { arabic: pendingRubric.join("\n") }; pendingRubric = []; }
    sections.push(current);
  };
  const ensure = (speaker, slide) => {
    if (!current || current.speaker !== speaker || current.title.arabic !== heading || (pendingRubric.length && current.verses.length)) open(speaker, slide);
  };

  for (const slide of deck.slides) {
    const items = slide.shapes.map((s) => ({ ...s, ...shapeText(s) })).filter((s) => s.text || s.coptic)
      .map((s) => ({ ...s, text: s.text.replace(/\s*عودة للصلاة\s*$/, "") })) // the slides' "back" button
      .filter((s) => s.text || s.coptic);
    // Navigation shapes (links to other decks / "back" buttons) are collected, not treated as text.
    const nav = items.filter((s) => s.links.some((l) => l.target));
    for (const n of nav) {
      for (const l of n.links) if (l.target && /\.pptx?$/i.test(decodeURI(l.target).split("#")[0])) deckLinks.push({ label: cleanArabic(n.text || l.text).slice(0, 80), target: decodeURI(l.target), slide: slide.number, afterSection: current?.id ?? null });
    }
    const textItems = items.filter((s) => !nav.includes(s) && !/^\d{1,3}$/.test(s.text.trim()));
    // When most of a slide is bold/large, emphasis is the slide's body style, not a heading signal.
    const boldShare = textItems.filter((s) => s.bold || (s.size && s.size >= 3600)).length / (textItems.length || 1);

    for (const row of rowsOf(textItems)) {
      let cells = [...row.items].sort((a, b) => a.box.x - b.box.x); // left → right
      const single = cells.length === 1;

      // Role markers, rubrics and headings are handled per cell, even when they share a visual row
      // with text ("يقول الكاهن | صلاة الشكر:").
      const remaining = [];
      for (const c of cells) {
        if (c.coptic || !c.text) { remaining.push(c); continue; }
        const cue = splitCue(c.text);
        if (cue) {
          before ??= role;
          role = c.who = cue.who;
          roleFromColor = false;
          cueSlide = slide.number;
          cueColour = COLOR_ROLE[c.color] === cue.who;
          c.text = cue.words;
          remaining.push(c);
          continue;
        }
        const text = c.text;
        if (translitScore(text) > 0.12) { remaining.push(c); continue; }
        const marker = roleFromText(text);
        if (marker) {
          role = marker;
          before = null;
          cueSlide = slide.number;
          roleFromColor = false;
          cueColour = COLOR_ROLE[c.color] === marker;
          // "ويرشم الكاهن الشعب غرباً قائلاً" carries an action worth keeping as a rubric.
          if (!/^(?:و?ثم\s+)?(?:يقول|يقولون|يرد|يردون|ويقول|يكمل|يجاوبه|يجاوب)\s+\S+(?:\s+\S+)?\s*(?:قائل\S*)?\s*:?$/.test(text)) pendingRubric.push(text);
          continue;
        }
        const words = text.split(/\s+/).length;
        const styled = c.placeholder === "title" || c.placeholder === "ctrTitle" ||
          (c.name !== "table-cell" && boldShare <= 0.6 && (c.bold || (c.size && c.size >= 3600)));
        const headingLike = words <= 9 && text.length <= 70 && !/[.؛،]$/.test(text) &&
          (/[:：]$/.test(text) || HEADING_WORDS.test(text) || (single && styled));
        if (headingLike && !(RUBRIC_START.test(text) && !/[:：]$/.test(text))) {
          heading = text.replace(/[:：]\s*$/, "").trim();
          current = null;
          cueColour = false;
          // A heading implies who speaks until the next explicit marker.
          if (HYMN_HEADING.test(heading)) role = "people";
          else if (READING_HEADING.test(heading)) role = "reader";
          before = null;
          // A prayer's heading calls the priest, for the prayer and not for what follows it.
          if (codedByColour && PRAYER_HEADING.test(plain(heading)) && isPrayer(heading, deckTitle) && role !== "priest") { before = role; role = "priest"; cueSlide = slide.number; }
          roleFromColor = false;
          continue;
        }
        if (((single || cells.length > 2) && RUBRIC_START.test(text)) || (RUBRIC_STRONG.test(text) && text.length > 18)) { pendingRubric.push(text); continue; }
        remaining.push(c);
      }
      cells = remaining;
      if (!cells.length) continue;

      // A verse row: assign columns.
      const verse = { slide_number: slide.number };
      const arabicCells = [];
      for (const c of cells) {
        if (c.coptic) verse.coptic = verse.coptic ? `${verse.coptic}\n${c.coptic}` : c.coptic;
        if (c.text) arabicCells.push(c);
      }
      if (arabicCells.length === 1) {
        const t = arabicCells[0].text;
        if (translitScore(t) > 0.12) verse.coptic_arabic = t;
        else verse.arabic = t;
      } else if (arabicCells.length >= 2) {
        // Elnozha layout: transliteration on the left, Arabic translation on the right; confirm by score.
        const scored = arabicCells.map((c) => ({ c, s: translitScore(c.text) }));
        const right = scored[scored.length - 1];
        const rest = scored.slice(0, -1);
        const leftIsTranslit = rest.reduce((a, r) => a + r.s, 0) / rest.length >= right.s;
        const translit = leftIsTranslit ? rest : [right];
        const arabic = leftIsTranslit ? [right] : rest;
        verse.coptic_arabic = translit.map((r) => r.c.text).join("\n");
        verse.arabic = arabic.map((r) => r.c.text).join("\n");
      }
      if (!verse.arabic && !verse.coptic && !verse.coptic_arabic) continue;

      const colorRole = COLOR_ROLE[(cells.find((c) => c.color)?.color) ?? ""] ?? null;
      if (codedByColour && (role === "priest" || cueColour) && HYMN_WORDS.test(plain(verse.arabic ?? "")) && !cells.some((c) => c.who)) { role = "people"; before = null; cueColour = false; }
      // The laqqan and the Kneeling prayer: the lessons follow the cymbals' verses without a heading of their own.
      if (/^و يقولون ما يناسب/.test(plain(heading)) && /^\s*(?:النبوات|النبوة|صلاة حبقوق)/.test(plain(verse.arabic ?? ""))) role = "reader";
      if (role === "reader" && BOOK_HEADING.test(plain(heading)) && AFTER_LESSON.test(plain(verse.arabic ?? "")) && !cells.some((c) => c.who)) role = defaultRole === "reader" ? "people" : defaultRole;
      if (/^(?:مقدمة\s+)?البولس\s+(?:قبطي|من\s+رسالة)/.test(plain(verse.arabic ?? ""))) role = "reader";
      if (before && slide.number - cueSlide > 3) { role = before; before = null; }
      let speaker = role;
      const called = cells.find((c) => c.who)?.who;
      if (called) speaker = called;
      else if (colorRole) { speaker = colorRole; roleFromColor = true; }
      // Uncoloured words after a coloured answer: the turn is back to the priest.
      else if (codedByColour && cueColour && (role === "deacon" || role === "people") && slide.number - cueSlide <= 3 && verse.arabic && priestTurn(heading, verse.arabic, deckTitle)) speaker = "priest";
      if (!called && !colorRole && codedByColour && speaker === "priest" && /^[(\s]*(?:كيري|يا\s*رب\s+[إا]رحم)[^،.]{0,24}$/.test(plain(verse.arabic ?? ""))) speaker = "people";
      ensure(speaker, slide.number);

      // A Coptic-only row followed by its transliteration/translation row is one verse.
      const prev = current.verses[current.verses.length - 1];
      const arabicOnly = (v) => v && v.arabic && !v.coptic && !v.coptic_arabic;
      if (arabicOnly(prev) && arabicOnly(verse) && prev.slide_number === slide.number) {
        // One stanza laid out as one table row per line.
        prev.arabic += "\n" + verse.arabic;
      } else if (prev && prev.coptic && !prev.arabic && !prev.coptic_arabic && !verse.coptic && prev.slide_number === slide.number) {
        Object.assign(prev, { ...verse, coptic: prev.coptic });
      } else {
        current.verses.push(verse);
      }
    }
  }
  if (pendingRubric.length && sections.length) {
    const last = sections[sections.length - 1];
    last.rubric = { arabic: [last.rubric?.arabic, ...pendingRubric].filter(Boolean).join("\n") };
  }
  for (const s of sections) for (const v of s.verses) v.arabic ??= "";
  return { sections: sections.filter((s) => s.verses.length), links: deckLinks };
}
