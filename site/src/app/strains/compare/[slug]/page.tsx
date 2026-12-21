import { notFound, permanentRedirect } from 'next/navigation'
import type { Metadata } from 'next'
import { parseCompareSlug, canonicalizeCompareSlug } from '@/lib/compareSlug'
import { getStrainCatalogSafe } from '@/lib/strainCatalog'
import { isIndexableCompareSlug } from '@/lib/compareRobots'
import { buildCompareTitle, buildCompareDescription } from '@/lib/compareSeoText'
import { CompareView, fetchComparePair } from '../CompareView'

export const dynamic = 'force-dynamic'

const baseUrl = 'https://strainreport.com'

// ── Metadata ───────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const pair = parseCompareSlug(slug)
  if (!pair) return {}
  const canonical = canonicalizeCompareSlug(slug)
  if (canonical && canonical !== slug) {
    permanentRedirect(`${baseUrl}/strains/compare/${canonical}`)
  }
  const fetched = await fetchComparePair(pair[0], pair[1])
  if (!fetched) return {}
  const [a, b] = fetched
  // Facts come straight from the two strain rows (type, THC range, two-parent
  // lineage, top terpene when its percentage is sourced); see compareSeoText.ts.
  const title = buildCompareTitle(a, b)
  const description = buildCompareDescription(a, b)
  const url = `${baseUrl}/strains/compare/${canonical ?? slug}`

  // Temporary gate: index only allowlisted, non-thin pairs. A pair becomes
  // indexable automatically once a thin strain is fleshed out and/or the
  // pair is added to the allowlist. Pages stay 200 for visitors.
  const catalog = await getStrainCatalogSafe()
  const indexable = isIndexableCompareSlug(canonical ?? slug, catalog)

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url,
      siteName: 'The Strain Report',
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title, description },
    alternates: { canonical: url },
    robots: { index: indexable, follow: true },
  }
}

// ── Page ───────────────────────────────────────────────────────────────────

export default async function CompareStrainsPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const pair = parseCompareSlug(slug)
  if (!pair) notFound()
  const canonical = canonicalizeCompareSlug(slug)
  if (canonical && canonical !== slug) {
    permanentRedirect(`/strains/compare/${canonical}`)
  }

  const fetched = await fetchComparePair(pair[0], pair[1])
  if (!fetched) notFound()
  const [a, b] = fetched
  return <CompareView a={a} b={b} />
}
