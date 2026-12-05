// Run: node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const load = async (rel) => {
  const src = readFileSync(new URL(rel, import.meta.url), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
  return import('data:text/javascript,' + encodeURIComponent(js))
}
const A = await load('../src/lib/strainAliases.ts')
const T = await load('../src/lib/strainSeoText.ts')

const atf = { slug: 'alaskan-thunder-fuck', name: 'Alaskan Thunder Fuck', aka: ['ATF', 'Alaskan Thunder', 'Matanuska Thunder Fuck', 'Matanuska Tundra'] }
const gg = { slug: 'gorilla-glue', name: 'Gorilla Glue', aka: ['GG4', 'Gorilla Glue #4', 'Original Glue', 'GG #4'] }
const icb = { slug: 'ice-cream-beans', name: 'Ice Cream Beans', aka: null }

test('aliases merge database aka with sourced extras, deduped, never the name itself', () => {
  assert.deepEqual(A.getStrainAliases(atf), [
    'ATF', 'Alaskan Thunder', 'Matanuska Thunder Fuck', 'Matanuska Tundra',
    'Alaskan Thunder Funk', 'MTF', // "Alaskan Thunderfuck" collapses into the name, so it is not repeated
  ])
  assert.deepEqual(A.getStrainAliases({ ...atf, aka: ['alaskan thunder fuck', 'ATF'] }).slice(0, 1), ['ATF'])
  assert.deepEqual(A.getStrainAliases(gg), ['GG4', 'Gorilla Glue #4', 'Original Glue']) // "GG #4" == "GG4"
  assert.deepEqual(A.getStrainAliases(icb), [])
})

test('Thunder Clap is not an alias of Alaskan Thunder Fuck (sources treat it as a separate cultivar)', () => {
  const all = A.getStrainAlternateNames(atf).join('|').toLowerCase()
  assert.ok(!all.includes('thunder clap') && !all.includes('thunderclap'))
  assert.equal(A.matchesStrainQuery('thunder clap', atf), false)
})

test('every code-level alias carries a source URL', () => {
  for (const [slug, list] of Object.entries(A.SOURCED_ALIASES)) {
    for (const a of list) assert.match(a.source, /^https:\/\//, `${slug}:${a.name}`)
  }
  for (const [slug, v] of Object.entries(A.TITLE_ALIASES)) assert.match(v.source, /^https:\/\//, slug)
})

test('singular/plural spellings are guessed only when safe', () => {
  assert.deepEqual(A.spellingVariants('Ice Cream Beans'), ['Ice Cream Bean'])
  assert.deepEqual(A.spellingVariants('Animal Cookie'), ['Animal Cookies'])
  assert.deepEqual(A.spellingVariants('Blueberry Muffins'), ['Blueberry Muffin'])
  assert.deepEqual(A.spellingVariants('Dos Si Dos'), [])   // too short to guess
  assert.deepEqual(A.spellingVariants('Sour Diesel'), [])
  assert.deepEqual(A.spellingVariants('Granddaddy Purple'), [])
  assert.deepEqual(A.getStrainAlternateNames(icb), ['Ice Cream Bean'])
})

test('search matches names, aliases and spelling variants ignoring case, spaces and punctuation', () => {
  assert.equal(A.matchesStrainQuery('atf', atf), true)
  assert.equal(A.matchesStrainQuery('Alaskan Thunderfuck', atf), true)
  assert.equal(A.matchesStrainQuery('gg 4', gg), true)
  assert.equal(A.matchesStrainQuery('GG#4', gg), true)
  assert.equal(A.matchesStrainQuery('ice cream bean', icb), true)
  assert.equal(A.matchesStrainQuery('blue dream', gg), false)
  assert.equal(A.matchesStrainQuery('a', gg), false)
})

test('title shows a short sourced alias only when it fits 60 characters', () => {
  assert.equal(T.buildStrainTitle('Gorilla Glue', 2026, A.titleAliasFor('gorilla-glue')), 'Gorilla Glue (GG4) Strain: Effects, THC & Review (2026)')
  const atfTitle = T.buildStrainTitle('Alaskan Thunder Fuck', 2026, A.titleAliasFor('alaskan-thunder-fuck'))
  assert.equal(atfTitle, 'Alaskan Thunder Fuck (ATF) Strain: Effects & THC (2026)')
  assert.ok(atfTitle.length <= 60)
  assert.equal(T.buildStrainTitle('Blue Dream'), 'Blue Dream Strain: Effects, THC & Review (2026)')
  // alias already in the name, or too long to fit: fall back to the plain title
  assert.equal(T.buildStrainTitle('GG4', 2026, 'GG4'), 'GG4 Strain: Effects, THC & Review (2026)')
  const long = T.buildStrainTitle('Strawberry Banana Cheesecake Supreme', 2026, 'SBCS')
  assert.ok(!long.includes('(SBCS)'), long)
  assert.equal(A.titleAliasFor('blue-dream'), null)
})

test('description mentions up to two aliases when there is room, and stays within limits', () => {
  const base = {
    name: 'Alaskan Thunder Fuck', strain_type: 'hybrid', thc_min: 16, thc_max: 23,
    short_description: 'A Matanuska Valley sativa-leaning hybrid.',
    effects: [{ effect_name: 'Energetic', effect_type: 'positive' }],
    terpenes: [], flavors: [],
  }
  const d = T.buildStrainDescription({ ...base, aliases: A.getStrainAliases(atf) })
  assert.match(d, /Also known as ATF and Alaskan Thunder\./)
  assert.ok(d.length <= 158, d)
  const none = T.buildStrainDescription({ ...base, aliases: [] })
  assert.doesNotMatch(none, /Also known as/)
})
