import { canonicalizeCompareSlug, parseCompareSlug } from '@/lib/compareSlug'

/**
 * Temporary index gate for /strains/compare/<a>-vs-<b> pages.
 *
 * A pair is indexable only when its canonical slug is on the allowlist
 * (COMPARISON_PAIRS, SEARCH_TRAFFIC_PAIRS, or auto pairs from
 * getAllComparisonPairs) and neither strain is thin. Once a thin strain is
 * fleshed out, or a pair is added to the allowlist, it becomes indexable
 * automatically on the next request — no extra robots change needed. Pages
 * stay 200 for visitors regardless.
 *
 * Non-canonical slugs return false; those URLs 301 to the canonical form.
 */
export function shouldIndexCompareSlug(
  slug: string,
  allowedSlugs: Iterable<string>,
  thinSlugs: Iterable<string>,
): boolean {
  const canonical = canonicalizeCompareSlug(slug)
  if (!canonical || canonical !== slug) return false
  if (!new Set(allowedSlugs).has(canonical)) return false
  const pair = parseCompareSlug(canonical)
  if (!pair) return false
  const thin = new Set(thinSlugs)
  return !thin.has(pair[0]) && !thin.has(pair[1])
}
