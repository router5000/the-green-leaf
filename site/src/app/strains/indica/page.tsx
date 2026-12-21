import StrainsListing from '@/components/StrainsListing'
import type { Metadata } from 'next'
import { withListingPagination } from '@/lib/listingPagination'

export const dynamic = 'force-dynamic'

const baseUrl = 'https://strainreport.com'

const baseMetadata: Metadata = {
  title: 'Indica Cannabis Strains — Relaxing & Sedating | The Strain Report',
  description: 'Browse indica cannabis strains. Body-focused, calming strains best for evening use, deep relaxation, and sleep. Detailed profiles on effects, terpenes, and growing info.',
  openGraph: {
    title: 'Indica Cannabis Strains | The Strain Report',
    description: 'Body-focused, calming strains best for evening use, deep relaxation, and sleep.',
    url: `${baseUrl}/strains/indica`,
    siteName: 'The Strain Report',
    type: 'website',
  },
  alternates: { canonical: `${baseUrl}/strains/indica` },
}

type SearchParams = { q?: string; page?: string; compare?: string }

// Pages 2+ are noindex,follow (see lib/listingPagination.ts); page 1 is unchanged.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}): Promise<Metadata> {
  const sp = await searchParams
  return withListingPagination(baseMetadata, '/strains/indica', sp.page)
}

export default async function IndicaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const sp = await searchParams
  return (
    <StrainsListing
      lockedType="indica"
      heroTitle="Indica Cannabis Strains"
      heroSubtitle="Body-focused, calming strains best for evening use, deep relaxation, and sleep."
      basePath="/strains/indica"
      searchParams={sp}
    />
  )
}
