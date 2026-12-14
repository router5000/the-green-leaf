import { getSupabase } from '@/lib/supabase'
import { notFound, permanentRedirect } from 'next/navigation'
import Link from 'next/link'
import CompareAnotherStrain from '@/components/CompareAnotherStrain'
import type { Metadata } from 'next'
import { formatPctRange } from '@/lib/formatRange'
import { hideUnsourced, SOURCES_EMBED } from '@/lib/sourcedFields'
import { parseCompareSlug, canonicalizeCompareSlug } from '@/lib/compareSlug'
import { getStrainCatalogSafe, isThinStrain } from '@/lib/strainCatalog'
import { getAllComparisonPairs, getComparisonPairsForStrain } from '@/lib/strainComparisons'
import { shouldIndexCompareSlug } from '@/lib/compareIndex'
import { buildCompareTitle, buildCompareDescription } from '@/lib/compareSeoText'
import { keyDifferences, compareFaq, parentNames, higher } from '@/lib/compareSummary'
import { findArticlesForStrain } from '@/lib/strainArticleLinks'

export const dynamic = 'force-dynamic'

const baseUrl = 'https://strainreport.com'

const TYPE_BADGE: Record<string, string> = {
  indica: 'bg-purple-100 text-purple-700',
  sativa: 'bg-green-100 text-green-700',
  hybrid: 'bg-orange-100 text-orange-600',
}

const TYPE_ACCENT: Record<string, string> = {
  indica: 'border-t-purple-400',
  sativa: 'border-t-green-500',
  hybrid: 'border-t-orange-400',
}

const DIFFICULTY_BADGE: Record<string, string> = {
  easy:      'bg-green-100 text-green-700',
  moderate:  'bg-amber-100 text-amber-700',
  difficult: 'bg-red-100 text-red-600',
}

// ── Types ──────────────────────────────────────────────────────────────────

type Effect  = { id: string; effect_name: string; effect_type: string; intensity: number | null }
type Terpene = { id: string; terpene_name: string; percentage: number | null }

type Strain = {
  id: string
  name: string
  slug: string
  strain_type: string
  thc_min: number | null
  thc_max: number | null
  cbd_min: number | null
  cbd_max: number | null
  description: string | null
  short_description: string | null
  flavors: string[] | null
  difficulty: string | null
  flowering_time_days: number | null
  yield_indoor: string | null
  yield_outdoor: string | null
  effects: Effect[]
  terpenes: Terpene[]
  genetics?: { parent_strain_name: string; parent_type: string | null }[] | null
}

// ── Helpers ────────────────────────────────────────────────────────────────

function parseYieldMax(s: string | null): number | null {
  if (!s) return null
  const range = s.match(/(\d+)\s*[-–]\s*(\d+)/)
  if (range) return Number(range[2])
  const single = s.match(/(\d+)/)
  return single ? Number(single[1]) : null
}

function topEffects(effects: Effect[], n = 3): Effect[] {
  return effects
    .filter((e) => e.effect_type === 'positive' || e.effect_type === 'medical')
    .sort((a, b) => (b.intensity ?? 0) - (a.intensity ?? 0))
    .slice(0, n)
}

function topTerpenes(terpenes: Terpene[], n = 3): Terpene[] {
  return [...terpenes]
    .sort((a, b) => (b.percentage ?? 0) - (a.percentage ?? 0))
    .slice(0, n)
}

