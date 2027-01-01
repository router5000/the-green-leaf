import type { Metadata } from 'next'
import { getSupabase } from '@/lib/supabase'
import { getStrainCatalogSafe, isNoindexStrain } from '@/lib/strainCatalog'
import { hasMedicalClaim, neutralizeStrainCopy } from '@/lib/medicalClaims'
import { buildStrainDescription, buildStrainTitle, DESC_MIN, DESC_MAX } from '@/lib/strainSeoText'
import { getStrainAliases, titleAliasFor } from '@/lib/strainAliases'
import { hideUnsourced, SOURCES_EMBED } from '@/lib/sourcedFields'

const baseUrl = 'https://strainreport.com'

export type StrainSeo = { meta_title: string | null; meta_description: string | null }

export type StrainMetaRow = {
  name: string
  aka?: string[] | null
  strain_type: string | null
  short_description: string | null
  thc_min?: number | null
  thc_max?: number | null
  flavors?: string[] | null
  effects: { effect_name: string; effect_type: string }[] | null
  terpenes?: { terpene_name: string; percentage: number | null }[] | null
  // PostgREST returns an object for a one-to-one embed and an array otherwise.
  strain_seo: StrainSeo[] | StrainSeo | null
}

/** Unique, data-driven meta description (140–158 chars, never cut mid-word). */
export function buildStrainMetaDescription(data: StrainMetaRow, slug = ''): string {
  return buildStrainDescription({ ...data, aliases: getStrainAliases({ slug, name: data.name, aka: data.aka }) })
}

export function strainSeoRow(data: Pick<StrainMetaRow, 'strain_seo'>): StrainSeo | null {
  const v = data.strain_seo
  return (Array.isArray(v) ? v[0] : v) ?? null
}

/**
 * A curated DB meta_description wins only when it is already DESC_MIN–DESC_MAX
 * chars and ends on a full sentence; otherwise we build one from the strain's data.
 */
export function resolveStrainDescription(data: StrainMetaRow, slug = ''): string {
  const seo = strainSeoRow(data)?.meta_description?.trim()
  // A DB meta description with uncited medical-use wording is never used.
  if (seo && seo.length >= DESC_MIN && seo.length <= DESC_MAX && /[.!?]$/.test(seo) && !hasMedicalClaim(seo)) return seo
  return buildStrainMetaDescription(data, slug)
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  let data: StrainMetaRow | null = null
  try {
    const result = await getSupabase()
      .from('strains')
      .select('name, aka, strain_type, short_description, thc_min, thc_max, flavors, effects(effect_name, effect_type), terpenes(terpene_name, percentage), strain_seo(meta_title, meta_description), ' + SOURCES_EMBED)
      .eq('slug', slug)
      .single()
    const row = (result as unknown as { data: StrainMetaRow | null }).data
    data = row ? neutralizeStrainCopy(hideUnsourced(row)) : null
  } catch {
    // env vars unavailable during static build
  }

  if (!data) return {}

  // Uniform, unique title format for every strain (DB meta_title is not used:
  // the old fallback "<Name> Strain | The Strain Report" was generic).
  const title = buildStrainTitle(data.name, titleAliasFor(slug))
  const description = resolveStrainDescription(data, slug)

  // Index gate: a thin profile (below THIN_STRAIN_WORD_THRESHOLD visible words)
  // or one with no Sources block stays live but is kept out of the index.
  // Same predicate as sitemap.xml and the X-Robots-Tag in proxy.ts.
  const catalogRow = (await getStrainCatalogSafe()).find((c) => c.slug === slug)
  const thin = catalogRow ? isNoindexStrain(catalogRow) : false

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${baseUrl}/strains/${slug}`,
      siteName: 'The Strain Report',
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title, description },
    alternates: { canonical: `${baseUrl}/strains/${slug}` },
    ...(thin ? { robots: { index: false, follow: true } } : {}),
  }
}
