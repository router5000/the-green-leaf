// Run: node --test tests/*.mjs   (transpiles the TS helpers with the repo's typescript)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

const siteRoot = fileURLToPath(new URL('..', import.meta.url))
const tmp = join(siteRoot, '.tmp-tests-compare-summary') // own dir: tests run in parallel
mkdirSync(tmp, { recursive: true })

const tr = (rel) =>
  ts.transpileModule(readFileSync(new URL(rel, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  }).outputText

writeFileSync(join(tmp, 'formatRange.mjs'), tr('../src/lib/formatRange.ts'))
writeFileSync(
  join(tmp, 'compareSummary.mjs'),
  tr('../src/lib/compareSummary.ts').replace(
    /from ['"]@\/lib\/formatRange['"]/,
    `from ${JSON.stringify(pathToFileURL(join(tmp, 'formatRange.mjs')).href)}`,
  ),
)
const { keyDifferences, compareFaq, joinList, overlap } = await import(pathToFileURL(join(tmp, 'compareSummary.mjs')).href)

const eff = (name, type = 'positive', intensity = 5) => ({ effect_name: name, effect_type: type, intensity })
const terp = (name, percentage = null) => ({ terpene_name: name, percentage })

const acapulco = {
  name: 'Acapulco Gold', slug: 'acapulco-gold', strain_type: 'sativa', thc_min: 15, thc_max: 23, cbd_min: 0.05, cbd_max: 0.2,
  flavors: ['Earthy', 'Caramel', 'Coffee'],
  effects: [eff('Euphoric', 'positive', 9), eff('Happy', 'positive', 8), eff('Stress Relief', 'medical', 10)],
  terpenes: [terp('Caryophyllene'), terp('Myrcene'), terp('Limonene')],
  genetics: [],
}
const afghani = {
  name: 'Afghani', slug: 'afghani', strain_type: 'indica', thc_min: 16, thc_max: 20, cbd_min: 0.5, cbd_max: 1,
  flavors: ['Earthy', 'Hash', 'Sweet'],
  effects: [eff('Relaxed', 'positive', 9), eff('Sleepy', 'positive', 8), eff('Euphoric', 'positive', 6)],
  terpenes: [terp('Myrcene'), terp('Caryophyllene'), terp('Pinene')],
  genetics: [],
}

test('joinList and overlap', () => {
  assert.equal(joinList(['a']), 'a')
  assert.equal(joinList(['a', 'b', 'c']), 'a, b and c')
  assert.deepEqual(overlap(['A', 'b'], ['B', 'c']), { shared: ['b'], onlyA: ['A'], onlyB: ['c'] })
})

test('key differences cover type, THC, CBD, effects, terpenes, flavor', () => {
  const d = keyDifferences(acapulco, afghani)
  assert.ok(d.includes('Acapulco Gold is a sativa; Afghani is an indica.'))
  assert.ok(d.some((x) => x.startsWith('Acapulco Gold has the higher reported THC (15–23% vs 16–20%)')))
  assert.ok(d.some((x) => x.startsWith('Afghani lists more CBD')))
  assert.ok(d.some((x) => x.startsWith('Both list euphoric among reported effects')))
  assert.ok(d.some((x) => x.includes('Afghani leans toward relaxed and sleepy')))
  assert.ok(d.some((x) => x.includes('Acapulco Gold adds limonene') && x.includes('Afghani adds pinene')))
  assert.ok(d.some((x) => x.startsWith('Flavor:') && x.includes('both as earthy')))
})

test('no medical wording in generated text', () => {
  const all = [...keyDifferences(acapulco, afghani), ...compareFaq(acapulco, afghani).map((f) => f.a)].join(' ')
  assert.ok(!/stress relief/i.test(all), all)
})

test('lineage: parent-of and shared parent', () => {
  const hashBurger = { ...afghani, name: 'Hash Burger', slug: 'hash-burger', genetics: [{ parent_strain_name: 'Afghani' }, { parent_strain_name: 'Hindu Kush' }] }
  assert.ok(keyDifferences(afghani, hashBurger).includes('Afghani is a parent of Hash Burger.'))
  const x = { ...acapulco, genetics: [{ parent_strain_name: 'Hindu Kush' }] }
  assert.ok(keyDifferences(x, hashBurger).includes('Both descend from Hindu Kush.'))
})

test('missing fields drop bullets instead of guessing', () => {
  const bare = { name: 'A', slug: 'a' }
  const bare2 = { name: 'B', slug: 'b' }
  assert.deepEqual(keyDifferences(bare, bare2), [])
  const faq = compareFaq(bare, bare2)
  assert.equal(faq.length, 3)
  assert.match(faq[0].a, /can't say which is stronger/)
})

test('FAQ answers', () => {
  const [stronger, diff, sleep] = compareFaq(acapulco, afghani)
  assert.equal(stronger.q, 'Is Acapulco Gold stronger than Afghani?')
  assert.match(stronger.a, /^Acapulco Gold is generally stronger, with reported THC up to 23%/)
  assert.equal(diff.a, 'Acapulco Gold is a sativa strain with reported effects like euphoric and happy, while Afghani is an indica strain with reported effects like relaxed and sleepy.')
  assert.match(sleep.a, /^Afghani's reported effects include more relaxing or sleepy ones/)
})

test('effect synonyms count as shared, not as differences', () => {
  const x = { name: 'X', slug: 'x', effects: [eff('Relaxation'), eff('Sedation'), eff('Euphoria')] }
  const y = { name: 'Y', slug: 'y', effects: [eff('Sleepy'), eff('Relaxed'), eff('Euphoric')] }
  const line = keyDifferences(x, y).find((l) => l.includes('reported effects'))
  assert.equal(line, 'Both list relaxation, sedation and euphoria among reported effects.')
})
