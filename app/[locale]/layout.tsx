import appleSplash from "@/lib/apple-splash.json";
import type { Metadata, Viewport } from "next";
import { Vazirmatn, Plus_Jakarta_Sans, Libre_Caslon_Text, Noto_Naskh_Arabic } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import GlobalSearchShortcut from "@/components/a11y/GlobalSearchShortcut";
import AudioCoordinatorBoot from "@/components/audio/AudioCoordinatorBoot";
import EagleHost from "@/components/eagle/EagleHost";
import PwaLifecycle from "@/components/pwa/PwaLifecycle";
import { notFound } from "next/navigation";
import Script from "next/script";
import { storageGuardScript } from "@/lib/storage-guard";
import { liturgicalBootScript } from "@/lib/liturgical-theme-boot";
import { preferencesBootScript } from "@/lib/preferences";
import { LiturgicalThemeProvider } from "@/components/liturgical/LiturgicalThemeProvider";
import LoadingProvider from "../loading-provider";
import { LoadingProvider as GlobalLoadingProvider } from "../loading-context";
import ClientLayoutAnimation from "@/components/ClientLayoutAnimation";
import { Toaster } from "@/components/ui/sonner";
import FixProcess from "@/components/FixProcess";
import OfflineNotification from "@/components/OfflineNotification";
import PwaManager from "@/components/PwaManager";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import OneSignal from "@/components/OneSignal";
import { Providers } from "../providers";
import { routing, htmlLang, isRtlLocale } from "@/i18n/routing";
import AuthReturn from "@/components/auth/AuthReturn";
import { LocaleSync } from "@/components/LocaleSync";
import { ReportIssueHost } from "@/components/errors/ReportIssue";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  display: "swap",
  preload: true,
  weight: ["400", "500", "700"],
  variable: "--font-vazirmatn",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "600", "700"],
  variable: "--font-plus-jakarta",
});

const libreCaslon = Libre_Caslon_Text({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "700"],
  variable: "--font-libre-caslon",
});

// Naskh for scripture, the prayers and the feast themes' headings. Declared here, not per page: a page's own
// font CSS is preloaded whenever a link to it is prefetched. Only fetched where Naskh text is shown.
const naskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  display: "swap",
  preload: false,
  weight: ["400", "700"],
  variable: "--font-naskh",
});

// Canonical site URL. VERCEL_URL is the per-deployment hostname (changes every deploy and
// points at preview URLs), so it must not be used for canonical/OpenGraph/sitemap URLs.
const baseUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://abona-faltaus.vercel.app"
    : "http://localhost:3000")
).replace(/\/$/, "");

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  // The on-screen keyboard shrinks the layout viewport (Android Chrome), so focused fields and bottom
  // bars stay above it instead of under it.
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#E7D0AE" },
    { media: "(prefers-color-scheme: dark)", color: "#121214" },
  ],
};

