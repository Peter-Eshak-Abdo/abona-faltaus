/**
 * Comprehensive Coptic & Orthodox Saints, Scenes & Inscriptions Database
 * Contains precise canonical Coptic inscriptions, theological symbolism, and prompt helpers.
 */

import { normalizeArabicSearch } from "./arabic-search";

export interface SaintIconDefinition {
  id: string;
  arabicName: string;
  copticName: string;
  copticTitleInscription: string;
  category: "christ" | "theotokos" | "apostles" | "martyrs" | "monastics" | "archangels" | "events";
  canonicalColors: {
    tunic: string;
    mantle: string;
    halo: string;
  };
  keyAttributes: string[];
  copticPromptGuidance: string;
  byzantinePromptGuidance: string;
  theologicalSignificance: string;
}

export const COPTIC_SAINTS_REGISTRY: SaintIconDefinition[] = [
  // 1. السيد المسيح
  {
    id: "christ-pantocrator",
    arabicName: "السيد المسيح ضابط الكل (البانتوكراتور)",
    copticName: "ⲒⲎⲤⲞⲨⲤ ⲠⲒⲬⲢⲒⲤⲦⲞⲤ ⲠⲒⲠⲀⲚⲦⲞⲔⲢⲀⲦⲰⲢ",
    copticTitleInscription: "ⲒⲎⲤ ⲠⲬⲤ",
    category: "christ",
    canonicalColors: {
      tunic: "Crimson Red (symbolizing Divinity and Incarnation)",
      mantle: "Royal Blue (symbolizing Humanity)",
      halo: "Golden Cruciform halo with Coptic Cross",
    },
    keyAttributes: ["Holding open jeweled Gospel in left hand", "Right hand raised in canonical Coptic blessing gesture", "Frontal direct gaze"],
    copticPromptGuidance: "Christ Pantocrator enthroned, holding Gospel with golden cross, right hand blessing with 3 fingers, cruciform halo",
    byzantinePromptGuidance: "Christ Pantocrator, Mount Athos iconostasis style, majestic gaze, deep gold chrysography folds, holding open Book of Life",
    theologicalSignificance: "ضابط الكل وملك الملوك، يجمع بين اللاهوت (الرداء الأحمر) والناسوت (الرداء الأزرق)، وبركته تفيض على المؤمنين.",
  },
  {
    id: "christ-resurrection",
    arabicName: "القيامة المجيدة والنزول إلى الجحيم (الأناستاسيس)",
    copticName: "ⲠⲒϪⲒⲚⲦⲰⲚϤ ⲈⲂⲞⲖ ϦⲈⲚ ⲚⲎⲈⲐⲘⲰⲞⲨⲦ",
    copticTitleInscription: "ⲠⲒⲬⲢⲒⲤⲦⲞⲤ ⲀϤⲦⲰⲚϤ",
    category: "events",
    canonicalColors: {
      tunic: "Radiant Pure White and Gold (Victory and Transfigured Light)",
      mantle: "Luminous Translucent White",
      halo: "Blazing Golden Cruciform halo",
    },
    keyAttributes: ["Christ pulling Adam and Eve by their wrists from Hades", "Shattered brass gates and broken locks under His feet", "Bound Satan in the abyss below", "Triumphant white garments"],
    copticPromptGuidance: "The Holy Resurrection (Anastasis) icon in Coptic cross shape, Christ in dazzling white garments pulling Adam and Eve from dark hades, broken bronze gates, bound demon below",
    byzantinePromptGuidance: "Harrowing of Hades (Anastasis), Christ pulling Adam and Eve from tombs, mandorla of divine uncreated light, angels, shattered locks",
    theologicalSignificance: "قيامة المخلص منتصراً على الموت، مكسراً أبواب الجحيم ومخرجاً آدم وحواء مخلصين بنور نصرته.",
  },
  {
    id: "christ-good-shepherd",
    arabicName: "السيد المسيح الراعي الصالح",
    copticName: "ⲒⲎⲤⲞⲨⲤ ⲠⲒⲘⲀⲚⲈⲤⲰⲞⲨ ⲈⲐⲚⲀⲚⲈϤ",
    copticTitleInscription: "ⲠⲒⲘⲀⲚⲈⲤⲰⲞⲨ",
    category: "christ",
    canonicalColors: {
      tunic: "Sacred Crimson Red",
      mantle: "Deep Sky Blue",
      halo: "Golden Cruciform halo",
    },
    keyAttributes: ["Carrying the lost sheep tenderly on shoulders", "Holding shepherd's staff with Coptic cross top", "Peaceful pastoral landscape with peaceful waters"],
    copticPromptGuidance: "Christ the Good Shepherd carrying the lost white lamb on His shoulders, holding wooden crook staff with Coptic cross, serene green meadow",
    byzantinePromptGuidance: "Christ the Good Shepherd, classical Byzantine icon, carrying tender sheep, gold leaf background",
    theologicalSignificance: "المخلص الذي يبذل نفسه عن الخراف، يحمل الضعفاء على منكبيه فرحاً.",
  },

  // 2. السيدة العذراء
  {
    id: "theotokos-virgin-mary",
    arabicName: "السيدة العذراء مريم والدة الإله (الثيؤطوكوس)",
    copticName: "ϮⲐⲈⲞⲦⲞⲔⲞⲤ ⲘⲀⲢⲒⲀ",
    copticTitleInscription: "ⲘⲢ ⲐⲨ",
    category: "theotokos",
    canonicalColors: {
      tunic: "Pure Liturgical White or Rose Pink",
      mantle: "Royal Blue / Purple Maphorion edged with golden fringes and 3 gold stars of virginity",
      halo: "Golden circular halo",
    },
    keyAttributes: ["Holding Child Jesus seated in her arm", "Three golden stars on forehead and both shoulders denoting perpetual virginity", "Gentle pointing hand towards Christ (Hodegetria)"],
    copticPromptGuidance: "The Virgin Mary Theotokos holding Christ Child, wearing deep blue mantle with three golden star rosettes of perpetual virginity, gentle spiritual eyes",
    byzantinePromptGuidance: "Theotokos Hodegetria, Mount Athos icon, Virgin Mary pointing to Christ, three gold stars on maphorion",
    theologicalSignificance: "والدة الإله الدائمة البتولية، التي تشير بيدها للمسيح فادي العالم.",
  },

  // 3. الآباء الرسل
  {
    id: "saint-mark",
    arabicName: "القديس مارمرقس الرسول كاروز الديار المصرية",
    copticName: "ⲠⲒⲀⲄⲒⲞⲤ ⲘⲀⲢⲔⲞⲤ ⲠⲒⲀⲠⲞⲤⲦⲞⲖⲞⲤ",
    copticTitleInscription: "ⲠⲒⲁⲅⲓⲟⲥ Ⲙⲁⲣⲕⲟⲥ",
    category: "apostles",
    canonicalColors: {
      tunic: "Pure Off-White with Coptic embroidered stole",
      mantle: "Warm Ochre / Coral Mantle",
      halo: "Radiant Gold halo",
    },
    keyAttributes: ["Holding Gospel of Saint Mark", "Accompanied by the symbolic winged lion of Saint Mark", "Alexandria lighthouse tower in background"],
    copticPromptGuidance: "Saint Mark the Apostle in Coptic episcopal vestments, holding jeweled Gospel book, symbolic lion sitting calmly beside him, Pharos of Alexandria in background",
    byzantinePromptGuidance: "Saint Mark Evangelist writing in Gospel scroll, noble apostolic face, stylized lion",
    theologicalSignificance: "ناظر الإله الإنجيلي ومؤسس الكنيسة القبطية الأرثوذكسية والكرسي المرقسي.",
  },

  // 4. الشهداء
  {
    id: "saint-george",
    arabicName: "الشهيد العظيم مارجرجس الروماني أمير الشهداء",
    copticName: "ⲠⲒⲀⲄⲒⲞⲤ ⲄⲈⲰⲢⲄⲒⲞⲤ ⲠⲒⲘⲀⲢⲦⲨⲢⲞⲤ",
    copticTitleInscription: "ⲠⲒⲁⲅⲓⲟⲥ Ⲅⲉⲱⲣⲅⲓⲟⲥ",
    category: "martyrs",
    canonicalColors: {
      tunic: "Royal Roman Military Cuirass under red martyrdom cape",
      mantle: "Vibrant Scarlet Cape (symbol of martyrdom and victory)",
      halo: "Golden circular halo",
    },
    keyAttributes: ["Riding a noble white horse", "Spear crowned with a Coptic cross piercing the defeated dragon", "Palm of martyrdom or cross", "Crown of martyrdom lowered by an angel"],
    copticPromptGuidance: "Saint George riding a white charger horse, wearing Roman soldier armor with red cape, holding long spear topped with Coptic cross piercing the dragon",
    byzantinePromptGuidance: "Saint George the Great Martyr on white steed slaying the dragon with spear, golden shield",
    theologicalSignificance: "أمير الشهداء المنتصر على قوى الشر بقوة صليب المخلص.",
  },
  {
    id: "saint-mina",
    arabicName: "الشهيد العظيم مارمينا العجائبي",
    copticName: "ⲀⲂⲂⲀ ⲘⲎⲚⲀ ⲠⲒⲈⲚⲐⲞϢ",
    copticTitleInscription: "Ⲁⲡⲁ Ⲙⲏⲛⲁ",
    category: "martyrs",
    canonicalColors: {
      tunic: "Roman military tunic",
      mantle: "Scarlet Martyrdom Cloak",
      halo: "Pure Gold halo",
    },
    keyAttributes: ["Two kneeling camels on both sides looking upwards", "Hands raised in ancient orant prayer posture or holding cross"],
    copticPromptGuidance: "Saint Mena the Wonderworker standing with hands raised in prayer, flanked by two kneeling camels at his feet, red martyr cape",
    byzantinePromptGuidance: "Saint Menas of Egypt with two camels, holding cross of martyrdom, golden aura",
    theologicalSignificance: "الشهيد العجائبي حامي صحراء مريوط، شفيع الضيقات والطلبات المستجابة.",
  },

  // 5. الآباء الرهبان
  {
    id: "saint-anthony",
    arabicName: "القديس الأنبا أنطونيوس كوكب البرية وأبو الرهبان",
    copticName: "ⲀⲂⲂⲀ ⲀⲚⲦⲰⲚⲒⲞⲤ ⲠⲒⲚⲒϢϮ",
    copticTitleInscription: "Ⲁⲡⲁ Ⲁⲛⲧⲱⲛⲓⲟⲥ",
    category: "monastics",
    canonicalColors: {
      tunic: "Dark brown monastic tunic and Kolonshawa (hood with 12 crosses)",
      mantle: "Earthy ochre monastic schema mantle",
      halo: "Golden circular halo",
    },
    keyAttributes: ["Monastic cowl/hood (Kolonshawa) with 12 embroidered crosses", "Long flowing silver-white beard", "Holding wooden staff with Coptic cross and monastic leather cross", "Red Sea mountain caves in background"],
    copticPromptGuidance: "Abba Anthony the Great, father of monks, long white beard, wearing Coptic monastic Kolonshawa hood with 12 crosses, holding wooden hand-cross and shepherd staff, desert mountain background",
    byzantinePromptGuidance: "Saint Anthony the Great, ascetic monk holding parchment scroll of monastic wisdom, austere solemn look, gold leaf icon",
    theologicalSignificance: "أبو جميع الرهبان ومؤسس الحياة النسكية والجهاد الروحي في برية مصر.",
  },
  {
    id: "saint-paul-hermit",
    arabicName: "القديس الأنبا بولا أول السواح",
    copticName: "ⲀⲂⲂⲀ ⲠⲀⲨⲖⲈ ⲠⲒϢⲞⲢⲠ ⲚⲤⲀⲨⲀϨ",
    copticTitleInscription: "Ⲁⲡⲁ Ⲡⲁⲩⲗⲉ",
    category: "monastics",
    canonicalColors: {
      tunic: "Tunic woven of palm leaves",
      mantle: "Natural palm fiber robe",
      halo: "Pure Gold halo",
    },
    keyAttributes: ["Tunic woven from palm tree fiber", "Raven bird bringing a full loaf of bread in beak", "Two lions digging his grave at feet", "Long venerable white beard reaching the ground"],
    copticPromptGuidance: "Saint Paul the First Hermit (Anba Paula), wearing woven palm-leaf tunic, venerable long white beard, black raven holding full loaf of bread above, two lions resting below",
    byzantinePromptGuidance: "Saint Paul the Theban First Hermit, palm-tree garment, raven with bread, ascetic desert icon",
    theologicalSignificance: "أول السواح الذي عاش قرابة قرن في البرية متفرغاً للصلاة والاتحاد بالله.",
  },
  {
    id: "saint-abona-faltaus",
    arabicName: "القديس أبونا فلتاؤس السرياني نسر البرية",
    copticName: "ⲀⲂⲂⲀ ⲪⲒⲖⲞⲐⲈⲞⲤ ⲠⲒⲤⲨⲢⲒⲀⲚⲞⲤ",
    copticTitleInscription: "Ⲁⲡⲁ Ⲫⲓⲗⲟⲑⲉⲟⲥ",
    category: "monastics",
    canonicalColors: {
      tunic: "Black Coptic monastic robe and Kolonshawa",
      mantle: "Black/dark monastic shawl",
      halo: "Luminous heavenly golden halo",
    },
    keyAttributes: ["Contemporary Egyptian monk face with loving luminous smile and white beard", "Holding leather Coptic hand-cross and prayer rope (Agbeya / Mesbaha)", "Monastic cell in Syrian Monastery (Deir El-Suryan) in background"],
    copticPromptGuidance: "Abba Faltaus the Syrian (El-Souryani), contemporary Coptic saint monk, smiling luminous peaceful face, silver-white beard, black monastic cowl with crosses, holding prayer rope and wooden cross",
    byzantinePromptGuidance: "Saint Faltaus the Syrian, modern Orthodox hermit monk, radiant compassionate eyes, black monastic garb, holding cross, golden aura background",
    theologicalSignificance: "الراهب الصامت المحب، نسر برية شيهيت وشفيع المحتاجين والمتألمين في عصرنا المعاصر.",
  },

  // 6. رؤساء الملائكة
  {
    id: "archangel-michael",
    arabicName: "رئيس الملائكة الجليل ميخائيل",
    copticName: "ⲠⲒⲀⲢⲬⲀⲄⲄⲈⲖⲞⲤ ⲘⲒⲬⲀⲎⲖ",
    copticTitleInscription: "ⲠⲒⲁⲣⲭⲁⲅⲅⲉⲗⲟⲥ Ⲙⲓⲭⲁⲏⲗ",
    category: "archangels",
    canonicalColors: {
      tunic: "Royal Purple or Golden Diaconate Alb",
      mantle: "Brilliant Turquoise / Royal Blue Cape",
      halo: "Radiant Sun-Gold halo with headband",
    },
    keyAttributes: ["Holding fiery sword of truth or spear", "Holding scale of justice in left hand", "Grand luminous angelic wings with detailed golden feathers"],
    copticPromptGuidance: "Archangel Michael in ornate deacon liturgical vestments with large colorful patterned wings, holding drawn sword of light and scales of balance",
    byzantinePromptGuidance: "Holy Archangel Michael, Byzantine military court dress, holding sword and orb of Christ, imposing majestic wings",
    theologicalSignificance: "رئيس الجند السماوي والمشفع في مياه النيل وثمار الأرض.",
  },
  {
    id: "archangel-gabriel",
    arabicName: "رئيس الملائكة الجليل غبريال المبشر",
    copticName: "ⲠⲒⲀⲢⲬⲀⲄⲄⲈⲖⲞⲤ ⲄⲀⲂⲢⲒⲎⲖ",
    copticTitleInscription: "ⲠⲒⲁⲣⲭⲁⲅⲅⲉⲗⲟⲥ ⲄⲁⲂⲢⲒⲎⲖ",
    category: "archangels",
    canonicalColors: {
      tunic: "Pure Luminous White with Gold Trimmings",
      mantle: "Celestial Azure Blue Cape",
      halo: "Glistening Gold halo",
    },
    keyAttributes: ["Holding white lily flower or scroll of the Annunciation", "Holding lantern of light in right hand", "Luminous majestic wings"],
    copticPromptGuidance: "Archangel Gabriel holding white lily blossom and proclamation scroll, celestial blue and white robes, beautiful luminous wings",
    byzantinePromptGuidance: "Archangel Gabriel of the Annunciation, Byzantine icon, holding herald staff and lily",
    theologicalSignificance: "مبشر البشرية بالخلاص وتجسد ابن الله في بطن السيدة العذراء.",
  },
];

