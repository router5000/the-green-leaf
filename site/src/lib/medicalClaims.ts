/**
 * Uncited medical-use claims in strain copy (round-two audit, finding 17).
 *
 * /methodology says medical-claim language is not allowed in strain
 * descriptions, but many older DB descriptions still say things like
 * "Medically, it is valued for managing depression and chronic pain". Until
 * those rows are edited (see scripts/medical-claims-review.md), every place
 * that renders strain copy (profile, JSON-LD, meta description, compare pages,
 * listings, llms-full) passes it through stripMedicalClaims(), which drops the
 * whole sentence that frames cannabis as managing, treating or relieving a
 * health condition. Nothing is rewritten or added: a sentence is kept verbatim
 * or removed. Pure module (no imports) so it is unit-tested directly.
 */

const CONDITIONS = [
  'depression', 'depressive', 'anxiety', 'anxiousness', 'ptsd', 'post-traumatic', 'chronic pain', 'pain', 'aches',
  'insomnia', 'sleep disorders?', 'sleep disturbances?', 'sleeplessness', 'nausea', 'migraines?', 'headaches?',
  'arthritis', 'seizures?', 'epilepsy', 'inflammation', 'cramps', 'muscle spasms?', 'spasms', 'chronic fatigue',
  'chronic stress', 'appetite loss', 'loss of appetite', 'lack of appetite', 'appetite disorders?', 'eating disorders?',
  'glaucoma', 'cancer', 'adhd', 'add/adhd', 'bipolar', 'mood disorders?', 'gastrointestinal', 'ibs', "crohn'?s",
  'multiple sclerosis', 'chemotherapy', 'fibromyalgia', 'autoimmune', 'neuropath\\w*', 'tremors?', "tourette'?s",
  'ocd', 'autism',
]
const COND = '(?:' + CONDITIONS.join('|') + ')'

/** Words that frame a condition as something the strain treats or helps. */
const FRAMING =
  '(?:manag\\w*|treat\\w*|reliev\\w*|relief|alleviat\\w*|eas(?:e|es|ing)|combat\\w*|fight\\w*|sooth\\w*|help(?:s|ing)?|' +
  'reduc\\w*|address\\w*|therap\\w*|medicinal\\w*|medical\\w*|patients?|suffer\\w*|remed\\w*|cur(?:e|es|ing)|tackl\\w*|' +
  'counter\\w*|effective|efficacy|beneficial|benefits?|aid(?:s|ing)?|used for|use for|valued for|popular for|regarded for|' +
  'choice for|option for|prescribed|symptoms?)'

const CLAIM_RE = new RegExp(
  '\\b' + FRAMING + '\\b[^.!?]{0,90}?\\b' + COND + '\\b' +
    '|\\b' + COND + '\\b[^.!?]{0,40}?\\b(?:relief|patients?|sufferers?|treatment|management|symptoms?)\\b',
  'i',
)

/** Sentences that open by framing the rest as medical use. */
const MEDICAL_LEAD_RE =
  /^\s*(?:medicinally|medically|therapeutically|medical(?: cannabis)? (?:users|patients|consumers|marijuana)|on the medical side|for medical (?:users|patients))\b/i

/** True when one sentence makes a medical-use (treatment) claim. */
export function isMedicalClaimSentence(sentence: string): boolean {
  return CLAIM_RE.test(sentence) || MEDICAL_LEAD_RE.test(sentence)
}

function splitSentences(text: string): string[] {
  return text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? []
}

/**
 * Text with every medical-claim sentence removed (paragraph breaks kept).
 * Returns null when nothing is left, so callers fall back as for a missing field.
 */
export function stripMedicalClaims(text: string | null | undefined): string | null {
  if (!text) return text ?? null
  const paragraphs = text.split(/(\n\s*\n)/)
  const out = paragraphs
    .map((p) => (/^\n\s*\n$/.test(p) ? p : splitSentences(p).filter((s) => !isMedicalClaimSentence(s)).join('')))
    .join('')
    .replace(/(\n\s*\n){2,}/g, '\n\n')
    .trim()
  return out || null
}

/** True when the text contains at least one medical-claim sentence. */
export function hasMedicalClaim(text: string | null | undefined): boolean {
  return !!text && splitSentences(text).some(isMedicalClaimSentence)
}

/** Copy of a strain row with description and short_description cleaned. */
export function neutralizeStrainCopy<T extends { description?: string | null; short_description?: string | null }>(row: T): T {
  const out = { ...row }
  if ('description' in row) out.description = stripMedicalClaims(row.description)
  if ('short_description' in row) out.short_description = stripMedicalClaims(row.short_description)
  return out
}
