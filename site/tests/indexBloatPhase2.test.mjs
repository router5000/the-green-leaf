// Run: node --test tests/*.mjs
// Phase 2 index-bloat cleanup: trimmed auto compare pairs, 410 on non-allowlisted
// /strains/compare/<a>-vs-<b> paths, query-route behaviour, internal links,
// compare-page trust signals (dateModified + /about link), About page copy.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

const siteRoot = fileURLToPath(new URL('..', import.meta.url))
const tmp = join(siteRoot, '.tmp-tests')
mkdirSync(tmp, { recursive: true })
const href = (name) => pathToFileURL(join(tmp, name)).href
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const put = (name, code) => writeFileSync(join(tmp, name), code)
const q = (s) => JSON.stringify(s)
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

const pairsJson = JSON.parse(read('../src/data/searchTrafficPairs.json'))
const trimmedJson = JSON.parse(read('../src/data/trimmedAutoPairs.json'))
const index = JSON.parse(read('../../strain_index.json')).strains
const catalog = index.map((s) => ({ slug: s.slug, name: s.name, strain_type: 'hybrid', thin: !!s.thin }))

put('p2-compareSlug.mjs', transpile('../src/lib/compareSlug.ts'))
put('p2-pairsData.mjs', transpile('../src/data/strainComparisonPairs.ts', [
  ["import trimmedAutoPairs from './trimmedAutoPairs.json'", 'const trimmedAutoPairs = ' + JSON.stringify(trimmedJson)],
  ["import searchTrafficPairs from './searchTrafficPairs.json'", 'const searchTrafficPairs = ' + JSON.stringify(pairsJson)],
]))
put('p2-pairsDataNoTrim.mjs', transpile('../src/data/strainComparisonPairs.ts', [
  ["import trimmedAutoPairs from './trimmedAutoPairs.json'", 'const trimmedAutoPairs = ' + JSON.stringify({ excluded: [] })],
  ["import searchTrafficPairs from './searchTrafficPairs.json'", 'const searchTrafficPairs = ' + JSON.stringify(pairsJson)],
]))
put('p2-catalogStub.mjs', [
  'export const isThinStrain = (s) => !!s.thin',
  'export const getRelatedStrainsMap = () => new Map()',
  'export const getStrainCatalogSafe = async () => globalThis.__catalog ?? []',
].join('\n') + '\n')
const comparisons = (data, out) => put(out, transpile('../src/lib/strainComparisons.ts', [
  ["'@/data/strainComparisonPairs'", q(href(data))],
  ["'@/lib/strainCatalog'", q(href('p2-catalogStub.mjs'))],
  ["'@/lib/compareSlug'", q(href('p2-compareSlug.mjs'))],
]))
comparisons('p2-pairsData.mjs', 'p2-comparisons.mjs')
comparisons('p2-pairsDataNoTrim.mjs', 'p2-comparisonsNoTrim.mjs')
put('p2-compareIndex.mjs', transpile('../src/lib/compareIndex.ts', [["'@/lib/compareSlug'", q(href('p2-compareSlug.mjs'))]]))
put('p2-compareRobots.mjs', transpile('../src/lib/compareRobots.ts', [
  ["'@/lib/strainCatalog'", q(href('p2-catalogStub.mjs'))],
  ["'@/lib/strainComparisons'", q(href('p2-comparisons.mjs'))],
  ["'@/lib/compareIndex'", q(href('p2-compareIndex.mjs'))],
  ["'@/lib/compareSlug'", q(href('p2-compareSlug.mjs'))],
]))
put('p2-proxy.mjs', transpile('../src/proxy.ts', [
  ["from 'next/server'", "from 'next/server.js'"],
  ["'@/lib/compareSlug'", q(href('p2-compareSlug.mjs'))],
  ["'@/lib/compareRobots'", q(href('p2-compareRobots.mjs'))],
]))
put('p2-contentDates.mjs', transpile('../src/lib/contentDates.ts'))

