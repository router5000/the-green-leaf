import Link from 'next/link'

export type RelatedComparisonItem = { href: string; label: string }

/**
 * Server-rendered links to compare pages on an article. Callers pass only
 * indexable pairs (see getIndexableComparisonPairsForStrain / ...Among in
 * strainComparisons.ts), so every link here is in the sitemap.
 */
export default function RelatedComparisons({
  items,
  title = 'Compare strains',
}: {
  items: RelatedComparisonItem[]
  title?: string
}) {
  if (!items.length) return null
  return (
    <aside
      className="my-10 rounded-xl border border-leaf-200 bg-white p-6"
      aria-labelledby="related-comparisons-heading"
    >
      <h2 id="related-comparisons-heading" className="text-xl font-semibold text-leaf-900 mb-3">
        {title}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="inline-flex items-center rounded-full bg-leaf-50 border border-leaf-200 px-3.5 py-1.5 text-sm text-leaf-800 hover:border-leaf-400 hover:text-leaf-600 transition no-underline"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm">
        <Link href="/strains/compare" className="text-leaf-700 hover:text-leaf-800">
          All strain comparisons →
        </Link>
      </p>
    </aside>
  )
}