const SITE_COPY = {
  ar: {
    title: "أبونا فلتاؤس السرياني",
    description:
      "الحان وترانيم وعظات والكتاب المقدس ومقالات و امتحانات اسئلة دينية فردية و مجموعات وكل ما يخص الكنيسة الارثوذكسية",
    app: "أبونا فلتاؤس",
    og: "ar_EG",
  },
  en: {
    title: "Abouna Faltaous",
    description:
      "Coptic Orthodox hymns, liturgies, the Bible in Arabic and Coptic, the Agpeya, daily readings, the Synaxarium, sermons and quizzes.",
    app: "Abouna Faltaous",
    og: "en_US",
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const copy = SITE_COPY[(await params).locale === "ar" ? "ar" : "en"];
  return {
    metadataBase: new URL(baseUrl),
    title: copy.title,
    description: copy.description,
    keywords: [
      "الحان",
      "عظات",
      "وعظات",
      "ترانيم",
      "مقالات دينية",
      "امتحانات",
      "اسئلة دينية",
      "أبونا فلتاؤس السرياني",
      "الكتاب المقدس",
      "كنيسة",
      "ارثوذكسية",
      "تفاحة",
    ],
    authors: [{ name: "Peter Eshak Abdo", url: baseUrl }],
    creator: "Peter Eshak Abdo",
    icons: {
      icon: "/images/icons/favicon.ico",
      apple: [
        { url: "/images/icons/apple-touch-icon-180x180.png", sizes: "180x180" },
        { url: "/images/icons/apple-touch-icon-167x167.png", sizes: "167x167" },
        { url: "/images/icons/apple-touch-icon-152x152.png", sizes: "152x152" },
      ],
    },
    openGraph: {
      title: copy.title,
      description: copy.description,
      url: baseUrl,
      siteName: "Abona Faltaus",
      images: [
        {
          url: "/images/logo.webp",
          width: 512,
          height: 512,
          alt: copy.title,
        },
      ],
      locale: copy.og,
      type: "website",
    },
    twitter: {
      card: "summary",
      title: copy.title,
      description: copy.description,
      images: ["/images/logo.webp"],
    },
    robots: {
      index: true,
      follow: true,
    },
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: copy.app,
      // Exact-size portrait splash screens (iOS ignores a startup image whose size does not match the
      // device; all of them used to point at the 180×180 icon). Generated into public/images/splash/.
      startupImage: appleSplash,
    },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();
  const tA11y = await getTranslations({ locale, namespace: "A11y" });
  const dir = isRtlLocale(locale) ? "rtl" : "ltr";
  const lang = htmlLang(locale);

  return (
    <html
      lang={lang}
      dir={dir}
      className={`${vazirmatn.variable} ${plusJakarta.variable} ${libreCaslon.variable} ${naskh.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Applies today's Coptic liturgical theme before first paint (generated, no user input). */}
        <script id="storage-guard" dangerouslySetInnerHTML={{ __html: storageGuardScript }} />
        <script id="preferences-boot" dangerouslySetInnerHTML={{ __html: preferencesBootScript() }} />
        <script id="liturgical-theme-boot" dangerouslySetInnerHTML={{ __html: liturgicalBootScript() }} />
        {/* metadata.appleWebApp emits mobile-web-app-capable, the title and the status-bar style; iOS
            before 16.4 still reads the apple- prefixed capable tag. */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="format-detection" content="telephone=no" />
        <Script
          id="structured-data"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "ReligiousOrganization",
              name: "أبونا فلتاؤس السرياني",
              url: baseUrl,
              image: `${baseUrl}/images/logo.webp`,
              description:
                "الحان وترانيم وعظات والكتاب المقدس ومقالات و امتحانات اسئلة دينية فردية و مجموعات وكل ما يخص الكنيسة الارثوذكسية",
            }),
          }}
        />
        {process.env.GOOGLE_SITE_VERIFICATION && (
          <meta
            name="google-site-verification"
            content={process.env.GOOGLE_SITE_VERIFICATION}
          />
        )}
        {process.env.GOOGLE_TAG_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${process.env.GOOGLE_TAG_ID}`}
              strategy="lazyOnload"
            />
            <Script id="google-analytics" strategy="lazyOnload">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${process.env.GOOGLE_TAG_ID}', {
                  anonymize_ip: true,
                  cookie_flags: 'SameSite=None;Secure'
                });
              `}
            </Script>
          </>
        )}
      </head>
      <body
        suppressHydrationWarning={true}
        className={
          locale === "en"
            ? "font-sans-en"
            : locale === "cop"
              ? "font-coptic-ui"
              : "font-sans-ar"
        }
      >
        <a href="#main-content" className="skip-link">
          {tA11y("skipToContent")}
        </a>
        <NextIntlClientProvider messages={messages}>
          <FixProcess />
          <div className="background-blur-overlay" />
          <GlobalLoadingProvider>
            <OfflineNotification />
            <OneSignal />
            <LoadingProvider>
              <PwaManager />
              <Providers>
                <LiturgicalThemeProvider>
                  <LocaleSync />
                  <AuthReturn />
                  {/* <UnifiedGlobalHeader /> */}
                  <ClientLayoutAnimation>{children}</ClientLayoutAnimation>
                </LiturgicalThemeProvider>
              </Providers>
            </LoadingProvider>
          </GlobalLoadingProvider>
          {/* Vercel serves /_vercel/* only on its own platform; elsewhere these 404 and log errors. */}
          {process.env.VERCEL && (
            <>
              <Analytics />
              <SpeedInsights />
            </>
          )}
          <Toaster />
          <ReportIssueHost locale={locale} />
          <GlobalSearchShortcut />
          <AudioCoordinatorBoot />
          <PwaLifecycle />
          <EagleHost />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
