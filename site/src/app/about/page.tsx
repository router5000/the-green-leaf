import Link from 'next/link'
import type { Metadata } from 'next'

const baseUrl = 'https://strainreport.com'

export const metadata: Metadata = {
  title: 'About The Strain Report: Mission & Editorial Policy',
  description: 'About The Strain Report: our mission, editorial policy, sourcing standard, how we check facts, and how to request a correction.',
  openGraph: {
    title: 'About The Strain Report: Mission & Editorial Policy',
    description: 'About The Strain Report: our mission, editorial policy, sourcing standard, how we check facts, and how to request a correction.',
    url: `${baseUrl}/about`,
    siteName: 'The Strain Report',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary',
    title: 'About Us - The Strain Report',
    description: 'Our mission, editorial policy, sourcing standard and corrections process.',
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

            <h2 id="editorial-policy">Editorial Policy</h2>
            <p>
              We write for people trying to understand cannabis: what a strain is like, how to grow or use it
              responsibly, what the research says, and what the law allows where they live. Our job is to answer
              those questions plainly, show where the information comes from, and fix it when it is wrong.
            </p>

            <h3>Sourcing standard</h3>
            <ul>
              <li>
                <strong>Articles</strong> cite their sources inline: peer-reviewed research, government and
                public-health agencies, and established industry publications. Cited links must go to the specific
                page that supports the claim, not a homepage.
              </li>
              <li>
                <strong>Strain profiles</strong> are built from published strain references, breeder and seed-bank
                pages, and lab or press coverage. Where a profile shows a Sources section, its facts are stored with
                the pages that support them and those pages are listed there. Some older profiles don&apos;t have a
                Sources section yet; we are re-researching them and adding sources, and until then their figures
                should be treated as unverified. Our <Link href="/methodology" className="text-leaf-600 hover:text-leaf-800">data
                methodology</Link> explains where THC ranges, reported effects and terpene data come from.
              </li>
              <li>
                <strong>State law pages</strong> link to official state sources and are general information, not
                legal advice.
              </li>
            </ul>

            <h3>How claims are checked</h3>
            <ul>
              <li>Before a page is published, every cited link is checked to make sure it loads and points to a specific page.</li>
              <li>Numbers, awards and lineage claims have to match the text of the source they cite.</li>
              <li>THC figures are presented as reported ranges with a source, never as guarantees.</li>
              <li>We do not make medical claims. Health-related content describes what research and consumers report and points readers to a healthcare professional.</li>
              <li>Affiliate relationships never decide what we say about a product or strain.</li>
            </ul>

            <h3>Corrections</h3>
            <p>
              If you find an error, an outdated fact or a broken source, email{' '}
              <a href="mailto:info@strainreport.com" className="text-leaf-600 hover:text-leaf-800">info@strainreport.com</a>{' '}
              or use our <Link href="/contact" className="text-leaf-600 hover:text-leaf-800">contact page</Link>. Please include
              the page and, if you can, a source. We review reports, correct verified errors, and a page&apos;s updated
              date changes when its content does.
            </p>

            <h3>Updates</h3>
            <p>
              Published articles and the sources they cite are re-checked on a regular weekly schedule for broken
              links and unsupported claims. Pages are revised when new research, regulations or best practices
              emerge, and pages show an updated date when their content changes.
            </p>

            <h2>What We Cover</h2>
            <ul>
              <li><strong>Strains & Genetics:</strong> Indica, sativa, hybrid profiles, terpene guides, and strain reviews</li>
              <li><strong>Growing & Cultivation:</strong> Indoor, outdoor, hydroponics, soil, lighting, and nutrient schedules</li>
              <li><strong>Consumption Methods:</strong> Smoking, edibles, tinctures, vaping, topicals, and concentrates</li>
              <li><strong>Health & Wellness:</strong> CBD benefits, medical cannabis, pain relief, anxiety, and sleep</li>
              <li><strong>Legal & Industry:</strong> State-by-state laws, legalization news, regulations, and licensing</li>
              <li><strong>Culture & Lifestyle:</strong> History, recipes, events, travel guides, and accessories</li>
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
