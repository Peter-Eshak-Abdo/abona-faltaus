/**
 * Where reviews and problem reports go, and the address of the mailto fallback. Set by the owner, never written in the
 * code: NOTIFY_EMAIL (server only, optional) or the public contact address the site already shows.
 */
export const contactEmail = (): string => process.env.NEXT_PUBLIC_GMAIL ?? "";
export const ownerEmail = (): string => process.env.NOTIFY_EMAIL || contactEmail();
