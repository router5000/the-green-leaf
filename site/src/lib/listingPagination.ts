import type { Metadata } from 'next'

const baseUrl = 'https://strainreport.com'

/** Listing page number from ?page= (same parsing as StrainsListing): >= 1. */
export function parseListingPage(raw: string | string[] | undefined): number {
  const v = Array.isArray(raw) ? raw[0] : raw
  return Math.max(1, parseInt(v ?? '1', 10) || 1)
}

/** Pages 2+ of a listing are noindex,follow: they stay crawlable so every strain
 *  link is still followed, but only page 1 competes in search. Page 1 returns
 *  undefined (indexable as before). */
export function paginationRobots(page: number): { index: false; follow: true } | undefined {
  return page > 1 ? { index: false, follow: true } : undefined
}

/** Type-hub metadata (/strains/indica|sativa|hybrid) for the requested page.
 *  Page 1 keeps the base metadata untouched. Pages 2+ are noindex,follow with a
 *  self-referencing canonical (matching /strains?page=N) instead of a canonical
 *  pointing at page 1, so noindex and canonical don't send mixed signals. */
export function withListingPagination(base: Metadata, path: string, rawPage: string | string[] | undefined): Metadata {
  const page = parseListingPage(rawPage)
  const robots = paginationRobots(page)
  if (!robots) return base
  const canonical = `${baseUrl}${path}?page=${page}`
  return {
    ...base,
    openGraph: { ...base.openGraph, url: canonical } as Metadata['openGraph'],
    alternates: { ...base.alternates, canonical },
    robots,
  }
}