const slugLib = await import(href('p2-compareSlug.mjs'))
const cmp = await import(href('p2-comparisons.mjs'))
const cmpNoTrim = await import(href('p2-comparisonsNoTrim.mjs'))
const pairsData = await import(href('p2-pairsData.mjs'))
const { isIndexableCompareSlug, isDroppedCompareSlug } = await import(href('p2-compareRobots.mjs'))
const { proxy } = await import(href('p2-proxy.mjs'))
const { NextRequest } = await import('next/server.js')
const dates = await import(href('p2-contentDates.mjs'))

globalThis.__catalog = catalog
const thin = new Set(catalog.filter((s) => s.thin).map((s) => s.slug))
const before = cmpNoTrim.getAllComparisonPairs(catalog)
const after = cmp.getAllComparisonPairs(catalog)
const beforeSlugs = new Set(before.map((p) => p.slug))
const allowed = new Set(after.map((p) => p.slug))
const excluded = new Set(trimmedJson.excluded)
const retained = new Set(trimmedJson.retainedForLinkFloor)
const candidates = read('../../..' + '/strain-report/2026-12-21-auto-pairs-trim-candidates.txt')
const candidateList = (() => {
  try {
    return readFileSync(join(siteRoot, '..', '..', 'strain-report', '2026-12-21-auto-pairs-trim-candidates.txt'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)
  } catch { return null }
})()

const key = (a, b) => slugLib.canonicalCompareSlug(a, b)
const curated = new Set(pairsData.COMPARISON_PAIRS.map(([a, b]) => key(a, b)))
const search = new Set(pairsData.SEARCH_TRAFFIC_PAIRS.map(([a, b]) => key(a, b)))
const manual = new Set(pairsData.MANUAL_SEARCH_PAIRS.map(([a, b]) => key(a, b)))

const call = async (path, headers = {}) => proxy(new NextRequest('https://strainreport.com' + path, { headers }))
const reverse = (slug) => { const [l, r] = slug.split('-vs-'); return r + '-vs-' + l }

// ── trim list ──────────────────────────────────────────────────────────────

test('trim file: 170 excluded + 63 retained = the 233 audit candidates, disjoint', () => {
  assert.equal(trimmedJson.excluded.length, 170)
  assert.equal(trimmedJson.retainedForLinkFloor.length, 63)
  assert.equal(new Set([...excluded, ...retained]).size, 233)
  for (const s of retained) assert.equal(excluded.has(s), false, s)
  if (candidateList) assert.deepEqual([...new Set([...excluded, ...retained])].sort(), [...candidateList].sort())
})

test('candidates were auto pairs only: none is curated, search-earned or manual', () => {
  for (const s of [...excluded, ...retained]) {
    assert.equal(curated.has(s) || search.has(s) || manual.has(s), false, s)
    const p = before.find((x) => x.slug === s)
    if (p) assert.equal(p.curated, false, s + ' must be an auto pair')
  }
})

test('allowlist after trim = before minus excluded; retained candidates stay', () => {
  const expected = before.filter((p) => !excluded.has(p.slug)).map((p) => p.slug)
  assert.deepEqual(after.map((p) => p.slug), expected)
  for (const s of excluded) assert.equal(allowed.has(s), false, 'excluded still allowed: ' + s)
  for (const s of retained) if (beforeSlugs.has(s)) assert.ok(allowed.has(s), 'retained missing: ' + s)
})

test('kept: all 15 curated hub pairs, every search-earned and manual pair that was allowed before', () => {
  assert.equal(pairsData.COMPARISON_PAIRS.length, 15)
  for (const s of curated) if (beforeSlugs.has(s)) assert.ok(allowed.has(s), 'curated ' + s)
  for (const s of search) if (beforeSlugs.has(s)) assert.ok(allowed.has(s), 'search ' + s)
  for (const s of manual) if (beforeSlugs.has(s)) assert.ok(allowed.has(s), 'manual ' + s)
  assert.equal(pairsData.MANUAL_SEARCH_PAIRS.length, 46)
})

test('sitemap compare URLs come only from the trimmed allowlist', () => {
  const src = read('../src/app/sitemap.ts')
  assert.ok(src.includes('getAllComparisonPairs(catalog).map((p) => ({'))
  for (const s of excluded) assert.equal(allowed.has(s), false, s)
})

test('link floor: every strain a retained candidate was kept for still has a compare link', () => {
  // The 63 retained candidates were chosen against the live catalog so no published
  // non-thin strain that had a compare link drops to zero (see trimmedAutoPairs.json).
  const count = new Map()
  for (const p of after) { count.set(p.a, (count.get(p.a) || 0) + 1); count.set(p.b, (count.get(p.b) || 0) + 1) }
  for (const s of retained) {
    if (!beforeSlugs.has(s)) continue
    const [l, r] = s.split('-vs-')
    assert.ok((count.get(l) || 0) > 0 && (count.get(r) || 0) > 0, s)
  }
})

// ── 410 hard drop ──────────────────────────────────────────────────────────

const live = after.find((p) => !thin.has(p.a) && !thin.has(p.b))
const trimmedOne = [...excluded].find((s) => beforeSlugs.has(s))
const slugsOk = catalog.map((s) => s.slug).filter((s) => !thin.has(s))
let stranger = ''
outer: for (const a of slugsOk) for (const b of slugsOk) if (a < b && !beforeSlugs.has(a + '-vs-' + b)) { stranger = a + '-vs-' + b; break outer }

test('proxy: non-allowlisted canonical and reverse-order paths return 410 directly (no 301)', async () => {
  assert.ok(stranger)
  for (const s of [stranger, reverse(stranger)]) {
    const res = await call('/strains/compare/' + s)
    assert.equal(res.status, 410, s)
    assert.equal(res.headers.get('location'), null, s)
  }
})

test('proxy: trimmed auto pair returns 410 in both orders', async () => {
  assert.ok(trimmedOne)
  for (const s of [trimmedOne, reverse(trimmedOne)]) {
    const res = await call('/strains/compare/' + s)
    assert.equal(res.status, 410, s)
    assert.equal(res.headers.get('location'), null, s)
  }
})

test('proxy: allowlisted canonical passes through (200 path, no noindex header); reverse 301s to canonical', async () => {
  const res = await call('/strains/compare/' + live.slug)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('x-robots-tag'), null)
  assert.equal(isIndexableCompareSlug(live.slug, catalog), true)
  const rev = await call('/strains/compare/' + reverse(live.slug))
  assert.equal(rev.status, 301)
  assert.equal(new URL(rev.headers.get('location')).pathname, '/strains/compare/' + live.slug)
})

