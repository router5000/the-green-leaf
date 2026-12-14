const SITE = 'The Strain Report'
const SITE_SUFFIX = /\s*[-–—|]\s*The Strain Report\s*$/i

/** Longest document title we aim to render without truncation in results. */
export const ARTICLE_TITLE_MAX = 60

/**
 * Document title for an article: one site suffix, never doubled. The suffix
 * (" - The Strain Report", 20 chars) is dropped when it would push the title
 * past ARTICLE_TITLE_MAX, so rewritten titles render as written.
 */
export function articleDocumentTitle(title: string): string {
  let base = title.trim()
  while (SITE_SUFFIX.test(base)) base = base.replace(SITE_SUFFIX, '').trim()
  if (!base) return SITE
  const suffixed = `${base} - ${SITE}`
  return suffixed.length <= ARTICLE_TITLE_MAX ? suffixed : base
}
