import { getSupabase } from '@/lib/supabase'
import Link from 'next/link'
import CompareAnotherStrain from '@/components/CompareAnotherStrain'
import { COMPARISON_PAIRS } from '@/data/strainComparisonPairs'
import { canonicalCompareSlug, comparePath, hasCompareQuery, parseCompareQuery } from '@/lib/compareSlug'
import { getStrainCatalogSafe } from '@/lib/strainCatalog'
import { isIndexableCompareSlug } from '@/lib/compareRobots'
import { buildCompareTitle, buildCompareDescription } from '@/lib/compareSeoText'
import { CompareView, fetchComparePair } from './CompareView'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

const baseUrl = 'https://strainreport.com'

const baseMetadata: Metadata = {
  title: 'Cannabis Strain Comparison Tool | The Strain Report',
  description: 'Compare cannabis strains side by side. See THC, CBD, effects, terpenes, flowering time, yields, and growing difficulty for any two strains in our database.',
  openGraph: {
    title: 'Cannabis Strain Comparison Tool | The Strain Report',
    description: 'Compare any two cannabis strains side by side — THC, CBD, effects, terpenes, growing info, and more.',
    url: `${baseUrl}/strains/compare`,
    siteName: 'The Strain Report',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cannabis Strain Comparison Tool',
    description: 'Compare any two cannabis strains side by side.',
  },
  alternates: { canonical: `${baseUrl}/strains/compare` },
}

type SearchParams = Promise<{ a?: string | string[]; b?: string | string[] }>

/**
 * /strains/compare?a=<slug>&b=<slug> is the interactive-picker destination for
 * pairs that are NOT on the indexable allowlist. It renders the same comparison
 * as /strains/compare/<a>-vs-<b> but is noindex,nofollow with canonical
 * /strains/compare (proxy.ts sends the matching X-Robots-Tag header). Any a/b
 * param, valid or not, gets noindex so no query variant can be indexed.
 */
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams
  if (!hasCompareQuery(sp)) return baseMetadata
  const robots = { index: false, follow: false }
  const pair = parseCompareQuery(sp)
  const fetched = pair ? await fetchComparePair(pair[0], pair[1]) : null
  // Invalid/unknown pair: hub metadata (canonical /strains/compare) but never indexable.
  if (!fetched) return { ...baseMetadata, robots }
  const [a, b] = fetched
  const title = buildCompareTitle(a, b)
  const description = buildCompareDescription(a, b)
  return {
    title,
    description,
    openGraph: { title, description, url: `${baseUrl}/strains/compare`, siteName: 'The Strain Report', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
    alternates: { canonical: `${baseUrl}/strains/compare` },
    robots,
  }
}

export default async function CompareLandingPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const requested = hasCompareQuery(sp)
  const pair = parseCompareQuery(sp)
  const fetched = pair ? await fetchComparePair(pair[0], pair[1]) : null
  if (fetched) {
    const [a, b] = fetched
    // Allowlisted + non-thin pairs live at the clean path URL. Temporary (307)
    // because the allowlist is computed from the catalog and can change.
    if (isIndexableCompareSlug(canonicalCompareSlug(a.slug, b.slug), await getStrainCatalogSafe())) {
      redirect(comparePath(a.slug, b.slug))
    }
    return <CompareView a={a} b={b} />
  }
  let allSlugs: { slug: string; name: string; strain_type: string }[] = []
  try {
    const { data } = await getSupabase()
      .from('strains')
      .select('slug, name, strain_type')
      .eq('published', true)
      .order('name')
    allSlugs = (data as typeof allSlugs) ?? []
  } catch {
    // env unavailable
  }

  const lookup = new Map(allSlugs.map((s) => [s.slug, s]))
  const popularPairs = COMPARISON_PAIRS.map(([a, b]) => ({
    slugA: a,
    slugB: b,
    nameA: lookup.get(a)?.name ?? a,
    nameB: lookup.get(b)?.name ?? b,
    typeA: lookup.get(a)?.strain_type ?? null,
    typeB: lookup.get(b)?.strain_type ?? null,
  }))

  const TYPE_BADGE: Record<string, string> = {
    indica: 'bg-purple-100 text-purple-700',
    sativa: 'bg-green-100 text-green-700',
    hybrid: 'bg-orange-100 text-orange-600',
  }

  return (
    <div className="min-h-screen bg-[#f0f0f0]">
      <div className="px-4 sm:px-6 md:px-[160px] pt-10 pb-16">
        {/* Breadcrumb */}
        <nav className="text-sm text-gray-500 mb-6" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/" className="hover:text-leaf-700 no-underline">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/strains" className="hover:text-leaf-700 no-underline">Strains</Link></li>
            <li aria-hidden="true">/</li>
            <li><span className="text-gray-700 font-medium">Compare</span></li>
          </ol>
        </nav>

        <h1 className="font-serif text-4xl md:text-5xl text-gray-900 mb-3">
          Cannabis Strain Comparison Tool
        </h1>
        <p className="text-lg text-gray-600 leading-relaxed mb-10 max-w-3xl">
          Compare any two cannabis strains side by side. See how they differ in THC and CBD content,
          effects, terpene profile, flowering time, yields, and growing difficulty. Pick two strains
          below or jump into one of our popular comparisons.
        </p>

        {requested && (
          <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            We couldn&apos;t load that comparison. Pick two different strains below.
          </p>
        )}

        {/* Compare form */}
        <CompareAnotherStrain slugs={allSlugs.map(({ slug, name }) => ({ slug, name }))} />

        {/* Popular comparisons */}
        <div className="mt-16">
          <h2 className="font-serif text-2xl text-gray-900 mb-6">Popular Comparisons</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {popularPairs.map((p) => (
              <Link
                key={comparePath(p.slugA, p.slugB)}
                href={comparePath(p.slugA, p.slugB)}
                className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col gap-3 hover:border-[#2D5016]/30 hover:shadow-sm transition-all no-underline"
              >
                <p className="text-base font-medium text-gray-900">
                  {p.nameA} <span className="text-gray-400">vs</span> {p.nameB}
                </p>
                <div className="flex gap-2">
                  {p.typeA && (
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${TYPE_BADGE[p.typeA] ?? 'bg-gray-100 text-gray-600'}`}>
                      {p.typeA}
                    </span>
                  )}
                  {p.typeB && (
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${TYPE_BADGE[p.typeB] ?? 'bg-gray-100 text-gray-600'}`}>
                      {p.typeB}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
