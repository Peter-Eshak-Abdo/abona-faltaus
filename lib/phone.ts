// lib/phone.ts — Egyptian telephone numbers, as people write them: Arabic digits, spaces, +20, 0020.

/** Western digits for Arabic and Persian ones. */
export const westernDigits = (s: string): string => s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15));

/** "+20 100 123 4567", "٠١٠٠١٢٣٤٥٦٧" → "01001234567"; landlines "02 2345 6789" too. Null: not a number in Egypt. */
export function egyptianPhone(input: string): string | null {
  const digits = westernDigits(input).replace(/[\s().\-\u200e\u200f\u202a-\u202e]/g, "").replace(/^(?:\+|00)20/, "0").replace(/^0{2,}/, "0");
  const number = /^1[0125]\d{8}$/.test(digits) ? `0${digits}` : digits;
  return /^01[0125]\d{8}$/.test(number) || /^0(?:2\d{8}|[3-9]\d{7,8})$/.test(number) ? number : null;
}

export const isMobile = (phone: string): boolean => /^01/.test(phone);
/** For wa.me and tel: links. */
export const international = (phone: string): string => `20${phone.replace(/^0/, "")}`;
