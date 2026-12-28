import { getStrainCatalogSafe, isThinStrain, type CatalogStrain } from '@/lib/strainCatalog'
import { getAllComparisonPairs } from '@/lib/strainComparisons'
import { shouldIndexCompareSlug } from '@/lib/compareIndex'
import { canonicalizeCompareSlug } from '@/lib/compareSlug'

/**
 * Single index decision for /strains/compare/<a>-vs-<b>, used by the page's
 * <meta robots> (generateMetadata) and by proxy.ts for the X-Robots-Tag header
 * so the two always agree. True only for canonical, allowlisted, non-thin pairs.
 */
export function isIndexableCompareSlug(slug: string, catalog: CatalogStrain[]): boolean {
  const allowed = getAllComparisonPairs(catalog).map((p) => p.slug)
  const thin = catalog.filter(isThinStrain).map((s) => s.slug)
  return shouldIndexCompareSlug(slug, allowed, thin)
}

/** Header-side check. Returns true only when we positively know the pair is NOT
 *  indexable. Fails open (false) when the catalog is unavailable or slow, so a
 *  Supabase outage can never put a noindex header on an allowlisted page. */
export async function isNoindexCompareSlug(slug: string, timeoutMs = 2500): Promise<boolean> {
  const catalog = await Promise.race([
    getStrainCatalogSafe(),
    new Promise<CatalogStrain[]>((resolve) => setTimeout(() => resolve([]), timeoutMs)),
  ])
  if (catalog.length === 0) return false
  return !isIndexableCompareSlug(slug, catalog)
}

/**
 * Phase 2 hard drop: true only when we positively know the pair is NOT on the
 * allowlist, so /strains/compare/<a>-vs-<b> should answer 410 Gone. Checked on
 * the canonical (alphabetical) form, so a reverse-order non-allowlisted URL is
 * dropped directly instead of 301-ing into a 410. Allowlisted pairs (including
 * allowlisted pairs with a thin strain, which stay 200 + noindex) return false.
 * Fails open (false) when the catalog is unavailable or slow, so an outage can never 410 a real allowlisted page.
 */
export async function isDroppedCompareSlug(slug: string, timeoutMs = 2500): Promise<boolean> {
  const canonical = canonicalizeCompareSlug(slug)
  if (!canonical) return false
  const catalog = await Promise.race([
    getStrainCatalogSafe(),
    new Promise<CatalogStrain[]>((resolve) => setTimeout(() => resolve([]), timeoutMs)),
  ])
  if (catalog.length === 0) return false
  return !getAllComparisonPairs(catalog).some((p) => p.slug === canonical)
}

