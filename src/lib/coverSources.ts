// Where cover images may come from. Used by next.config.ts (to let next/image
// load them) and by the edit form (to accept a pasted cover URL), so the two
// always agree.
export const COVER_SOURCES = [
  // Covers found by the ISBN lookup.
  { protocol: 'https', hostname: 'covers.openlibrary.org', pathname: '/b/id/**' },
  // Pasted covers: Goodreads and Amazon both serve their images from here.
  { protocol: 'https', hostname: 'm.media-amazon.com', pathname: '/images/**' },
] as const;

export function isAllowedCoverUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  return COVER_SOURCES.some(
    (source) =>
      url.protocol === `${source.protocol}:` &&
      url.hostname === source.hostname &&
      url.pathname.startsWith(source.pathname.replace('**', ''))
  );
}
