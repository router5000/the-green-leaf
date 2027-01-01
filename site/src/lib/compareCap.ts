import { canonicalCompareSlug } from '@/lib/compareSlug'

/**
 * Compare-page cap (round two of the Dec 2026 core-update cleanup): only about
 * 50 /strains/compare/<a>-vs-<b> URLs are indexable, linked and in sitemap.xml.
 *
 * Order of preference:
 *   1. the hand-picked hub pairs (COMPARISON_PAIRS), in hub order;
 *   2. pairs with real Google Search Console demand (compareDemand.json),
 *      ranked by clicks, then impressions.
 * A pair is skipped unless BOTH strains are indexable (published, not thin,
 * and citing at least one source), and parent/variant pairs from the demand
 * list (e.g. runtz vs runtz-auto) are skipped. Selection stops at the cap.
 * Pure (one import) so it is unit-tested directly.
 */
export const MAX_INDEXED_COMPARE_PAIRS = 50

export type DemandPair = { a: string; b: string; clicks: number; impressions: number }
export type CappedPair = { a: string; b: string; slug: string; source: 'hub' | 'demand' }

export function rankDemandPairs(pairs: DemandPair[]): DemandPair[] {
  return [...pairs].sort((x, y) => y.clicks - x.clicks || y.impressions - x.impressions)
}

export function selectCappedComparePairs(opts: {
  hub: [string, string][]
  demand: DemandPair[]
  /** Both strains must pass (indexable). */
  isEligible: (slug: string) => boolean
  isVariantPair?: (a: string, b: string) => boolean
  cap?: number
}): CappedPair[] {
  const cap = opts.cap ?? MAX_INDEXED_COMPARE_PAIRS
  const seen = new Set<string>()
  const out: CappedPair[] = []
  const add = (a: string, b: string, source: CappedPair['source']) => {
    if (out.length >= cap || a === b) return
    const slug = canonicalCompareSlug(a, b)
    if (seen.has(slug)) return
    if (!opts.isEligible(a) || !opts.isEligible(b)) return
    if (source === 'demand' && opts.isVariantPair?.(a, b)) return
    seen.add(slug)
    const [left, right] = slug === `${a}-vs-${b}` ? [a, b] : [b, a]
    out.push({ a: left, b: right, slug, source })
  }
  for (const [a, b] of opts.hub) add(a, b, 'hub')
  for (const p of rankDemandPairs(opts.demand)) add(p.a, p.b, 'demand')
  return out
}
