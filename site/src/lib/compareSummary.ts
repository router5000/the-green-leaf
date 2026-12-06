/**
 * Visible text for /strains/compare/<a>-vs-<b>: "Key differences" bullets and
 * the three FAQ answers (rendered on the page AND in FAQPage JSON-LD, so the
 * structured data always matches what visitors see).
 *
 * Built only from fields on the two strain rows. Nothing is inferred or
 * generated: a missing field just drops its bullet. Effects text uses
 * positive effects only (no medical wording) and says "reported".
 *
 * Pure and dependency-light so tests/compareSummary.test.mjs can transpile it.
 */
import { formatPctRange } from '@/lib/formatRange'

export type SummaryEffect = { effect_name: string; effect_type: string; intensity: number | null }
export type SummaryTerpene = { terpene_name: string; percentage: number | null }
export type SummaryStrain = {
  name: string
  slug: string
  strain_type?: string | null
  thc_min?: number | null
  thc_max?: number | null
  cbd_min?: number | null
  cbd_max?: number | null
  flavors?: string[] | null
  effects?: SummaryEffect[] | null
  terpenes?: SummaryTerpene[] | null
  genetics?: { parent_strain_name: string; parent_type?: string | null }[] | null
}

const SLEEP_KEYWORDS = ['sleep', 'sedat', 'relax', 'calm', 'drows', 'tranquil']

const norm = (s: string) => s.trim().toLowerCase()
const typeOf = (s: SummaryStrain) => norm(s.strain_type ?? '') || null
const article = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a')

/** "a, b and c" */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

export function positiveEffects(s: SummaryStrain, n = 4): string[] {
  return (s.effects ?? [])
    .filter((e) => e.effect_type === 'positive')
    .sort((a, b) => (b.intensity ?? 0) - (a.intensity ?? 0))
    .slice(0, n)
    .map((e) => e.effect_name)
}

export function topTerpeneNames(s: SummaryStrain, n = 3): string[] {
  return [...(s.terpenes ?? [])]
    .sort((a, b) => (b.percentage ?? 0) - (a.percentage ?? 0))
    .slice(0, n)
    .map((t) => t.terpene_name)
}

export function parentNames(s: SummaryStrain): string[] {
  return (s.genetics ?? []).map((g) => g.parent_strain_name?.trim()).filter(Boolean) as string[]
}

/** Effect names arrive in several forms ("Relaxation"/"Relaxed", "Sedation"/"Sleepy",
 *  "Euphoria"/"Euphoric"); map them to one key so synonyms aren't shown as differences. */
const EFFECT_ALIAS: Record<string, string> = {
  relaxation: 'relaxed', relaxing: 'relaxed', relax: 'relaxed', calm: 'relaxed', calming: 'relaxed',
  sedation: 'sleepy', sedated: 'sleepy', sedating: 'sleepy', sedative: 'sleepy', drowsy: 'sleepy', sleep: 'sleepy',
  euphoria: 'euphoric', happiness: 'happy',
  energy: 'energetic', energizing: 'energetic', energized: 'energetic',
  creativity: 'creative', focus: 'focused', hunger: 'hungry',
  uplift: 'uplifted', uplifting: 'uplifted', arousal: 'aroused', talkativeness: 'talkative', giggles: 'giggly',
}
export const effectKey = (s: string) => EFFECT_ALIAS[norm(s)] ?? norm(s)

/** Split two lists into shared / only-A / only-B (case-insensitive, A's casing kept). */
export function overlap(a: string[], b: string[], key: (s: string) => string = norm) {
  const bSet = new Set(b.map(key))
  const aSet = new Set(a.map(key))
  return {
    shared: a.filter((x) => bSet.has(key(x))),
    onlyA: a.filter((x) => !bSet.has(key(x))),
    onlyB: b.filter((x) => !aSet.has(key(x))),
  }
}

export function higher(a: number | null | undefined, b: number | null | undefined): 'a' | 'b' | null {
  if (a == null || b == null) return null
  if (a > b) return 'a'
  if (b > a) return 'b'
  return null
}

function sleepScore(s: SummaryStrain): number {
  return (s.effects ?? []).filter((e) => SLEEP_KEYWORDS.some((kw) => e.effect_name.toLowerCase().includes(kw))).length
}

const lc = (xs: string[]) => xs.map((x) => x.toLowerCase())

