// lib/errors/error-catalog.ts — every failure a visitor can meet: what happened, what to do (numbered steps) and the
// one button that does it. Pure data + classification, usable outside the translation provider (global error pages).

export type ErrorLang = "ar" | "en";
/** What the card's main button does. "retry" needs a handler from the screen; the rest are links or page actions. */
export type ErrorAction = "retry" | "reload" | "signin" | "signup" | "reset" | "emailSignIn" | "offlineSettings" | "home" | "none";
interface Copy {
  title: string;
  steps: string[];
}
interface Entry extends Record<ErrorLang, Copy> {
  action: ErrorAction;
}

const entry = (action: ErrorAction, arTitle: string, arSteps: string[], enTitle: string, enSteps: string[]): Entry => ({
  action,
  ar: { title: arTitle, steps: arSteps },
  en: { title: enTitle, steps: enSteps },
});

export const ERROR_CATALOG = {
  // ---- Account -------------------------------------------------------------------------------
  "auth.email_exists": entry(
    "signin",
    "البريد ده له حساب بالفعل",
    ["اضغط «تسجيل الدخول» وادخل بنفس البريد.", "لو نسيت كلمة المرور اختار «نسيت كلمة المرور؟».", "لو كنت بتدخل بحساب Google جرّب نفس الطريقة."],
    "This email already has an account",
    ["Press “Sign in” and use the same email.", "If you forgot the password, choose “Forgot password?”.", "If you used Google before, sign in the same way."],
  ),
  "auth.weak_password": entry(
    "none",
    "كلمة المرور محتاجة تبقى أقوى",
    ["اكتب 8 خانات على الأقل.", "حط فيها حرف إنجليزي كبير وحرف صغير ورقم ورمز زي ! أو @ أو #.", "ابعد عن كلمات المرور المشهورة، وبعدها اضغط إنشاء حساب."],
    "The password must be stronger",
    ["Use at least 8 characters.", "Include a capital letter, a small letter, a number and a symbol such as ! @ or #.", "Avoid common passwords, then press create account again."],
  ),
  "auth.same_password": entry(
    "none",
    "دي نفس كلمة المرور القديمة",
    ["اكتب كلمة مرور مختلفة عن الحالية.", "اضغط حفظ مرة تانية."],
    "This is already your password",
    ["Type a password different from the current one.", "Press save again."],
  ),
  "auth.invalid_email": entry(
    "none",
    "البريد الإلكتروني مش مكتوب صح",
    ["راجع البريد: لازم يكون زي name@example.com من غير مسافات.", "اتأكد من اسم الموقع بعد علامة @ (زي gmail.com).", "اضغط الزر مرة تانية."],
    "The email address is not valid",
    ["Check it: it must look like name@example.com, without spaces.", "Check the part after the @ (such as gmail.com).", "Press the button again."],
  ),
  "auth.email_unconfirmed": entry(
    "none",
    "البريد لسه متأكدش",
    ["افتح بريدك ودوّر على رسالة تأكيد الحساب، وشوف مجلد الرسائل غير المرغوبة (Spam).", "اضغط الرابط اللي في الرسالة.", "ارجع هنا وسجل الدخول."],
    "The email is not confirmed yet",
    ["Open your inbox and find the confirmation message; look in Spam too.", "Press the link in it.", "Come back here and sign in."],
  ),
  "auth.invalid_credentials": entry(
    "reset",
    "البريد أو كلمة المرور غلط",
    ["راجع البريد، واضغط علامة العين عشان تشوف كلمة المرور.", "اتأكد من لغة لوحة المفاتيح ومن الحروف الكبيرة.", "لو نسيتها اضغط «تغيير كلمة المرور»."],
    "The email or the password is wrong",
    ["Check the email, and press the eye to see the password.", "Check the keyboard language and Caps Lock.", "If you forgot it, press “Reset password”."],
  ),
  "auth.rate_limited": entry(
    "none",
    "محاولات كتير في وقت قصير",
    ["استنى دقيقة من غير ما تضغط تاني.", "بعدها جرّب مرة واحدة.", "لو اتكررت، جرّب بعد ساعة."],
    "Too many attempts in a short time",
    ["Wait a minute without pressing again.", "Then try once.", "If it happens again, try after an hour."],
  ),
  "auth.signup_disabled": entry(
    "none",
    "إنشاء الحسابات متوقف دلوقتي",
    ["تقدر تستخدم الموقع كله من غير حساب.", "ابعتلنا بلاغ من الزر تحت عشان نفتحه.", "جرّب تاني بكرة."],
    "New accounts are switched off at the moment",
    ["You can use the whole site without an account.", "Send us a report with the button below so we can open it.", "Try again tomorrow."],
  ),
  "auth.signup_failed": entry(
    "retry",
    "الحساب ما اتعملش",
    ["اتأكد إن الإنترنت شغال.", "اضغط «حاول مرة أخرى»: اللي كتبته لسه موجود.", "لو اتكررت، ابعتلنا بلاغ وهنعملك الحساب."],
    "The account was not created",
    ["Check the internet connection.", "Press “Try again”: what you typed is still here.", "If it happens again, send us a report and we will sort it out."],
  ),
  "auth.signin_failed": entry(
    "retry",
    "تسجيل الدخول ما كملش",
    ["اتأكد إن الإنترنت شغال.", "اضغط «حاول مرة أخرى».", "لو اتكررت، ابعتلنا بلاغ."],
    "Signing in did not finish",
    ["Check the internet connection.", "Press “Try again”.", "If it happens again, send us a report."],
  ),
  "auth.oauth_misconfigured": entry(
    "emailSignIn",
    "الدخول بحساب Google متوقف مؤقتًا",
    ["المشكلة من إعدادات الموقع مش من حسابك.", "ادخل بالبريد وكلمة المرور، أو اعمل حساب جديد في دقيقة.", "لو كنت بتدخل بـ Google بس، اختار «نسيت كلمة المرور؟» بنفس البريد واعمل كلمة مرور."],
    "Signing in with Google is not available right now",
    ["The problem is in the site's settings, not in your account.", "Sign in with email and password, or create an account in a minute.", "If you only ever used Google, choose “Forgot password?” with the same email and set a password."],
  ),
  "auth.oauth_cancelled": entry(
    "emailSignIn",
    "اتلغى الدخول من حساب Google",
    ["لو كان بالغلط، اضغط زر Google مرة تانية ووافق.", "أو ادخل بالبريد وكلمة المرور."],
    "Signing in with Google was cancelled",
    ["If it was by mistake, press the Google button again and accept.", "Or sign in with email and password."],
  ),
  "auth.oauth_failed": entry(
    "emailSignIn",
    "الدخول ما كملش",
    ["اضغط زر الدخول مرة تانية من نفس المتصفح (مش من داخل فيسبوك أو واتساب).", "اسمح بالكوكيز للموقع.", "أو ادخل بالبريد وكلمة المرور."],
    "Signing in did not finish",
    ["Press the button again in the same browser (not inside Facebook or WhatsApp).", "Allow cookies for this site.", "Or sign in with email and password."],
  ),
  "auth.link_expired": entry(
    "reset",
    "الرابط ده انتهى أو اتستخدم قبل كده",
    ["اطلب رابط جديد من الزر تحت.", "افتح آخر رسالة وصلتك بس.", "افتح الرابط من نفس الجهاز والمتصفح."],
    "This link has expired or was already used",
    ["Ask for a new link with the button below.", "Open only the latest message.", "Open it on the same device and browser."],
  ),
  "auth.session_expired": entry(
    "signin",
    "لازم تسجل الدخول الأول",
    ["اضغط «تسجيل الدخول».", "ارجع للصفحة دي بعدها وكمّل."],
    "You need to sign in first",
    ["Press “Sign in”.", "Then come back to this page and continue."],
  ),
  // ---- Connection ------------------------------------------------------------------------------
  "network.offline": entry(
    "retry",
    "مفيش اتصال بالإنترنت",
    ["شغّل الواي فاي أو بيانات الموبايل، واتأكد إن وضع الطيران مقفول.", "اضغط «حاول مرة أخرى».", "الأقسام اللي حملتها قبل كده بتفتح من غير إنترنت من الإعدادات."],
    "There is no internet connection",
    ["Turn on Wi-Fi or mobile data, and check that airplane mode is off.", "Press “Try again”.", "Sections you downloaded open without internet (see Settings)."],
  ),
  "network.timeout": entry(
    "retry",
    "الاتصال بطيء والرد اتأخر",
    ["قرّب من الراوتر أو بدّل بين الواي فاي وبيانات الموبايل.", "استنى ثواني واضغط «حاول مرة أخرى»."],
    "The connection is slow and the answer is late",
    ["Move closer to the router, or switch between Wi-Fi and mobile data.", "Wait a few seconds and press “Try again”."],
  ),
  "network.failed": entry(
    "retry",
    "ما قدرناش نوصل للموقع",
    ["افتح أي موقع تاني عشان تتأكد من الإنترنت.", "اقفل الـ VPN أو مانع الإعلانات لو شغال.", "اضغط «حاول مرة أخرى»."],
    "We could not reach the site",
    ["Open another site to check the internet.", "Turn off a VPN or ad blocker if you use one.", "Press “Try again”."],
  ),
  // ---- Sound ---------------------------------------------------------------------------------------
  "audio.tts": entry(
    "retry",
    "القراءة الصوتية مش متاحة دلوقتي",
    ["اضغط «حاول مرة أخرى»: الموقع هيجرب صوت تاني.", "اتأكد إن صوت الجهاز مش مكتوم.", "لو مفيش إنترنت، نزّل صوت عربي من إعدادات الجهاز ← تحويل النص إلى كلام."],
    "Reading aloud is not available right now",
    ["Press “Try again”: the site will try another voice.", "Check that the device is not muted.", "Without internet, install a voice in the device settings → Text-to-speech."],
  ),
  "audio.file": entry(
    "retry",
    "التسجيل ده ما اشتغلش",
    ["اتأكد من الإنترنت واضغط «حاول مرة أخرى».", "جرّب لحن تاني: لو اشتغل يبقى العيب في الملف ده.", "ابعتلنا بلاغ باسم اللحن عشان نصلحه."],
    "This recording did not play",
    ["Check the internet and press “Try again”.", "Try another recording: if it plays, this file is the problem.", "Send us a report so we can repair it."],
  ),
  "audio.blocked": entry(
    "retry",
    "المتصفح منع تشغيل الصوت",
    ["اضغط زر التشغيل بنفسك مرة تانية.", "افتح زر الصامت في جنب الآيفون وعلّي الصوت.", "اسمح للموقع بتشغيل الصوت من إعدادات المتصفح."],
    "The browser blocked the sound",
    ["Press the play button yourself once more.", "Switch off the silent switch on an iPhone and turn the volume up.", "Allow sound for this site in the browser settings."],
  ),
  "audio.microphone": entry(
    "none",
    "الميكروفون مش شغال مع الموقع",
    ["اضغط علامة القفل جنب عنوان الموقع واسمح بالميكروفون.", "اقفل أي تطبيق تاني بيستخدمه.", "أو اكتب سؤالك بدل الكلام."],
    "The microphone is not available",
    ["Press the lock beside the address and allow the microphone.", "Close any other app that uses it.", "Or type instead of speaking."],
  ),
  // ---- AI --------------------------------------------------------------------------------------------
  "ai.quota": entry(
    "none",
    "خلص عدد المرات المسموح بيه النهارده",
    ["الخدمة بترجع لوحدها بكرة.", "باقي أقسام الموقع شغالة عادي، وكمان البحث في الكتاب المقدس."],
    "Today's allowance is used up",
    ["The service comes back by itself tomorrow.", "The rest of the site works as usual, and so does the Bible search."],
  ),
  "ai.rate_limited": entry(
    "retry",
    "طلبات كتير ورا بعض",
    ["استنى دقيقة.", "اضغط «حاول مرة أخرى» مرة واحدة."],
    "Too many requests in a row",
    ["Wait a minute.", "Press “Try again” once."],
  ),
  "ai.unavailable": entry(
    "retry",
    "خدمة الذكاء الاصطناعي مشغولة",
    ["استنى نص دقيقة واضغط «حاول مرة أخرى».", "اكتب طلب أقصر لو كان طويل.", "لو اتكررت، ابعتلنا بلاغ."],
    "The AI service is busy",
    ["Wait half a minute and press “Try again”.", "Make the request shorter if it was long.", "If it happens again, send us a report."],
  ),
  // ---- Server ----------------------------------------------------------------------------------------
  "server.invalid": entry(
    "none",
    "في بيانات ناقصة أو مش مظبوطة",
    ["راجع الخانات المطلوبة.", "صحّح المكتوب بالأحمر.", "اضغط الزر مرة تانية."],
    "Something in the form is missing or not right",
    ["Check the required fields.", "Correct what is marked in red.", "Press the button again."],
  ),
  "server.forbidden": entry(
    "home",
    "الحساب ده مالوش صلاحية هنا",
    ["اتأكد إنك داخل بالحساب الصح.", "اطلب من صاحب الصفحة يضيفك.", "أو ارجع للرئيسية."],
    "This account is not allowed here",
    ["Check that you are signed in with the right account.", "Ask the owner of the page to add you.", "Or go back to the home page."],
  ),
  "server.not_found": entry(
    "home",
    "مش لاقيين اللي بتدور عليه",
    ["راجع الرابط، يمكن ناقص حرف.", "يمكن يكون اتمسح أو اتنقل.", "ارجع للرئيسية ودوّر من البحث."],
    "We cannot find what you are looking for",
    ["Check the link; a letter may be missing.", "It may have been deleted or moved.", "Go to the home page and use the search."],
  ),
  "server.error": entry(
    "retry",
    "في عطل عندنا",
    ["مش محتاج تعمل حاجة في جهازك.", "استنى دقيقة واضغط «حاول مرة أخرى».", "لو اتكررت، ابعتلنا بلاغ وهنصلحها."],
    "Something is broken on our side",
    ["There is nothing to change on your device.", "Wait a minute and press “Try again”.", "If it happens again, send us a report and we will repair it."],
  ),
  // ---- The app itself --------------------------------------------------------------------------------
  "app.outdated": entry(
    "reload",
    "في نسخة أحدث من الموقع",
    ["اضغط «تحديث الصفحة» مرة واحدة.", "لو ما اتغيرش حاجة، اقفل الموقع من الخلفية وافتحه تاني."],
    "There is a newer version of the site",
    ["Press “Reload the page” once.", "If nothing changes, close the site completely and open it again."],
  ),
  "app.storage_full": entry(
    "offlineSettings",
    "مساحة الجهاز مش كفاية",
    ["امسح صور أو تطبيقات مش محتاجها.", "أو امسح الأقسام المحملة من إعدادات الموقع.", "كرر العملية."],
    "There is not enough space on the device",
    ["Delete photos or apps you do not need.", "Or remove downloaded sections in the site's settings.", "Do it again."],
  ),
  "app.crash": entry(
    "retry",
    "الصفحة دي وقفت فجأة",
    ["اضغط «حاول مرة أخرى».", "لو ما فتحتش، حدّث الصفحة أو ارجع للرئيسية.", "ابعتلنا بلاغ: بيوصلنا مكان العطل بالظبط."],
    "This page stopped suddenly",
    ["Press “Try again”.", "If it does not open, reload the page or go back to the home page.", "Send us a report: it tells us exactly where it broke."],
  ),
  "app.unknown": entry(
    "retry",
    "العملية ما كملتش",
    ["اتأكد من الإنترنت.", "اضغط «حاول مرة أخرى».", "لو اتكررت، ابعتلنا بلاغ."],
    "That did not finish",
    ["Check the internet connection.", "Press “Try again”.", "If it happens again, send us a report."],
  ),
} satisfies Record<string, Entry>;

