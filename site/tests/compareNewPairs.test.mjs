// Run: node --test tests/*.mjs
// Part C compare-pair additions (manual allowlist entries), the article/compare link
// helpers, and "no links to noindex strains". Uses the committed strain_index.json
// (name, slug, thin flag from refresh_strain_index.py) as the catalog snapshot.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import ts from 'typescript'

const siteRoot = fileURLToPath(new URL('..', import.meta.url))
const tmp = join(siteRoot, '.tmp-tests')
mkdirSync(tmp, { recursive: true })
const href = (name) => pathToFileURL(join(tmp, name)).href
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

function transpile(rel, replacements = []) {
  let src = read(rel)
  for (const [from, to] of replacements) {
    assert.ok(src.includes(from), 'missing import to replace: ' + from)
    src = src.replace(from, to)
  }
  return ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
}
const put = (name, code) => writeFileSync(join(tmp, name), code)

const pairsJson = JSON.parse(read('../src/data/searchTrafficPairs.json'))
const index = JSON.parse(read('../../strain_index.json')).strains
const bySlug = new Map(index.map((s) => [s.slug, s]))
const thinSlugs = new Set(index.filter((s) => s.thin).map((s) => s.slug))

// ── module graph with stubs (no Supabase, no markdown pipeline) ────────────
put('compareSlug.mjs', transpile('../src/lib/compareSlug.ts'))
const dataWith = (pairs) => transpile('../src/data/strainComparisonPairs.ts', [
  ["import searchTrafficPairs from './searchTrafficPairs.json'", 'const searchTrafficPairs = ' + JSON.stringify({ ...pairsJson, pairs })],
])
put('pairsData.mjs', dataWith(pairsJson.pairs))
put('pairsDataNoManual.mjs', dataWith(pairsJson.pairs.filter((p) => !p.manual)))
put('catalogStub.mjs', 'export const isThinStrain = (s) => !!s.thin\nexport const isIndexableStrain = (s) => !s.thin && s.sourced !== false\nexport const isNoindexStrain = (s) => !isIndexableStrain(s)\nexport const getRelatedStrainsMap = () => new Map()\n')
put('compareCap.mjs', transpile('../src/lib/compareCap.ts', [["'@/lib/compareSlug'", JSON.stringify(href('compareSlug.mjs'))]]))
const demandJson = JSON.parse(read('../src/data/compareDemand.json'))
const comparisons = (data) => transpile('../src/lib/strainComparisons.ts', [
  ["'@/data/strainComparisonPairs'", JSON.stringify(href(data))],
  ["import compareDemand from '@/data/compareDemand.json'", 'const compareDemand = ' + JSON.stringify(demandJson)],
  ["'@/lib/strainCatalog'", JSON.stringify(href('catalogStub.mjs'))],
  ["'@/lib/compareCap'", JSON.stringify(href('compareCap.mjs'))],
])
put('comparisons.mjs', comparisons('pairsData.mjs'))

const postsDir = new URL('../content/posts/', import.meta.url)
put('postsStub.mjs', 'import { readdirSync } from "node:fs"\nexport const getSortedPostsData = () => readdirSync(' + JSON.stringify(fileURLToPath(postsDir)) +
  ').filter((f) => f.endsWith(".md")).map((f) => ({ slug: f.replace(/\\.md$/, ""), title: f, meta_description: "" }))\n')
put('terpenesStub.mjs', 'export const hasTerpeneHub = () => true\n')
put('articleLinks.mjs', transpile('../src/lib/strainArticleLinks.ts', [
  ["'@/lib/posts'", JSON.stringify(href('postsStub.mjs'))],
  ["'@/lib/terpenes'", JSON.stringify(href('terpenesStub.mjs'))],
]))
put('nextLinkStub.mjs', 'import { createElement } from "react"\nexport default function Link({ href, children, ...rest }) { return createElement("a", { href, ...rest }, children) }\n')
put('RelatedComparisons.mjs', transpile('../src/components/RelatedComparisons.tsx', [["from 'next/link'", 'from ' + JSON.stringify(href('nextLinkStub.mjs'))]]))

