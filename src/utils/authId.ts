export const INTERNAL_LOGIN_DOMAIN = '1234.com';

/**
 * Extracts the tag from a legacy plus-alias email (e.g. "owner+staff9560@gmail.com" -> "staff9560"),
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
 * Strips whitespace and maps plain staff usernames (e.g. "staff7383", "admin")
 * to an internal Supabase Auth identifier while leaving real emails untouched.
 * No email is ever sent because staff accounts are created directly via PostgreSQL RPC.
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
 * Displays a clean username for internal accounts (stripping @1234.com or legacy +tag alias),
 * while showing real owner/staff email addresses in full.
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
 * Returns true if the stored identifier uses an internal non-inbox login ID.
 */
export function isInternalLoginId(emailOrId: string): boolean {
  const cleaned = (emailOrId || '').trim().toLowerCase();
  if (cleaned.endsWith(`@${INTERNAL_LOGIN_DOMAIN}`)) return true;
  return Boolean(extractUsernameAlias(cleaned));
}

/**
 * Generates a unique random staff username (no email needed), e.g. "rony4821" or "staff7383".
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
