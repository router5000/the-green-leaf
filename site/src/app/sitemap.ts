import { MetadataRoute } from 'next'
import { getSortedPostsData } from '@/lib/posts'
import { getStrainCatalogSafe, isIndexableStrain } from '@/lib/strainCatalog'
import { topicClusters, matchesCluster } from '@/app/topics/topicClusters'
import { getAllComparisonPairs } from '@/lib/strainComparisons'
import { contentDate, latestDate, strainContentUpdatedAt } from '@/lib/contentDates'
import { TERPENE_SLUGS } from '@/lib/terpenes'
import { statesData } from '@/data/statesData'

export const revalidate = 86400

const baseUrl = 'https://strainreport.com'

/**
 * lastmod policy: each URL carries the date its CONTENT last changed —
 * article frontmatter (last_updated / generated_at), the strain row's real
 * content-update time, or the git date of the data file behind the page.
 * Template/component changes and the build time never bump lastmod; when no
 * trustworthy date exists the entry simply has no lastmod.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = getSortedPostsData()
  const catalog = await getStrainCatalogSafe()

  const postDate = (p: (typeof posts)[number]) => latestDate(p.generated_at, p.last_updated)
  const latestPost = latestDate(...posts.map(postDate))
  const contentAtBySlug = new Map(catalog.map((s) => [s.slug, strainContentUpdatedAt(s)]))
  const latestStrain = latestDate(...contentAtBySlug.values())
  const latestStrainOfType = (t: string) =>
    latestDate(...catalog.filter((s) => s.strain_type === t).map((s) => contentAtBySlug.get(s.slug)))

  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: latestDate(latestPost, latestStrain), changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/articles`, lastModified: latestPost, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/strains`, lastModified: latestStrain, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/strains/indica`, lastModified: latestStrainOfType('indica'), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/strains/sativa`, lastModified: latestStrainOfType('sativa'), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/strains/hybrid`, lastModified: latestStrainOfType('hybrid'), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/strains/compare`, lastModified: contentDate('compareHub'), changeFrequency: 'weekly', priority: 0.6 },
    { url: `${baseUrl}/terpenes`, lastModified: contentDate('terpenes'), changeFrequency: 'monthly', priority: 0.7 },
    ...TERPENE_SLUGS.map((slug) => ({
      url: `${baseUrl}/terpenes/${slug}`,
      lastModified: contentDate('terpenes'),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    { url: `${baseUrl}/videos`, lastModified: latestPost, changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/topics`, lastModified: latestDate(latestPost, contentDate('topics')), changeFrequency: 'weekly', priority: 0.9 },
    // Topic hubs (hub-and-spoke into articles): newest article in the cluster.
    ...topicClusters.map((c) => ({
      url: `${baseUrl}/topics/${c.id}`,
      lastModified: latestDate(...posts.filter((p) => matchesCluster(p, c)).map(postDate), contentDate('topics')),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    { url: `${baseUrl}/strains/a-z`, lastModified: latestStrain, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/about`, lastModified: contentDate('about'), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/methodology`, lastModified: contentDate('methodology'), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/contact`, lastModified: contentDate('contact'), changeFrequency: 'yearly', priority: 0.4 },
    { url: `${baseUrl}/privacy-policy`, lastModified: contentDate('privacy'), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/terms-of-service`, lastModified: contentDate('terms'), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/affiliate-disclosure`, lastModified: contentDate('affiliate'), changeFrequency: 'yearly', priority: 0.3 },
  ]

  // Articles: frontmatter dates only (last_updated when newer than generated_at).
  const articlePages: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${baseUrl}/articles/${post.slug}`,
    lastModified: postDate(post),
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  // Strain pages — thin or unsourced profiles (noindex,follow) are excluded so the sitemap
  // only lists URLs we actually want indexed. Same timestamp as the visible
  // "Updated" label and JSON-LD dateModified; seed-only rows get no lastmod.
  const strainPages: MetadataRoute.Sitemap = catalog
    .filter(isIndexableStrain)
    .map((s) => ({
      url: `${baseUrl}/strains/${s.slug}`,
      lastModified: contentAtBySlug.get(s.slug) ?? undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))

  // Comparison pages: only the capped indexable set (~50: hub pairs, then pairs
  // with real search demand; both strains indexable — see getAllComparisonPairs).
  // lastmod = newer of the two strains' content dates.
  const indexableSlugs = new Set(catalog.filter(isIndexableStrain).map((s) => s.slug))
  const comparisonPages: MetadataRoute.Sitemap = getAllComparisonPairs(catalog)
    .filter((p) => catalog.length === 0 || (indexableSlugs.has(p.a) && indexableSlugs.has(p.b)))
    .map((p) => ({
      url: `${baseUrl}/strains/compare/${p.slug}`,
      lastModified: latestDate(contentAtBySlug.get(p.a), contentAtBySlug.get(p.b)),
      changeFrequency: 'monthly',
      priority: 0.5,
    }))

  // State pages: dated by the last git change to the state data files.
  const statesAt = contentDate('states')
  const statePages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/states`, lastModified: statesAt, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/states/compare`, lastModified: statesAt, changeFrequency: 'monthly', priority: 0.7 },
    ...statesData.map((s) => ({
      url: `${baseUrl}/states/${s.slug}`,
      lastModified: statesAt,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
  ]

  return [...staticPages, ...articlePages, ...strainPages, ...comparisonPages, ...statePages]
}