const data = await import(href('pairsData.mjs'))
const { getAllComparisonPairs, getComparisonPairsForStrain, getIndexableComparisonPairsForStrain, getIndexableComparisonPairsAmong } =
  await import(href('comparisons.mjs'))
const { canonicalCompareSlug } = await import(href('compareSlug.mjs'))
const { getStrainLinkForArticle, findArticlesForStrain } = await import(href('articleLinks.mjs'))
const { default: RelatedComparisons } = await import(href('RelatedComparisons.mjs'))

const catalog = index.map((s) => ({ slug: s.slug, name: s.name, strain_type: 'hybrid', thin: !!s.thin }))

// The 46 ranked pairs from the Part C review (Dec 14 2026), canonical slugs.
const PART_C = `
gush-mints-vs-kush-mints durban-poison-vs-jack-herer blue-dream-vs-wedding-cake jack-herer-vs-super-lemon-haze
green-crack-vs-jack-herer bubba-kush-vs-pre-98-bubba-kush lemon-haze-vs-super-lemon-haze biscotti-vs-runtz
amnesia-haze-vs-blue-dream biscotti-vs-do-si-dos amnesia-haze-vs-super-lemon-haze cherry-pie-vs-gorilla-glue
birthday-cake-vs-wedding-cake do-si-dos-vs-wedding-cake blue-dream-vs-pineapple-express granddaddy-purple-vs-skywalker-og
sour-diesel-vs-super-lemon-haze maui-wowie-vs-pineapple-express gelato-vs-white-runtz sour-diesel-vs-trainwreck
amnesia-haze-vs-sour-diesel blue-dream-vs-green-crack blue-dream-vs-jack-herer bubba-kush-vs-og-kush
ice-cream-cake-vs-wedding-cake runtz-vs-zkittlez gelato-vs-sunset-sherbet girl-scout-cookies-vs-wedding-cake
lemon-cherry-gelato-vs-runtz afghan-kush-vs-hindu-kush og-kush-vs-wedding-cake gorilla-glue-vs-wedding-cake
blue-dream-vs-strawberry-cough blue-dream-vs-trainwreck chemdawg-vs-sour-diesel northern-lights-vs-skywalker-og
pineapple-express-vs-strawberry-cough sunset-sherbet-vs-wedding-cake kush-mints-vs-wedding-cake blue-dream-vs-super-lemon-haze
blue-dream-vs-maui-wowie blue-dream-vs-durban-poison durban-poison-vs-sour-diesel granddaddy-purple-vs-wedding-cake
blue-dream-vs-northern-lights northern-lights-vs-og-kush
`.trim().split(/\s+/)

const manual = pairsJson.pairs.filter((p) => p.manual)

test('Part C: all 46 ranked pairs are in searchTrafficPairs.json as manual entries', () => {
  assert.equal(PART_C.length, 46)
  const have = new Set(manual.map((p) => p.a + '-vs-' + p.b))
  for (const slug of PART_C) assert.ok(have.has(slug), 'missing ' + slug)
  assert.equal(manual.length, 46)
  for (const p of manual) assert.ok(typeof p.reason === 'string' && p.reason.length > 0, p.a + '/' + p.b + ' needs a reason')
})

test('manual pairs use the alphabetical canonical order, so no proxy.ts 301 is needed', () => {
  for (const p of manual) assert.equal(p.a + '-vs-' + p.b, canonicalCompareSlug(p.a, p.b))
})

test('every manual pair has two existing, non-thin (indexable) strains', () => {
  for (const p of manual) {
    for (const slug of [p.a, p.b]) {
      assert.ok(bySlug.has(slug), slug + ' is not a published strain (' + p.a + ' vs ' + p.b + ')')
      assert.ok(!thinSlugs.has(slug), slug + ' is thin/noindex (' + p.a + ' vs ' + p.b + ')')
    }
  }
})

