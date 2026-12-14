/**
 * Answer-first meta description for /states/<slug>, built from the state's
 * own data (legal status, possession limit, home grow) plus the review date.
 * Leads with the yes/no people are searching for ("is weed legal in X").
 * Always <= STATE_DESC_MAX characters and never cut mid-word.
 * Pure so tests/stateSeoText.test.mjs can transpile it alone.
 */
export const STATE_DESC_MAX = 154

/**
 * Document title for /states/<slug>, by legal status. layout.tsx sets no
 * title.template, so nothing is appended and the title renders as written.
 * Always <= STATE_TITLE_MAX characters; a long state name falls back to a
 * shorter pattern (none of the 50 states needs it today).
 */
export const STATE_TITLE_MAX = 60

export type StateTitleInput = { name: string; legalStatus: 'recreational' | 'medical' | 'illegal' }

export function buildStateTitle(s: StateTitleInput, year: number | string = 2026): string {
  const patterns: Record<StateTitleInput['legalStatus'], [string, string]> = {
    recreational: [`Is Weed Legal in ${s.name}? ${year} Laws & Limits`, `${s.name} Weed Laws ${year}`],
    medical: [`Is Weed Legal in ${s.name}? Medical-Only Rules (${year})`, `${s.name} Medical Marijuana Rules (${year})`],
    illegal: [`Is Weed Legal in ${s.name}? ${year} Laws & Penalties`, `${s.name} Weed Laws & Penalties ${year}`],
  }
  const [full, short] = patterns[s.legalStatus]
  if (full.length <= STATE_TITLE_MAX) return full
  if (short.length <= STATE_TITLE_MAX) return short
  return `Is Weed Legal in ${s.name}?`
}

/**
 * Short possession / home-grow facts for medical-only states whose full
 * possessionLimit is too long for the description. Every phrase restates the
 * state's own possessionLimit / homeGrow in statesData.ts; nothing new.
 */
export const MEDICAL_POSSESSION_SHORT: Record<string, string> = {
  alabama: 'amounts set by physician recommendation',
  florida: '2.5 oz smokable flower per 35-day supply; no home grow',
  georgia: 'up to 12 g THC in labeled products',
  hawaii: 'up to 4 oz usable cannabis for registered patients',
  iowa: '4.5 g THC per 90 days',
  kentucky: '30-day supply at home, 10-day supply on person',
  louisiana: 'up to a 30-day supply',
  mississippi: 'purchase limits set in MMCEUs by MSDH',
  nebraska: 'up to 5 oz for patients',
  'new-hampshire': '2 oz per 10 days for registered patients',
  oklahoma: '3 oz on person; grow up to 6 mature plants',
  texas: 'low-THC products under the Compassionate Use Program',
  'west-virginia': '30-day supply',
}


export type StateSeoInput = {
  slug?: string
  name: string
  legalStatus: 'recreational' | 'medical' | 'illegal'
  possessionLimit: string
  homeGrow: string
  purchaseAge: number
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/[.;:,\s]+$/, '')

function lead(s: StateSeoInput): string {
  if (s.legalStatus === 'recreational') return `Yes, adult-use cannabis is legal in ${s.name} for adults ${s.purchaseAge}+.`
  if (s.legalStatus === 'medical') return `${s.name} allows medical cannabis only; adult-use is not legal.`
  return `No, cannabis is not legal in ${s.name}.`
}

export function buildStateMetaDescription(s: StateSeoInput, reviewed: string): string {
  const tail = `Reviewed ${reviewed}.`
  let out = lead(s)
  const addIfFits = (label: string, text: string, reserve: string) => {
    // Whole text or nothing: cutting a limit at a ';' can change its meaning.
    const hit = clean(text)
    if (`${out} ${label}: ${hit}. ${reserve}`.length > STATE_DESC_MAX) return false
    out = `${out} ${label}: ${hit}.`
    return true
  }
  if (s.legalStatus !== 'illegal') {
    // Possession first (the most-searched fact), reserving room for the review date.
    if (!/^none\b/i.test(s.possessionLimit.trim())) addIfFits('Possession', s.possessionLimit, tail)
    if (!/not permitted/i.test(s.homeGrow)) addIfFits('Home grow', s.homeGrow, tail)
  }
  if (s.legalStatus === 'medical' && s.slug) {
    // The full strings did not fit (or only partly did): add the short facts
    // when the full possession string is still missing.
    if (!out.includes(' Possession: ') && MEDICAL_POSSESSION_SHORT[s.slug]) {
      addIfFits('Possession', MEDICAL_POSSESSION_SHORT[s.slug], tail)
    }
  }
  if (s.legalStatus === 'illegal') {
    const extra = 'Check the official source for current penalties.'
    if (`${out} ${extra} ${tail}`.length <= STATE_DESC_MAX) out = `${out} ${extra}`
  }
  const withTail = `${out} ${tail}`
  return withTail.length <= STATE_DESC_MAX ? withTail : out
}
