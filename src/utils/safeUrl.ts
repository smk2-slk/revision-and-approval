/**
 * Validates that an external link uses an explicit safe web scheme (https: or http:).
 * Blocks javascript:, data:, and malformed URLs before rendering anchor href attributes.
 */
export function safeExternalUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}