test('the hub list (COMPARISON_PAIRS) stays at 15 and does not contain the new pairs', () => {
  assert.equal(data.COMPARISON_PAIRS.length, 15)
  const hub = new Set(data.COMPARISON_PAIRS.map(([a, b]) => canonicalCompareSlug(a, b)))
  for (const slug of PART_C) assert.ok(!hub.has(slug), slug + ' leaked into the hub list')
  assert.deepEqual(data.MANUAL_SEARCH_PAIRS.length, 46)
  assert.equal(data.SEARCH_TRAFFIC_PAIRS.length, pairsJson.pairs.length - 46)
})

test('compare cap: at most 50 pairs, hub pairs first, canonical and unique, no noindex strain', () => {
  const pairs = getAllComparisonPairs(catalog)
  assert.ok(pairs.length <= 50, 'got ' + pairs.length)
  assert.ok(pairs.length >= 40, 'cap should be nearly filled from demand pairs, got ' + pairs.length)
  const slugs = pairs.map((p) => p.slug)
  assert.equal(new Set(slugs).size, slugs.length, 'duplicate pair')
  for (const p of pairs) {
    assert.ok(!thinSlugs.has(p.a) && !thinSlugs.has(p.b), p.slug + ' includes a thin strain')
    assert.equal(p.slug, canonicalCompareSlug(p.a, p.b))
  }
  const hub = data.COMPARISON_PAIRS.map(([a, b]) => canonicalCompareSlug(a, b))
    .filter((s) => { const [a, b] = s.split('-vs-'); return bySlug.has(a) && bySlug.has(b) && !thinSlugs.has(a) && !thinSlugs.has(b) })
  assert.deepEqual(slugs.slice(0, hub.length), hub, 'eligible hub pairs come first, in hub order')
})

test('compare cap: demand pairs follow by clicks, then impressions', () => {
  const pairs = getAllComparisonPairs(catalog)
  const demandBySlug = new Map(demandJson.pairs.map((p) => [canonicalCompareSlug(p.a, p.b), p]))
  const hub = new Set(data.COMPARISON_PAIRS.map(([a, b]) => canonicalCompareSlug(a, b)))
  const rest = pairs.filter((p) => !hub.has(p.slug)).map((p) => demandBySlug.get(p.slug))
  for (const d of rest) assert.ok(d, 'non-hub pair without Search Console demand')
  for (let i = 1; i < rest.length; i++) {
    const x = rest[i - 1], y = rest[i]
    assert.ok(x.clicks > y.clicks || (x.clicks === y.clicks && x.impressions >= y.impressions), 'out of order at ' + i)
  }
})

test('compare cap: a pair drops out while either strain is unsourced, and its slot goes to the next pair', () => {
  const before = getAllComparisonPairs(catalog).map((p) => p.slug)
  const victim = before.find((s) => s.startsWith('blue-dream-vs-') || s.endsWith('-vs-blue-dream'))
  assert.ok(victim, 'expected a blue-dream pair in the capped set')
  const unsourced = catalog.map((s) => (s.slug === 'blue-dream' ? { ...s, sourced: false } : s))
  const after = getAllComparisonPairs(unsourced).map((p) => p.slug)
  for (const s of after) assert.ok(!s.split('-vs-').includes('blue-dream'), s + ' kept with an unsourced strain')
  assert.ok(after.length <= 50)
  if (before.length === 50) assert.equal(after.length, 50, 'freed slots are refilled from the demand list')
})

test('compare cap: variant pairs from the demand list are skipped', async () => {
  const { selectCappedComparePairs } = await import(href('compareCap.mjs'))
  const out = selectCappedComparePairs({
    hub: [['og-kush', 'blue-dream']],
    demand: [
      { a: 'runtz', b: 'runtz-auto', clicks: 9, impressions: 90 },
      { a: 'gelato', b: 'runtz', clicks: 1, impressions: 50 },
      { a: 'biscotti', b: 'gelato', clicks: 1, impressions: 80 },
    ],
    isEligible: () => true,
    isVariantPair: (a, b) => a.startsWith(b + '-') || b.startsWith(a + '-'),
    cap: 3,
  })
  assert.deepEqual(out.map((p) => p.slug), ['blue-dream-vs-og-kush', 'biscotti-vs-gelato', 'gelato-vs-runtz'])
  assert.deepEqual(out.map((p) => p.source), ['hub', 'demand', 'demand'])
})

