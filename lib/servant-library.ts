// lib/servant-library.ts — "Illustrations and sources for servants": whom a lesson is for, its topic, the links that were
// opened and checked one by one (`npm run library:check`), and the films with what to ask after them. Pure.
import { normalizeArabicSearch } from "@/lib/arabic-search";
import VERSES from "@/data/servants/verses.json";

export type Two = { ar: string; en: string };

export const AGES = ["angels", "primary", "prep", "secondary", "university", "graduates", "congregation", "elders"] as const;
export type Age = (typeof AGES)[number];
export const GENDERS = ["both", "boys", "girls"] as const;
export type Gender = (typeof GENDERS)[number];
/** The questions after a film are written for three stages of life. */
export type Stage = "kids" | "teens" | "adults";
export const stageOf = (age: Age): Stage => (age === "angels" || age === "primary" ? "kids" : age === "prep" || age === "secondary" ? "teens" : "adults");

export type VerseKey = keyof typeof VERSES;
export interface Topic {
  id: string;
  name: Two;
  /** Other words people look for. */
  words: string;
  verse: VerseKey;
  /** What the picture shows, in English for the image model; from the passage itself. */
  scene: string;
}
export const verseOf = (t: Topic): { ref: string; refEn: string; ar: string; en: string } => VERSES[t.verse];

const T = (id: string, ar: string, en: string, words: string, verse: VerseKey, scene: string): Topic => ({ id, name: { ar, en }, words, verse, scene });
export const TOPICS: readonly Topic[] = [
  T("nativity", "الميلاد", "The Nativity", "بيت لحم مزود رعاة ملايكة christmas", "lk 2:11", "the Nativity in Bethlehem: the Child Jesus lying in a manger, Saint Mary beside Him, Saint Joseph, shepherds kneeling, angels above, one bright star"),
  T("theophany", "الغطاس (الظهور الإلهي)", "Theophany", "عماد معمودية الاردن يوحنا المعمدان epiphany baptism", "mk 1:10", "the baptism of the Lord Jesus in the Jordan river by Saint John the Baptist, the heavens opened and the Holy Spirit descending like a dove, angels at the bank"),
  T("palm", "أحد الشعانين", "Palm Sunday", "دخول اورشليم سعف النخل اوصنا", "jn 12:13", "the Lord Jesus entering Jerusalem riding on a donkey, families and children waving palm branches"),
  T("cross", "الصليب والفداء", "The Cross", "الجمعة العظيمة الم خلاص فدا", "jn 3:16", "a simple wooden cross on a hill at sunrise, light spreading over the land, people looking up to it with hope"),
  T("resurrection", "القيامة", "The Resurrection", "قبر فارغ عيد قام easter", "mt 28:6", "the empty tomb at dawn with the stone rolled away, an angel in white speaking to the women who carry spices"),
  T("shepherd", "الراعي الصالح", "The Good Shepherd", "خروف ضال رعاية", "jn 10:11", "the Lord Jesus as the Good Shepherd carrying a lamb on His shoulders, the flock following through green hills"),
  T("repentance", "التوبة والرجوع", "Repentance", "الابن الضال اعتراف رجوع خطية prodigal", "lk 15:20", "the father of the prodigal son running with open arms to embrace his returning son in front of the house"),
  T("kindness", "المحبة وعمل الخير", "Love and kindness", "السامري الصالح رحمة خدمة مساعدة عطف", "lk 10:33", "the Good Samaritan kneeling to bandage a wounded traveller on a desert road, his donkey waiting"),
  T("forgiveness", "الغفران والتسامح", "Forgiveness", "مسامحة يوسف اخوته زعل خصام", "gn 50:20", "Joseph in Egyptian dress embracing his brothers with tears of joy in a palace hall"),
  T("courage", "الشجاعة والإيمان", "Courage and faith", "داود جليات خوف ثقة", "1sm 17:45", "the young David with a sling and five stones standing calmly in front of the giant Goliath, two armies far behind"),
  T("creation", "الخليقة", "Creation", "الطبيعة ايام الخلق بيئة", "gn 1:1", "the beauty of creation: sun, moon and stars, seas full of fish, birds, trees, animals living in peace"),
  T("obedience", "الطاعة", "Obedience", "نوح الفلك طوفان سماع الكلام", "gn 6:22", "Noah and his family building the great wooden ark while pairs of animals arrive"),
  T("giving", "العطاء", "Giving", "فلسي الارملة عشور تقديم كرم", "mk 12:43", "the poor widow putting two small coins into the temple treasury with a peaceful face while the Lord Jesus looks at her from a distance"),
  T("purity", "الطهارة والنقاوة", "Purity", "عفة قلب نقي افكار", "mt 5:8", "a clear spring of water reflecting light, a young person praying beside it with a peaceful face"),
  T("friendship", "الصداقة", "Friendship", "اصحاب صديق رفقة اصدقاء", "pr 17:17", "two friends helping each other climb a rocky hill, one holding out a hand to the other"),
  T("gratitude", "الشكر", "Gratitude", "عشرة برص امتنان رضا", "lk 17:16", "one of the ten healed men returning to thank the Lord Jesus, kneeling with joy, the village in the distance"),
  T("egypt", "العائلة المقدسة في مصر", "The Holy Family in Egypt", "هروب رحلة دخول المسيح مصر", "mt 2:14", "Saint Mary holding the Child Jesus on a donkey led by Saint Joseph, near the Nile with palm trees and the pyramids far away"),
  T("mary", "السيدة العذراء مريم", "Saint Mary the Theotokos", "ام النور والدة الاله كيهك نهضة", "lk 1:48", "Saint Mary the Theotokos in a blue and dark red mantle praying with raised hands, soft light around her"),
  T("martyrs", "الشهداء والقديسين", "Martyrs and saints", "شهيد سير قديس النيروز", "hb 12:1", "a great procession of Coptic saints and martyrs of every age in white garments holding crosses and palm branches, walking toward the light"),
  T("liturgy", "القداس والتناول", "The Liturgy and Communion", "تناول مذبح افخارستيا اسرار كنيسة", "jn 6:56", "the inside of a Coptic church during the Divine Liturgy: altar with candles, the priest in white vestments seen from behind, incense, families standing in prayer"),
  T("prayer", "الصلاة", "Prayer", "اجبية كلام ربنا خلوة", "lk 18:1", "a family praying together in front of a small icon corner with a lit candle, hands raised"),
  T("acceptance", "قبول الآخر والتنمر", "Accepting others, bullying", "تنمر اختلاف اعاقة ذوي الهمم احترام", "ro 15:7", "children welcoming a new child who uses a wheelchair into their game in a church courtyard, all smiling"),
  T("judging", "عدم الإدانة", "Not judging", "ادانة ظلم تسرع حكم على الناس", "mt 7:1", "two people looking at each other through a foggy window, one side already wiped clean and clear"),
  T("parents", "إكرام الوالدين والكبار", "Honouring parents and elders", "اسرة ام اب جد جدة مسنين", "ex 20:12", "a grandchild holding the hand of a grandmother and listening to her story at home, warm light"),
  T("time", "الوقت والعمر", "Time", "عمر استعداد توزيع وقت اجازة", "ps 90:12", "a large hourglass on a path between sunrise and sunset, a person walking with purpose and looking up to heaven"),
  T("humility", "الاتضاع", "Humility", "غسل الارجل تواضع خدمة كبرياء", "jn 13:14", "the Lord Jesus kneeling to wash the feet of His disciples in the upper room, a basin and a towel"),
  T("unity", "الوحدة والتعاون", "Unity and teamwork", "تعاون فريق خدمة جماعة", "ps 133:1", "people of different ages carrying together a long wooden beam to build a small church"),
  T("hope", "الرجاء والمثابرة", "Hope and perseverance", "ياس احباط فشل مذاكرة امتحانات مستقبل", "is 40:31", "an eagle rising above storm clouds into golden light, a young person watching from a mountain top"),
  T("honesty", "الأمانة", "Honesty", "صدق كدب غش امين", "lk 16:10", "a child returning a lost wallet to an old man in a small street market"),
];
export const topicById = (id: string | null | undefined): Topic | undefined => TOPICS.find((t) => t.id === id);

