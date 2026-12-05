/**
 * Answer-first meta description for /states/<slug>, built from the state's
 * own data (legal status, possession limit, home grow) plus the review date.
 * Leads with the yes/no people are searching for ("is weed legal in X").
 * Always <= STATE_DESC_MAX characters and never cut mid-word.
 * Pure so tests/stateSeoText.test.mjs can transpile it alone.
 */
export const STATE_DESC_MAX = 154

export type StateSeoInput = {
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
  if (s.legalStatus === 'illegal') {
    const extra = 'Check the official source for current penalties.'
    if (`${out} ${extra} ${tail}`.length <= STATE_DESC_MAX) out = `${out} ${extra}`
  }
  const withTail = `${out} ${tail}`
  return withTail.length <= STATE_DESC_MAX ? withTail : out
}
