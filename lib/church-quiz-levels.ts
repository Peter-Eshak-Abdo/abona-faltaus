export interface QuizLevelQuestion {
  id: string;
  category: 'coptic' | 'hymns' | 'history' | 'bible' | 'dogma' | 'rites';
  level: 1 | 2 | 3 | 4 | 5; // 1: مبتدئ, 2: واعد, 3: متقدم, 4: خبير, 5: فيلسوف كنسي
  question: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
  mysteryHint?: string;
  points: number;
}

export interface QuizCategoryMeta {
  id: 'coptic' | 'hymns' | 'history' | 'bible' | 'dogma' | 'rites';
  titleAr: string;
  titleEn: string;
  icon: string;
  color: string;
  bgGradient: string;
  description: string;
}

export const QUIZ_CATEGORIES: QuizCategoryMeta[] = [
  {
    id: 'coptic',
    titleAr: 'اللغة القبطية',
    titleEn: 'Coptic Language',
    icon: '🔤',
    color: 'text-amber-500',
    bgGradient: 'from-amber-500/20 to-orange-500/20',
    description: 'قواعد وحروف وتصريفات وكلمات كنسية قبطية أصيلة'
  },
  {
    id: 'hymns',
    titleAr: 'ألحان القداس والتسبحة',
    titleEn: 'Hymns & Tasbeha',
    icon: '🎵',
    color: 'text-blue-500',
    bgGradient: 'from-blue-500/20 to-cyan-500/20',
    description: 'ألحان المناسبات السنوية والصيام والأسبوع والأعياد والإبصالمودية'
  },
  {
    id: 'history',
    titleAr: 'تاريخ الكنيسة والآباء',
    titleEn: 'Church History & Patristics',
    icon: '📜',
    color: 'text-emerald-500',
    bgGradient: 'from-emerald-500/20 to-teal-500/20',
    description: 'سير الآباء الأولين، المجامع المسكونية، والشهداء والمعترفين'
  },
  {
    id: 'bible',
    titleAr: 'الكتاب المقدس',
    titleEn: 'Holy Bible',
    icon: '📖',
    color: 'text-purple-500',
    bgGradient: 'from-purple-500/20 to-pink-500/20',
    description: 'أسفار العهدين القديم والجديد، والأسفار القانونية الثانية، والشخصيات'
  },
  {
    id: 'dogma',
    titleAr: 'العقيدة واللاهوت',
    titleEn: 'Orthodox Dogma',
    icon: '✝️',
    color: 'text-rose-500',
    bgGradient: 'from-rose-500/20 to-red-500/20',
    description: 'الثالوث القدوس، التجسد، الفداء، وأسرار الكنيسة السبعة'
  },
  {
    id: 'rites',
    titleAr: 'الطقوس والمناسبات',
    titleEn: 'Church Rites & Liturgy',
    icon: '⛪',
    color: 'text-indigo-500',
    bgGradient: 'from-indigo-500/20 to-blue-500/20',
    description: 'طقوس القداس الإلهي، الصوم الكبير، البصخة، الأعياد السيدية، والأجبية'
  },
];

export const LEVEL_BADGES = [
  { level: 1, nameAr: 'خادم مبتدئ', nameEn: 'Novice', minScore: 0, requiredLevel: 1, icon: '🌱', color: 'text-emerald-400' },
  { level: 2, nameAr: 'شماس قارئ (أغنسطس)', nameEn: 'Reader (Anagnostes)', minScore: 100, requiredLevel: 2, icon: '📜', color: 'text-cyan-400' },
  { level: 3, nameAr: 'شماس مرتّل (إبصالتيس)', nameEn: 'Cantor (Psaltis)', minScore: 300, requiredLevel: 3, icon: '🎶', color: 'text-blue-400' },
  { level: 4, nameAr: 'مساعد شماس (إيبودياكون)', nameEn: 'Subdeacon', minScore: 600, requiredLevel: 4, icon: '🕯️', color: 'text-amber-400' },
  { level: 5, nameAr: 'شماس كامل (دياكون / معلم)', nameEn: 'Full Deacon / Cantor', minScore: 1000, requiredLevel: 5, icon: '👑', color: 'text-yellow-300' },
];

/** What players receive: the question without its answer or explanation (those come from /verify). */
export type PublicQuizLevelQuestion = Omit<QuizLevelQuestion, "correctAnswer" | "explanation">;

/** Question counts keyed by `${level}:${category}` (served by /api/exam/individual/questions?counts=1). */
export type QuestionCounts = Record<string, number>;

// ── 150-stage progression ─────────────────────────────────────────────────────────────────────
/** Stages 1–150; each tier (question difficulty 1–5) spans 30 consecutive stages. */
export const QUIZ_STAGE_COUNT = 150;
export const STAGES_PER_TIER = 30;
export const QUESTIONS_PER_STAGE = 10;
/** Share of correct answers needed to pass a stage and unlock the next one. */
export const STAGE_PASS_RATIO = 0.7;

export function tierOfStage(stage: number): 1 | 2 | 3 | 4 | 5 {
  const s = Math.min(QUIZ_STAGE_COUNT, Math.max(1, Math.floor(stage)));
  return Math.ceil(s / STAGES_PER_TIER) as 1 | 2 | 3 | 4 | 5;
}

/** Player progress, kept in localStorage under STAGE_PROGRESS_KEY. */
export interface StageProgress {
  /** Highest stage passed (0 = none). */
  highestPassed: number;
  /** Best share of correct answers per stage ("12" → 0.9). */
  best: Record<string, number>;
}
export const STAGE_PROGRESS_KEY = "church_quiz_stage_progress";
export const EMPTY_STAGE_PROGRESS: StageProgress = { highestPassed: 0, best: {} };

/** Records a finished stage; returns the new progress (pure). */
export function recordStageResult(progress: StageProgress, stage: number, ratio: number): StageProgress {
  const key = String(stage);
  const best = { ...progress.best, [key]: Math.max(progress.best[key] ?? 0, ratio) };
  const passed = ratio >= STAGE_PASS_RATIO;
  return {
    highestPassed: passed ? Math.max(progress.highestPassed, stage) : progress.highestPassed,
    best,
  };
}

export const isStageUnlocked = (progress: StageProgress, stage: number) => stage <= progress.highestPassed + 1;