export type Kind = "pictures" | "talks" | "silent";
export interface Resource {
  id: string;
  kind: Kind;
  url: string;
  title: Two;
  by: string;
  about: Two;
  ages: readonly Age[];
  gender?: Gender;
  topics: readonly string[];
  /** Made by the Coptic Church or its people; otherwise a general work that the servant watches first. */
  church: boolean;
  /** Films only. */
  minutes?: number;
  speech?: Two;
  ask?: Record<Stage, readonly Two[]>;
  /** Something to know before showing it. */
  care?: Two;
}
const ALL = AGES;
const KIDS: Age[] = ["angels", "primary"];
const YOUNG: Age[] = ["primary", "prep"];
const YOUTH: Age[] = ["prep", "secondary", "university", "graduates"];
const FROM_PREP: Age[] = ["prep", "secondary", "university", "graduates", "congregation", "elders"];
const FROM_PRIMARY: Age[] = ["primary", ...FROM_PREP];
const q = (ar: string, en: string): Two => ({ ar, en });
const ST = "https://st-takla.org";
const YT = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const NO_WORDS = q("بدون كلام", "No words");

export const RESOURCES: readonly Resource[] = [
  // Pictures ------------------------------------------------------------------------------------------
  { id: "st-coloring", kind: "pictures", url: `${ST}/Gallery/Kids/Coloring/Christian.html`, title: q("صور مسيحية للتلوين", "Christian colouring pages"), by: "St-Takla.org", about: q("رسومات أبيض وأسود جاهزة للطباعة: أعياد وكنيسة وصلبان قبطية.", "Black and white drawings to print: feasts, the church, Coptic crosses."), ages: KIDS, topics: ["nativity", "theophany", "palm", "resurrection", "cross", "egypt", "liturgy"], church: true },
  { id: "st-coloring-bible", kind: "pictures", url: `${ST}/Gallery/Kids/Coloring/Christian/Bible.html`, title: q("تلوين قصص الكتاب المقدس", "Bible stories to colour"), by: "St-Takla.org", about: q("مشاهد من العهدين للتلوين، تنفع نشاط بعد القصة.", "Scenes from both Testaments to colour, for after the story."), ages: KIDS, topics: ["creation", "obedience", "courage", "forgiveness", "repentance", "shepherd", "kindness"], church: true },
  { id: "st-coloring-saints", kind: "pictures", url: `${ST}/Gallery/Kids/Coloring/Christian/Saints.html`, title: q("تلوين القديسين والشهداء", "Saints and martyrs to colour"), by: "St-Takla.org", about: q("قديسين وقديسات الكنيسة القبطية للتلوين، مرتبين بالحروف.", "Coptic saints, men and women, to colour, in alphabetical order."), ages: KIDS, topics: ["martyrs", "mary"], church: true },
  { id: "st-bible", kind: "pictures", url: `${ST}/Gallery/Bible.html`, title: q("صور أحداث الكتاب المقدس", "Pictures of Bible events"), by: "St-Takla.org", about: q("معرض كبير مرتب حسب الأسفار، للشرح والشرايح.", "A large gallery in the order of the books, for teaching and slides."), ages: ALL, topics: ["creation", "obedience", "courage", "forgiveness", "repentance", "kindness", "giving", "gratitude", "humility"], church: true },
  { id: "st-maps", kind: "pictures", url: `${ST}/Gallery/Bible/Maps.html`, title: q("خرايط الكتاب المقدس", "Bible maps"), by: "St-Takla.org", about: q("رحلات الآباء والخروج ورحلات بولس الرسول، لدرس الكتاب.", "The journeys of the patriarchs, the Exodus and Saint Paul, for Bible study."), ages: FROM_PRIMARY, topics: ["egypt"], church: true },
  { id: "st-christ", kind: "pictures", url: `${ST}/Gallery/Jesus-Christ.html`, title: q("أيقونات وصور السيد المسيح", "Icons and pictures of the Lord Christ"), by: "St-Takla.org", about: q("الميلاد والمعجزات والآلام والقيامة، أيقونات ولوحات.", "Nativity, miracles, Passion and Resurrection, in icons and paintings."), ages: ALL, topics: ["nativity", "theophany", "palm", "cross", "resurrection", "shepherd", "humility"], church: true },
  { id: "st-mary", kind: "pictures", url: `${ST}/Gallery/Saint-Mary.html`, title: q("أيقونات وصور السيدة العذراء", "Icons and pictures of Saint Mary"), by: "St-Takla.org", about: q("أيقونات قبطية وصور لأعياد العذراء ونهضتها.", "Coptic icons and pictures for the feasts of Saint Mary."), ages: ALL, topics: ["mary", "nativity", "egypt"], church: true },
  { id: "st-saints", kind: "pictures", url: `${ST}/Gallery/Saints-and-Figures.html`, title: q("صور القديسين وآباء الكنيسة", "Saints and Church Fathers"), by: "St-Takla.org", about: q("صور وأيقونات بالحروف، تنفع عرض سيرة قديس.", "Pictures and icons by letter, for telling a saint's life."), ages: ALL, topics: ["martyrs"], church: true },
  { id: "avarewase-icons", kind: "pictures", url: "https://www.avarewase.org/iconsalbum/", title: q("ألبوم أيقونات كنيسة الأنبا رويس", "Icon album, Saint Reweis church"), by: "كنيسة السيدة العذراء والأنبا رويس", about: q("أيقونات الكنيسة بصور واضحة، ومعاها صفحة عن رسم الأيقونة.", "The church's icons in clear photographs, with a page on how an icon is painted."), ages: FROM_PRIMARY, topics: ["martyrs", "mary", "liturgy"], church: true },
  { id: "fbi", kind: "pictures", url: "https://www.freebibleimages.org/illustrations/", title: q("مجموعات صور قصص الكتاب (FreeBibleimages)", "Bible story picture sets (FreeBibleimages)"), by: "FreeBibleimages", about: q("كل قصة في 10 إلى 20 صورة متتابعة، ومعاها ملف PowerPoint جاهز.", "Every story in 10 to 20 pictures in order, with a ready PowerPoint file."), ages: [...KIDS, "prep"], topics: ["creation", "obedience", "courage", "forgiveness", "repentance", "kindness", "nativity", "resurrection", "gratitude", "giving", "shepherd"], church: false, care: q("الموقع مش قبطي. الصور تاريخية كويسة، بس راجع الكلام المكتوب معاها قبل ما تعرضه.", "Not a Coptic site. The pictures are good; read the text beside them before you show it.") },

  // Videos and talks -----------------------------------------------------------------------------------
  { id: "koogi", kind: "talks", url: "https://www.youtube.com/@KoogiTVKoogiTV", title: q("قناة كوجي", "Koogi TV"), by: "Koogi TV", about: q("قناة الكنيسة القبطية للأطفال: كارتون قديسين وترانيم وقيم.", "The Coptic Church's channel for children: cartoons of saints, songs and values."), ages: KIDS, topics: ["martyrs", "nativity", "resurrection", "kindness", "prayer", "obedience", "honesty"], church: true },
  { id: "koogi-songs", kind: "talks", url: "https://www.youtube.com/@koogitaraneemi4994", title: q("كوجي ترانيم", "Koogi songs"), by: "Koogi Taraneem", about: q("ترانيم كارتون بالكلمات، منها ترنيمة الحروف القبطية.", "Cartoon songs with words, one of them for the Coptic letters."), ages: KIDS, topics: ["prayer", "martyrs", "gratitude"], church: true },
  { id: "madares", kind: "talks", url: "https://www.youtube.com/@madares_elahad", title: q("مدارس الأحد", "Madares Elahad (Sunday school)"), by: "مدارس الأحد", about: q("ترانيم حركات للأطفال، تنفع بداية الفصل.", "Action songs for children, good to open the class."), ages: KIDS, topics: ["prayer", "obedience", "gratitude", "friendship"], church: true },
  { id: "ckw-mark", kind: "talks", url: YT("WYqwEPJPqjc"), title: q("فيلم مارمرقس الرسول (كارتون)", "Saint Mark (animated film)"), by: "Coptic Kids World (CKW)", about: q("قصة كاروز مصر في فيلم كارتون عربي، 22 دقيقة.", "The story of Egypt's evangelist as an Arabic cartoon, 22 minutes."), ages: YOUNG, topics: ["martyrs", "courage"], church: true, minutes: 22 },
  { id: "coptunes", kind: "talks", url: "https://coptic.education/coptunes", title: q("Coptunes", "Coptunes"), by: "Christian Education Department", about: q("حلقات كارتون قصيرة بالإنجليزي عن قديسين الكنيسة، مناسبة لولاد المهجر.", "Short English cartoons about the Church's saints, good for children abroad."), ages: KIDS, topics: ["martyrs"], church: true },
  { id: "ssc", kind: "talks", url: "https://ssc.suscopts.org/", title: q("منهج مدارس الأحد (إيبارشية جنوب أمريكا)", "Sunday School Curriculum (Southern United States)"), by: "Coptic Orthodox Diocese of the Southern United States", about: q("منهج كامل من الحضانة لثانوي بالإنجليزي: دروس وأنشطة وعروض.", "A whole curriculum from pre-school to grade 12: lessons, activities, presentations."), ages: ["angels", "primary", "prep", "secondary"], topics: TOPICS.map((t) => t.id), church: true },
  { id: "keraza", kind: "talks", url: "https://www.youtube.com/@youth-bishopric", title: q("مهرجان الكرازة المرقسية", "Mahragan El Keraza"), by: "القناة الرسمية لمهرجان الكرازة المرقسية", about: q("شعارات المهرجان وألحانه ومسابقاته لكل المراحل.", "The festival's songs, hymns and competitions for every stage."), ages: ALL, topics: ["unity", "martyrs", "liturgy"], church: true },
  { id: "youth-bishopric", kind: "talks", url: "https://www.youtube.com/@-youthbishopric1555", title: q("قناة أسقفية الشباب", "Youth Bishopric"), by: "القناة الرسمية لأسقفية الشباب", about: q("لقاءات وبودكاست لنيافة الأنبا موسى وخدام الشباب: إيمان وعلاقات وأسئلة صعبة.", "Talks and podcasts of His Grace Bishop Moussa and the youth servants: faith, relations, hard questions."), ages: YOUTH, topics: ["purity", "friendship", "hope", "courage", "time"], church: true },
  { id: "youth-bishopric-site", kind: "talks", url: "https://www.youthbishopric.com/", title: q("موقع أسقفية الشباب", "Youth Bishopric website"), by: "أسقفية الشباب", about: q("مقالات وكتب ودراسات للشباب والخدام.", "Articles, books and studies for youth and servants."), ages: YOUTH, topics: ["purity", "friendship", "hope", "time", "parents"], church: true },
  { id: "daoud", kind: "talks", url: "https://www.youtube.com/@FrDaoudLamei", title: q("عظات القمص داود لمعي", "Sermons of Fr Daoud Lamei"), by: "Fr Daoud Lamei", about: q("دراسات كتاب ومؤتمرات شباب وأسر، بالعربي والإنجليزي.", "Bible studies and conferences for youth and families, in Arabic and English."), ages: ["secondary", "university", "graduates", "congregation", "elders"], topics: ["prayer", "repentance", "hope", "forgiveness", "parents", "humility"], church: true },
  { id: "church", kind: "talks", url: "https://www.youtube.com/@CopticOrthodoxChurch", title: q("القناة الرسمية للكنيسة القبطية", "The Coptic Orthodox Church"), by: "Coptic Orthodox Church", about: q("عظات قداسة البابا والقداسات وأخبار الكنيسة.", "The Pope's sermons, liturgies and news of the Church."), ages: FROM_PREP, topics: ["liturgy", "unity", "prayer"], church: true },
  { id: "ctv", kind: "talks", url: "https://www.youtube.com/@CTVEgypt", title: q("قناة CTV", "CTV"), by: "CTV Egypt", about: q("قداسات وعشيات وبرامج للأسرة والكبار.", "Liturgies, vespers and programmes for families and elders."), ages: ["graduates", "congregation", "elders"], topics: ["liturgy", "prayer", "parents", "mary"], church: true },
  { id: "mesat", kind: "talks", url: "https://www.youtube.com/@mesat", title: q("قناة مي سات", "MESat"), by: "Mesat", about: q("ألحان وتسبحة وبرامج كنسية، مناسبة لاجتماعات الشعب وكبار السن.", "Hymns, psalmody and church programmes, good for the meetings of the congregation and the elderly."), ages: ["graduates", "congregation", "elders"], topics: ["liturgy", "prayer", "gratitude"], church: true },
  { id: "st-faq", kind: "talks", url: `${ST}/FAQ-Questions-VS-Answers/St-Takla.org_FAQ_00-index_.html`, title: q("سنوات مع أسئلة الناس", "Questions and answers"), by: "St-Takla.org", about: q("إجابات مكتوبة على أسئلة روحية وعقيدية، أغلبها لقداسة البابا شنودة الثالث.", "Written answers on spiritual and doctrinal questions, mostly by Pope Shenouda III."), ages: FROM_PREP, topics: ["prayer", "repentance", "purity", "liturgy", "forgiveness"], church: true },
  { id: "st-books", kind: "talks", url: `${ST}/Full-Free-Coptic-Books/St-Takla.org_Kotob-Keptya-index-01.html`, title: q("كتب قبطية كاملة للقراءة", "Full Coptic books to read"), by: "St-Takla.org", about: q("مكتبة كتب آباء الكنيسة، مرجع لتحضير أي موضوع.", "A library of books by the Church's Fathers, to prepare any topic."), ages: ["university", "graduates", "congregation", "elders"], topics: TOPICS.map((t) => t.id), church: true },
  { id: "st-lyrics", kind: "talks", url: `${ST}/Lyrics-Spiritual-Songs/Spiritual_Songs_Lyrics_000-Index.html`, title: q("كلمات الترانيم", "Words of the songs"), by: "St-Takla.org", about: q("آلاف الترانيم بالكلمات، بالحروف والمناسبات.", "Thousands of songs with words, by letter and occasion."), ages: ALL, topics: ["prayer", "nativity", "resurrection", "mary", "gratitude"], church: true },

  // Short films without words ---------------------------------------------------------------------------
  {
    id: "other-pair", kind: "silent", url: YT("BN7px3XzRoU"), title: q("فردة شمال (The Other Pair)", "The Other Pair"), by: "سارة رزيق", minutes: 6, speech: NO_WORDS, ages: ALL, topics: ["giving", "kindness"], church: false,
    about: q("فيلم مصري: ولد فقير شبشبه اتقطع، وولد تاني فردة جزمته الجديدة وقعت منه وهو بيركب القطر.", "An Egyptian film: a poor boy's sandal breaks, and another boy loses one new shoe while boarding a train."),
    ask: {
      kids: [q("ليه الولد رمى الفردة التانية؟", "Why did the boy throw the other shoe?"), q("إيه الحاجة اللي عندك وتقدر تديها لحد محتاجها؟", "What do you have that you could give to someone who needs it?")],
      teens: [q("مين في الفيلم كان أغنى: اللي معاه ولا اللي ادّى؟", "Who was richer in the film: the one who had, or the one who gave?"), q("إيه الفرق بين إنك تدي من اللي زايد عندك وإنك تدي من احتياجك؟", "What is the difference between giving what is left over and giving what you need?")],
      adults: [q("إمتى حد ردّ لنا جميل من غير ما نطلب؟", "When did someone return a kindness we had not asked for?"), q("إزاي نعلّم ولادنا العطاء بالفعل مش بالكلام؟", "How do we teach our children to give by what we do and not by what we say?")],
    },
  },
  {
    id: "bridge", kind: "silent", url: "https://vimeo.com/27299211", title: q("الجسر (Bridge)", "Bridge"), by: "Ting Chian Tey", minutes: 3, speech: NO_WORDS, ages: ALL, topics: ["humility", "unity"], church: false,
    about: q("حيوانين كبار عايزين يعدّوا جسر ضيق من ناحيتين، ومحدش راضي يرجع.", "Two big animals want to cross a narrow bridge from both ends, and neither will step back."),
    ask: {
      kids: [q("مين اللي عرف يعدّي في الآخر؟ وعمل إيه؟", "Who got across in the end, and how?"), q("لما تتخانق مع أخوك على لعبة، تعمل إيه؟", "What can you do when you and your brother want the same toy?")],
      teens: [q("ليه صعب علينا نرجع خطوة؟", "Why is it hard for us to step back?"), q("هل اللي بيتنازل بيخسر دايمًا؟", "Does the one who gives way always lose?")],
      adults: [q("فين «الجسر الضيق» في بيتنا أو شغلنا أو خدمتنا؟", "Where is the narrow bridge in our home, work or service?"), q("إزاي الاتضاع بيفتح طريق للطرفين؟", "How does humility open the way for both sides?")],
    },
  },
  {
    id: "present", kind: "silent", url: YT("WjqiU5FgsYc"), title: q("الهدية (The Present)", "The Present"), by: "Jacob Frey", minutes: 4, speech: q("كلام قليل بالإنجليزي", "A few words in English"), ages: FROM_PRIMARY, topics: ["acceptance", "gratitude", "hope"], church: false,
    about: q("ولد بيلعب فيديو جيم وأمه تجيب له هدية: جرو صغير مختلف عن باقي الكلاب.", "A boy is playing a video game when his mother brings him a present: a puppy that is not like other dogs."),
    ask: {
      kids: [q("ليه الولد رمى الجرو في الأول؟ وليه حبه بعدين؟", "Why did the boy push the puppy away, and why did he love it later?"), q("إزاي نلعب مع صاحبنا اللي مش بيقدر يجري؟", "How do we play with a friend who cannot run?")],
      teens: [q("إيه اللي الجرو علّمه للولد؟", "What did the puppy teach the boy?"), q("بتهرب من إيه وإنت قاعد قدام الشاشة؟", "What do you run away from in front of a screen?")],
      adults: [q("إزاي ربنا بيستخدم ضعفنا علشان نقوّي غيرنا؟", "How does God use our weakness to strengthen others?"), q("إزاي بنتعامل مع أسرة عندها ابن من ذوي الهمم في كنيستنا؟", "How do we treat a family with a disabled child in our church?")],
    },
  },
  {
    id: "snack", kind: "silent", url: YT("38y_1EWIE9I"), title: q("هجوم على البسكوت (Snack Attack)", "Snack Attack"), by: "Eduardo Verástegui", minutes: 5, speech: NO_WORDS, ages: ALL, topics: ["judging", "giving"], church: false,
    about: q("ست كبيرة في محطة القطر شايفة إن الشاب اللي جنبها بياكل من بسكوتها.", "An old lady at a station thinks that the young man beside her is eating her biscuits."),
    ask: {
      kids: [q("البسكوت كان بتاع مين؟", "Whose biscuits were they?"), q("حصل إنك زعلت من حد وطلع مظلوم؟", "Were you ever angry with someone who had done nothing wrong?")],
      teens: [q("بنحكم على الناس من إيه؟ اللبس؟ السن؟", "What do we judge people by: clothes, age?"), q("إيه السؤال اللي لازم أسأله لنفسي قبل ما أغضب؟", "What should I ask myself before I get angry?")],
      adults: [q("الشاب كان ممكن يرد بإيه؟ وليه اختار يقسم معاها؟", "What could the young man have answered, and why did he share?"), q("مين محتاج نعتذر له لأننا ظلمناه؟", "Whom do we owe an apology?")],
    },
  },
  {
    id: "changing-batteries", kind: "silent", url: YT("25lxyul1lb0"), title: q("تغيير البطاريات (Changing Batteries)", "Changing Batteries"), by: "Sunny Side Up Productions", minutes: 6, speech: NO_WORDS, ages: FROM_PREP, topics: ["parents", "kindness", "time"], church: false,
    about: q("ست عجوزة عايشة لوحدها، وابنها يبعت لها روبوت يخدمها بداله.", "An old woman lives alone, and her son sends a robot to care for her in his place."),
    care: q("نهايته حزينة. مع كبار السن اعرضه بحساسية، وخلي الكلام عن المحبة مش عن الوحدة.", "The ending is sad. Show it to older people with care, and speak of love more than of loneliness."),
    ask: {
      kids: [q("جدتك بتفرح لما تعمل إيه معاها؟", "What makes your grandmother happy when you are with her?"), q("هتزور مين الأسبوع ده؟", "Whom will you visit this week?")],
      teens: [q("هل الهدية بتعوّض الوقت؟", "Can a present take the place of time?"), q("آخر مرة قعدت مع جدك أو جدتك من غير موبايل كانت إمتى؟", "When did you last sit with a grandparent without your phone?")],
      adults: [q("إيه اللي بيحتاجه كبيرنا ومابيقولوش؟", "What do our elders need and never say?"), q("إزاي الكنيسة تبقى عيلة للي عايش لوحده؟", "How can the church be a family for those who live alone?")],
    },
  },
  {
    id: "alike", kind: "silent", url: YT("PDHIyrfMl_U"), title: q("متشابهين (Alike)", "Alike"), by: "Daniel Martínez Lara, Rafa Cano Méndez", minutes: 8, speech: NO_WORDS, ages: FROM_PREP, topics: ["parents", "hope", "time"], church: false,
    about: q("أب وابنه في مدينة رمادي: الشغل والمدرسة بيسحبوا منهم اللون، والحضن بيرجّعه.", "A father and son in a grey city: work and school take their colour away, and an embrace brings it back."),
    ask: {
      kids: [q("إمتى الأب رجع له لونه؟", "When did the father get his colour back?"), q("إيه الموهبة اللي ربنا اداهالك؟", "What gift has God given you?")],
      teens: [q("إيه اللي بيسحب منك «اللون»؟", "What takes your colour away?"), q("إزاي تفضل إنت وسط ضغط إنك تبقى زي الكل؟", "How do you stay yourself when everyone wants you to be the same?")],
      adults: [q("بنطفّي إيه في ولادنا من غير ما نقصد؟", "What do we put out in our children without meaning to?"), q("إيه اللي يرجّع الفرح لبيتنا كل يوم؟", "What could bring joy back to our home every day?")],
    },
  },
  {
    id: "ian", kind: "silent", url: YT("KsjVUJMWzks"), title: q("إيان (Ian)", "Ian"), by: "Fundación Ian", minutes: 10, speech: NO_WORDS, ages: FROM_PRIMARY, topics: ["acceptance", "friendship", "unity"], church: false,
    about: q("طفل على كرسي متحرك عايز يلعب مع الأطفال، وفيه سور بينه وبينهم.", "A child in a wheelchair wants to play with the others, and a fence stands between them."),
    ask: {
      kids: [q("السور اللي بين إيان والأطفال راح إزاي؟", "How did the fence between Ian and the children go away?"), q("مين في فصلنا قاعد لوحده؟", "Who in our class sits alone?")],
      teens: [q("الضحك على حد بيعمل فيه إيه؟", "What does it do to someone when people laugh at them?"), q("أول خطوة ممكن تعملها مع اللي الكل بيتجنبه؟", "What is the first step you can take toward the one everybody avoids?")],
      adults: [q("إيه «الأسوار» اللي في كنيستنا؟", "What fences are there in our church?"), q("إزاي نخلي الاجتماع مناسب لكل الناس؟", "How can our meeting have room for everybody?")],
    },
  },
  {
    id: "cuerdas", kind: "silent", url: YT("4INwx_tmTKw"), title: q("حبال (Cuerdas)", "Cuerdas (Strings)"), by: "Pedro Solís García", minutes: 11, speech: q("كلام قليل بالإسباني، ومفهوم من غيره", "A little Spanish; clear without it"), ages: FROM_PREP, topics: ["acceptance", "friendship", "kindness"], church: false,
    about: q("بنت في ملجأ تصاحب زميل جديد مش بيتحرك، وتخترع له ألعاب بالحبال.", "A girl in an orphanage befriends a new boy who cannot move, and invents games for him with strings."),
    care: q("الولد بيموت في الآخر. شوفه لوحدك الأول، وما يناسبش الأطفال الصغيرين.", "The boy dies at the end. Watch it alone first; not for young children."),
    ask: {
      kids: [q("ماريا عملت إيه علشان صاحبها يلعب؟", "What did María do so that her friend could play?"), q("إزاي تفرّح حد تعبان؟", "How can you cheer up someone who is ill?")],
      teens: [q("ماريا شافت إيه في الولد والباقيين ما شافوهوش؟", "What did María see in the boy that the others did not?"), q("الصداقة دي غيّرتها إزاي لما كبرت؟", "How did this friendship change her when she grew up?")],
      adults: [q("الخدمة غيّرت المخدوم ولا الخادم؟", "Did serving change the one served or the one who served?"), q("إزاي نكلم ولادنا عن الموت برجاء؟", "How do we speak to our children of death with hope?")],
    },
  },
  {
    id: "boomerang", kind: "silent", url: YT("nwAYpLVyeFU"), title: q("الخير بيلف ويرجع (Kindness Boomerang)", "Kindness Boomerang"), by: "Life Vest Inside", minutes: 6, speech: q("أغنية إنجليزي في الخلفية", "An English song in the background"), ages: FROM_PRIMARY, topics: ["kindness", "giving", "unity"], church: false,
    about: q("لقطة واحدة في الشارع: كل واحد يعمل خير مع حد، لحد ما يرجع لأول واحد.", "One long shot in a street: each person does a kindness to another until it returns to the first."),
    ask: {
      kids: [q("عدّ كام عمل خير شفته؟", "How many kind deeds did you count?"), q("إيه الخير اللي هتعمله النهاردة في البيت؟", "What kind thing will you do at home today?")],
      teens: [q("نعمل الخير علشان يرجع لنا؟", "Do we do good so that it comes back to us?"), q("جرّب أسبوع: خير كل يوم من غير ما حد يعرف. حسيت بإيه؟", "Try a week of one hidden kindness a day. How did it feel?")],
      adults: [q("مين بدأ سلسلة الخير في حياتك؟", "Who began the chain of kindness in your life?"), q("إيه الفرق بين عمل الخير والشهادة للمسيح؟", "What is the difference between doing good and witnessing to Christ?")],
    },
  },
  {
    id: "unsung", kind: "silent", url: YT("uaWA2GbcnJU"), title: q("البطل المجهول (Unsung Hero)", "Unsung Hero"), by: "Thai Life Insurance", minutes: 3, speech: q("تعليق بالتايلاندي وترجمة إنجليزي", "A Thai narrator with English subtitles"), ages: FROM_PRIMARY, topics: ["kindness", "giving", "hope"], church: false,
    about: q("راجل بسيط بيعمل نفس الخير الصغير كل يوم ومحدش بيشكره، لحد ما الثمر يبان.", "A simple man does the same small kindnesses every day and nobody thanks him, until the fruit shows."),
    care: q("الفيلم إعلان شركة تأمين، واسم الشركة بيظهر في الآخر.", "It is an insurance company's advertisement; the name appears at the end."),
    ask: {
      kids: [q("الراجل ساعد مين؟", "Whom did the man help?"), q("الزرعة كبرت ليه؟", "Why did the plant grow?")],
      teens: [q("كسب إيه وهو ما بقاش غني ولا مشهور؟", "What did he gain without becoming rich or famous?"), q("تكمّل في الخير ولو محدش شايف؟", "Would you go on doing good if nobody saw?")],
      adults: [q("إيه الخدمة الصغيرة اللي وقفناها لأننا ما شفناش نتيجة؟", "Which small service did we stop because we saw no result?"), q("إزاي الأمانة في القليل بتغيّر شارع كامل؟", "How can faithfulness in little change a whole street?")],
    },
  },
  {
    id: "colour", kind: "silent", url: YT("mdA2sByFX1I"), title: q("لوّن عالمك بالمحبة (Color Your World With Kindness)", "Color Your World With Kindness"), by: "BetterWorldians Foundation", minutes: 2, speech: NO_WORDS, ages: [...KIDS, "prep"], topics: ["kindness", "friendship"], church: false,
    about: q("عالم أبيض وأسود، وكل عمل طيب بيلوّن جزء منه.", "A black and white world where every kind deed adds colour."),
    ask: {
      kids: [q("امتى ظهرت الألوان؟", "When did the colours appear?"), q("إيه الكلمة الحلوة اللي «تلوّن» يوم ماما؟", "What kind word would colour your mother's day?")],
      teens: [q("ليه الخير الصغير معدي؟", "Why does a small kindness spread?"), q("إيه أكتر مكان محتاج «لون» في يومك؟", "Which part of your day needs colour most?")],
      adults: [q("إزاي نبدأ إحنا من غير ما نستنى غيرنا؟", "How do we begin without waiting for others?"), q("إيه عادة طيبة نبدأها كأسرة؟", "What good habit can we begin as a family?")],
    },
  },
  {
    id: "mouse", kind: "silent", url: YT("OzYwE3Tst1Y"), title: q("فأر للبيع (Mouse For Sale)", "Mouse For Sale"), by: "Wouter Bongaerts", minutes: 4, speech: NO_WORDS, ages: [...KIDS, "prep"], topics: ["acceptance", "friendship"], church: false,
    about: q("فأر في محل حيوانات الكل بيضحك على ودانه الكبيرة، لحد ما ييجي ولد شبهه.", "Everybody laughs at the big ears of a mouse in a pet shop, until a boy like him comes in."),
    ask: {
      kids: [q("الفأر كان زعلان ليه؟", "Why was the mouse sad?"), q("ربنا خلقك حلو في إيه؟", "What beautiful thing did God make in you?")],
      teens: [q("إيه أكتر تعليق على الشكل بيوجع؟", "Which comments about looks hurt most?"), q("إزاي توقف نكتة بتجرح حد؟", "How do you stop a joke that hurts someone?")],
      adults: [q("إزاي نزرع في أولادنا إنهم محبوبين زي ما هم؟", "How do we teach our children that they are loved as they are?"), q("هل إحنا بنعلّق على شكل الأطفال قدامهم؟", "Do we comment on children's looks in front of them?")],
    },
  },
  {
    id: "fox-mouse", kind: "silent", url: YT("k6kCwj0Sk4s"), title: q("حكاية تعلب وفأر (The Short Story of a Fox and a Mouse)", "The Short Story of a Fox and a Mouse"), by: "ESMA", minutes: 6, speech: NO_WORDS, ages: [...KIDS, "prep"], topics: ["friendship", "unity"], church: false,
    about: q("تعلب بيطارد فأر في التلج، وخطر مشترك يخليهم يساعدوا بعض.", "A fox hunts a mouse in the snow, and a common danger makes them help each other."),
    ask: {
      kids: [q("التعلب والفأر بقوا أصحاب إزاي؟", "How did the fox and the mouse become friends?"), q("مين ساعدك وإنت ما كنتش متوقع؟", "Who helped you when you did not expect it?")],
      teens: [q("إيه اللي يخلي اتنين مختلفين يتفقوا؟", "What brings two very different people together?"), q("تعرف تسامح حد كان بيضايقك؟", "Could you forgive someone who used to bother you?")],
      adults: [q("إزاي الضيقة بتقرّب الناس؟", "How do hard times bring people together?"), q("مين «عدو» ممكن يبقى أخ؟", "Which enemy could become a brother?")],
    },
  },
  {
    id: "soar", kind: "silent", url: YT("eDkpVwrhYfo"), title: q("حلّق (Soar)", "Soar"), by: "Alyce Tzue", minutes: 6, speech: NO_WORDS, ages: YOUNG, topics: ["hope", "kindness"], church: false,
    about: q("بنت بتحاول تعمل طيارة ومش بتطير، وتقابل طيار صغير محتاج يرجع بيته.", "A girl's model plane will not fly, and she meets a tiny pilot who must get home."),
    ask: {
      kids: [q("البنت حاولت كام مرة؟", "How many times did the girl try?"), q("تعمل إيه لما حاجة ما تنجحش معاك؟", "What do you do when something does not work?")],
      teens: [q("إيه اللي خلاها تكمّل بعد ما فشلت؟", "What made her go on after failing?"), q("إزاي مساعدة غيرك بتحلّ مشكلتك إنت؟", "How can helping someone else solve your own problem?")],
      adults: [q("بنشجّع ولادنا على المحاولة ولا على النتيجة؟", "Do we praise our children for trying or for the result?"), q("مين آمن بيك لما ما كنتش مؤمن بنفسك؟", "Who believed in you when you did not?")],
    },
  },
  {
    id: "carrot", kind: "silent", url: YT("7V7MOk0FZrg"), title: q("مجنون الجزر (Carrot Crazy)", "Carrot Crazy"), by: "Logan Scelina, Dylan VanWormer", minutes: 4, speech: NO_WORDS, ages: [...KIDS, "prep"], topics: ["giving", "unity", "friendship"], church: false,
    about: q("أرنبين بيتخانقوا على جزرة واحدة، والطمع يضيّعها من الاتنين.", "Two rabbits fight over one carrot, and greed loses it for both."),
    ask: {
      kids: [q("لو قسموا الجزرة كان حصل إيه؟", "What would have happened if they had shared it?"), q("إيه الحاجة اللي صعب عليك تقسمها؟", "What do you find hard to share?")],
      teens: [q("الطمع خسّرهم إيه غير الجزرة؟", "What did greed cost them besides the carrot?"), q("إمتى المنافسة بتبقى أذى؟", "When does competition turn into harm?")],
      adults: [q("على إيه بنتخانق وهو مش مستاهل؟", "What do we fight over that is not worth it?"), q("إزاي نعلّم القناعة في زمن الإعلانات؟", "How do we teach contentment in a time of advertising?")],
    },
  },
  {
    id: "maker", kind: "silent", url: YT("YDXOioU_OKM"), title: q("الصانع (The Maker)", "The Maker"), by: "Zealous Creative", minutes: 6, speech: NO_WORDS, ages: FROM_PREP, topics: ["time", "hope", "creation"], church: false,
    about: q("مخلوق غريب بيسابق ساعة رملية علشان يكمّل أهم حاجة في حياته.", "A strange creature races against an hourglass to finish the most important thing of its life."),
    ask: {
      kids: [q("الساعة الرملية معناها إيه؟", "What does the hourglass mean?"), q("لو فاضل لك ساعة في اليوم، تقضيها مع مين؟", "If one hour of the day were left, with whom would you spend it?")],
      teens: [q("إيه أهم حاجة عايز تسيبها؟", "What is the most important thing you want to leave behind?"), q("وقتك الأسبوع ده راح في إيه؟", "Where did your time go this week?")],
      adults: [q("إزاي نحصي أيامنا لنؤتى قلب حكمة؟", "How do we number our days to gain a heart of wisdom?"), q("بنسلّم إيه للجيل اللي بعدنا؟", "What do we hand on to the next generation?")],
    },
  },
  {
    id: "coin", kind: "silent", url: YT("5L4DQfVIcdg"), title: q("بالعملة (Coin Operated)", "Coin Operated"), by: "Two Ghosts", minutes: 5, speech: NO_WORDS, ages: FROM_PRIMARY, topics: ["hope", "time"], church: false,
    about: q("ولد عايز يطير للفضاء، فيفضل يحوّش سبعين سنة علشان حلمه.", "A boy wants to fly to space and saves for seventy years to do it."),
    ask: {
      kids: [q("الولد كان بيحوّش علشان إيه؟", "What was the boy saving for?"), q("إيه الحلم اللي هتتعب علشانه؟", "What dream would you work hard for?")],
      teens: [q("الصبر ده حكمة ولا ضيّع عمره؟", "Was his patience wisdom, or did he waste his life?"), q("إيه الهدف اللي يستاهل العمر كله؟", "Which goal is worth a whole life?")],
      adults: [q("أحلامنا بتوصلنا لفين في الآخر؟", "Where do our dreams lead us in the end?"), q("إيه الكنز اللي بنحوّشه في السما؟", "What treasure are we storing in heaven?")],
    },
  },
  {
    id: "monsterbox", kind: "silent", url: YT("DoLAoOkG5gY"), title: q("صندوق الوحوش (Monsterbox)", "Monsterbox"), by: "Team Monster Box", minutes: 8, speech: NO_WORDS, ages: [...KIDS, "prep"], topics: ["friendship", "acceptance", "kindness"], church: false,
    about: q("بنت صغيرة ووحوشها يدخلوا محل راجل عجوز هادي ويقلبوا يومه، وتبدأ صداقة.", "A little girl and her monsters turn a quiet old man's shop upside down, and a friendship begins."),
    ask: {
      kids: [q("الراجل العجوز اتغيّر إزاي؟", "How did the old man change?"), q("إزاي نعتذر لما نكسر حاجة؟", "How do we say sorry when we break something?")],
      teens: [q("إيه اللي ممكن تتعلمه من حد أكبر منك بكتير؟", "What can you learn from someone much older?"), q("الصبر على غيرك بيبني إيه؟", "What does patience with others build?")],
      adults: [q("بنستقبل دوشة الأطفال في الكنيسة إزاي؟", "How do we receive noisy children in church?"), q("إزاي نقرّب الأجيال من بعض؟", "How do we bring the generations together?")],
    },
  },
];