export type ErrorCode = keyof typeof ERROR_CATALOG;
export const isErrorCode = (v: unknown): v is ErrorCode => typeof v === "string" && Object.hasOwn(ERROR_CATALOG, v);

export const ACTION_LABEL: Record<Exclude<ErrorAction, "none">, Record<ErrorLang, string>> = {
  retry: { ar: "حاول مرة أخرى", en: "Try again" },
  reload: { ar: "تحديث الصفحة", en: "Reload the page" },
  signin: { ar: "تسجيل الدخول", en: "Sign in" },
  signup: { ar: "إنشاء حساب", en: "Create an account" },
  reset: { ar: "تغيير كلمة المرور", en: "Reset password" },
  emailSignIn: { ar: "الدخول بالبريد", en: "Sign in with email" },
  offlineSettings: { ar: "فتح الإعدادات", en: "Open settings" },
  home: { ar: "الرئيسية", en: "Home page" },
};
export const ACTION_HREF: Partial<Record<ErrorAction, string>> = {
  signin: "/auth/signin",
  signup: "/auth/signup",
  reset: "/auth/forgot-password",
  emailSignIn: "/auth/signin",
  offlineSettings: "/settings",
  home: "/",
};

/** Coptic readers get the English text, like the rest of the interface that has no Coptic wording. */
export const errorLang = (locale: string): ErrorLang => (locale === "ar" ? "ar" : "en");
export const errorCopy = (code: ErrorCode, locale: string): Copy => ERROR_CATALOG[code][errorLang(locale)];

