// The automatic filter of the community, before anything is stored. No I/O and no model: the same answer every time.
//   block  — refused, the author is told why;   review — an admin looks first;   allow — nothing found.
// The Church's own words must pass: the tests run the whole Bible (Arabic and English) through it. That is why words of
// Scripture that are also insults (كلب، حمار، خنزير…) count only when somebody is called that.
import { normalizeArabicSearch } from "@/lib/arabic-search";

export const FLAGS = ["profanity", "insult", "threat", "sectarian", "spam", "link", "contact", "crisis", "identity"] as const;
export type Flag = (typeof FLAGS)[number];
export interface Verdict {
  decision: "allow" | "review" | "block";
  flags: Flag[];
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/g;
const LOOKALIKE: Record<string, string> = { "@": "a", $: "s", "0": "o", "1": "i", "!": "i", "4": "a" };

/** Lower case, no diacritics, one letter for a stretched one ("كللللب" → "كلب"). */
const squeeze = (s: string) => s.replace(/(\p{L})\1+/gu, "$1");
export function normalizeForFilter(text: string): string {
  return squeeze(normalizeArabicSearch(text.replace(INVISIBLE, "")).replace(/[گڪ]/g, "ك").replace(/ڤ/g, "ف").replace(/چ/g, "ج"));
}

/** The words of a text, and the words hidden by separators: "ك.س.م", "f u c k", "sh!t". */
function wordsOf(normal: string): Set<string> {
  const words = new Set(normal.match(/[\p{L}\p{N}]+/gu) ?? []);
  for (const w of normal.match(/[a-z@$!\d]{3,}/g) ?? []) if (/[a-z]/.test(w) && /[@$!\d]/.test(w)) words.add(squeeze(w.replace(/[@$!014]/g, (c) => LOOKALIKE[c])));
  for (const run of normal.match(/(?:(?<![\p{L}\p{N}])\p{L}(?:[^\p{L}\p{N}]{1,3}|$)){3,}/gu) ?? []) words.add(squeeze(run.replace(/[^\p{L}]/gu, "")));
  return words;
}

const list = (s: string) => s.trim().split(/\s+/).map(normalizeForFilter);

// Words with no other meaning. Compared whole, after the prefixes and suffixes of Arabic below.
const OBSCENE = new Set(
  list(`كسم كسمك كسمكم كسمين كسك كساختك كسختك طيز طيزك طيزي زبي زبر زبري شرموط شرموطه شراميط متناك متناكه متناكين منيوك منيوكه انيك ينيك هنيك
    عرص معرص معرصين تعريص قحبه قحاب ديوث بضان بضاني سكس بورن اباحيه
    kosomak kosomk kosomek kosom sharmota sharmouta sharmoota metnak metnaka khawal 5awal 5wal 3ars m3rs m3ars a7a zeby zebby
    fuck fucking fucker fucked motherfucker shit bullshit bitch bitches cunt asshole dickhead porn porno faggot slut wank`),
);
// Obscene only when the word stands alone: "بنيك" is "your sons", "Niger" a man of Antioch (Acts 13:1).
const OBSCENE_ALONE = new Set(["نيك"]);
const OBSCENE_DOUBLED = /(?<![a-z])nigg(?:er|a)s?(?![a-z])/i;
// Habakkuk 1:14, Ezekiel 47:10: "like the fish of the sea".
const LIKE_THE_FISH = /كسمك (?=ال)/g;
// Rude, but they have another reading: a person decides.
const RUDE = new Set(list("خول خولات احا وسخه لبوه كس زب sex sexy xxx nude nudes"));

const NAMES = "كلب كلاب حمار حمير غبي اغبيا حيوان خنزير خنازير وسخ حقير تافه متخلف قذر زباله جزمه واطي معفن عبيط اهبل جاهل ملعون خاين كداب";
const INSULT = [
  new RegExp(`(?:^| )[وف]?(?:يا|انت|انتي|انتو|انتم|دا|ده|دي) (?:ابن ال?|ولاد ال?|شويه )?(?:ال)?(?:${list(NAMES).join("|")})(?:ه|ين)?(?= |$)`, "u"),
  /(?:^| )(?:shut up(?= *$)|you(?:r| are|re)?(?: an?| such an?)? (?:idiot|stupid|moron|dumb|trash|pathetic|loser|pig|dog))(?= |$)/u,
];
const THREAT = [
  /(?:^| )[وف]?(?:ه|ح|سوف |س)(?:ا?قتلك|ا?موتك|ا?دبحك|ا?ذبحك|ا?ضربك|ا?كسرك|ا?فضحك|ا?حرقك|نقتلك|نموتك|نضربك|نفضحك)م?(?= |$)/u,
  /(?:^| )(?:i will|ill|im going to|gonna) (?:kill|hurt|beat|find|expose) (?:you|u)(?= |$)/u,
];

const SLURS = ["عباد الصليب", "عظمه زرقا", "عضمه زرقا", "عباد البقر", "كفره فجره", "اربعه ريشه"].map(normalizeForFilter);
// A community and a word of hatred in the same sentence.
const GROUPS = "(?:مسلم|مسلمين|مسلمون|اسلام|مسيحيين|مسيحيون|نصاري|نصراني|اقباط|قبطي|كاثوليك|كاثوليكي|بروتستانت|بروتستانتي|انجيليين|انجيلي|ارثوذكس|ارثوذكسي|روم|موارنه|يهود|يهودي|شيعه|شيعي|سنه|سني|سلفيين|سلفي|ملحدين|ملحد|muslims?|islam|christians?|copts?|catholics?|protestants?|evangelicals?|orthodox|jews?|atheists?)";
const HATE = "(?:كفار|كافر|كفره|ارهابيين|ارهابي|ارهاب|انجاس|نجس|نجسين|حقرا|كلاب|خنازير|زباله|اغبيا|هراطقه|مهرطقين|شياطين|ملاعين|لازم يموتوا|يستاهلوا|يغوروا|اطردوهم|اقتلوهم|احرقوهم|infidels?|terrorists?|filthy|vermin|heretics?|devils?|scum|should die|go to hell|kill them)";
const A_GROUP = new RegExp(`(?:^| )(?:و|ب|ل|ك|ف)?(?:ال|لل)?${GROUPS}(?= |$)`, "u");
const A_HATE = new RegExp(`(?:^| )(?:و|ب|ل|ك|ف)?(?:ال)?${HATE}(?= |$)`, "u");

const CRISIS = /(?:^| )[وف]?(?:(?:ه|ب|ح)?(?:انتحر|نتحر)|انتحار|الانتحار|(?:اقتل|هقتل|اموت|هموت|اذي|هاذي) نفسي|انهي حياتي|هنهي حياتي|(?:عايز|عايزه|نفسي|ياريتني|اتمني|بتمني|عاوز|عاوزه|اريد)(?: (?:اني|بس|اخلص و|خلاص))* ?(?:اموت|الموت)|suicide|suicidal|kill myself|end my life|want to die|hurt myself)(?= |$)/u;

const ADS = /(?:^| )(?:اربح|كسب المال|فوركس|forex|casino|كازينو|مراهنات|رهان|betting|crypto|bitcoin|بيتكوين|تداول العملات|قرض فوري|قروض|viagra|فياجرا|تخسيس سريع|سعر خاص|للبيع|خصم خاص|اشترك الان|click here|buy now|earn money|free money|واتس اب للتواصل|telegram|تليجرام)(?= |$)/u;
const LINK = /(?:https?:\/\/|www\.)\S+|(?<![\w@.])[a-z0-9-]+\.(?:com|net|org|info|xyz|top|shop|site|online|link|ru|cn|me|co|io|club|live)(?:\/\S*)?(?![\w.])/gi;
const EMAIL = /[^\s@]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,4}/i;