export interface Filter {
  query?: string;
  age?: Age | null;
  gender?: Gender;
  kind?: Kind | null;
}

/** The topics a text speaks of, the best first. Works with "ال", hamzas and marks or without. */
export function topicsIn(text: string): Topic[] {
  const words = normalizeArabicSearch(text).toLowerCase().split(/\s+/).map((w) => w.replace(/^(?:وال|بال|لل|ال)(?=.{3})/, "")).filter((w) => w.length > 2);
  if (!words.length) return [];
  const score = (t: Topic) => {
    const name = normalizeArabicSearch(`${t.name.ar} ${t.name.en}`).toLowerCase();
    const more = normalizeArabicSearch(t.words).toLowerCase();
    return words.reduce((n, w) => n + (name.includes(w) ? 3 : more.includes(w) ? 2 : 0), 0);
  };
  return TOPICS.map((t) => [t, score(t)] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

/** What fits, the closest first: the topic, then the Church's own work. */
export function findResources({ query = "", age, gender = "both", kind }: Filter): Resource[] {
  const q0 = normalizeArabicSearch(query.trim()).toLowerCase();
  const topics = topicsIn(query).slice(0, 3).map((t) => t.id);
  const score = (r: Resource) => {
    if (!q0) return 1;
    const text = normalizeArabicSearch(`${r.title.ar} ${r.title.en} ${r.about.ar} ${r.about.en} ${r.by}`).toLowerCase();
    // A whole curriculum or library has every topic: it comes after what is about this one.
    const wide = r.topics.length === TOPICS.length;
    return (text.includes(q0) ? 4 : 0) + topics.reduce((n, t, i) => n + (r.topics.includes(t) ? (wide ? 0.5 : 3 - i) : 0), 0);
  };
  return RESOURCES.filter((r) => (!age || r.ages.includes(age)) && (!kind || r.kind === kind) && (gender === "both" || !r.gender || r.gender === "both" || r.gender === gender))
    .map((r) => [r, score(r)] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || Number(b[0].church) - Number(a[0].church))
    .map(([r]) => r);
}