test('indexable article helpers never return a pair with a thin strain', () => {
  const thinned = catalog.map((s) => (s.slug === 'blue-dream' ? { ...s, thin: true } : s))
  for (const p of getIndexableComparisonPairsForStrain('og-kush', thinned, 8)) {
    assert.ok(p.a !== 'blue-dream' && p.b !== 'blue-dream', p.slug)
  }
  assert.equal(getIndexableComparisonPairsForStrain('blue-dream', thinned, 8).length, 0)
  assert.ok(getIndexableComparisonPairsForStrain('blue-dream', catalog, 4).length > 0)
  assert.ok(getIndexableComparisonPairsForStrain('blue-dream', catalog, 4).length <= 4)
  const among = getIndexableComparisonPairsAmong(['blue-dream', 'sour-diesel', 'og-kush'], catalog, 10)
  assert.ok(among.length > 0)
  for (const p of among) assert.ok(['blue-dream', 'sour-diesel', 'og-kush'].includes(p.a) && ['blue-dream', 'sour-diesel', 'og-kush'].includes(p.b))
  assert.deepEqual(getIndexableComparisonPairsAmong(['blue-dream'], catalog), [])
  // sanity: the unfiltered helper can return more than the indexable one never fewer-than-valid
  assert.ok(getComparisonPairsForStrain('blue-dream', catalog).length >= getIndexableComparisonPairsForStrain('blue-dream', catalog, 8).length)
})

test('gorilla-glue-4 review links to /strains/gorilla-glue (the old slug 404ed)', () => {
  const link = getStrainLinkForArticle('gorilla-glue-4-strain-review')
  assert.equal(link.strainSlug, 'gorilla-glue')
  assert.equal(link.strainName, 'Gorilla Glue #4')
  assert.ok(findArticlesForStrain('gorilla-glue').some((a) => a.slug === 'gorilla-glue-4-strain-review'))
  assert.deepEqual(findArticlesForStrain('gorilla-glue-4'), [])
})

test('every article that has a strain profile card points at an existing, non-thin strain', () => {
  const posts = readdirSync(postsDir).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''))
  let checked = 0
  for (const slug of posts) {
    const link = getStrainLinkForArticle(slug)
    if (!link) continue
    checked++
    assert.ok(bySlug.has(link.strainSlug), slug + ' links to missing strain /strains/' + link.strainSlug)
    assert.ok(!thinSlugs.has(link.strainSlug), slug + ' links to noindex strain /strains/' + link.strainSlug)
  }
  assert.ok(checked >= 5)
})

test('no article body links to a noindex (thin) or nonexistent strain page', () => {
  const allowedHubs = new Set(['compare', 'a-z', 'indica', 'sativa', 'hybrid'])
  for (const f of readdirSync(postsDir).filter((f) => f.endsWith('.md'))) {
    const text = readFileSync(new URL(f, postsDir), 'utf8')
    for (const m of text.matchAll(/\/strains\/([a-z0-9-]+)/g)) {
      const slug = m[1]
      if (allowedHubs.has(slug)) continue
      assert.ok(bySlug.has(slug), f + ' links to unknown strain /strains/' + slug)
      assert.ok(!thinSlugs.has(slug), f + ' links to noindex strain /strains/' + slug)
    }
  }
})

test('RelatedComparisons renders crawlable links, and nothing when there are no pairs', () => {
  const html = renderToString(createElement(RelatedComparisons, {
    title: 'Compare Blue Dream with other strains',
    items: [{ href: '/strains/compare/blue-dream-vs-sour-diesel', label: 'Blue Dream vs Sour Diesel' }],
  }))
  assert.match(html, /href="\/strains\/compare\/blue-dream-vs-sour-diesel"/)
  assert.match(html, /Blue Dream vs Sour Diesel/)
  assert.match(html, /href="\/strains\/compare"/)
  assert.equal(renderToString(createElement(RelatedComparisons, { items: [] })), '')
})
