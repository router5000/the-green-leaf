import { getStrainCatalogSafe, isNoindexStrain, type CatalogStrain } from '@/lib/strainCatalog'
import { getAllComparisonPairs } from '@/lib/strainComparisons'
import { shouldIndexCompareSlug } from '@/lib/compareIndex'

/**
 * Single index decision for /strains/compare/<a>-vs-<b>, used by the page's
 * <meta robots> (generateMetadata) and by proxy.ts for the X-Robots-Tag header
 * so the two always agree. True only for canonical pairs in the capped set whose
 * strains are both indexable (not thin, and sourced).
 */
export function isIndexableCompareSlug(slug: string, catalog: CatalogStrain[]): boolean {
  const allowed = getAllComparisonPairs(catalog).map((p) => p.slug)
  const thin = catalog.filter(isNoindexStrain).map((s) => s.slug)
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
