/**
 * Bengali (Bangla) linguistic, numeral, and Unicode normalization utilities.
 * Follows Bangla Academy orthography and Unicode NFC normalization standards.
 */

const BANGLA_TO_ASCII_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

/**
 * Normalizes Bengali text to Unicode NFC (canonical decomposition, followed by canonical composition).
 * Resolves Avro/Bijoy keyboard differences (e.g. decomposed Ya + Nukta \u09AF\u09BC vs precomposed \u09DF).
 */
export function normalizeBanglaText(text?: string | null): string {
  if (!text) return '';
  return text.normalize('NFC').trim();
}

/**
 * Converts Bengali digits (০-৯) to standard ASCII Arabic digits (0-9).
 * E.g. "০১৭১২৩৪৫৬৭৮" -> "01712345678"
 */
export function banglaToAsciiDigits(str?: string | null): string {
  if (!str) return '';
  return normalizeBanglaText(str).replace(/[০-৯]/g, (char) => BANGLA_TO_ASCII_MAP[char] ?? char);
}

/**
 * Cleans and normalizes a phone number by first converting any Bengali digits (০-৯)
 * to standard digits (0-9), and stripping spaces, hyphens, and non-numeric characters.
 * E.g. "+৮৮০১৭১২-৩৪৫৬৭৮" -> "8801712345678"
 * E.g. "০১৭১২ ৩৪৫ ৬৭৮" -> "01712345678"
 */
export function cleanPhoneNumber(phone?: string | null): string {
  if (!phone) return '';
  const converted = banglaToAsciiDigits(phone);
  return converted.replace(/[^0-9]/g, '');
}
