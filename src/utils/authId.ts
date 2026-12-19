export const INTERNAL_LOGIN_DOMAIN = '1234.com';

/**
 * Extracts the tag from a plus-alias email (e.g. "owner+staff9560@gmail.com" -> "staff9560"),
 * or returns null for normal emails.
 */
export function extractUsernameAlias(emailOrId: string): string | null {
  const cleaned = (emailOrId || '').trim().toLowerCase();
  const atIndex = cleaned.indexOf('@');
  if (atIndex === -1) return null;
  const local = cleaned.slice(0, atIndex);
  const plusIndex = local.indexOf('+');
  if (plusIndex === -1) return null;
  const tag = local.slice(plusIndex + 1).trim();
  return tag || null;
}

/**
 * Strips whitespace and maps plain staff usernames (e.g. "staff9560", "admin")
 * to an internal fallback Supabase Auth email format while leaving real emails untouched.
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
 * Builds a real RFC-valid email address for Supabase Auth signup when creating
 * staff with a plain username (no email entered).
 * Uses a Gmail/domain plus-alias derived from the Owner's real email (e.g.
 * "mdronytalukder42+staff9560@gmail.com") so Supabase Auth's strict email/MX
 * validation never rejects fake domains like "@1234.com".
 */
export function buildStaffAuthEmail(raw: string, ownerBaseEmail?: string | null): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('@')) return cleaned;

  const slug = cleaned.replace(/[^a-z0-9._-]/g, '');
  if (!slug) return '';

  const base = (ownerBaseEmail ?? '').trim().toLowerCase();
  const baseAt = base.indexOf('@');
  if (baseAt > 0 && !base.endsWith(`@${INTERNAL_LOGIN_DOMAIN}`)) {
    const rawLocal = base.slice(0, baseAt);
    const localBase = rawLocal.includes('+') ? rawLocal.slice(0, rawLocal.indexOf('+')) : rawLocal;
    const domain = base.slice(baseAt + 1);
    if (localBase && domain.includes('.')) {
      return `${localBase}+${slug}@${domain}`;
    }
  }

  return `${slug}@${INTERNAL_LOGIN_DOMAIN}`;
}

/**
 * Displays a clean username for internal accounts (stripping @1234.com or owner+tag@... alias),
 * while showing normal real email addresses in full.
 */
export function formatDisplayLoginId(emailOrId: string): string {
  const cleaned = (emailOrId || '').trim();
  const suffix = `@${INTERNAL_LOGIN_DOMAIN}`;
  if (cleaned.toLowerCase().endsWith(suffix)) {
    return cleaned.slice(0, -suffix.length);
  }
  const alias = extractUsernameAlias(cleaned);
  if (alias) {
    return alias;
  }
  return cleaned;
}

/**
 * Returns true if the stored identifier represents a staff username alias or internal login ID.
 */
export function isInternalLoginId(emailOrId: string): boolean {
  const cleaned = (emailOrId || '').trim().toLowerCase();
  if (cleaned.endsWith(`@${INTERNAL_LOGIN_DOMAIN}`)) return true;
  return Boolean(extractUsernameAlias(cleaned));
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
