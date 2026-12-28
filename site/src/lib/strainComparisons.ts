import { COMPARISON_PAIRS, SEARCH_TRAFFIC_PAIRS, MANUAL_SEARCH_PAIRS, TRIMMED_AUTO_PAIR_SLUGS } from '@/data/strainComparisonPairs'
import { isThinStrain, getRelatedStrainsMap, type CatalogStrain } from '@/lib/strainCatalog'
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

/** Auto-generated comparisons per strain on top of the curated list. */
const AUTO_PAIRS_PER_STRAIN = 2
/** Max auto pairings any single popular strain takes part in. */
const AUTO_PAIRS_PER_POPULAR = 15
/** Max compare links rendered on one strain page. */
export const COMPARE_LINKS_PER_PAGE = 8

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

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function getPopularStrains(catalog: CatalogStrain[], limit = POPULAR_STRAIN_SLUGS.length): CatalogStrain[] {
  const bySlug = new Map(catalog.map((s) => [s.slug, s]))
  return POPULAR_STRAIN_SLUGS.map((slug) => bySlug.get(slug)).filter(Boolean).slice(0, limit) as CatalogStrain[]
}

const memo = new WeakMap<CatalogStrain[], ComparisonPair[]>()

/**
 * Curated COMPARISON_PAIRS + SEARCH_TRAFFIC_PAIRS (always kept) plus auto pairs
 * (then MANUAL_SEARCH_PAIRS, appended last): each indexable
 * strain gets up to AUTO_PAIRS_PER_STRAIN comparisons against popular strains
 * of the SAME type (most related first), skipping variant pairs, with each
 * popular strain capped at AUTO_PAIRS_PER_POPULAR auto pairings. Strains are
 * processed in a stable hashed order so the cap isn't spent alphabetically.
 * Deterministic; one URL per unordered pair. Empty catalog => curated only.
 * Trimmed dead auto pairs (TRIMMED_AUTO_PAIR_SLUGS) are removed at the end.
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

  if (catalog.length) {
    const popular = getPopularStrains(catalog).filter((s) => !isThinStrain(s))
    const popularSet = new Set(popular.map((s) => s.slug))
    const used = new Map(popular.map((s) => [s.slug, 0]))
    const related = getRelatedStrainsMap(catalog)
    const order = catalog
      .filter((s) => !isThinStrain(s))
      .sort((x, y) => hash(x.slug) - hash(y.slug) || x.slug.localeCompare(y.slug))
    for (const s of order) {
      const sameType = (slug: string) => bySlug.get(slug)?.strain_type === s.strain_type
      const ranked = [
        ...(related.get(s.slug) ?? []).map((r) => r.slug).filter((x) => popularSet.has(x)),
        ...popular.map((p) => p.slug),
      ]
      let added = 0
      for (const p of new Set(ranked)) {
        if (added >= AUTO_PAIRS_PER_STRAIN) break
        if (p === s.slug || !sameType(p) || isVariantPair(s.slug, p)) continue
        if (seen.has(pairKey(s.slug, p))) { added++; continue }
        if ((used.get(p) ?? 0) >= AUTO_PAIRS_PER_POPULAR) continue
        // a popular strain on the s side also spends its own quota
        if (popularSet.has(s.slug) && (used.get(s.slug) ?? 0) >= AUTO_PAIRS_PER_POPULAR) break
        add(s.slug, p, false)
        used.set(p, (used.get(p) ?? 0) + 1)
        if (popularSet.has(s.slug)) used.set(s.slug, (used.get(s.slug) ?? 0) + 1)
        added++
      }
    }
  }
  // Hand-added search pairs go last so they only ever ADD indexable pairs: the auto
  // pass above counts earlier pairs against its per-strain and per-popular-strain
  // quotas, and adding to it here would silently swap out already-indexed auto pairs.
  for (const [a, b] of MANUAL_SEARCH_PAIRS) {
    if (known(a) && known(b) && !thinSlugs.has(a) && !thinSlugs.has(b)) add(a, b, true)
  }
  // Phase 2: drop trimmed dead auto pairs AFTER every pass, so removing them
  // never lets the auto quotas generate replacement pairs. Only auto pairs
  // (curated === false) can be trimmed; curated, search-earned and manual
  // pairs are never removed here.
  const trimmed = new Set(TRIMMED_AUTO_PAIR_SLUGS)
  const kept = out.filter((p) => p.curated || !trimmed.has(p.slug))
  memo.set(catalog, kept)
  return kept
}

/**
 * Compare links for one strain page: curated first, then pairs where this
 * strain is the non-popular side (so every auto pair is linked from at least
 * one page), then the rest — capped at COMPARE_LINKS_PER_PAGE.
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
