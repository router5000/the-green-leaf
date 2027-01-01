// Run: node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const src = readFileSync(new URL('../src/lib/medicalClaims.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const { stripMedicalClaims, hasMedicalClaim, isMedicalClaimSentence, neutralizeStrainCopy } = await import('data:text/javascript,' + encodeURIComponent(js))

test('Sour Diesel short description loses the "managing depression or fatigue" sentence only', () => {
  const sd = 'Sour Diesel is a legendary East Coast sativa delivering an immediate cerebral rush of energy, focus, and euphoria, defined by its unmistakable pungent diesel-citrus aroma. A go-to strain for daytime use, creative endeavors, and managing depression or fatigue. '
  assert.equal(
    stripMedicalClaims(sd),
    'Sour Diesel is a legendary East Coast sativa delivering an immediate cerebral rush of energy, focus, and euphoria, defined by its unmistakable pungent diesel-citrus aroma.',
  )
})

test('treatment-framed condition sentences are claims', () => {
  for (const s of [
    'Medically, it is highly effective for managing chronic pain, depression, PTSD, and anxiety.',
    'Medical cannabis patients frequently use it to manage symptoms of depression.',
    'It offers potent relief from inflammation, pain, and neurological conditions.',
    'An essential strain for evening relaxation and pain management.',
    'Medicinally, it is valued for mood elevation.',
    'Its energizing properties can also help those dealing with ADHD-related focus issues.',
  ]) assert.ok(isMedicalClaimSentence(s), s)
})

test('effect, flavor and grow sentences are kept', () => {
  for (const s of [
    'The onset is rapid and cerebral, delivering an immediate rush of mental clarity and focused energy.',
    'It responds favorably to techniques such as low-stress training and SCROG setups.',
    'Linalool and myrcene are often linked to its calming reputation, while limonene and caryophyllene add brightness and spice.',
    'Users typically experience an almost immediate easing of tension and stress.',
    'The flavor mirrors the aroma: sour citrus and diesel with a creamy finish.',
  ]) assert.equal(isMedicalClaimSentence(s), false, s)
})

test('paragraph breaks survive, empty result becomes null, input without claims is unchanged', () => {
  const t = 'First paragraph is fine.\n\nMedically, it treats insomnia. Second paragraph stays.'
  assert.equal(stripMedicalClaims(t), 'First paragraph is fine.\n\nSecond paragraph stays.')
  assert.equal(stripMedicalClaims('Medically, it is used for pain relief.'), null)
  assert.equal(stripMedicalClaims('Plain text. More text.'), 'Plain text. More text.')
  assert.equal(stripMedicalClaims(null), null)
  assert.equal(hasMedicalClaim('Great for managing anxiety.'), true)
  assert.equal(hasMedicalClaim('Great for daytime use.'), false)
})

test('neutralizeStrainCopy only touches description fields and does not mutate the input', () => {
  const row = { name: 'X', description: 'Nice. Patients use it for chronic pain.', short_description: 'Fine.' }
  const out = neutralizeStrainCopy(row)
  assert.equal(out.description, 'Nice.')
  assert.equal(out.short_description, 'Fine.')
  assert.equal(out.name, 'X')
  assert.equal(row.description, 'Nice. Patients use it for chronic pain.')
})
