import Link from 'next/link'
import type { StrainCitation } from '@/lib/sourcedFields'
import { formatContentDate } from '@/lib/contentDates'

/**
 * Visible citations for a strain profile, built only from strain_sources rows
 * (see groupStrainCitations). Renders nothing when a strain has no sources,
 * so there is never an empty "Sources" block.
 */
export default function StrainSources({ strainName, citations }: { strainName: string; citations: StrainCitation[] }) {
  if (!citations.length) return null
  return (
    <section id="sources" className="bg-white rounded-xl border border-gray-200 p-6" aria-labelledby="sources-heading">
      <h2 id="sources-heading" className="font-serif text-xl text-gray-900 mb-2">Sources</h2>
      <p className="text-sm text-gray-500 mb-4">
        Facts on this {strainName} profile were checked against the published sources below.
        Each source lists what it supports.{' '}
        <Link href="/methodology" className="text-leaf-700 hover:text-leaf-800">How we compile strain data</Link>
      </p>
      <ol className="list-decimal pl-5 flex flex-col gap-2 text-sm text-gray-700">
        {citations.map((c) => (
          <li key={c.url}>
            <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-leaf-700 hover:text-leaf-800 font-medium break-words">
              {c.name}
            </a>
            <span className="text-gray-500">
              {' '}: {c.claims.join(', ')}
              {c.retrievedAt && formatContentDate(c.retrievedAt) ? ` (accessed ${formatContentDate(c.retrievedAt)})` : ''}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
