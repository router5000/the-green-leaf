import { getSupabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { hasTerpeneHub } from '@/lib/terpenes'
import { findArticlesForStrain } from '@/lib/strainArticleLinks'
import RelatedArticlesForStrain from '@/components/RelatedArticlesForStrain'
import { formatPctRange } from '@/lib/formatRange'
import { strainContentUpdatedAt, formatContentDate } from '@/lib/contentDates'
import { hideUnsourced, SOURCES_DETAIL_EMBED, groupStrainCitations, type StrainSourceRow } from '@/lib/sourcedFields'
import StrainSources from '@/components/StrainSources'
import MedicalDisclaimer from '@/components/MedicalDisclaimer'
import NewsletterInline from '@/components/NewsletterInline'
import { neutralizeStrainCopy } from '@/lib/medicalClaims'
export { generateMetadata } from '@/lib/strainMetaDescription'

import { StrainCompareButton } from '@/components/CompareNav'
import {
  getStrainCatalog,
  getStrainCatalogSafe,
  getRelatedStrains,
  buildNameIndex,
  resolveStrainSlug,
} from '@/lib/strainCatalog'
import { getComparisonPairsForStrain, getPopularStrains } from '@/lib/strainComparisons'
import PopularStrainsBlock from '@/components/PopularStrainsBlock'
import { getStrainAliases, getStrainAlternateNames } from '@/lib/strainAliases'

// ISR: profiles are pre-rendered from the catalog and refreshed daily.
// Unknown/new slugs still render on demand (dynamicParams defaults to true).
export const revalidate = 86400

export async function generateStaticParams() {
  try {
    const catalog = await getStrainCatalog()
    return catalog.map((s) => ({ slug: s.slug }))
  } catch {
    // Supabase env unavailable at build: render everything on demand instead.
    return []
  }
}

const baseUrl = 'https://strainreport.com'

const TYPE_BADGE: Record<string, string> = {
  indica: 'bg-purple-100 text-purple-700',
  sativa: 'bg-green-100 text-green-700',
  hybrid: 'bg-orange-100 text-orange-600',
}

const EFFECT_TYPE_LABEL: Record<string, string> = {
  positive: 'Positive Effects',
  // Not "Medical Benefits": these are consumer reports, not cited medical findings.
  medical:  'Wellness uses consumers report (not medical advice)',
  negative: 'Side Effects',
}

const EFFECT_TYPE_STYLE: Record<string, string> = {
  positive: 'bg-green-50 text-green-700 border-green-200',
  medical:  'bg-blue-50 text-blue-700 border-blue-200',
  negative: 'bg-red-50 text-red-600 border-red-200',
}

const DIFFICULTY_BADGE: Record<string, string> = {
  easy:       'bg-green-100 text-green-700',
  moderate:   'bg-amber-100 text-amber-700',
  difficult:  'bg-red-100 text-red-600',
}

// ── Types ──────────────────────────────────────────────────────────────────

type StrainSeo = { meta_title: string | null; meta_description: string | null }
type Effect    = { id: string; effect_name: string; effect_type: string; intensity: number | null }
type Terpene   = { id: string; terpene_name: string; percentage: number | null }
type Genetic   = { id: string; parent_strain_name: string; parent_type: string }

type Strain = {
  id: string
  name: string
  slug: string
  aka: string[] | null
  strain_type: string
  thc_min: number | null
  thc_max: number | null
  cbd_min: number | null
  cbd_max: number | null
  description: string | null
  short_description: string | null
  flavors: string[] | null
  aromas: string[] | null
  colors: string[] | null
  difficulty: string | null
  flowering_time_days: number | null
  yield_indoor: string | null
  yield_outdoor: string | null
  height_indoor: string | null
  height_outdoor: string | null
  origin_country: string | null
  created_at: string | null
  updated_at: string | null
  strain_seo: StrainSeo[]
  effects: Effect[]
  terpenes: Terpene[]
  genetics: Genetic[]
  strain_sources?: StrainSourceRow[] | null
}

// ── Page ───────────────────────────────────────────────────────────────────

export default async function StrainDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  let strain: unknown = null
  try {
    const result = await getSupabase()
      .from('strains')
      .select(`
        *,
        strain_seo(*),
        effects(*),
        terpenes(*),
        genetics(*),
        ${SOURCES_DETAIL_EMBED}
      `)
      .eq('slug', slug)
      .eq('published', true)
      .single()
    strain = result.data
  } catch {
    // env vars unavailable during static build
  }

  if (!strain) notFound()

  // Uncited medical-use sentences are dropped from the copy (see medicalClaims.ts).
  const s = neutralizeStrainCopy(hideUnsourced(strain as unknown as Strain))
  const contentUpdatedAt = strainContentUpdatedAt(s)
  const citations = groupStrainCitations(s.strain_sources)
  const relatedArticles = findArticlesForStrain(s.slug)
  const catalog = await getStrainCatalogSafe()
  const nameIndex = buildNameIndex(catalog)
  const catalogSelf = catalog.find((c) => c.slug === s.slug)
  const relatedStrains = catalogSelf ? getRelatedStrains(catalogSelf, catalog) : []
  const nameBySlug = new Map(catalog.map((c) => [c.slug, c.name]))
  const comparePairs = getComparisonPairsForStrain(s.slug, catalog)
    .map((p) => {
      const other = p.a === s.slug ? p.b : p.a
      return { href: `/strains/compare/${p.slug}`, otherName: nameBySlug.get(other) }
    })
    .filter((p): p is { href: string; otherName: string } => !!p.otherName)
  const relatedSlugs = new Set(relatedStrains.map((r) => r.slug))
  const popularStrains = getPopularStrains(catalog)
    .filter((p) => p.slug !== s.slug && !relatedSlugs.has(p.slug))
    .slice(0, 8)
  const effectsByType = (s.effects ?? []).reduce<Record<string, Effect[]>>((acc, e) => {
    ;(acc[e.effect_type] ??= []).push(e)
    return acc
  }, {})
  const maxTerpene = Math.max(...(s.terpenes ?? []).map((t) => t.percentage ?? 0), 0.01)

  // ── JSON-LD schemas ─────────────────────────────────────────────────────

  const productProps: { name: string; value: string }[] = []
  if (s.thc_min != null && s.thc_max != null) productProps.push({ name: 'THC', value: formatPctRange(s.thc_min, s.thc_max, { sep: '-' })! })
  if (s.cbd_min != null && s.cbd_max != null) productProps.push({ name: 'CBD', value: formatPctRange(s.cbd_min, s.cbd_max, { sep: '-' })! })
  if (s.flowering_time_days)                  productProps.push({ name: 'Flowering Time', value: `${s.flowering_time_days} days` })
  if (s.difficulty)                           productProps.push({ name: 'Difficulty', value: s.difficulty })
  if (s.origin_country)                       productProps.push({ name: 'Origin', value: s.origin_country })

  // Visible "Also known as" list: database aka plus sourced extras (strainAliases.ts).
  const aliases = getStrainAliases({ slug: s.slug, name: s.name, aka: s.aka })
  const alternateNames = getStrainAlternateNames({ slug: s.slug, name: s.name, aka: s.aka })

  // The page is an ItemPage about one strain, described as a schema.org Thing
  // (a strain is not a Product for sale, and Thing has no additionalProperty, so
  // the reported THC/CBD/grow values shown on the page go in
  // disambiguatingDescription). citation lists the Sources block URLs.
  const pageUrl = `${baseUrl}/strains/${s.slug}`
  const strainDescription = s.short_description ?? s.description ?? `${s.name} cannabis strain profile`
  // dateModified: real content-change time, else the publish date (a page that
  // has not changed since it was published was last modified when published).
  const dateModified = contentUpdatedAt ?? s.created_at ?? null
  const strainSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemPage',
    '@id': pageUrl,
    url: pageUrl,
    name: `${s.name} strain profile`,
    description: strainDescription,
    inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', name: 'The Strain Report', url: baseUrl },
    publisher: { '@type': 'Organization', name: 'The Strain Report', url: baseUrl },
    ...(s.created_at ? { datePublished: s.created_at } : {}),
    ...(dateModified ? { dateModified } : {}),
    about: {
      '@type': 'Thing',
      name: s.name,
      ...(alternateNames.length ? { alternateName: alternateNames } : {}),
      description: strainDescription,
      ...(productProps.length
        ? { disambiguatingDescription: productProps.map((p) => `${p.name}: ${p.value}`).join('; ') }
        : {}),
    },
    ...(citations.length
      ? { citation: citations.map((c) => ({ '@type': 'CreativeWork', name: c.name, url: c.url })) }
      : {}),
    breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
  }

  // No FAQPage JSON-LD: the old Q&As were templated and not shown on the page,
  // which Google's structured-data guidelines don't allow.

  const typeLabel = s.strain_type.charAt(0).toUpperCase() + s.strain_type.slice(1)
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    '@id': `${pageUrl}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home',                  item: baseUrl },
      { '@type': 'ListItem', position: 2, name: 'Strains',               item: `${baseUrl}/strains` },
      { '@type': 'ListItem', position: 3, name: `${typeLabel} Strains`,  item: `${baseUrl}/strains/${s.strain_type}` },
      { '@type': 'ListItem', position: 4, name: s.name },
    ],
  }

  return (
    <div className="min-h-screen bg-[#f0f0f0]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(strainSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />

      <div className="px-4 sm:px-6 md:px-[160px] pt-10 pb-16">

        {/* Breadcrumb */}
        <nav className="text-sm text-gray-500 mb-6" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/" className="hover:text-leaf-700 no-underline">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/strains" className="hover:text-leaf-700 no-underline">Strains</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href={`/strains/${s.strain_type}`} className="hover:text-leaf-700 no-underline capitalize">{typeLabel} Strains</Link></li>
            <li aria-hidden="true">/</li>
            <li><span className="text-gray-700 font-medium">{s.name}</span></li>
          </ol>
        </nav>

        {/* Hero */}
        <div className="flex flex-wrap items-start gap-3 mb-2">
          <h1 className="font-serif text-4xl md:text-5xl text-gray-900">{s.name}</h1>
          <span className={`mt-2 text-sm font-medium px-3 py-1 rounded-full capitalize ${TYPE_BADGE[s.strain_type] ?? 'bg-gray-100 text-gray-600'}`}>
            {s.strain_type}
          </span>
        </div>

        {aliases.length > 0 && (
          <p className="text-sm text-gray-400 mb-4">Also known as: {aliases.join(', ')}</p>
        )}

        {/* THC / CBD pills */}
        <div className="flex flex-wrap gap-3 mb-6">
          {s.thc_min != null && s.thc_max != null && (
            <StatPill label="THC" value={formatPctRange(s.thc_min, s.thc_max)!} />
          )}
          {s.cbd_min != null && s.cbd_max != null && (
            <StatPill label="CBD" value={formatPctRange(s.cbd_min, s.cbd_max)!} />
          )}
          {s.origin_country && (
            <StatPill label="Origin" value={s.origin_country} />
          )}
          {s.thc_min != null && s.thc_max != null && (
            <Link href="/methodology#thc-ranges" className="self-center text-xs text-leaf-700 hover:text-leaf-800">
              How we report THC ranges
            </Link>
          )}
        </div>

        {/* Compare with another strain (button: no crawlable ?compare= URL) */}
        <div className="mb-6">
          <StrainCompareButton slug={s.slug} />
        </div>

        {contentUpdatedAt && (
          <p className="text-sm text-gray-500 mb-3">
            Updated{' '}
            <time dateTime={contentUpdatedAt}>
              {formatContentDate(contentUpdatedAt)}
            </time>
          </p>
        )}

        {s.short_description && (
          <p className="text-lg text-gray-600 leading-relaxed mb-10 max-w-3xl">{s.short_description}</p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main column */}
          <div className="lg:col-span-2 flex flex-col gap-8">

            {/* Overview */}
            {s.description && (
              <Section title="Overview">
                <p className="text-gray-600 leading-relaxed whitespace-pre-line">{s.description}</p>
              </Section>
            )}

            {/* Editorial guides that cover this strain */}
            <RelatedArticlesForStrain strainName={s.name} articles={relatedArticles} />

            {/* Effects */}
            {s.effects && s.effects.length > 0 && (
              <Section title="Effects">
                <p className="text-sm text-gray-500 mb-4">
                  Effects are what consumers and published strain references commonly report, not clinical
                  findings, and they vary from person to person.{' '}
                  <Link href="/methodology#effects" className="text-leaf-700 hover:text-leaf-800">How we compile effects</Link>
                </p>
                <div className="flex flex-col gap-5">
                  {(['positive', 'medical', 'negative'] as const).map((type) => {
                    const group = effectsByType[type]
                    if (!group?.length) return null
                    return (
                      <div key={type}>
                        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                          {EFFECT_TYPE_LABEL[type]}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {group.map((e) => (
                            <span
                              key={e.id}
                              className={`text-sm px-3 py-1.5 rounded-full border capitalize font-medium ${EFFECT_TYPE_STYLE[type]}`}
                            >
                              {e.effect_name}
                              {e.intensity != null && (
                                <span className="ml-1.5 opacity-60 text-xs">{'●'.repeat(e.intensity)}{'○'.repeat(5 - e.intensity)}</span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Section>
            )}

            {/* Terpenes */}
            {s.terpenes && s.terpenes.length > 0 && (
              <Section title="Terpenes">
                <div className="flex flex-col gap-3">
                  {s.terpenes.map((t) => {
                    const terpeneSlug = t.terpene_name.toLowerCase()
                    const hasHub = hasTerpeneHub(terpeneSlug)
                    return (
                      <div key={t.id}>
                        <div className="flex justify-between text-sm mb-1 gap-3 flex-wrap">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="text-gray-700 capitalize font-medium">{t.terpene_name}</span>
                            {hasHub && (
                              <Link
                                href={`/terpenes/${terpeneSlug}`}
                                className="text-xs font-medium text-[#2D5016] hover:text-[#3a6b1e] no-underline inline-flex items-center gap-0.5 transition-colors"
                              >
                                Learn about {t.terpene_name} <span aria-hidden="true">→</span>
                              </Link>
                            )}
                          </div>
                          {t.percentage != null && (
                            <span className="text-gray-400">{t.percentage.toFixed(2)}%</span>
                          )}
                        </div>
                        {t.percentage != null && (
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#2D5016] rounded-full"
                              style={{ width: `${Math.min((t.percentage / maxTerpene) * 100, 100)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </Section>
            )}

            {/* Genetics */}
            {s.genetics && s.genetics.length > 0 && (
              <Section title="Genetics">
                <div className="flex flex-wrap gap-3">
                  {s.genetics.map((g) => (
                    <div key={g.id} className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 text-sm">
                      <p className="text-xs text-gray-400 capitalize mb-0.5">{g.parent_type}</p>
                      {(() => {
                        const parentSlug = resolveStrainSlug(g.parent_strain_name, nameIndex)
                        return parentSlug && parentSlug !== s.slug ? (
                          <Link href={`/strains/${parentSlug}`} className="text-leaf-700 hover:text-leaf-800 font-medium underline-offset-2 hover:underline">
                            {g.parent_strain_name}
                          </Link>
                        ) : (
                          <p className="text-gray-800 font-medium">{g.parent_strain_name}</p>
                        )
                      })()}
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Citations from strain_sources (renders nothing when there are none) */}
            <StrainSources strainName={s.name} citations={citations} />

            <MedicalDisclaimer />

            {/* Inline newsletter + one next step (a guide that covers this strain, else how the data is compiled) */}
            <NewsletterInline
              source="strain_inline"
              nextStep={
                relatedArticles[0]
                  ? { href: `/articles/${relatedArticles[0].slug}`, label: relatedArticles[0].title, lead: 'Read next:' }
                  : { href: '/methodology', label: 'How we compile strain data', lead: 'Next:' }
              }
            />

            {/* Related strains (internal links between profiles) */}
            {relatedStrains.length > 0 && (
              <Section title={`Strains similar to ${s.name}`}>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {relatedStrains.map((r) => (
                    <li key={r.slug}>
                      <Link
                        href={`/strains/${r.slug}`}
                        className="flex items-center justify-between gap-3 bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 text-sm hover:border-leaf-300 no-underline transition-colors"
                      >
                        <span className="text-gray-800 font-medium">{r.name}</span>
                        <span className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full capitalize ${TYPE_BADGE[r.strain_type] ?? 'bg-gray-100 text-gray-600'}`}>
                          {r.strain_type}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm">
                  <Link href={`/strains/${s.strain_type}`} className="text-leaf-700 hover:text-leaf-800">More {s.strain_type} strains →</Link>
                  <span className="text-gray-300 mx-2">·</span>
                  <Link href="/strains/a-z" className="text-leaf-700 hover:text-leaf-800">All strains A–Z →</Link>
                </p>
              </Section>
            )}

            {/* Comparisons (crawlable links to this strain's compare pages) */}
            {comparePairs.length > 0 && (
              <Section title={`Compare ${s.name}`}>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {comparePairs.map((p) => (
                    <li key={p.href}>
                      <Link
                        href={p.href}
                        className="block bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 text-sm text-gray-800 font-medium hover:border-leaf-300 no-underline transition-colors"
                      >
                        {s.name} vs {p.otherName}
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm">
                  <Link href="/strains/compare" className="text-leaf-700 hover:text-leaf-800">All strain comparisons →</Link>
                </p>
              </Section>
            )}

            {/* Popular strains + hubs */}
            {popularStrains.length > 0 && (
              <PopularStrainsBlock strains={popularStrains} title="Popular strains" />
            )}
          </div>

          {/* Sidebar — Growing Info */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl border border-gray-200 p-6 sticky top-20">
              <h2 className="font-serif text-xl text-gray-900 mb-5">Growing Info</h2>
              <div className="flex flex-col gap-4">
                {s.difficulty && (
                  <GrowStat label="Difficulty">
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${DIFFICULTY_BADGE[s.difficulty] ?? 'bg-gray-100 text-gray-600'}`}>
                      {s.difficulty}
                    </span>
                  </GrowStat>
                )}
                {s.flowering_time_days && (
                  <GrowStat label="Flowering Time" value={`${s.flowering_time_days} days`} />
                )}
                {s.yield_indoor && (
                  <GrowStat label="Yield (Indoor)" value={s.yield_indoor} />
                )}
                {s.yield_outdoor && (
                  <GrowStat label="Yield (Outdoor)" value={s.yield_outdoor} />
                )}
                {s.height_indoor && (
                  <GrowStat label="Height (Indoor)" value={s.height_indoor} />
                )}
                {s.height_outdoor && (
                  <GrowStat label="Height (Outdoor)" value={s.height_outdoor} />
                )}
                {s.flavors && s.flavors.length > 0 && (
                  <GrowStat label="Flavors">
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {s.flavors.map((f) => (
                        <span key={f} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full capitalize">{f}</span>
                      ))}
                    </div>
                  </GrowStat>
                )}
                {s.aromas && s.aromas.length > 0 && (
                  <GrowStat label="Aromas">
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {s.aromas.map((a) => (
                        <span key={a} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full capitalize">{a}</span>
                      ))}
                    </div>
                  </GrowStat>
                )}
                {s.colors && s.colors.length > 0 && (
                  <GrowStat label="Colors">
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {s.colors.map((c) => (
                        <span key={c} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full capitalize">{c}</span>
                      ))}
                    </div>
                  </GrowStat>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Shared sub-components ──────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h2 className="font-serif text-xl text-gray-900 mb-4">{title}</h2>
      {children}
    </div>
  )
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-4 py-2 text-sm">
      <span className="text-gray-400 mr-1.5">{label}</span>
      <span className="font-semibold text-gray-800">{value}</span>
    </div>
  )
}

function GrowStat({ label, value, children }: { label: string; value?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-xs text-gray-400 uppercase tracking-wide">{label}</p>
      {value && <p className="text-sm text-gray-700 font-medium">{value}</p>}
      {children}
    </div>
  )
}
