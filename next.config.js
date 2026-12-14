import withPWAInit from "@ducanh2912/next-pwa";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === "development",

  cacheOnFrontEndNav: true,
  // Off: the plugin's worker scrapes asset URLs out of the HTML with /<link.*?href=...>/, which on
  // minified one-line HTML spans tags and fetches entity-escaped image URLs ("&amp;w=3840" -> 400).
  // Runtime caching already stores CSS/JS on first use.
  aggressiveFrontEndNavCaching: false,
  reloadOnOnline: false, // لا نعيد تحميل الصفحة عند عودة الاتصال - يبقى الـ UX سلساً

  fallbacks: {
    document: "/~offline",
  },

  // Do NOT precache media / big datasets: the default precached ~243 MB of mp3/mp4/Bible JSON on first
  // visit, which blows the browser storage quota ("QuotaExceededError") and wastes mobile data.
  // They are cached on demand by the runtime strategies below (or by the opt-in "download offline" button).
  publicExcludes: [
    "!noprecache/**/*",
    "!3zat/**/*",
    "!bible-json/**/*",
    "!liturgy-data/**/*", // 34 MB of Mass/Tasbeha books: cached per book as they are opened
    "!**/*.{mp3,MP3,mp4,wav,ogg,m4a,pdf,gif}",
    "!*.json",
  ],

  workboxOptions: {
    disableDevLogs: true,
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
    runtimeCaching: [
      // ===== الخطوط من Google Fonts =====
      {
        urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/,
        handler: "CacheFirst",
        options: {
          cacheName: "google-fonts",
          expiration: { maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ===== الخطوط المحلية (عربي، قبطي، تيتل) =====
      {
        urlPattern: /\/fonts\/.+\.(?:ttf|woff2?|otf|eot)$/,
        handler: "CacheFirst",
        options: {
          cacheName: "local-fonts",
          expiration: { maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ===== Read-Only APIs (السنكسار، القطمارس، القراءات، آية اليوم) كاش أوفلاين كامل =====
      {
        urlPattern: /\/api\/(?:synaxarium|readings|daily-verse|daily-quote|bible\/search).*/,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "orthodox-data-cache",
          expiration: { maxEntries: 200, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ===== API calls: NetworkOnly (الشات والـ AI لا يعملون أوفلاين) =====
      // ===== أسئلة مراحل مسابقة الفارس: ثابتة لكل نسخة، تُفتح offline (التصحيح يبقى على السيرفر) =====
      {
        urlPattern: /\/api\/exam\/individual\/questions\?(?:stage|counts)=/,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "quiz-stages",
          expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        urlPattern: /\/api\/.*/,
        handler: "NetworkOnly",
        options: {
          cacheName: "api-calls",
        },
      },
      // ===== Supabase API: NetworkOnly =====
      {
        urlPattern: /^https:\/\/.*\.supabase\.co\/.*/,
        handler: "NetworkOnly",
        options: {
          cacheName: "supabase-api",
        },
      },
      // ===== صفحات التطبيق: NetworkFirst مع fallback من الكاش =====
      {
        urlPattern: ({ request }) => request.mode === "navigate",
        handler: "NetworkFirst",
        options: {
          cacheName: "pages-cache",
          networkTimeoutSeconds: 3, // إذا لم يرد السيرفر في 3 ثواني، يستخدم الكاش
          expiration: { maxEntries: 100, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
          // A page reached through a redirect (next-intl sends a non-Arabic browser from /x to /en/x) is stored
          // with `redirected: true`, and the browser refuses such a response for a navigation (ERR_FAILED
          // offline). Store, and serve, a clean copy. Serialized into sw.js: keep these self-contained.
          plugins: [
            {
              cacheWillUpdate: async ({ response }) =>
                response && response.redirected
                  ? new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers: response.headers })
                  : response,
              cachedResponseWillBeUsed: async ({ cachedResponse }) =>
                cachedResponse && cachedResponse.redirected
                  ? new Response(await cachedResponse.blob(), { status: cachedResponse.status, statusText: cachedResponse.statusText, headers: cachedResponse.headers })
                  : cachedResponse,
            },
          ],
        },
      },
      // ===== صوتيات محلية: كاش لنسخ كاملة فقط + دعم Range للتقديم والتأخير =====
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && /\.(?:mp3|wav|ogg|m4a)$/i.test(url.pathname),
        handler: "CacheFirst",
        options: {
          cacheName: "local-audio-v2",
          expiration: { maxEntries: 120, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [200] },
          rangeRequests: true,
        },
      },
      // ===== أصول ثابتة محلية (صور، PDF) =====
      {
        urlPattern: /\.(?:png|jpg|jpeg|svg|gif|ico|webp|avif|pdf)$/,
        handler: "CacheFirst",
        options: {
          cacheName: "static-assets-cache",
          expiration: { maxEntries: 300, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // Per-book Bible chunks are content-addressed (?v=<hash>), so CacheFirst is safe and every book
      // the user has opened stays available offline. 66 ar + 63 cop books + 2 indexes.
      // ===== Mass / Tasbeha books (public/liturgy-data): kept once opened, refreshed in the background =====
      {
        urlPattern: /\/liturgy-data\/.+\.json$/,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "liturgy-data",
          expiration: { maxEntries: 450, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      {
        urlPattern: /\/bible-json\/chunks\/[a-z]+\/\d+\.json\?v=/,
        handler: "CacheFirst",
        options: {
          cacheName: "bible-chunks",
          expiration: { maxEntries: 140, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // JSON data (Bible index, quotes...): StaleWhileRevalidate so offline works AND content fixes
      // reach returning users (CacheFirst for a year meant a corrected verse never re-downloaded).
      {
        urlPattern: /\.json$/,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "static-json-cache",
          expiration: { maxEntries: 60, maxAgeSeconds: 30 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ===== Next.js Static Assets =====
      {
        urlPattern: /_next\/static\/.+/,
        handler: "CacheFirst",
        options: {
          cacheName: "next-static-cache",
          expiration: { maxEntries: 200, maxAgeSeconds: 365 * 24 * 60 * 60 },
        },
      },
      // ===== Next.js Image Optimization =====
      {
        urlPattern: /_next\/image\?.+/,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "next-image-cache",
          expiration: { maxEntries: 100, maxAgeSeconds: 30 * 24 * 60 * 60 },
        },
      },
      // ===== Remote Images (Firebase, Google) =====
      {
        urlPattern:
          /https:\/\/(?:firebasestorage\.googleapis\.com|lh3\.googleusercontent\.com)\/.*/,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "remote-images",
          expiration: { maxEntries: 100, maxAgeSeconds: 365 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // ===== ملفات صوت الألحان من R2 =====
      {
        urlPattern: /^https:\/\/pub-08244638454a477bbf9f9548b1fdb3b5\.r2\.dev\/.*/,
        handler: "CacheFirst",
        options: {
          // Must match lib/audio-cache.ts. Only complete readable 200s: opaque (status 0) no-cors
          // 206 fragments from <audio> were cached as whole files and broke playback (416).
          cacheName: "hymn-audio-v2",
          expiration: {
            maxEntries: 500,
            maxAgeSeconds: 60 * 60 * 24 * 365 * 5,
          },
          cacheableResponse: {
            statuses: [200],
          },
          rangeRequests: true,
        },
      },
      // ===== ملفات صوت الألحان من Archive.org =====
      {
        urlPattern: /^https:\/\/archive\.org\/download\/.*/,
        handler: "CacheFirst",
        options: {
          // Must match lib/audio-cache.ts. Only complete readable 200s: opaque (status 0) no-cors
          // 206 fragments from <audio> were cached as whole files and broke playback (416).
          cacheName: "hymn-audio-v2",
          expiration: {
            maxEntries: 500,
            maxAgeSeconds: 60 * 60 * 24 * 365 * 5,
          },
          cacheableResponse: {
            statuses: [200],
          },
          rangeRequests: true,
        },
      },
    ],
  },
});


const isDev = process.env.NODE_ENV !== "production";
// The Vercel Toolbar (vercel.live) is a preview-deployment tool: production keeps a strict CSP
// (disable the toolbar for Production in Vercel > Project Settings so it is not injected there).
const allowVercelLive = process.env.VERCEL_ENV === "preview";
const vercelLive = allowVercelLive ? " https://vercel.live" : "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "via.placeholder.com" },
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      // OAuth avatars (Google serves from several lhN hosts; Facebook from fbsbx).
      { protocol: "https", hostname: "*.googleusercontent.com" },
      { protocol: "https", hostname: "platform-lookaside.fbsbx.com" },
      { protocol: "https", hostname: "archive.org" },
      {
        protocol: "https",
        hostname: "xginokdunnhesgohymja.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      // ===== Global Security Headers =====
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "0" }, // legacy auditor is itself an XSS vector; CSP is the control
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=(), interest-cohort=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            // NOTE: Next.js inline bootstrap scripts + OneSignal/Analytics still need 'unsafe-inline';
            // moving to nonces is tracked in AUDIT_REPORT.md. 'unsafe-eval' is dropped in production.
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ""}https://cdn.onesignal.com https://onesignal.com https://*.onesignal.com https://va.vercel-scripts.com${vercelLive} https://www.googletagmanager.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://www.googleadservices.com blob:`,
              `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com${vercelLive}`,
              "font-src 'self' data: https://fonts.gstatic.com",
              "img-src 'self' data: blob: https:",
              "media-src 'self' data: blob: https:",
              "connect-src 'self' https: wss:",
              "worker-src 'self' blob:",
              `frame-src 'self' https://onesignal.com https://*.onesignal.com https://googleads.g.doubleclick.net https://www.youtube.com${vercelLive}`,
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      // ===== صور: كاش طويل =====
      {
        source: "/(.*).(jpg|jpeg|png|webp|avif|svg)$",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // ===== ملفات الصوت: Accept-Ranges لـ Safari iOS =====
      {
        source: "/tranim/:path*",
        headers: [
          { key: "Accept-Ranges", value: "bytes" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
      {
        source: "/sounds/:path*",
        headers: [
          { key: "Accept-Ranges", value: "bytes" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
      {
        source: "/3zat/:path*",
        headers: [
          { key: "Accept-Ranges", value: "bytes" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
      // ===== Service Worker: لا كاش حتى يُحدَّث دائماً =====
      {
        source: "/bible-json/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      // ===== الـ manifest: كاش قصير =====
      {
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
          {
            key: "Content-Type",
            value: "application/manifest+json",
          },
        ],
      },
    ];
  },
  webpack: (config, { isServer, webpack }) => {
    // The persistent cache logs "<w> Parsing of next-intl/.../extractor/format/index.js for build
    // dependencies failed at 'import(t)'" on every build: next-intl's (unused) message extractor has a
    // dynamic import webpack can't fingerprint. Harmless; keep infrastructure logs to real errors.
    config.infrastructureLogging = { ...config.infrastructureLogging, level: "error" };
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        https: false,
        http: false,
        stream: false,
        path: false,
        crypto: false,
        os: false,
      };

      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /^node:(fs|https|http|stream|path|crypto|os)$/,
          (resource) => {
            resource.request = resource.request.replace(/^node:/, "");
          }
        )
      );
    }
    return config;
  },
};

export default withNextIntl(withPWA(nextConfig));
