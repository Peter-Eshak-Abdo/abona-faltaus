/** @type {import('next-sitemap').IConfig} */
const config = {
  siteUrl: "https://abona-faltaus.vercel.app",
  generateRobotsTxt: true, // (optional)
  generateIndexSitemap: false,
  sitemapSize: 7000,
  changefreq: "daily",
  priority: 0.7,
  exclude: ["/admin/*", "/api/*", "/private/*","/auth/*"],
  robotsTxtOptions: {
    additionalSitemaps: [],
    policies: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/*", "/admin/*", "/private/*", "/auth/*"],
      },
    ],
  },
};

export default config;
