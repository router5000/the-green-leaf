// Run: node --test tests/*.mjs   (transpiles the TS helpers with the repo's typescript)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

const siteRoot = fileURLToPath(new URL('..', import.meta.url))
const tmp = join(siteRoot, '.tmp-tests-compare-seo') // own dir: other tests rewrite .tmp-tests in parallel
mkdirSync(tmp, { recursive: true })

const tr = (rel) =>
  ts.transpileModule(readFileSync(new URL(rel, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  }).outputText

writeFileSync(join(tmp, 'formatRange.mjs'), tr('../src/lib/formatRange.ts'))
writeFileSync(
  join(tmp, 'compareSeoText.mjs'),
  tr('../src/lib/compareSeoText.ts').replace(
    /from ['"]@\/lib\/formatRange['"]/,
    `from ${JSON.stringify(pathToFileURL(join(tmp, 'formatRange.mjs')).href)}`,
  ),
)
const { buildCompareTitle, buildCompareDescription, lineageOf, topTerpeneOf, COMPARE_TITLE_MAX, COMPARE_DESC_MAX } =
  await import(pathToFileURL(join(tmp, 'compareSeoText.mjs')).href)

const blueDream = {
  name: 'Blue Dream', strain_type: 'hybrid', thc_min: 17, thc_max: 24,
  genetics: [{ parent_strain_name: 'Blueberry' }, { parent_strain_name: 'Haze' }],
  terpenes: [{ terpene_name: 'Myrcene', percentage: null }, { terpene_name: 'Pinene', percentage: null }],
}
const ogKush = {
  name: 'OG Kush', strain_type: 'hybrid', thc_min: 19, thc_max: 26,
  genetics: [{ parent_strain_name: 'Chemdawg' }, { parent_strain_name: 'Hindu Kush' }],
  terpenes: [],
}

test('title leads with both THC ranges when known', () => {
  assert.equal(buildCompareTitle(blueDream, ogKush), 'Blue Dream vs OG Kush: 17–24% vs 19–26% THC')
})

test('single-value THC never renders as a doubled range', () => {
  const t = buildCompareTitle({ ...blueDream, thc_min: 21, thc_max: 21 }, { ...ogKush, thc_min: 28, thc_max: 28 })
  assert.equal(t, 'Blue Dream vs OG Kush: 21% vs 28% THC')
})

test('falls back to types, then generic, then bare names; always <= 60 chars', () => {
  const noThc = { ...blueDream, thc_min: null, thc_max: null }
  const sativa = { ...ogKush, strain_type: 'sativa', thc_min: null, thc_max: null }
  assert.equal(buildCompareTitle(noThc, sativa), 'Blue Dream vs OG Kush: Hybrid vs Sativa')
  assert.equal(buildCompareTitle({ name: 'A' }, { name: 'B' }), 'A vs B: Effects, THC & Terpenes')
  const long = buildCompareTitle(
    { name: 'Strawberry Banana Cheesecake', strain_type: 'hybrid', thc_min: 20, thc_max: 25 },
    { name: 'Blueberry Muffins Special Reserve', strain_type: 'hybrid', thc_min: 18, thc_max: 22 },
  )
  assert.ok(long.length <= COMPARE_TITLE_MAX, long)
  assert.ok(long.startsWith('Strawberry Banana Cheesecake vs Blueberry Muffins'), long)
})

test('description states type, THC and two-parent lineage; no invented terpene ranking', () => {
  const d = buildCompareDescription(blueDream, ogKush)
  assert.ok(d.length <= COMPARE_DESC_MAX, `${d.length}: ${d}`)
  assert.match(d, /^Blue Dream \(hybrid, 17–24% THC\) vs OG Kush \(hybrid, 19–26% THC\)\./)
  assert.match(d, /Lineage: Blueberry × Haze vs Chemdawg × Hindu Kush\./)
  assert.doesNotMatch(d, /terpene: /i) // percentages are null (unsourced) so no "top terpene"
})

test('top terpene appears only when percentages exist', () => {
  const withPct = { ...ogKush, terpenes: [{ terpene_name: 'Limonene', percentage: 0.44 }, { terpene_name: 'Myrcene', percentage: 0.62 }] }
  assert.equal(topTerpeneOf(withPct), 'myrcene')
  assert.equal(topTerpeneOf(blueDream), null)
  const d = buildCompareDescription({ ...blueDream, terpenes: [{ terpene_name: 'Pinene', percentage: 0.3 }] }, withPct)
  assert.match(d, /Top terpene: pinene vs myrcene\./)
})

test('lineage needs exactly two named parents', () => {
  assert.equal(lineageOf(blueDream), 'Blueberry × Haze')
  assert.equal(lineageOf({ name: 'x', genetics: [{ parent_strain_name: 'Runtz' }] }), null)
  assert.equal(lineageOf({ name: 'x', genetics: [{ parent_strain_name: 'A' }, { parent_strain_name: 'B' }, { parent_strain_name: 'C' }] }), null)
  assert.equal(lineageOf({ name: 'x', genetics: null }), null)
})

test('missing fields fall back gracefully and stay within limits', () => {
  const d = buildCompareDescription({ name: 'Zoap' }, { name: 'Runtz' })
  assert.equal(d, 'Side-by-side comparison of Zoap and Runtz: THC, CBD, effects, terpenes and growing info.')
  const partial = buildCompareDescription({ name: 'Zoap', strain_type: 'hybrid' }, { name: 'Runtz', thc_min: 21, thc_max: 21 })
  assert.match(partial, /^Zoap \(hybrid\) vs Runtz \(21% THC\)\./)
  const longNames = buildCompareDescription(
    { name: 'Strawberry Banana Cheesecake Reserve Edition', strain_type: 'hybrid', thc_min: 20, thc_max: 25 },
    { name: 'Blueberry Muffins Special Reserve Gold Edition', strain_type: 'indica', thc_min: 18, thc_max: 22 },
  )
  assert.ok(longNames.length <= COMPARE_DESC_MAX, `${longNames.length}: ${longNames}`)
  assert.match(longNames, /[.!?]$/)
})
