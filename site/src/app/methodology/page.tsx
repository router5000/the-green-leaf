import Link from 'next/link'
import type { Metadata } from 'next'
import { THIN_STRAIN_WORD_THRESHOLD } from '@/lib/strainCatalog'

const baseUrl = 'https://strainreport.com'
const title = 'Strain Data Methodology: THC, Effects & Terpenes'
const description =
  'Where The Strain Report gets strain THC ranges, reported effects and terpene data, how each fact is sourced and checked, and how ranges are shown.'

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url: `${baseUrl}/methodology`, siteName: 'The Strain Report', type: 'article', locale: 'en_US' },
  twitter: { card: 'summary', title, description },
  alternates: { canonical: `${baseUrl}/methodology` },
}

/**
 * Data & methodology for the strain database. Every statement here describes
 * how the code and pipeline actually work (scripts/enrich_strains.py,
 * scripts/validate_facts.py, src/lib/sourcedFields.ts, src/lib/formatRange.ts,
 * src/lib/strainCatalog.ts). Update this page if those rules change.
 */
export default function MethodologyPage() {
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
      { '@type': 'ListItem', position: 2, name: 'Methodology' },
    ],
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <div className="min-h-screen bg-white">
        <div className="max-w-3xl mx-auto px-4 py-12">
          <nav className="text-sm text-gray-500 mb-8" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-leaf-600">Home</Link>
            <span className="mx-2">/</span>
            <span className="text-leaf-700">Methodology</span>
          </nav>

          <h1 className="text-3xl md:text-4xl font-bold text-leaf-900 mb-6">How we compile strain data</h1>

          <div className="prose prose-lg max-w-none prose-headings:text-leaf-900">
            <p className="text-xl text-gray-600">
              Strain profiles on The Strain Report bring together what published strain references report
              about each cultivar: its type, lineage, THC and CBD ranges, reported effects, terpenes, flavors
              and, when available, grow details. This page explains where those numbers come from, how they
              are checked, and how to read them.
            </p>

            <h2 id="sources">Where the data comes from</h2>
            <p>
              Facts on a strain profile come from public, deep-linked pages that describe that specific strain,
              such as established strain databases (for example Leafly, AllBud and SeedFinder), breeder and
              seed-bank pages, and lab or press coverage. A homepage is never accepted as a source; the page has
              to be about the strain.
            </p>
            <p>
              Each fact is stored together with the page that supports it, the date it was retrieved and, where
              captured, a short quote from that page. Those records are what the <strong>Sources</strong> section at the bottom of a profile
              shows, with the claims each source backs (for example &ldquo;THC range&rdquo; or &ldquo;genetics
              &amp; lineage&rdquo;).
            </p>
            <p>
              Some older profiles were compiled before every fact had to carry a source, and they do not show a
              Sources section yet. We are re-researching those profiles; until a profile lists its sources, treat
              its figures as unverified.
            </p>

            <h2 id="checks">How facts are checked</h2>
            <ul>
              <li>A new or updated fact is only published if at least one stored source backs it. A draft with an unsourced fact is rejected as a whole.</li>
              <li>Numeric, award and lineage claims have to match the text of the cited page, which is fetched fresh at check time.</li>
              <li>Changing a strain&apos;s indica/sativa/hybrid type requires agreement from sources on at least two different websites.</li>
              <li>Medical-claim language (&ldquo;treats&rdquo;, &ldquo;cures&rdquo;, &ldquo;relieves pain&rdquo; and similar) is not allowed in strain descriptions.</li>
              <li>Cited pages are re-checked on a weekly schedule; broken or unsupported citations go into a fix queue.</li>
            </ul>

            <h2 id="thc-ranges">THC and CBD ranges</h2>
            <p>
              Cannabinoid content varies from plant to plant, grower to grower, and harvest to harvest, so we show
              a <strong>reported range</strong>, not a single number. The range comes from the figures the sources
              report for that strain; it is not our own lab testing, and an individual product can
              test outside it.
            </p>
            <ul>
              <li>Ranges are shown as low&ndash;high (for example 17&ndash;24%). When the sources agree on one figure, we show one figure instead of a range like 21&ndash;21%.</li>
              <li>If no source gives a figure, the field is left off the profile rather than estimated.</li>
              <li>For the THC of a product you are buying, the product&apos;s certificate of analysis (COA) from a licensed lab is the authoritative number.</li>
            </ul>

            <h2 id="effects">Reported effects</h2>
            <p>
              Effects describe what consumers and published strain references commonly report (for example
              &ldquo;relaxed&rdquo;, &ldquo;uplifted&rdquo; or &ldquo;dry mouth&rdquo;). They are not clinical findings,
              they are not medical advice, and they vary with dose, tolerance, setting and the individual. New
              effect data is limited to positive and negative experiences; we do not add medical-benefit claims.
            </p>

            <h2 id="terpenes">Terpenes</h2>
            <p>
              Terpenes listed on a profile are the ones its sources report for that strain.
              Terpene <em>percentages</em> are shown only when a source backs them; otherwise we list the terpene
              without a number. Our <Link href="/terpenes">terpene guides</Link> explain aroma and the research
              on each compound.
            </p>

            <h2 id="grow-info">Grow information</h2>
            <p>
              Flowering time, yield, height and grow difficulty are hidden on a profile unless a source backs that
              specific field. Yields depend heavily on setup and grower, so treat any figure as a rough guide.
            </p>

            <h2 id="comparisons">Strain comparisons</h2>
            <p>
              Comparison pages put two profiles side by side using the same data, so the same sourcing applies.
              We keep a small set of comparisons that readers actually look for; other pairings can be viewed
              with the comparison tool but are not listed in search.
            </p>

            <h2 id="thin">Profiles with limited information</h2>
            <p>
              A profile with less than about {THIN_STRAIN_WORD_THRESHOLD} words of sourced information stays
              available to visitors but is kept out of search results until it is filled in.
            </p>

            <h2 id="corrections">Corrections and updates</h2>
            <p>
              Each profile shows an &ldquo;Updated&rdquo; date when its content has changed since it was first
              added. If you spot an error or have a better source, please tell us through
              our <Link href="/contact">contact page</Link>. See our <Link href="/about#editorial-policy">editorial
              policy</Link> for how corrections are handled.
            </p>
          </div>

          <div className="mt-12 pt-8 border-t border-gray-200 flex flex-wrap gap-6">
            <Link href="/strains" className="text-leaf-600 hover:text-leaf-800 font-medium">Browse strain profiles</Link>
            <Link href="/about" className="text-leaf-600 hover:text-leaf-800 font-medium">About The Strain Report</Link>
          </div>
        </div>
      </div>
    </>
  )
}
