/**
 * Fact-based <title> and meta description for /strains/compare/<a>-vs-<b>.
 *
 * Built only from fields on the two strain rows (type, THC range, two-parent
 * lineage, top terpene). Nothing is inferred: a field that is missing is
 * simply left out, and with no usable fields we fall back to a plain,
 * accurate sentence. A "top terpene" is named only when the percentage is
 * present (hideUnsourced() nulls unsourced percentages upstream, so an
 * unranked list is never presented as a ranking).
 *
 * Pure and dependency-light so tests/compareSeoText.test.mjs can transpile it.
 */
import { formatPctRange } from '@/lib/formatRange'

export const COMPARE_TITLE_MAX = 60
export const COMPARE_DESC_MAX = 154

export type CompareSeoStrain = {
  name: string
  strain_type?: string | null
  thc_min?: number | null
  thc_max?: number | null
  genetics?: { parent_strain_name: string; parent_type?: string | null }[] | null
  terpenes?: { terpene_name: string; percentage: number | null }[] | null
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function typeOf(s: CompareSeoStrain): string | null {
  const t = (s.strain_type ?? '').trim().toLowerCase()
  return t || null
}

function thcOf(s: CompareSeoStrain): string | null {
  return formatPctRange(s.thc_min, s.thc_max)
}

/** "Blueberry × Haze" only when exactly two named parents are on record. */
export function lineageOf(s: CompareSeoStrain): string | null {
  const parents = (s.genetics ?? []).map((g) => g.parent_strain_name?.trim()).filter(Boolean)
  return parents.length === 2 ? `${parents[0]} × ${parents[1]}` : null
}

/** Highest-percentage terpene, only when at least one percentage is present. */
export function topTerpeneOf(s: CompareSeoStrain): string | null {
  const ranked = (s.terpenes ?? []).filter((t) => t.percentage != null)
  if (!ranked.length) return null
  ranked.sort((x, y) => (y.percentage ?? 0) - (x.percentage ?? 0))
  return ranked[0].terpene_name.trim().toLowerCase() || null
}

export function truncateAtWord(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  let cut = t.slice(0, max + 1)
  const sp = cut.lastIndexOf(' ')
  cut = sp > 0 ? cut.slice(0, sp) : t.slice(0, max)
  return cut.replace(/[\s,;:–—-]+$/, '').replace(/\s+(and|or|with|of|the|a|an|to|in|for|by|vs)$/i, '')
}

/**
 * First candidate that fits COMPARE_TITLE_MAX, richest first:
 *   "A vs B: 17–24% vs 19–26% THC"  (both THC ranges known)
 *   "A vs B: Indica vs Hybrid"      (types differ)
 *   "A vs B: Effects, THC & Terpenes"
 *   "A vs B: Strain Comparison"
 *   "A vs B"
 */
export function buildCompareTitle(a: CompareSeoStrain, b: CompareSeoStrain): string {
  const base = `${a.name.trim()} vs ${b.name.trim()}`
  const thcA = thcOf(a)
  const thcB = thcOf(b)
  const typeA = typeOf(a)
  const typeB = typeOf(b)
  const candidates: string[] = []
  if (thcA && thcB) candidates.push(`${base}: ${thcA} vs ${thcB} THC`)
  if (typeA && typeB && typeA !== typeB) candidates.push(`${base}: ${cap(typeA)} vs ${cap(typeB)}`)
  candidates.push(`${base}: Effects, THC & Terpenes`, `${base}: Strain Comparison`, base)
  return candidates.find((t) => t.length <= COMPARE_TITLE_MAX) ?? truncateAtWord(base, COMPARE_TITLE_MAX)
}

function fragment(s: CompareSeoStrain, withThc: boolean): string {
  const bits = [typeOf(s), withThc && thcOf(s) ? `${thcOf(s)} THC` : null].filter(Boolean)
  return bits.length ? `${s.name.trim()} (${bits.join(', ')})` : s.name.trim()
}

/** Greedy pack of whole sentences up to COMPARE_DESC_MAX; never cut mid-word. */
export function buildCompareDescription(a: CompareSeoStrain, b: CompareSeoStrain): string {
  const nameA = a.name.trim()
  const nameB = b.name.trim()
  const fallback = `Side-by-side comparison of ${nameA} and ${nameB}: THC, CBD, effects, terpenes and growing info.`
  const short = `Compare ${nameA} and ${nameB} side by side: THC, effects, terpenes and growing info.`

  const hasFacts = !!(typeOf(a) || typeOf(b) || thcOf(a) || thcOf(b))
  const lead = [
    `${fragment(a, true)} vs ${fragment(b, true)}.`,
    `${fragment(a, false)} vs ${fragment(b, false)}.`,
  ].find((s) => hasFacts && s.length <= COMPARE_DESC_MAX)
  if (!lead) {
    return [fallback, short].find((s) => s.length <= COMPARE_DESC_MAX) ?? truncateAtWord(short, COMPARE_DESC_MAX)
  }

  const sentences: string[] = []
  const linA = lineageOf(a)
  const linB = lineageOf(b)
  if (linA && linB) sentences.push(`Lineage: ${linA} vs ${linB}.`)
  else if (linA) sentences.push(`${nameA} lineage: ${linA}.`)
  else if (linB) sentences.push(`${nameB} lineage: ${linB}.`)

  const terpA = topTerpeneOf(a)
  const terpB = topTerpeneOf(b)
  if (terpA && terpB) sentences.push(`Top terpene: ${terpA} vs ${terpB}.`)
  else if (terpA) sentences.push(`${nameA} top terpene: ${terpA}.`)
  else if (terpB) sentences.push(`${nameB} top terpene: ${terpB}.`)

  let out = lead
  for (const s of sentences) {
    const next = `${out} ${s}`
    if (next.length <= COMPARE_DESC_MAX) out = next
  }
  const ctas = [
    'See effects, terpenes and growing info side by side.',
    'See effects and terpenes side by side.',
    'Full side-by-side comparison.',
    'Full comparison.',
  ]
  const cta = ctas.find((c) => out.length + 1 + c.length <= COMPARE_DESC_MAX)
  return cta ? `${out} ${cta}` : out
}
