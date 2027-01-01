import { COMPARISON_PAIRS } from '@/data/strainComparisonPairs'
import compareDemand from '@/data/compareDemand.json'
import { isIndexableStrain, isNoindexStrain, type CatalogStrain } from '@/lib/strainCatalog'
import { selectCappedComparePairs, type DemandPair } from '@/lib/compareCap'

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

const DEMAND_PAIRS: DemandPair[] = (compareDemand as { pairs: DemandPair[] }).pairs

/**
 * The capped compare set — the ONLY /strains/compare/<a>-vs-<b> URLs we link,
 * list in sitemap.xml, and allow to be indexed (about 50; see compareCap.ts):
 *   1. COMPARISON_PAIRS: the 15 hand-picked pairs on the /strains/compare hub.
 *   2. Pairs with real Google Search Console demand (data/compareDemand.json,
 *      Sep 1–Dec 12 2026, reverse-order URLs merged), by clicks then impressions.
 * Both strains must be indexable (not thin AND sourced — isIndexableStrain), so
 * a pair drops out automatically while either profile is noindex and can come
 * back once both are sourced. Every other pair still renders for visitors
 * (picker / ?a=&b=) but is noindex,follow, unlinked and not in the sitemap;
 * reverse-order URLs keep 301ing to the alphabetical slug (proxy.ts).
 * Empty catalog (Supabase unavailable) => hub + top demand pairs, unfiltered.
 */
export function getAllComparisonPairs(catalog: CatalogStrain[]): ComparisonPair[] {
  const cached = memo.get(catalog)
  if (cached) return cached
  const bySlug = new Map(catalog.map((s) => [s.slug, s]))
  const isEligible = (slug: string) => {
    if (catalog.length === 0) return true
    const s = bySlug.get(slug)
    return !!s && isIndexableStrain(s)
  }
  const out: ComparisonPair[] = selectCappedComparePairs({
    hub: COMPARISON_PAIRS,
    demand: DEMAND_PAIRS,
    isEligible,
    isVariantPair,
  }).map((p) => ({ a: p.a, b: p.b, slug: p.slug, curated: true }))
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
 * but never a pair with a noindex (thin or unsourced) strain, even for the curated list.
 * Every returned pair is on the allowlist, so it is in the sitemap and indexable.
 */
export function getIndexableComparisonPairsForStrain(
  slug: string,
  catalog: CatalogStrain[],
  limit = 4,
): ComparisonPair[] {
  const thin = new Set(catalog.filter(isNoindexStrain).map((s) => s.slug))
  return getComparisonPairsForStrain(slug, catalog)
    .filter((p) => !thin.has(p.a) && !thin.has(p.b))
    .slice(0, limit)
}

/**
 * Indexable compare pairs where BOTH strains are in the given set (e.g. the
 * strains a list article already links to). Noindex (thin or unsourced) strains are excluded.
 */
export function getIndexableComparisonPairsAmong(
  slugs: Iterable<string>,
  catalog: CatalogStrain[],
  limit = 4,
): ComparisonPair[] {
  const wanted = new Set(slugs)
  const thin = new Set(catalog.filter(isNoindexStrain).map((s) => s.slug))
  return getAllComparisonPairs(catalog)
    .filter((p) => wanted.has(p.a) && wanted.has(p.b) && !thin.has(p.a) && !thin.has(p.b))
    .slice(0, limit)
}