async function fetchPair(slugA: string, slugB: string): Promise<[Strain, Strain] | null> {
  try {
    const { data } = await getSupabase()
      .from('strains')
      .select('id, name, slug, strain_type, thc_min, thc_max, cbd_min, cbd_max, description, short_description, flavors, difficulty, flowering_time_days, yield_indoor, yield_outdoor, effects(*), terpenes(*), genetics(parent_strain_name, parent_type), ' + SOURCES_EMBED)
      .in('slug', [slugA, slugB])
      .eq('published', true)
    if (!data || data.length !== 2) return null
    const items = (data as unknown as Strain[]).map(hideUnsourced)
    const a = items.find((s) => s.slug === slugA)
    const b = items.find((s) => s.slug === slugB)
    if (!a || !b) return null
    return [a, b]
  } catch {
    return null
  }
}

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
  const fetched = await fetchPair(pair[0], pair[1])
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
  const allowed = getAllComparisonPairs(catalog).map((p) => p.slug)
  const thin = catalog.filter(isThinStrain).map((s) => s.slug)
  const indexable = shouldIndexCompareSlug(canonical ?? slug, allowed, thin)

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

  const fetched = await fetchPair(pair[0], pair[1])
  if (!fetched) notFound()
  const [a, b] = fetched
  const pageSlug = canonical ?? slug

  // Catalog (memoized) powers the picker and the related-comparison links.
  const catalog = await getStrainCatalogSafe()
  const allSlugs = catalog
    .map((s) => ({ slug: s.slug, name: s.name }))
    .sort((x, y) => x.name.localeCompare(y.name))
  const nameBySlug = new Map(catalog.map((c) => [c.slug, c.name]))
  const relatedFor = (s: Strain) =>
    getComparisonPairsForStrain(s.slug, catalog)
      .filter((p) => p.slug !== pageSlug)
      .map((p) => ({ href: `/strains/compare/${p.slug}`, other: nameBySlug.get(p.a === s.slug ? p.b : p.a) }))
      .filter((p): p is { href: string; other: string } => !!p.other)
      .slice(0, 6)
  const relatedA = relatedFor(a)
  const relatedB = relatedFor(b)

  const differences = keyDifferences(a, b)
  const faq = compareFaq(a, b)

  // JSON-LD (FAQ text is the same text rendered below)
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home',    item: baseUrl },
      { '@type': 'ListItem', position: 2, name: 'Strains', item: `${baseUrl}/strains` },
      { '@type': 'ListItem', position: 3, name: 'Compare', item: `${baseUrl}/strains/compare` },
      { '@type': 'ListItem', position: 4, name: `${a.name} vs ${b.name}` },
    ],
  }

  return (
    <div className="min-h-screen bg-[#f0f0f0]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(buildStrainSchema(a)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(buildStrainSchema(b)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />

      <div className="px-4 sm:px-6 md:px-[160px] pt-10 pb-16">
        {/* Breadcrumb */}
        <nav className="text-sm text-gray-500 mb-6" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/" className="hover:text-leaf-700 no-underline">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/strains" className="hover:text-leaf-700 no-underline">Strains</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/strains/compare" className="hover:text-leaf-700 no-underline">Compare</Link></li>
            <li aria-hidden="true">/</li>
            <li><span className="text-gray-700 font-medium" aria-current="page">{a.name} vs {b.name}</span></li>
          </ol>
        </nav>

        <h1 className="font-serif text-4xl md:text-5xl text-gray-900 mb-2">
          {a.name} <span className="text-gray-400">vs</span> {b.name}
        </h1>
        <p className="text-gray-500 mb-8">
          How these two strains compare on type, THC, reported effects, terpenes and flavor.
        </p>

        {/* Strain cards */}
        <div className="grid md:grid-cols-2 gap-4 mb-6">
          <StrainCard s={a} strongerThc={higher(a.thc_max, b.thc_max) === 'a'} article={findArticlesForStrain(a.slug)[0]} />
          <StrainCard s={b} strongerThc={higher(a.thc_max, b.thc_max) === 'b'} article={findArticlesForStrain(b.slug)[0]} />
        </div>

        {/* Key differences */}
        {differences.length > 0 && (
          <section className="bg-white rounded-xl border border-gray-200 p-6 mb-6" aria-labelledby="key-diff">
            <h2 id="key-diff" className="font-serif text-2xl text-gray-900 mb-4">Key differences</h2>
            <ul className="space-y-2.5">
              {differences.map((d) => (
                <li key={d} className="flex gap-3 text-gray-700 leading-relaxed">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-leaf-600" />
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Side-by-side table */}
        <section className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-6" aria-labelledby="side-by-side">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 pt-6 pb-4">
            <h2 id="side-by-side" className="font-serif text-2xl text-gray-900">Side by side</h2>
            <p className="text-xs text-gray-500">
              <span className="text-green-700" aria-hidden="true">●</span> marks the higher reported value
            </p>
          </div>
          <CompareTable a={a} b={b} />
        </section>

        {/* FAQ (same text as the FAQPage JSON-LD) */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 mb-6" aria-labelledby="faq">
          <h2 id="faq" className="font-serif text-2xl text-gray-900 mb-4">Common questions</h2>
          <div className="divide-y divide-gray-100">
            {faq.map((f) => (
              <div key={f.q} className="py-4 first:pt-0 last:pb-0">
                <h3 className="font-semibold text-gray-900 mb-1">{f.q}</h3>
                <p className="text-gray-700 leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related comparisons (only pairs from the shared list, so every link is in the sitemap) */}
        {(relatedA.length > 0 || relatedB.length > 0) && (
          <section className="bg-white rounded-xl border border-gray-200 p-6" aria-labelledby="more-compares">
            <h2 id="more-compares" className="font-serif text-2xl text-gray-900 mb-4">More comparisons</h2>
            <div className="grid md:grid-cols-2 gap-6">
              {[{ s: a, links: relatedA }, { s: b, links: relatedB }].filter((g) => g.links.length).map((g) => (
                <div key={g.s.slug}>
                  <h3 className="text-xs uppercase tracking-wide text-gray-500 mb-3">{g.s.name} vs…</h3>
                  <ul className="flex flex-wrap gap-2">
                    {g.links.map((l) => (
                      <li key={l.href}>
                        <Link
                          href={l.href}
                          className="inline-block bg-gray-50 border border-gray-200 rounded-full px-3.5 py-1.5 text-sm text-gray-800 hover:border-leaf-300 no-underline transition-colors"
                        >
                          {l.other}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm">
              <Link href="/strains/compare" className="text-leaf-700 hover:text-leaf-800">All strain comparisons →</Link>
            </p>
          </section>
        )}

        {/* Compare another strain */}
        <CompareAnotherStrain
          slugs={allSlugs}
          currentSlugA={a.slug}
          currentSlugB={b.slug}
        />
      </div>
    </div>
  )
}

// ── Strain card ────────────────────────────────────────────────────────────

function StrainCard({ s, strongerThc, article }: { s: Strain; strongerThc: boolean; article?: { slug: string; title: string } }) {
  const thc = formatPctRange(s.thc_min, s.thc_max)
  const parents = parentNames(s)
  const blurb = s.short_description ?? null
  return (
    <div className={`bg-white rounded-xl border border-gray-200 border-t-4 ${TYPE_ACCENT[s.strain_type] ?? 'border-t-gray-300'} p-6 flex flex-col`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <TypeBadge type={s.strain_type} />
        {thc && (
          <span className={`text-sm ${strongerThc ? 'font-semibold text-green-700' : 'text-gray-600'}`}>
            THC {thc}{strongerThc && <span className="sr-only"> (higher)</span>}
          </span>
        )}
      </div>
      <h2 className="font-serif text-2xl text-gray-900 mb-1">
        <Link href={`/strains/${s.slug}`} className="hover:text-leaf-700 no-underline">{s.name}</Link>
      </h2>
      {parents.length > 0 && (
        <p className="text-sm text-gray-500 mb-3">
          {parents.length === 1 ? 'Parent' : 'Parents'}: {parents.join(' × ')}
        </p>
      )}
      {blurb && <p className="text-gray-700 leading-relaxed line-clamp-4 mb-4">{blurb}</p>}
      <Link href={`/strains/${s.slug}`} className="mt-auto text-sm text-leaf-700 hover:text-leaf-800">
        Full {s.name} profile →
      </Link>
      {article && (
        <Link href={`/articles/${article.slug}`} className="mt-2 text-sm text-leaf-700 hover:text-leaf-800 line-clamp-2">
          Read: {article.title} →
        </Link>
      )}
    </div>
  )
}

function TypeBadge({ type }: { type: string }) {
  return (
    <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${TYPE_BADGE[type] ?? 'bg-gray-100 text-gray-600'}`}>
      {type}
    </span>
  )
}

// ── Comparison table ───────────────────────────────────────────────────────

type Row = { label: string; cellA: React.ReactNode; cellB: React.ReactNode; hasA: boolean; hasB: boolean }

function CompareTable({ a, b }: { a: Strain; b: Strain }) {
  const thcWinner = higher(a.thc_max, b.thc_max)
  const cbdWinner = higher(a.cbd_max, b.cbd_max)
  const yieldIndoorWinner  = higher(parseYieldMax(a.yield_indoor),  parseYieldMax(b.yield_indoor))
  const yieldOutdoorWinner = higher(parseYieldMax(a.yield_outdoor), parseYieldMax(b.yield_outdoor))
  const effA = topEffects(a.effects).map((e) => e.effect_name)
  const effB = topEffects(b.effects).map((e) => e.effect_name)
  const terA = topTerpenes(a.terpenes).map((t) => t.terpene_name)
  const terB = topTerpenes(b.terpenes).map((t) => t.terpene_name)
  const flA = (a.flavors ?? []).slice(0, 3)
  const flB = (b.flavors ?? []).slice(0, 3)
  const thcA = range(a.thc_min, a.thc_max, '%')
  const thcB = range(b.thc_min, b.thc_max, '%')
  const cbdA = range(a.cbd_min, a.cbd_max, '%')
  const cbdB = range(b.cbd_min, b.cbd_max, '%')
  const days = (s: Strain) => (s.flowering_time_days ? `${s.flowering_time_days} days` : null)

  const rows: Row[] = [
    { label: 'Type', cellA: <TypeBadge type={a.strain_type} />, cellB: <TypeBadge type={b.strain_type} />, hasA: !!a.strain_type, hasB: !!b.strain_type },
    { label: 'THC', cellA: <ValueCell value={thcA} winner={thcWinner === 'a'} />, cellB: <ValueCell value={thcB} winner={thcWinner === 'b'} />, hasA: !!thcA, hasB: !!thcB },
    { label: 'CBD', cellA: <ValueCell value={cbdA} winner={cbdWinner === 'a'} />, cellB: <ValueCell value={cbdB} winner={cbdWinner === 'b'} />, hasA: !!cbdA, hasB: !!cbdB },
    { label: 'Top effects', cellA: <ChipList items={effA} />, cellB: <ChipList items={effB} />, hasA: effA.length > 0, hasB: effB.length > 0 },
    { label: 'Top terpenes', cellA: <ChipList items={terA} />, cellB: <ChipList items={terB} />, hasA: terA.length > 0, hasB: terB.length > 0 },
    { label: 'Flavors', cellA: <ChipList items={flA} />, cellB: <ChipList items={flB} />, hasA: flA.length > 0, hasB: flB.length > 0 },
    { label: 'Flowering time', cellA: <ValueCell value={days(a)} winner={false} />, cellB: <ValueCell value={days(b)} winner={false} />, hasA: !!days(a), hasB: !!days(b) },
    { label: 'Yield (indoor)', cellA: <ValueCell value={a.yield_indoor} winner={yieldIndoorWinner === 'a'} />, cellB: <ValueCell value={b.yield_indoor} winner={yieldIndoorWinner === 'b'} />, hasA: !!a.yield_indoor, hasB: !!b.yield_indoor },
    { label: 'Yield (outdoor)', cellA: <ValueCell value={a.yield_outdoor} winner={yieldOutdoorWinner === 'a'} />, cellB: <ValueCell value={b.yield_outdoor} winner={yieldOutdoorWinner === 'b'} />, hasA: !!a.yield_outdoor, hasB: !!b.yield_outdoor },
    {
      label: 'Difficulty',
      cellA: a.difficulty ? <DifficultyBadge d={a.difficulty} /> : <Empty />,
      cellB: b.difficulty ? <DifficultyBadge d={b.difficulty} /> : <Empty />,
      hasA: !!a.difficulty, hasB: !!b.difficulty,
    },
  ]
  // A row that is empty for both strains says nothing: drop it.
  const shown = rows.filter((r) => r.hasA || r.hasB)

  return (
    <table className="w-full text-sm table-fixed">
      <thead>
        <tr className="bg-gray-50 border-y border-gray-200">
          <th scope="col" className="hidden sm:table-cell text-left px-6 py-3 w-1/4"><span className="sr-only">Attribute</span></th>
          <th scope="col" className="text-left text-base text-gray-900 px-4 sm:px-6 py-3 font-semibold">
            <Link href={`/strains/${a.slug}`} className="hover:text-leaf-700 no-underline">{a.name}</Link>
          </th>
          <th scope="col" className="text-left text-base text-gray-900 px-4 sm:px-6 py-3 font-semibold">
            <Link href={`/strains/${b.slug}`} className="hover:text-leaf-700 no-underline">{b.name}</Link>
          </th>
        </tr>
      </thead>
      {shown.map((r, i) => (
        <tbody key={r.label} className={i % 2 ? 'bg-gray-50/50' : 'bg-white'}>
          {/* Phones: the label gets its own line above the two values. */}
          <tr className="sm:hidden">
            <th scope="colgroup" colSpan={2} className="text-left px-4 pt-3 pb-1 text-xs uppercase tracking-wide text-gray-500 font-medium">{r.label}</th>
          </tr>
          <tr>
            <th scope="row" className="hidden sm:table-cell text-left px-6 py-3 text-xs uppercase tracking-wide text-gray-500 font-medium align-top">{r.label}</th>
            <td className="px-4 sm:px-6 pb-3 sm:py-3 align-top">{r.cellA}</td>
            <td className="px-4 sm:px-6 pb-3 sm:py-3 align-top">{r.cellB}</td>
          </tr>
        </tbody>
      ))}
    </table>
  )
}

// ── Cells ──────────────────────────────────────────────────────────────────

function Empty() {
  return <span className="text-gray-400" aria-label="Not reported">—</span>
}

function ValueCell({ value, winner }: { value: string | null; winner: boolean }) {
  if (!value) return <Empty />
  return (
    <span className={winner ? 'inline-flex items-center gap-1.5 font-semibold text-green-700' : 'text-gray-700'}>
      {value}
      {winner && <span className="text-xs" aria-hidden="true">●</span>}
      {winner && <span className="sr-only">(higher)</span>}
    </span>
  )
}

function DifficultyBadge({ d }: { d: string }) {
  return (
    <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${DIFFICULTY_BADGE[d] ?? 'bg-gray-100 text-gray-600'}`}>{d}</span>
  )
}

function ChipList({ items }: { items: string[] }) {
  if (!items.length) return <Empty />
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <span key={s} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full capitalize">{s}</span>
      ))}
    </div>
  )
}

// ── Utilities ──────────────────────────────────────────────────────────────

function range(min: number | null, max: number | null, suffix: string): string | null {
  if (min != null && max != null) return formatPctRange(min, max, { suffix })!
  if (max != null) return `up to ${max}${suffix}`
  return null
}

function buildStrainSchema(s: Strain) {
  const props: Record<string, string>[] = []
  if (s.thc_min != null && s.thc_max != null) props.push({ name: 'THC', value: formatPctRange(s.thc_min, s.thc_max, { sep: '-' })! })
  if (s.cbd_min != null && s.cbd_max != null) props.push({ name: 'CBD', value: formatPctRange(s.cbd_min, s.cbd_max, { sep: '-' })! })
  if (s.flowering_time_days)                  props.push({ name: 'Flowering Time', value: `${s.flowering_time_days} days` })
  if (s.difficulty)                           props.push({ name: 'Difficulty', value: s.difficulty })

  return {
    '@context': 'https://schema.org',
    '@type': 'Thing',
    additionalType: 'CannabisStrainProfile',
    name: s.name,
    description: s.short_description ?? s.description ?? `${s.name} cannabis strain profile`,
    url: `${baseUrl}/strains/${s.slug}`,
    additionalProperty: props.map((p) => ({ '@type': 'PropertyValue', ...p })),
  }
}