// ---- Classification --------------------------------------------------------------------------------
export type ErrorArea = "auth" | "signup" | "signin" | "oauth" | "audio" | "tts" | "ai" | "server" | "app";
interface Parts {
  name: string;
  status: number;
  code: string;
  message: string;
}

function partsOf(err: unknown): Parts {
  if (typeof err === "string") return { name: "", status: 0, code: "", message: err };
  if (!err || typeof err !== "object") return { name: "", status: 0, code: "", message: "" };
  const e = err as { name?: unknown; status?: unknown; code?: unknown; message?: unknown };
  return {
    name: typeof e.name === "string" ? e.name : "",
    status: Number(e.status) || 0,
    code: typeof e.code === "string" ? e.code : "",
    message: typeof e.message === "string" ? e.message : "",
  };
}

const AUTH_CODES: Record<string, ErrorCode> = {
  user_already_exists: "auth.email_exists",
  email_exists: "auth.email_exists",
  identity_already_exists: "auth.email_exists",
  weak_password: "auth.weak_password",
  same_password: "auth.same_password",
  email_address_invalid: "auth.invalid_email",
  email_address_not_authorized: "auth.invalid_email",
  email_not_confirmed: "auth.email_unconfirmed",
  provider_email_needs_verification: "auth.email_unconfirmed",
  invalid_credentials: "auth.invalid_credentials",
  user_not_found: "auth.invalid_credentials",
  over_request_rate_limit: "auth.rate_limited",
  over_email_send_rate_limit: "auth.rate_limited",
  over_sms_send_rate_limit: "auth.rate_limited",
  signup_disabled: "auth.signup_disabled",
  email_provider_disabled: "auth.signup_disabled",
  otp_expired: "auth.link_expired",
  flow_state_expired: "auth.link_expired",
  flow_state_not_found: "auth.oauth_failed",
  bad_oauth_state: "auth.oauth_failed",
  bad_oauth_callback: "auth.oauth_failed",
  bad_code_verifier: "auth.oauth_failed",
  oauth_provider_not_supported: "auth.oauth_misconfigured",
  provider_disabled: "auth.oauth_misconfigured",
  session_expired: "auth.session_expired",
  session_not_found: "auth.session_expired",
  refresh_token_not_found: "auth.session_expired",
};

