export const INTERNAL_LOGIN_DOMAIN = '1234.com';

/**
 * Strips whitespace and maps plain staff usernames (e.g. "rony4821", "karim_pos")
 * to an internal Supabase Auth email format while leaving real emails untouched.
 */
export function normalizeLoginId(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('@')) return cleaned;
  const slug = cleaned.replace(/[^a-z0-9._-]/g, '');
  if (!slug) return '';
  return `${slug}@${INTERNAL_LOGIN_DOMAIN}`;
}

/**
 * Displays a clean username for internal accounts (stripping @1234.com),
 * while showing real email addresses (like Gmail/company domains) in full.
 */
export function formatDisplayLoginId(emailOrId: string): string {
  const cleaned = (emailOrId || '').trim();
  const suffix = `@${INTERNAL_LOGIN_DOMAIN}`;
  if (cleaned.toLowerCase().endsWith(suffix)) {
    return cleaned.slice(0, -suffix.length);
  }
  return cleaned;
}

/**
 * Returns true if the stored identifier uses an internal non-inbox login ID.
 */
export function isInternalLoginId(emailOrId: string): boolean {
  return (emailOrId || '').trim().toLowerCase().endsWith(`@${INTERNAL_LOGIN_DOMAIN}`);
}

/**
 * Generates a unique random staff username (no email needed), e.g. "rony4821" or "staff7392".
 */
export function generateRandomUsername(fullName?: string, existingIds: string[] = []): string {
  const taken = new Set(existingIds.map((id) => formatDisplayLoginId(id).toLowerCase()));
  const baseSlug = (fullName ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 6);
  const prefix = baseSlug.length >= 2 ? baseSlug : 'staff';

  for (let i = 0; i < 20; i++) {
    const digits = String(Math.floor(1000 + Math.random() * 9000));
    const candidate = `${prefix}${digits}`;
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${prefix}${Date.now().toString().slice(-5)}`;
}
