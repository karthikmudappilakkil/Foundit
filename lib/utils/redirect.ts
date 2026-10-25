/**
 * Validates a redirect destination to prevent Open Redirect vulnerabilities.
 * Allows only relative paths starting with a single '/' and rejects '//' or protocol-relative/external schemes.
 */
export function getSafeRedirectUrl(
  url: string | null | undefined,
  fallback: string = "/"
): string {
  if (!url || typeof url !== "string") {
    return fallback;
  }

  const trimmed = url.trim();

  // Must begin with a single slash, not double slash (protocol-relative), and not contain scheme (e.g. http:, javascript:)
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !trimmed.includes(":")
  ) {
    return trimmed;
  }

  return fallback;
}