/** Older answers have no code, only English text. */
const AUTH_TEXT: [RegExp, ErrorCode][] = [
  [/already (been )?registered|already exists/i, "auth.email_exists"],
  [/password (should|must|is too|is known)|weak.?password/i, "auth.weak_password"],
  [/invalid.*email|email.*invalid|validate email/i, "auth.invalid_email"],
  [/email not confirmed/i, "auth.email_unconfirmed"],
  [/invalid login credentials/i, "auth.invalid_credentials"],
  [/rate.?limit|too many|for security purposes/i, "auth.rate_limited"],
  [/signups? (not allowed|is disabled|are disabled)/i, "auth.signup_disabled"],
  [/access_denied/i, "auth.oauth_cancelled"],
  [/deleted_client|invalid_client|unauthorized_client|redirect_uri_mismatch|provider is not enabled/i, "auth.oauth_misconfigured"],
  [/link is invalid|has expired/i, "auth.link_expired"],
];

const NETWORK = /failed to fetch|load failed|networkerror|network request failed|fetch failed|err_(internet|network|connection)/i;
const OUTDATED = /chunkloaderror|loading (css )?chunk|failed to fetch dynamically imported module|importing a module script failed/i;

const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

/** The catalogue entry for whatever was caught: an Error, a Supabase error, a `Response` or a text. */
export function classifyError(err: unknown, area: ErrorArea = "app", online = isOnline()): ErrorCode {
  const { name, status, code, message } = partsOf(err);
  if (isErrorCode(code)) return code;
  const text = `${name} ${message}`;
  if (OUTDATED.test(text)) return online ? "app.outdated" : "network.offline";
  if (/QuotaExceeded/i.test(text)) return "app.storage_full";
  if (/NotAllowedError/.test(name)) return "audio.blocked";
  if (!online) return "network.offline";
  if (name === "TimeoutError" || status === 408 || status === 504 || /timed? ?out/i.test(message)) return "network.timeout";
  if (NETWORK.test(text) || name === "AuthRetryableFetchError") return "network.failed";
  if (area === "auth" || area === "signup" || area === "signin" || area === "oauth") {
    if (code in AUTH_CODES) return AUTH_CODES[code];
    if (status === 429) return "auth.rate_limited";
    const found = AUTH_TEXT.find(([re]) => re.test(`${code} ${message}`));
    if (found) return found[1];
    return area === "signup" ? "auth.signup_failed" : area === "oauth" ? "auth.oauth_failed" : "auth.signin_failed";
  }
  if (code === "daily_limit") return "ai.quota";
  if (status === 429) return "ai.rate_limited";
  if (status === 401) return "auth.session_expired";
  if (status === 403) return "server.forbidden";
  if (status === 404) return "server.not_found";
  if (area === "ai" && status >= 500) return "ai.unavailable";
  if (area === "tts") return "audio.tts";
  if (area === "audio") return "audio.file";
  if (status >= 500) return "server.error";
  if (status >= 400) return "server.invalid";
  return err instanceof TypeError || err instanceof ReferenceError || err instanceof RangeError ? "app.crash" : "app.unknown";
}
