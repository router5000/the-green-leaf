/**
 * Canonical /strains/compare/<a>-vs-<b> slug helpers.
 * Direction is alphabetical by slug (localeCompare), matching pairKey()
 * uniqueness in strainComparisons.ts. One URL per unordered pair; the
 * reverse 301s here (see proxy.ts) and is never linked or sitemapped.
 */

export function parseCompareSlug(slug: string): [string, string] | null {
  const parts = slug.split('-vs-')
  if (parts.length !== 2) return null
  const [a, b] = parts
  if (!a || !b || a === b) return null
  return [a, b]
}

/** Canonical compare slug: alphabetical order, e.g. blue-dream-vs-og-kush. */
export function canonicalCompareSlug(a: string, b: string): string {
  const [left, right] = a.localeCompare(b) <= 0 ? [a, b] : [b, a]
  return `${left}-vs-${right}`
}

export function comparePath(a: string, b: string): string {
  return `/strains/compare/${canonicalCompareSlug(a, b)}`
}

/** Canonical slug for a pair URL, or null if the slug isn't a valid pair. */
export function canonicalizeCompareSlug(slug: string): string | null {
  const pair = parseCompareSlug(slug)
  if (!pair) return null
  return canonicalCompareSlug(pair[0], pair[1])
}

/** Path for any pair that is not (or may not be) on the indexable allowlist:
 *  /strains/compare?a=<a>&b=<b>, alphabetical like the path form. That route is
 *  always noindex,nofollow with canonical /strains/compare, is never linked or
 *  sitemapped, and 307s to the path URL when the pair turns out to be
 *  allowlisted. Safe to build client-side: it needs no allowlist. */
export function compareQueryPath(a: string, b: string): string {
  const [left, right] = a.localeCompare(b) <= 0 ? [a, b] : [b, a]
  return `/strains/compare?a=${encodeURIComponent(left)}&b=${encodeURIComponent(right)}`
}

type QueryValue = string | string[] | undefined

function firstValue(v: QueryValue): string {
  return (Array.isArray(v) ? v[0] : v)?.trim().toLowerCase() ?? ''
}

/** True when /strains/compare was requested with an `a` or `b` param
 *  (valid or not). Those URLs are always noindex,nofollow. */
export function hasCompareQuery(sp: { a?: QueryValue; b?: QueryValue }): boolean {
  return sp.a !== undefined || sp.b !== undefined
}

/** [a, b] from ?a=&b= when both are present and distinct, else null. */
export function parseCompareQuery(sp: { a?: QueryValue; b?: QueryValue }): [string, string] | null {
  const a = firstValue(sp.a)
  const b = firstValue(sp.b)
  if (!a || !b || a === b) return null
  return [a, b]
}