/** A telephone number: nine digits or more, written together or in groups; not a list of verses ("1-3, 5, 12:4"). */
function hasPhone(text: string): boolean {
  for (const m of text.matchAll(/\+?\d(?:[ .-]?\d){8,14}/g)) if (/^(?:\+|00|0)/.test(m[0]) || /\d{9}/.test(m[0])) return true;
  return false;
}

const PREFIX = /^(?:وال|فال|بال|كال|لل|ال|يا|و|ف|ب|ل)/;
const SUFFIX = /(?:هم|كم|ها|ين|ات|ه|ك|ي)$/;
const in_ = (set: Set<string>, w: string) => {
  const bare = w.replace(PREFIX, "");
  // A stem of two letters would match half the dictionary.
  return set.has(w) || (bare.length > 2 && set.has(bare)) || (bare.length > 4 && set.has(bare.replace(SUFFIX, "")));
};

export function moderate(...parts: string[]): Verdict {
  const raw = parts.join("\n").replace(INVISIBLE, "");
  const normal = normalizeForFilter(raw);
  // Words separated by single spaces only, for the phrases; sentence by sentence for the pairs.
  const flat = ` ${normal.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const words = wordsOf(normal.replace(LIKE_THE_FISH, " "));
  const flags = new Set<Flag>();
  let block = false;
  const flag = (f: Flag, stop = false) => {
    flags.add(f);
    block ||= stop;
  };

  for (const w of words) {
    if (in_(OBSCENE, w) || OBSCENE_ALONE.has(w)) flag("profanity", true);
    else if (RUDE.has(w)) flag("profanity");
  }
  if (OBSCENE_DOUBLED.test(raw)) flag("profanity", true);
  if (INSULT.some((re) => re.test(flat))) flag("insult");
  if (THREAT.some((re) => re.test(flat))) flag("threat");
  if (SLURS.some((s) => flat.includes(` ${s} `))) flag("sectarian", true);
  for (const sentence of raw.split(/[.!?؟؛\n]+/)) {
    const s = normalizeForFilter(sentence).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (A_GROUP.test(s) && A_HATE.test(s)) flag("sectarian");
  }
  if (CRISIS.test(flat)) flag("crisis");

  const latin = normalizeArabicSearch(raw); // digits of every script → 0-9; letters not squeezed: addresses need "www"
  const links = latin.replace(new RegExp(EMAIL, "gi"), " ").match(LINK)?.length ?? 0;
  const ads = ADS.test(flat);
  if (links) flag("link");
  if (links > 2 || (links && ads)) flag("spam", true);
  else if (ads) flag("spam");
  if (/(.)\1{19,}/u.test(raw.replace(/\s/g, "")) || repeats(flat)) flag("spam", true);
  if (hasPhone(latin) || EMAIL.test(latin)) flag("contact");

  // Somebody in danger is never turned away by a machine.
  if (flags.has("crisis")) block = false;
  return { decision: block ? "block" : flags.size ? "review" : "allow", flags: FLAGS.filter((f) => flags.has(f)) };
}

/** A name that passes for the people who run the site, or that is itself offensive: a person looks first. */
export function suspiciousName(name: string | null): boolean {
  if (!name) return false;
  return moderate(name).decision !== "allow" || /(?:^| )(?:admin|administrator|moderator|support|الاداره|اداره|مشرف|ادمن|ابونا فلتاوس)(?= |$)/u.test(normalizeForFilter(name.replace(/ؤ/g, "و")));
}

/** The same few words over and over. A litany ("كيرياليسون" 41 times) is one word, and a short one: left to a person's eye. */
function repeats(flat: string): boolean {
  const words = flat.trim().split(" ");
  return words.length >= 60 && new Set(words).size / words.length < 0.12;
}
