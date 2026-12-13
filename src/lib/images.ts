/**
 * Image URL for rendering. Our own images (/… or media/…) are used as-is; feed-authorised remote
 * product photos go through the same-origin /img proxy (host allow-list, CDN-cached, CSP stays 'self').
 * The remote URL is appended raw after `u=` so feed URLs with their own query strings survive.
 */
export function img(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  if (src.startsWith("https://")) return `/img?u=${src}`;
  if (src.startsWith("media/")) return `/${src}`;
  return src;
}
