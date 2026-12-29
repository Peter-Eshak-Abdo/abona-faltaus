/** The site's own address, without a slash at the end. VERCEL_URL changes with every deployment: never use it for this. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? "https://abona-faltaus.vercel.app" : "http://localhost:3000")
).replace(/\/$/, "");
