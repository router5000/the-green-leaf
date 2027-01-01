import { getStrainCatalogSafe, isNoindexStrain, type CatalogStrain } from '@/lib/strainCatalog'

/**
 * Header-side check for /strains/<slug> (proxy.ts X-Robots-Tag). True only when
 * the slug is a published profile we positively know is noindex (thin or
 * unsourced). Fails open (false) when the catalog is unavailable or slow, and
 * for any path that is not a catalog slug (hubs such as /strains/indica).
 */
export async function isNoindexStrainSlug(slug: string, timeoutMs = 2500): Promise<boolean> {
  const catalog = await Promise.race([
    getStrainCatalogSafe(),
    new Promise<CatalogStrain[]>((resolve) => setTimeout(() => resolve([]), timeoutMs)),
  ])
  const s = catalog.find((c) => c.slug === slug)
  return !!s && isNoindexStrain(s)
}