/** Up to ~6 short, factual bullets comparing the two strains. */
export function keyDifferences(a: SummaryStrain, b: SummaryStrain): string[] {
  const out: string[] = []

  const ta = typeOf(a)
  const tb = typeOf(b)
  if (ta && tb) {
    out.push(ta === tb
      ? `Both are ${ta === 'hybrid' ? 'hybrids' : `${ta}s`}.`
      : `${a.name} is ${article(ta)} ${ta}; ${b.name} is ${article(tb)} ${tb}.`)
  }

  // Lineage: one strain is a parent of the other, or they share a parent.
  const pa = parentNames(a)
  const pb = parentNames(b)
  if (pb.some((p) => norm(p) === norm(a.name))) out.push(`${a.name} is a parent of ${b.name}.`)
  else if (pa.some((p) => norm(p) === norm(b.name))) out.push(`${b.name} is a parent of ${a.name}.`)
  else {
    const sharedParents = overlap(pa, pb).shared
    if (sharedParents.length) out.push(`Both descend from ${joinList(sharedParents)}.`)
  }

  const thcA = formatPctRange(a.thc_min, a.thc_max)
  const thcB = formatPctRange(b.thc_min, b.thc_max)
  const thcW = higher(a.thc_max, b.thc_max)
  if (thcA && thcB) {
    out.push(thcW
      ? `${thcW === 'a' ? a.name : b.name} has the higher reported THC (${thcW === 'a' ? thcA : thcB} vs ${thcW === 'a' ? thcB : thcA}).`
      : `Reported THC is similar (${thcA} vs ${thcB}).`)
  }

  const cbdA = formatPctRange(a.cbd_min, a.cbd_max)
  const cbdB = formatPctRange(b.cbd_min, b.cbd_max)
  const cbdW = higher(a.cbd_max, b.cbd_max)
  if (cbdA && cbdB && cbdW && Math.max(a.cbd_max ?? 0, b.cbd_max ?? 0) >= 0.5) {
    out.push(`${cbdW === 'a' ? a.name : b.name} lists more CBD (${cbdW === 'a' ? cbdA : cbdB} vs ${cbdW === 'a' ? cbdB : cbdA}).`)
  }

  const eff = overlap(positiveEffects(a), positiveEffects(b), effectKey)
  if (eff.shared.length || eff.onlyA.length || eff.onlyB.length) {
    const parts: string[] = []
    if (eff.shared.length) parts.push(`Both list ${joinList(lc(eff.shared))} among reported effects`)
    const leans: string[] = []
    if (eff.onlyA.length) leans.push(`${a.name} leans toward ${joinList(lc(eff.onlyA.slice(0, 2)))}`)
    if (eff.onlyB.length) leans.push(`${b.name} leans toward ${joinList(lc(eff.onlyB.slice(0, 2)))}`)
    if (leans.length) parts.push(leans.join(', while '))
    if (parts.length) out.push(`${parts.join('; ')}.`)
  }

  const terp = overlap(topTerpeneNames(a), topTerpeneNames(b))
  if (terp.shared.length && (terp.onlyA.length || terp.onlyB.length)) {
    const extra: string[] = []
    if (terp.onlyA.length) extra.push(`${a.name} adds ${joinList(lc(terp.onlyA))}`)
    if (terp.onlyB.length) extra.push(`${b.name} adds ${joinList(lc(terp.onlyB))}`)
    out.push(`Both list ${joinList(lc(terp.shared))} among top terpenes; ${extra.join(', ')}.`)
  } else if (terp.shared.length) {
    out.push(`They share the same top terpenes: ${joinList(lc(terp.shared))}.`)
  } else if (terp.onlyA.length && terp.onlyB.length) {
    out.push(`Different terpene profiles: ${a.name} leads with ${terp.onlyA[0].toLowerCase()}, ${b.name} with ${terp.onlyB[0].toLowerCase()}.`)
  }

  const fl = overlap((a.flavors ?? []).slice(0, 4), (b.flavors ?? []).slice(0, 4))
  if (fl.onlyA.length && fl.onlyB.length) {
    out.push(`Flavor: ${a.name} is described as ${joinList(lc(fl.onlyA.slice(0, 2)))}; ${b.name} as ${joinList(lc(fl.onlyB.slice(0, 2)))}${fl.shared.length ? `, and both as ${joinList(lc(fl.shared.slice(0, 2)))}` : ''}.`)
  }

  return out
}

export type FaqItem = { q: string; a: string }

export function compareFaq(a: SummaryStrain, b: SummaryStrain): FaqItem[] {
  const thcW = higher(a.thc_max, b.thc_max)
  const stronger = thcW === 'a'
    ? `${a.name} is generally stronger, with reported THC up to ${a.thc_max}% compared to ${b.thc_max}% for ${b.name}.`
    : thcW === 'b'
      ? `${b.name} is generally stronger, with reported THC up to ${b.thc_max}% compared to ${a.thc_max}% for ${a.name}.`
      : a.thc_max != null && b.thc_max != null
        ? `${a.name} and ${b.name} have comparable reported THC levels (up to ${a.thc_max}%).`
        : `We don't have reported THC levels for both ${a.name} and ${b.name}, so we can't say which is stronger.`

  const desc = (s: SummaryStrain) => {
    const t = typeOf(s)
    const e = positiveEffects(s, 2)
    return `${s.name} is ${t ? `${article(t)} ${t}` : 'a'} strain${e.length ? ` with reported effects like ${joinList(lc(e))}` : ''}`
  }
  const difference = `${desc(a)}, while ${desc(b)}.`

  const sa = sleepScore(a)
  const sb = sleepScore(b)
  const sleep = sa === 0 && sb === 0
    ? `Neither ${a.name} nor ${b.name} is specifically reported for relaxing or sleepy effects.`
    : sa > sb
      ? `${a.name}'s reported effects include more relaxing or sleepy ones than ${b.name}'s.`
      : sb > sa
        ? `${b.name}'s reported effects include more relaxing or sleepy ones than ${a.name}'s.`
        : `${a.name} and ${b.name} list relaxing or sleepy effects in similar measure.`

  return [
    { q: `Is ${a.name} stronger than ${b.name}?`, a: stronger },
    { q: `What is the difference between ${a.name} and ${b.name}?`, a: difference },
    { q: `Which is better for sleep, ${a.name} or ${b.name}?`, a: sleep },
  ]
}
