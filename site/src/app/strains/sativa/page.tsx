import StrainsListing from '@/components/StrainsListing'
import type { Metadata } from 'next'
import { withListingPagination } from '@/lib/listingPagination'

export const dynamic = 'force-dynamic'

const baseUrl = 'https://strainreport.com'

const baseMetadata: Metadata = {
  title: 'Sativa Cannabis Strains — Energizing & Uplifting | The Strain Report',
  description: 'Browse sativa cannabis strains. Cerebral, energizing strains best for daytime use, focus, and creativity. Detailed profiles on effects, terpenes, and growing info.',
  openGraph: {
    title: 'Sativa Cannabis Strains | The Strain Report',
    description: 'Cerebral, energizing strains best for daytime use, focus, and creativity.',
    url: `${baseUrl}/strains/sativa`,
    siteName: 'The Strain Report',
    type: 'website',
  },
  alternates: { canonical: `${baseUrl}/strains/sativa` },
}

type SearchParams = { q?: string; page?: string; compare?: string }

// Pages 2+ are noindex,follow (see lib/listingPagination.ts); page 1 is unchanged.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}): Promise<Metadata> {
  const sp = await searchParams
  return withListingPagination(baseMetadata, '/strains/sativa', sp.page)
}

export default async function SativaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const sp = await searchParams
  return (
    <StrainsListing
      lockedType="sativa"
      heroTitle="Sativa Cannabis Strains"
      heroSubtitle="Cerebral, energizing strains best for daytime use, focus, and creativity."
      basePath="/strains/sativa"
      searchParams={sp}
    />
  )
}