test('proxy: retained floor pairs stay live', async () => {
  for (const s of retained) if (allowed.has(s)) assert.notEqual((await call('/strains/compare/' + s)).status, 410, s)
})

test('proxy: allowlisted pair with a thin strain is not dropped (stays 200 + noindex)', async () => {
  const tp = after.find((p) => thin.has(p.a) || thin.has(p.b))
  if (!tp) return
  const res = await call('/strains/compare/' + tp.slug)
  assert.notEqual(res.status, 410)
})

test('proxy: fails open (no 410) when the catalog is unavailable', async () => {
  globalThis.__catalog = []
  try {
    assert.equal(await isDroppedCompareSlug(stranger), false)
    assert.notEqual((await call('/strains/compare/' + stranger)).status, 410)
    assert.notEqual((await call('/strains/compare/' + live.slug)).status, 410)
    const rev = await call('/strains/compare/' + reverse(live.slug))
    assert.equal(rev.status, 301)
  } finally { globalThis.__catalog = catalog }
})

test('proxy: unparseable compare slug is not 410 (page still 404s it)', async () => {
  assert.notEqual((await call('/strains/compare/not-a-pair')).status, 410)
})

test('proxy: query route is never dropped; ?a=&b= stays noindex, nofollow', async () => {
  const [a, b] = trimmedOne.split('-vs-')
  const res = await call('/strains/compare?a=' + a + '&b=' + b)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow')
  const src = read('../src/app/strains/compare/page.tsx')
  assert.ok(src.includes('const robots = { index: false, follow: false }'))
  assert.ok(src.includes('redirect(comparePath('))
  assert.ok(src.includes('isIndexableCompareSlug('))
})

