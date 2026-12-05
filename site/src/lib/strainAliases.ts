/**
 * Strain aliases: names people search for besides the canonical one.
 *
 * Sources of aliases, in order:
 *  1. strains.aka (database column; already rendered as "Also known as").
 *  2. SOURCED_ALIASES below: extra aliases added in code, each with the page
 *     that documents it. Nothing goes here without a source.
 *  3. Mechanical singular/plural spellings of the name ("Ice Cream Beans" ->
 *     "Ice Cream Bean"). These are the same name, not new claims; they are used
 *     for search matching and JSON-LD alternateName only, never as "also known as".
 *
 * Deliberately NOT an alias: "Thunder Clap". Sources describe Thunder Clap as its
 * own cultivar (Clearwater Genetics' Kush Mints x Apple Mints, and dispensary
 * "OG/Cookies/Chem" hybrids), not another name for Alaskan Thunder Fuck.
 *
 * Pure (no imports) so tests can transpile it alone.
 */

export type SourcedAlias = { name: string; source: string }

export const SOURCED_ALIASES: Record<string, SourcedAlias[]> = {
  'alaskan-thunder-fuck': [
    // Diesel Hemp encyclopedia: "Alaskan Thunderfuck — one word, same thing"
    { name: 'Alaskan Thunderfuck', source: 'https://dieselhemp.com/blogs/encyclopedia/alaskan-thunder-fuck' },
    // Diesel Hemp: "Alaskan Thunder Funk — a censored respelling, not a different strain"
    { name: 'Alaskan Thunder Funk', source: 'https://dieselhemp.com/blogs/encyclopedia/alaskan-thunder-fuck' },
    // Graswiese: "also known as ATF, ... Matanuska Thunder Fuck, Matanuska Tundra, MTF, ..."
    { name: 'MTF', source: 'https://graswiese.de/en/strains/alaskan-thunder-fuck' },
  ],
}

/**
 * Short, well-sourced abbreviation shown in the <title> (when it fits 60 chars).
 * Leafly lists "GG4 aka Glue, Original Glue" and "ATF" for these strains.
 */
export const TITLE_ALIASES: Record<string, { alias: string; source: string }> = {
  'alaskan-thunder-fuck': { alias: 'ATF', source: 'https://www.leafly.com/strains/alaskan-thunder-fuck' },
  'gorilla-glue': { alias: 'GG4', source: 'https://www.leafly.com/strains/original-glue' },
}

/** Lowercase letters and digits only: "GG #4", "GG#4" and "gg4" all match. */
export function compactKey(s: string): string {
  return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')
}

const PLURALIZABLE = new Set(['cookie', 'bean', 'muffin'])

/** Singular/plural spelling of the last word, when it is safe to guess. */
export function spellingVariants(name: string): string[] {
  const words = name.trim().split(/\s+/)
  const last = words[words.length - 1] ?? ''
  const head = words.slice(0, -1)
  const lower = last.toLowerCase()
  const out: string[] = []
  if (lower.length >= 5 && lower.endsWith('s') && !/(ss|us|is)$/.test(lower)) {
    out.push([...head, last.slice(0, -1)].join(' '))
  } else if (PLURALIZABLE.has(lower)) {
    out.push([...head, `${last}s`].join(' '))
  }
  return out
}

type AliasInput = { slug: string; name: string; aka?: string[] | null }

function dedupe(names: string[], exclude: string[]): string[] {
  const seen = new Set(exclude.map(compactKey))
  const out: string[] = []
  for (const n of names) {
    const t = n.trim()
    const k = compactKey(t)
    if (!t || !k || seen.has(k)) continue
    seen.add(k)
    out.push(t)
  }
  return out
}

/** Real aliases (database aka + sourced extras), shown as "Also known as". */
export function getStrainAliases(s: AliasInput): string[] {
  const extra = (SOURCED_ALIASES[s.slug] ?? []).map((a) => a.name)
  return dedupe([...(s.aka ?? []), ...extra], [s.name])
}

/** Aliases plus spelling variants, for JSON-LD alternateName and search. */
export function getStrainAlternateNames(s: AliasInput): string[] {
  const aliases = getStrainAliases(s)
  return dedupe([...aliases, ...spellingVariants(s.name)], [s.name])
}

export function titleAliasFor(slug: string): string | null {
  return TITLE_ALIASES[slug]?.alias ?? null
}

/** Name, alias and spelling-variant match; ignores case, spaces and punctuation. */
export function matchesStrainQuery(query: string, s: AliasInput): boolean {
  const q = compactKey(query)
  if (q.length < 2) return false
  return [s.name, s.slug.replace(/-/g, ' '), ...getStrainAlternateNames(s)].some((n) => compactKey(n).includes(q))
}
