/** Returns the URL only if it parses as absolute http:/https: without credentials or control chars. */
export function safeHttpUrl(url: string | null | undefined): string | undefined {
  if (!url || /[\u0000-\u0020\u007f]/.test(url.trim())) return undefined;
  try {
    const parsed = new URL(url.trim());
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname &&
      !parsed.username &&
      !parsed.password
      ? parsed.href
      : undefined;
  } catch {
    return undefined;
  }
}

/** Allows safe http(s) URLs or single-slash relative paths for internal media/download links. */
export function safeHrefUrl(url: string | null | undefined): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return undefined;
  if (/^\/(?!\/)/.test(trimmed) && !trimmed.includes('\\')) return trimmed;
  return safeHttpUrl(trimmed);
}

const YANDEX_HOST_RE = /(?:^|\.)yandex\.(?:ru|by|com|kz|uz)$/i;

/** Allows only HTTPS Yandex map widget URLs for the import dossier iframe. */
export function safeYandexEmbedUrl(url: string | null | undefined): string | undefined {
  const safe = safeHttpUrl(url);
  if (!safe) return undefined;
  try {
    const parsed = new URL(safe);
    return parsed.protocol === 'https:' && YANDEX_HOST_RE.test(parsed.hostname) ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

/** Validates an internal router redirect path, preventing open redirects and auth loops. */
export function safeInternalRedirect(path: string | null | undefined, fallback = '/dashboard'): string {
  const trimmed = path?.trim();
  if (!trimmed || !/^\/(?!\/)/.test(trimmed) || trimmed.includes('\\')) return fallback;
  if (/^\/(?:login|logout)(?:[/?#]|$)/i.test(trimmed)) return fallback;
  return trimmed;
}
