// lib/servant-prompts.ts — ten ready image prompts for one topic: written in English (the image models follow it best), with
// what each is for in Arabic. Also the plan the page makes without a connection or when the assistant is busy. Pure.
import { stageOf, topicsIn, verseOf, type Age, type Gender, type Resource, type Topic, type Two } from "@/lib/servant-library";

export const SIZES = ["1:1", "16:9", "9:16", "A4"] as const;
export type Size = (typeof SIZES)[number];
export const SIZE_WORDS: Record<Size, string> = {
  "1:1": "square 1:1 image, 2048 x 2048 pixels",
  "16:9": "wide horizontal 16:9 image, 1920 x 1080 pixels, for a projector slide",
  "9:16": "tall vertical 9:16 image, 1080 x 1920 pixels, for a phone story",
  A4: "vertical A4 page, 210 x 297 mm proportions (about 1:1.41), print quality, with safe margins",
};

export const STYLES = ["storybook", "icon", "film", "coloring", "infographic", "watercolor", "flat", "comic", "cinematic", "poster"] as const;
export type Style = (typeof STYLES)[number];
interface StyleInfo {
  name: Two;
  when: Two;
  /** The shape that suits it when the servant has not chosen one. */
  size: Size;
  prompt: (scene: string, verse: string) => string;
}
export const STYLE_INFO: Record<Style, StyleInfo> = {
  storybook: {
    name: { ar: "كتاب قصص دافي", en: "Warm storybook" },
    when: { ar: "لحكاية الملايكة وابتدائي: اعرض الصورة وإنت بتحكي.", en: "For telling the story to young children: show it while you speak." },
    size: "16:9",
    prompt: (s) => `A warm children's storybook illustration of ${s}. Soft rounded shapes, gentle golden light, rich but calm colours, clear faces with kind expressions, simple background, hand-painted gouache texture.`,
  },
  icon: {
    name: { ar: "مستوحى من الأيقونة القبطية", en: "Inspired by the Coptic icon" },
    when: { ar: "لغلاف الدرس أو ركن الصلاة. للعرض والشرح فقط، مش بديل عن أيقونة مدشّنة.", en: "For the lesson's cover or a prayer corner. For teaching only: it does not replace a consecrated icon." },
    size: "1:1",
    prompt: (s) => `An illustration inspired by traditional Coptic Orthodox iconography showing ${s}. Frontal dignified figures with large calm almond-shaped eyes, simple bold outlines, flat areas of ochre, deep red, dark blue and olive green, gold halos around the holy persons only, plain gold background, Coptic cross ornaments in the border. Reverent, still and prayerful.`,
  },
  film: {
    name: { ar: "كارتون ثلاثي الأبعاد", en: "3D animated film" },
    when: { ar: "لجذب ابتدائي وإعدادي في أول الدرس.", en: "To win the attention of primary and preparatory classes at the start." },
    size: "16:9",
    prompt: (s) => `A frame from a high-quality family 3D animated film showing ${s}. Expressive friendly characters, soft global illumination, detailed fabrics and nature, warm colour palette, shallow depth of field, respectful treatment of the holy persons.`,
  },
  coloring: {
    name: { ar: "صفحة تلوين أبيض وأسود", en: "Black and white colouring page" },
    when: { ar: "نشاط بعد الدرس: اطبعها ووزّعها مع ألوان خشب.", en: "An activity after the lesson: print it and hand it out with pencils." },
    size: "A4",
    prompt: (s) => `A black and white colouring page for children showing ${s}. Clean thick black outlines only on a pure white background, large simple areas to colour, no grey, no shading, no colour, no hatching, no text.`,
  },
  infographic: {
    name: { ar: "إنفوجرافيك / خريطة ذهنية", en: "Infographic / mind map" },
    when: { ar: "لتلخيص الدرس في صورة واحدة. اكتب النص العربي بنفسك من استوديو الصور لو الحروف طلعت غلط.", en: "To sum up the lesson in one picture. If the Arabic letters come out wrong, write them yourself in the Picture Studio." },
    size: "A4",
    prompt: (s) => `A clean educational mind-map infographic. In the centre a small illustration of ${s}. Five rounded branches around it with simple icons (Bible, heart, hand, church, candle) and an EMPTY label box beside each icon so that Arabic text can be added later. Right-to-left reading order, generous white space, four harmonious colours, flat design.`,
  },
  watercolor: {
    name: { ar: "ألوان مية", en: "Watercolour" },
    when: { ar: "لخلفية آية، كارت هدية أو لقاء تأمل هادي.", en: "For a verse background, a gift card or a quiet meditation." },
    size: "1:1",
    prompt: (s) => `A delicate watercolour painting of ${s}. Loose transparent washes, visible paper texture, soft edges, gentle blue and warm ochre tones, a light empty area in the upper third for a verse.`,
  },
  flat: {
    name: { ar: "شريحة عرض بسيطة", en: "Flat slide" },
    when: { ar: "لخلفية شرايح PowerPoint: سايب مكان فاضي للكلام.", en: "For a PowerPoint slide: it leaves room for your words." },
    size: "16:9",
    prompt: (s) => `A modern flat vector illustration for a presentation slide showing ${s} on the LEFT third of the picture. The right two thirds are a calm plain light background left EMPTY for Arabic text. Simple geometric shapes, limited palette of deep blue, gold and cream, no gradients, no text.`,
  },
  comic: {
    name: { ar: "قصة مصورة 4 مشاهد", en: "Comic in 4 panels" },
    when: { ar: "لإعدادي: خليهم يكتبوا الحوار بنفسهم في البالونات الفاضية.", en: "For preparatory classes: let them write the words in the empty balloons." },
    size: "1:1",
    prompt: (s) => `A four-panel comic page (2 x 2 grid, read from right to left) that tells in order the beginning, the problem, the turning point and the ending of this scene: ${s}. The same characters with the same clothes in all panels, clear ink outlines, bright colours, EMPTY speech balloons without any text.`,
  },
  cinematic: {
    name: { ar: "لقطة سينمائية", en: "Cinematic" },
    when: { ar: "لثانوي والجامعة والشعب: شريحة افتتاح قوية.", en: "For secondary, university and the congregation: a strong opening slide." },
    size: "16:9",
    prompt: (s) => `A cinematic wide shot, painterly and realistic, of ${s}. Dramatic natural light, long shadows, historically accurate Middle Eastern clothing and architecture, dust in the air, strong composition with depth, emotional but never violent or bloody.`,
  },
  poster: {
    name: { ar: "بوستر آية ورمز", en: "Verse and symbol poster" },
    when: { ar: "لحائط الفصل أو جروب الواتساب. الآية اكتبها من استوديو الصور علشان تطلع مظبوطة.", en: "For the classroom wall or the WhatsApp group. Write the verse in the Picture Studio so that it comes out right." },
    size: "9:16",
    prompt: (s, verse) => `A minimalist poster with ONE simple symbol in the centre that stands for this verse: "${verse}". The idea behind it: ${s}. Two colours and gold on a plain textured background, a lot of empty space, a large empty area in the lower half for the Arabic verse, no text.`,
  },
};

