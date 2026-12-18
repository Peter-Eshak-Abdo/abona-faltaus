// The password rules of this project's Supabase (Authentication → Providers → Email): 8+ characters with a small letter,
// a capital, a digit and a symbol. The forms used to ask for less, so Supabase refused what they had accepted and the
// visitor only saw "the account could not be created". Change both places together.
export const PASSWORD_MIN = 8;
const SYMBOLS = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/;

export const PASSWORD_RULES = {
  length: (p: string) => p.length >= PASSWORD_MIN,
  lower: (p: string) => /[a-z]/.test(p),
  upper: (p: string) => /[A-Z]/.test(p),
  digit: (p: string) => /[0-9]/.test(p),
  symbol: (p: string) => SYMBOLS.test(p),
} as const;
export type PasswordRule = keyof typeof PASSWORD_RULES;

export const failedRules = (password: string): PasswordRule[] => (Object.keys(PASSWORD_RULES) as PasswordRule[]).filter((r) => !PASSWORD_RULES[r](password));
export const passwordValid = (password: string): boolean => failedRules(password).length === 0;

/** something@something.something, no spaces. */
export const emailValid = (email: string): boolean => email.length <= 254 && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email);
