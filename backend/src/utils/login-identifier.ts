const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INDIAN_MOBILE_PATTERN = /^[6-9]\d{9}$/;

export type LoginIdentifier =
  | { kind: 'email'; value: string }
  | { kind: 'phone'; value: string };

/** Strip to a 10-digit Indian mobile, accepting +91 / 91 / leading 0 prefixes. */
export function normalizeLoginPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

export function parseLoginIdentifier(raw: string): LoginIdentifier | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase();
    return EMAIL_PATTERN.test(email) ? { kind: 'email', value: email } : null;
  }

  const phone = normalizeLoginPhone(trimmed);
  return INDIAN_MOBILE_PATTERN.test(phone) ? { kind: 'phone', value: phone } : null;
}
