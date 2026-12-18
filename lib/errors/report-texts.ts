// Words of the "Report issue" window. Not in messages/*.json: the window also opens on the global error pages, which are
// rendered outside the translation provider.
export const REPORT_TEXT = {
  ar: {
    open: "إبلاغ عن المشكلة",
    title: "إبلاغ عن المشكلة",
    intro: "هنستلم البلاغ على طول ونصلحها. اكتب كنت بتعمل إيه (اختياري):",
    placeholder: "مثال: ضغطت على تشغيل اللحن وما اشتغلش",
    details: "البيانات اللي هتتبعت",
    privacy: "مش بنبعت كلمات مرور ولا كوكيز ولا أي بيانات دخول.",
    send: "إرسال البلاغ",
    sending: "جاري الإرسال...",
    close: "إغلاق",
    sent: "تم إرسال تفاصيل المشكلة بنجاح",
    sentBody: "شكرًا ليك، هنراجعها في أقرب وقت.",
    queued: "اتحفظ البلاغ وهيتبعت أول ما الإنترنت يرجع",
    mail: "ابعت البلاغ من بريدك",
    mailBody: "الموقع مش قادر يبعت دلوقتي. فتحنالك رسالة جاهزة في تطبيق البريد، اضغط إرسال بس.",
    tooMany: "بعتّ بلاغات كتير. استنى دقيقة وجرّب تاني.",
  },
  en: {
    open: "Report issue",
    title: "Report an issue",
    intro: "We receive the report at once and fix the problem. Tell us what you were doing (optional):",
    placeholder: "Example: I pressed play on a hymn and nothing happened",
    details: "What will be sent",
    privacy: "We never send passwords, cookies or sign-in data.",
    send: "Send the report",
    sending: "Sending...",
    close: "Close",
    sent: "The problem details were sent",
    sentBody: "Thank you. We will look at it as soon as we can.",
    queued: "The report is saved and will be sent when the internet is back",
    mail: "Send it from your email",
    mailBody: "The site cannot send right now. We opened a ready message in your mail app; just press send.",
    tooMany: "Too many reports. Wait a minute and try again.",
  },
} as const;

export const REPORT_EVENT = "abona:report-issue";
