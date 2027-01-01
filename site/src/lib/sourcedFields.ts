/**
 * Accuracy audit (#57): grow fields and terpene percentages are only shown when
 * a strain_sources row backs them. Data stays in the DB; this just hides it.
 *
 * Embed in a strains select with SOURCES_EMBED, then pass rows through
 * hideUnsourced() before rendering.
 */

/** PostgREST embed (hinted: strain_sources has FKs on both id and slug). */
export const SOURCES_EMBED = 'strain_sources!strain_sources_strain_id_fkey(field)'

/** Strain columns hidden unless strain_sources has a row with field = column name. */
export const GATED_GROW_FIELDS = [
  'flowering_time_days',
  'yield_indoor',
  'yield_outdoor',
  'height_indoor',
  'height_outdoor',
  'difficulty',
] as const

/** strain_sources.field values that back terpene percentages. */
export const TERPENE_PCT_FIELDS = ['terpene_pct', 'terpene_percentages'] as const

type WithSources = {
  strain_sources?: { field: string }[] | null
  terpenes?: { percentage: number | null }[] | null
  [k: string]: unknown
}

export function sourcedFieldSet(s: { strain_sources?: { field: string }[] | null }): Set<string> {
  return new Set((s.strain_sources ?? []).map((r) => r.field))
}

export function hasSourcedTerpenePct(fields: Set<string>): boolean {
  return TERPENE_PCT_FIELDS.some((f) => fields.has(f))
}

/** Returns a copy with unsourced grow fields set to null and unsourced terpene
 *  percentages set to null. Rows without a strain_sources embed are treated as
 *  having no sources. */
export function hideUnsourced<T extends object>(input: T): T {
  const s = input as unknown as WithSources
  const fields = sourcedFieldSet(s)
  const out: Record<string, unknown> = { ...s }
  for (const f of GATED_GROW_FIELDS) {
    if (f in out && !fields.has(f)) out[f] = null
  }
  if (Array.isArray(s.terpenes) && !hasSourcedTerpenePct(fields)) {
    out.terpenes = s.terpenes.map((t) => ({ ...t, percentage: null }))
  }
  return out as T
}

// ── Visible citations ("Sources" block on strain profiles) ─────────────────

/** Embed with the columns needed to render citations (superset of SOURCES_EMBED,
 *  so hideUnsourced() keeps working on rows fetched with it). */
export const SOURCES_DETAIL_EMBED =
  'strain_sources!strain_sources_strain_id_fkey(field, source_url, source_name, retrieved_at)'

export type StrainSourceRow = {
  field: string
  source_url?: string | null
  source_name?: string | null
  retrieved_at?: string | null
}

export type StrainCitation = {
  url: string
  name: string
  /** Human labels for the claims this source backs, in display order. */
  claims: string[]
  retrievedAt: string | null
}

/** strain_sources.field -> the claim it backs, as shown to readers. */
const FIELD_LABELS: Record<string, string> = {
  description: 'overview (history, breeder & background)',
  short_description: 'overview (history, breeder & background)',
  strain_type: 'indica/sativa/hybrid type',
  thc: 'THC range',
  cbd: 'CBD range',
  genetics: 'genetics & lineage',
  aka: 'alternate names',
  effects: 'reported effects',
  terpenes: 'terpenes',
  terpene_pct: 'terpene percentages',
  terpene_percentages: 'terpene percentages',
  flavors: 'flavor & aroma',
  aromas: 'flavor & aroma',
  colors: 'appearance',
  origin_country: 'origin',
  flowering_time_days: 'grow info (flowering, yield, height)',
  yield_indoor: 'grow info (flowering, yield, height)',
  yield_outdoor: 'grow info (flowering, yield, height)',
  height_indoor: 'grow info (flowering, yield, height)',
  height_outdoor: 'grow info (flowering, yield, height)',
  difficulty: 'grow info (flowering, yield, height)',
}
const LABEL_ORDER = [...new Set(Object.values(FIELD_LABELS))]

function hostLabel(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    return u.hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

/**
 * Groups strain_sources rows into one citation per source URL, listing the
 * claims each backs. Only real stored rows are used: rows without a valid
 * http(s) URL are dropped, nothing is synthesized. Returns [] when there are
 * no usable rows, so callers can skip rendering an empty block.
 */
export function groupStrainCitations(rows: StrainSourceRow[] | null | undefined): StrainCitation[] {
  const byUrl = new Map<string, { name: string; claims: Set<string>; retrievedAt: string | null }>()
  for (const r of rows ?? []) {
    const url = r.source_url?.trim()
    if (!url) continue
    const host = hostLabel(url)
    if (!host) continue
    const entry = byUrl.get(url) ?? { name: r.source_name?.trim() || host, claims: new Set<string>(), retrievedAt: null }
    entry.claims.add(FIELD_LABELS[r.field] ?? r.field.replace(/_/g, ' '))
    if (r.retrieved_at && (!entry.retrievedAt || r.retrieved_at > entry.retrievedAt)) entry.retrievedAt = r.retrieved_at
    byUrl.set(url, entry)
  }
  const rank = (label: string) => {
    const i = LABEL_ORDER.indexOf(label)
    return i === -1 ? LABEL_ORDER.length : i
  }
  return [...byUrl.entries()]
    .map(([url, e]) => ({
      url,
      name: e.name,
      claims: [...e.claims].sort((x, y) => rank(x) - rank(y)),
      retrievedAt: e.retrievedAt,
    }))
    .sort((x, y) => y.claims.length - x.claims.length || x.name.localeCompare(y.name) || x.url.localeCompare(y.url))
}

/**
 * True when a strain has at least one usable citation: the same test as the
 * visible Sources block (a strain_sources row with a valid http(s) URL). A
 * profile without one is noindex,follow (see isNoindexStrain in strainCatalog.ts)
 * and becomes indexable again as soon as a sourced row is added.
 */
export function hasStrainCitations(rows: StrainSourceRow[] | null | undefined): boolean {
  return groupStrainCitations(rows).length > 0
}