/**
 * The names that identify each entry. Titles shared by many saints ("القديس", "الشهيد", "السيد") are left out on
 * purpose: matching on them sent "القديس مارمينا" to St Mark and "السيدة العذراء" to Christ.
 */
const SAINT_ALIASES: Record<string, string[]> = {
  "christ-pantocrator": ["ضابط الكل", "البانتوكراتور", "pantocrator"],
  "christ-resurrection": ["القيامه", "قيامه المسيح", "الاناستاسيس", "النزول الي الجحيم", "resurrection", "anastasis"],
  "christ-good-shepherd": ["الراعي الصالح", "good shepherd"],
  "theotokos-virgin-mary": ["العذراء", "مريم", "والده الاله", "الثيوطوكوس", "الثيؤطوكوس", "ثيئوطوكوس", "virgin", "theotokos"],
  "saint-mark": ["مرقس", "mark the apostle", "saint mark", "st mark"],
  "saint-george": ["جرجس", "جاورجيوس", "george"],
  "saint-mina": ["مينا", "menas", "mina"],
  "saint-anthony": ["انطونيوس", "anthony", "antony"],
  "saint-paul-hermit": ["بولا", "paul the hermit", "paul of thebes"],
  "saint-abona-faltaus": ["فلتاوس", "فلتاؤس", "فلتاؤوس", "faltaus"],
  "archangel-michael": ["ميخائيل", "michael"],
  "archangel-gabriel": ["غبريال", "جبرائيل", "جبريل", "البشاره", "يبشر", "gabriel", "annunciation"],
};

/** Christ named without a specific icon type: the Pantocrator, but only if nobody more specific is named. */
const CHRIST_GENERIC = ["المسيح", "يسوع", "الرب", "christ", "jesus"];

/** Latin names match whole words only ("mina" must not match "illumination"); Arabic names match inside words (مارمينا). */
function mentions(text: string, name: string): boolean {
  const n = normalizeArabicSearch(name);
  if (!/^[a-z ]+$/.test(n)) return text.includes(n);
  return new RegExp(`\\b${n}\\b`).test(text);
}

/** The registry entry the request is about, or null. The entry whose names appear most often wins. */
export function lookupSaintIcon(query: string): SaintIconDefinition | null {
  const text = normalizeArabicSearch(query);
  if (!text) return null;
  let best: SaintIconDefinition | null = null;
  let bestScore = 0;
  for (const s of COPTIC_SAINTS_REGISTRY) {
    const names = SAINT_ALIASES[s.id] ?? [];
    let score = text.includes(s.id) ? 2 : 0;
    for (const name of names) if (mentions(text, name)) score += 1;
    if (s.id === "christ-pantocrator" && CHRIST_GENERIC.some((w) => mentions(text, w))) score += 0.5;
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best;
}