const AGE_WORDS: Record<Age, string> = {
  angels: "children aged 3 to 5: very simple shapes, few characters, nothing frightening",
  primary: "children aged 6 to 11: clear action, friendly faces, bright colours",
  prep: "teenagers aged 12 to 14: dynamic and not childish",
  secondary: "teenagers aged 15 to 17: modern, serious and hopeful",
  university: "university students: mature, thoughtful, contemporary",
  graduates: "young adults: mature and refined",
  congregation: "a mixed church congregation of families: dignified and clear from far away",
  elders: "elderly people: dignified, high contrast, large clear subject, calm",
};
/** Who is in the picture, where it is about ordinary people and not the persons of the story. */
const GENDER_WORDS: Record<Gender, string> = {
  both: "If ordinary children or people appear, show both boys and girls together, modestly dressed.",
  boys: "If ordinary children or people appear, show boys or men, modestly dressed.",
  girls: "If ordinary children or people appear, show girls or women, modestly dressed.",
};
/** In every prompt: what an Orthodox class needs, whatever the style. */
const CARE = "Keep it faithful to the Holy Bible and the Coptic Orthodox tradition: modest clothing, the Lord Jesus with a cruciform halo and never caricatured, God the Father is never drawn as a person, angels are noble and not babies. No violence or blood, no modern logos, no watermark, no misspelled letters.";