test('robots.txt still lets crawlers fetch compare URLs (to see the 410)', () => {
  assert.equal(/strains\/compare/.test(read('../public/robots.txt')), false)
})

// ── internal links ─────────────────────────────────────────────────────────

test('no internal link generator returns a trimmed or non-allowlisted compare path', () => {
  for (const s of catalog) {
    for (const p of cmp.getComparisonPairsForStrain(s.slug, catalog)) {
      assert.ok(allowed.has(p.slug), p.slug)
      assert.equal(excluded.has(p.slug), false, p.slug)
    }
    for (const p of cmp.getIndexableComparisonPairsForStrain(s.slug, catalog, 8)) assert.ok(allowed.has(p.slug), p.slug)
  }
  const sample = catalog.filter((s) => !s.thin).map((s) => s.slug)
  for (const p of cmp.getIndexableComparisonPairsAmong(sample, catalog, 1000)) assert.ok(allowed.has(p.slug), p.slug)
})

test('no source file hardcodes a trimmed compare path', () => {
  const files = ['../src/data/strainComparisonPairs.ts', '../src/app/strains/compare/page.tsx']
  for (const f of files) {
    const txt = read(f)
    for (const s of excluded) assert.equal(txt.includes("'" + s + "'") || txt.includes('"' + s + '"'), false, f + ' ' + s)
  }
})

// ── trust signals ──────────────────────────────────────────────────────────

test('CompareView shows "Data updated" from real strain dates and links to /about', () => {
  const src = read('../src/app/strains/compare/CompareView.tsx')
  assert.ok(src.includes('strainContentUpdatedAt(a)'))
  assert.ok(src.includes('strainContentUpdatedAt(b)'))
  assert.ok(src.includes('Data updated'))
  assert.ok(src.includes('created_at, updated_at'))
  assert.match(src, /<Link href="\/about"/)
  assert.ok(src.includes('dateModified: dataUpdatedAt'))
  assert.ok(src.includes("'@type': 'WebPage'"))
})

test('compare date rule matches strain pages: seed-only rows give no date', () => {
  assert.equal(dates.strainContentUpdatedAt({ created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:10Z' }), null)
  assert.equal(dates.strainContentUpdatedAt({ created_at: '2026-01-01T00:00:00Z', updated_at: '2026-11-23T15:15:48Z' }), '2026-11-23T15:15:48.000Z')
  assert.equal(dates.formatContentDate('2026-11-23T15:15:48.000Z'), 'November 23, 2026')
})

// ── About page ─────────────────────────────────────────────────────────────

test('About page has the new editorial sections and drops the old claims', () => {
  const src = read('../src/app/about/page.tsx')
  assert.ok(src.includes('<h2>Editorial Process &amp; Methodology</h2>'))
  assert.ok(src.includes('<strong>Editorial Review &amp; AI Assistance:</strong>'))
  assert.equal(src.includes('Content Methodology'), false)
  assert.equal(src.includes('AI-Assisted Content'), false)
  assert.equal(src.includes('comprehensive guides at scale'), false)
  for (const h of ['Our Mission', 'What We Cover', 'Legal Disclaimer', 'Affiliate Disclosure', 'Contact Us', 'Our Sources']) assert.ok(src.includes('<h2>' + h + '</h2>'), h)
  assert.ok(src.includes("'@type': 'Organization'"))
})
