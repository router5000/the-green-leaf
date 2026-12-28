import Link from 'next/link'
import type { Metadata } from 'next'

const baseUrl = 'https://strainreport.com'

export const metadata: Metadata = {
  title: 'About The Strain Report - Our Mission & Editorial Process',
  description: 'Learn about The Strain Report, our editorial process, and our commitment to providing accurate, balanced cannabis education.',
  openGraph: {
    title: 'About The Strain Report - Our Mission & Editorial Process',
    description: 'Learn about The Strain Report, our editorial process, and our commitment to providing accurate, balanced cannabis education.',
    url: `${baseUrl}/about`,
    siteName: 'The Strain Report',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary',
    title: 'About Us - The Strain Report',
    description: 'Learn about The Strain Report and our balanced cannabis education content.',
  },
  alternates: {
    canonical: `${baseUrl}/about`,
  },
}

export default function AboutPage() {
  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${baseUrl}/#organization`,
    name: 'The Strain Report',
    url: baseUrl,
    logo: {
      '@type': 'ImageObject',
      url: `${baseUrl}/images/logo_accent.png`,
    },
    description: 'Cannabis education, strain guides, growing tips, and wellness content. Accurate, balanced information for responsible cannabis consumers and cultivators.',
    foundingDate: '2025',
    contactPoint: {
      '@type': 'ContactPoint',
      email: 'info@strainreport.com',
      contactType: 'customer service',
    },
    knowsAbout: [
      'Cannabis Cultivation',
      'Cannabis Strains',
      'CBD and Wellness',
      'Cannabis Edibles',
      'Growing Equipment',
      'Cannabis Science',
      'Cannabis Law',
      'Terpene Profiles',
    ],
  }

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${baseUrl}/#website`,
    url: baseUrl,
    name: 'The Strain Report',
    publisher: { '@id': `${baseUrl}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${baseUrl}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [organizationSchema, websiteSchema],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="min-h-screen bg-white">
        <div className="max-w-3xl mx-auto px-4 py-12">
          {/* Breadcrumb */}
          <nav className="text-sm text-gray-500 mb-8" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-leaf-600">Home</Link>
            <span className="mx-2">/</span>
            <span className="text-leaf-700">About</span>
          </nav>

          <h1 className="text-3xl md:text-4xl font-bold text-leaf-900 mb-6">
            About The Strain Report
          </h1>

          <div className="prose prose-lg max-w-none prose-headings:text-leaf-900">
            <p className="text-xl text-gray-600 mb-8">
              The Strain Report provides accurate, balanced cannabis education for consumers and cultivators.
              Our goal is to help you make informed decisions with clear, research-backed guides
              regardless of your experience level.
            </p>

            <h2>Our Mission</h2>
            <p>
              We believe everyone deserves access to accurate cannabis information without
              hype or misinformation. Our articles focus on science-backed education covering
              strains, cultivation, consumption methods, health and wellness, and legal developments.
            </p>

            <h2>Editorial Process &amp; Methodology</h2>
            <p>
              Every strain profile, comparison, and guide on The Strain Report is built to give
              readers clear, practical information without hype:
            </p>
            <ol>
              <li>
                <strong>Topic &amp; Strain Selection:</strong> We focus on the strains, comparisons,
                and state rules readers actively look up.
              </li>
              <li>
                <strong>Sourced Reference Data:</strong> Strain genetics, terpene profiles, and legal
                summaries draw from established cannabis references, state regulatory agencies, and
                published research. Where lineage or lab ranges vary across breeders and growers, we
                note the uncertainty rather than guessing.
              </li>
              <li>
                <strong>Editorial Review &amp; AI Assistance:</strong> We use modern research and
                writing tools, including AI, to help organize reference data and draft educational
                guides. Content is reviewed against source material for accuracy, clarity, and
                non-medical framing before publication.
              </li>
              <li>
                <strong>Ongoing Corrections &amp; Updates:</strong> Laws and strain data change. We
                update pages as regulations shift and welcome reader corrections at{' '}
                <a href="mailto:info@strainreport.com" className="text-leaf-600 hover:text-leaf-800">
                  info@strainreport.com
                </a>.
              </li>
            </ol>

            <h2>What We Cover</h2>
            <ul>
              <li>
                <strong>Strains &amp; Genetics:</strong> Indica, sativa, and hybrid profiles, lineage
                notes, terpene breakdowns, and side-by-side strain comparisons.
              </li>
              <li>
                <strong>State Laws:</strong> Plain-English summaries of state-by-state cannabis rules
                and possession limits, linked to official statutes where applicable.
              </li>
              <li>
                <strong>Consumption &amp; Formats:</strong> Flower, concentrates, edibles, tinctures,
                and potency basics explained for everyday consumers.
              </li>
              <li>
                <strong>Cannabis Science:</strong> How cannabinoids, terpenes, and lab testing work,
                framed strictly as general education rather than medical advice.
              </li>
            </ul>

            <h2>Legal Disclaimer</h2>
            <p>
              Cannabis laws vary by state and jurisdiction. Content on The Strain Report is for
              educational purposes only and should not be considered legal or medical advice.
              Always check your local laws before purchasing, possessing, or cultivating cannabis.
              See our full <Link href="/terms-of-service" className="text-leaf-600 hover:text-leaf-800">legal disclaimer</Link> for details.
            </p>

            <h2>Affiliate Disclosure</h2>
            <p>
              Some articles contain affiliate links to products on Amazon. If you purchase through
              these links, we may earn a small commission at no extra cost to you. This helps
              support the site and allows us to continue providing free cannabis education.
              Product recommendations are based on relevance and quality, not commission rates.
              See our full <Link href="/affiliate-disclosure" className="text-leaf-600 hover:text-leaf-800">affiliate disclosure</Link> for details.
            </p>

            <h2>Contact Us</h2>
            <p>
              Have a question, suggestion, or correction? We welcome feedback.
            </p>
            <ul>
              <li><strong>Email:</strong> <a href="mailto:info@strainreport.com" className="text-leaf-600 hover:text-leaf-800">info@strainreport.com</a></li>
              <li><strong>Website:</strong> <a href="https://strainreport.com" className="text-leaf-600 hover:text-leaf-800">strainreport.com</a></li>
            </ul>

            <h2>Our Sources</h2>
            <p>We regularly cite and reference the following sources:</p>
            <ul>
              <li>Leafly - Comprehensive strain database and cannabis guides</li>
              <li>NORML - Cannabis law and policy research</li>
              <li>Project CBD - CBD and medical cannabis research</li>
              <li>Cannabis Business Times - Industry cultivation best practices</li>
              <li>Journal of Cannabis Research - Peer-reviewed cannabis science</li>
              <li>Americans for Safe Access - Medical cannabis patient resources</li>
              <li>Marijuana Policy Project - Cannabis policy analysis</li>
            </ul>
          </div>

          {/* Footer nav */}
          <div className="mt-12 pt-8 border-t border-gray-200">
            <Link href="/articles" className="text-leaf-600 hover:text-leaf-800 font-medium">
              Browse All Articles
            </Link>
          </div>
        </div>
      </div>
    </>
  )
}