export interface Prompt {
  style: Style;
  size: Size;
  /** What is pasted into Gemini. */
  en: string;
  /** What it says, for a servant who does not read English. */
  ar: string;
}
export interface PromptWish {
  topic: Topic | null;
  /** What the servant typed, when the list has no such topic. */
  text?: string;
  age: Age;
  gender: Gender;
  size?: Size | null;
}
const plain = (s: string) => s.replace(/["\u0000-\u001f<>{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
/** Quoting a whole long verse pulls the model away from the picture. */
const short = (s: string) => (s.length > 140 ? `${s.slice(0, 140).replace(/\s+\S*$/, "")}…` : s).replaceAll('"', "'");

/** Ten prompts, one per style. A topic the list does not know is described by its own words, in Arabic: the models read it. */
export function buildPrompts({ topic, text = "", age, gender, size }: PromptWish): Prompt[] {
  const own = plain(text);
  const scene = topic ? topic.scene : `a scene that explains this Christian lesson topic (written in Arabic): "${own}"`;
  const verse = topic ? short(verseOf(topic).en) : own;
  const about = topic ? topic.name.ar : own;
  return STYLES.map((style) => {
    const info = STYLE_INFO[style];
    const shape = size ?? info.size;
    return {
      style,
      size: shape,
      en: `${info.prompt(scene, verse)}\n\nAudience: ${AGE_WORDS[age]}. ${GENDER_WORDS[gender]}\n\n${CARE}\n\nFormat: ${SIZE_WORDS[shape]}.`,
      ar: `اطلب صورة «${info.name.ar}» عن «${about}» بمقاس ${shape}، مناسبة للمرحلة، بملابس محتشمة وهوية قبطية، ومن غير عنف ولا كتابة غلط.`,
    };
  });
}

/** The plan of the page itself: always there, without a model and without a connection. Words of Scripture from the site's Bible. */
export interface ServantPlan {
  idea: string;
  steps: string[];
  questions: string[];
  activity: string;
}
export function offlinePlan(text: string, topic: Topic | null, age: Age, film?: Resource): ServantPlan {
  const stage = stageOf(age);
  const name = topic?.name.ar ?? plain(text);
  const verse = topic ? verseOf(topic) : null;
  const questions = film?.ask?.[stage] ?? [];
  const show = film ? `الفيلم القصير «${film.title.ar}»` : { kids: "صورة كبيرة واحدة", teens: "صورة واحدة قوية", adults: "صورة أو مقطع قصير" }[stage];
  return {
    idea: `«${name}»: ابدأ بالعين قبل الكلام، وسيب الوسيلة تفتح السؤال، وبعدها روح للكتاب المقدس.`,
    steps: [
      `قبل الفصل: جهّز ${show}، وجرّب الصوت والشاشة.`,
      film ? "اعرض الفيلم من غير تعليق، وبعده اسأل أسئلة المناقشة." : "اعرض الصورة من غير تعليق، واسأل: شايفين إيه؟",
      verse ? `اقرا معاهم ${verse.ref} من الكتاب المقدس، واربطها باللي شافوه.` : "اقرا معاهم نص الدرس من الكتاب المقدس، واربطه باللي شافوه.",
      { kids: "خليهم يمثلوا القصة في دقيقتين.", teens: "قسّمهم مجموعات صغيرة، وكل مجموعة ترد على سؤال.", adults: "سيب وقت لمشاركة موقف من الحياة." }[stage],
      "اختم بصلاة قصيرة وتدريب واحد للأسبوع.",
    ],
    questions: questions.length ? questions.map((x) => x.ar) : ["إيه أكتر حاجة لفتت نظرك؟ وليه؟", "ربنا عايز يقول لنا إيه من خلال الكلام ده؟", "هتعمل إيه مختلف الأسبوع ده؟"],
    activity: { kids: "اطبع صفحة التلوين، وعلّق رسوماتهم في الفصل.", teens: "اطبع القصة المصورة وخليهم يكتبوا الحوار.", adults: "ابعت بوستر الآية على جروب الاجتماع خلال الأسبوع." }[stage],
  };
}

/** What the model answered, or null when it is not a plan. Only text of a sane length goes on. */
export function readPlan(value: unknown): ServantPlan | null {
  const v = value as Partial<Record<keyof ServantPlan, unknown>> | null;
  const one = (x: unknown, max = 600) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const list = (x: unknown, max: number) => (Array.isArray(x) ? x.map((s) => one(s, 400)).filter(Boolean).slice(0, max) : []);
  const plan = { idea: one(v?.idea), steps: list(v?.steps, 8), questions: list(v?.questions, 6), activity: one(v?.activity) };
  return plan.idea && plan.steps.length >= 2 && plan.questions.length ? plan : null;
}

/** The topic a free text speaks of, when it clearly names one. */
export const topicOf = (text: string): Topic | null => topicsIn(text)[0] ?? null;
