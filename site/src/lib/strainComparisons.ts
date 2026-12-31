import { COMPARISON_PAIRS, SEARCH_TRAFFIC_PAIRS, MANUAL_SEARCH_PAIRS } from '@/data/strainComparisonPairs'
import { isThinStrain, type CatalogStrain } from '@/lib/strainCatalog'
import { canonicalCompareSlug } from '@/lib/compareSlug'

/**
 * Single source of truth for which /strains/compare/<a>-vs-<b> URLs we link
 * to and list in sitemap.xml. Shared by sitemap.ts, strain profiles and hubs
 * so every linked comparison is in the sitemap and vice versa.
 */

/** Well-known strains promoted on the homepage, /strains and in compare
 *  pairs. Order = display order. Slugs missing from the catalog are skipped. */
export const POPULAR_STRAIN_SLUGS: string[] = [
  'blue-dream', 'og-kush', 'sour-diesel', 'girl-scout-cookies', 'gelato',
  'wedding-cake', 'granddaddy-purple', 'northern-lights', 'jack-herer',
  'pineapple-express', 'gorilla-glue', 'white-widow', 'green-crack',
  'purple-haze', 'ak-47', 'bubba-kush', 'trainwreck', 'chemdawg',
]

/**
 * Max compare links rendered on one strain page (and per strain in the
 * "More comparisons" block on a compare page). Kept small on purpose: compare
 * pairs are a secondary navigation aid, not a link farm on every profile.
 */
export const COMPARE_LINKS_PER_PAGE = 3

export type ComparisonPair = { a: string; b: string; slug: string; curated: boolean }

const pairKey = (a: string, b: string) => [a, b].sort().join('|')

const VARIANT_SUFFIX = /-(auto|autoflower|automatic|fast|cbd|x|bx\d*|s\d*|\d+)$/
const baseSlug = (slug: string) => {
  let b = slug
  while (VARIANT_SUFFIX.test(b)) b = b.replace(VARIANT_SUFFIX, '')
  return b
}
/** True for parent/variant pairs like blue-dream-auto vs blue-dream. */
export function isVariantPair(a: string, b: string): boolean {
  return a.startsWith(`${b}-`) || b.startsWith(`${a}-`) || baseSlug(a) === baseSlug(b)
}

export function getPopularStrains(catalog: CatalogStrain[], limit = POPULAR_STRAIN_SLUGS.length): CatalogStrain[] {
  const bySlug = new Map(catalog.map((s) => [s.slug, s]))
  return POPULAR_STRAIN_SLUGS.map((slug) => bySlug.get(slug)).filter(Boolean).slice(0, limit) as CatalogStrain[]
}

const memo = new WeakMap<CatalogStrain[], ComparisonPair[]>()

/**
 * The curated compare set — the ONLY /strains/compare/<a>-vs-<b> URLs we link,
 * list in sitemap.xml, and allow to be indexed:
 *   1. COMPARISON_PAIRS: the 15 hand-picked pairs shown on the /strains/compare hub.
 *   2. SEARCH_TRAFFIC_PAIRS: pairs that earned real Google Search Console demand
 *      (>= 1 click, or >= 30 impressions at position <= 10; see
 *      scripts/build_compare_allowlist.py), while both strains are non-thin.
 *   3. MANUAL_SEARCH_PAIRS: the hand-reviewed search-demand pairs, same thin gate.
 *
 * The old "auto pairs" pass (every profile paired with up to 2 popular strains)
 * was removed in the Dec 2026 core-update cleanup: it produced hundreds of
 * templated pages with no search demand behind them. Any other pair still
 * renders for visitors (picker / ?a=&b=) but is noindex,follow and unlinked.
 * Deterministic; one URL per unordered pair. Empty catalog => curated only.
 */
export function getAllComparisonPairs(catalog: CatalogStrain[]): ComparisonPair[] {
  const cached = memo.get(catalog)
  if (cached) return cached
  const seen = new Set<string>()
  const out: ComparisonPair[] = []
  const add = (a: string, b: string, curated: boolean) => {
    if (a === b) return false
    const k = pairKey(a, b)
    if (seen.has(k)) return false
    seen.add(k)
    out.push({ a, b, slug: canonicalCompareSlug(a, b), curated })
    return true
  }
  const bySlug = new Map(catalog.map((s) => [s.slug, s]))
  const known = (slug: string) => catalog.length === 0 || bySlug.has(slug)
  for (const [a, b] of COMPARISON_PAIRS) if (known(a) && known(b)) add(a, b, true)
  // Search-earned pairs are kept only while both strains have enough content;
  // a pair with a thin strain stays out of the sitemap and strain-page links
  // and re-enters automatically once the strain is fleshed out.
  const thinSlugs = new Set(catalog.filter(isThinStrain).map((s) => s.slug))
  for (const [a, b] of SEARCH_TRAFFIC_PAIRS) {
    if (known(a) && known(b) && !thinSlugs.has(a) && !thinSlugs.has(b)) add(a, b, true)
  }

  // Hand-added search-demand pairs.
  for (const [a, b] of MANUAL_SEARCH_PAIRS) {
    if (known(a) && known(b) && !thinSlugs.has(a) && !thinSlugs.has(b)) add(a, b, true)
  }
  memo.set(catalog, out)
  return out
}

/**
 * Compare links for one strain page: hub pairs first, then search-demand pairs,
 * capped at COMPARE_LINKS_PER_PAGE. Only pairs from the curated set.
 */
export function getComparisonPairsForStrain(slug: string, catalog: CatalogStrain[]): ComparisonPair[] {
  const mine = getAllComparisonPairs(catalog).filter((p) => p.a === slug || p.b === slug)
  const rank = (p: ComparisonPair) => (p.curated ? 0 : p.a === slug ? 1 : 2)
  return [...mine].sort((x, y) => rank(x) - rank(y)).slice(0, COMPARE_LINKS_PER_PAGE)
}

/**
 * Compare links for an article page: same ordering as getComparisonPairsForStrain,
 * but never a pair with a thin (noindex) strain, even for the curated list.
 * Every returned pair is on the allowlist, so it is in the sitemap and indexable.
 */
export function getIndexableComparisonPairsForStrain(
  slug: string,
  catalog: CatalogStrain[],
  limit = 4,
): ComparisonPair[] {
  const thin = new Set(catalog.filter(isThinStrain).map((s) => s.slug))
  return getComparisonPairsForStrain(slug, catalog)
    .filter((p) => !thin.has(p.a) && !thin.has(p.b))
    .slice(0, limit)
}

/**
 * Indexable compare pairs where BOTH strains are in the given set (e.g. the
 * strains a list article already links to). Thin strains are excluded.
 */
export function getIndexableComparisonPairsAmong(
  slugs: Iterable<string>,
  catalog: CatalogStrain[],
  limit = 4,
): ComparisonPair[] {
  const wanted = new Set(slugs)
  const thin = new Set(catalog.filter(isThinStrain).map((s) => s.slug))
  return getAllComparisonPairs(catalog)
    .filter((p) => wanted.has(p.a) && wanted.has(p.b) && !thin.has(p.a) && !thin.has(p.b))
    .slice(0, limit)
}
