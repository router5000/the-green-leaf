// Run: node --test tests/*.mjs
// Phase 1 index-bloat cleanup: compare allowlist consistency, picker routing,
// X-Robots-Tag decisions in proxy.ts, listing pagination robots, /disclaimer redirect.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

const siteRoot = fileURLToPath(new URL('..', import.meta.url))
const tmp = join(siteRoot, '.tmp-tests')
mkdirSync(tmp, { recursive: true })
const href = (name) => pathToFileURL(join(tmp, name)).href
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const put = (name, code) => writeFileSync(join(tmp, name), code)
const BT = String.fromCharCode(96)
const DOLLAR_BRACE = '$' + '{'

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
const q = (s) => JSON.stringify(s)

// ── module graph (real allowlist code, stubbed catalog / Supabase) ──────────
const pairsJson = JSON.parse(read('../src/data/searchTrafficPairs.json'))
const index = JSON.parse(read('../../strain_index.json')).strains
const catalog = index.map((s) => ({ slug: s.slug, name: s.name, strain_type: 'hybrid', thin: !!s.thin }))

put('compareSlug.mjs', transpile('../src/lib/compareSlug.ts'))
put('pairsData.mjs', transpile('../src/data/strainComparisonPairs.ts', [
  ["import searchTrafficPairs from './searchTrafficPairs.json'", 'const searchTrafficPairs = ' + JSON.stringify(pairsJson)],
]))
// Controllable catalog: tests flip globalThis.__catalog (e.g. [] = Supabase outage).
put('catalogStub.mjs', [
  'export const isThinStrain = (s) => !!s.thin',
  'export const isIndexableStrain = (s) => !s.thin && s.sourced !== false',
  'export const isNoindexStrain = (s) => !isIndexableStrain(s)',
  'export const getRelatedStrainsMap = () => new Map()',
  'export const getStrainCatalogSafe = async () => globalThis.__catalog ?? []',
  'export const getStrainCatalog = getStrainCatalogSafe',
].join('\n') + '\n')
put('compareCap.mjs', transpile('../src/lib/compareCap.ts', [["'@/lib/compareSlug'", q(href('compareSlug.mjs'))]]))
put('comparisons.mjs', transpile('../src/lib/strainComparisons.ts', [
  ["'@/data/strainComparisonPairs'", q(href('pairsData.mjs'))],
  ["import compareDemand from '@/data/compareDemand.json'", 'const compareDemand = ' + read('../src/data/compareDemand.json')],
  ["'@/lib/strainCatalog'", q(href('catalogStub.mjs'))],
  ["'@/lib/compareCap'", q(href('compareCap.mjs'))],
]))
put('strainRobots.mjs', transpile('../src/lib/strainRobots.ts', [["'@/lib/strainCatalog'", q(href('catalogStub.mjs'))]]))
put('compareIndex.mjs', transpile('../src/lib/compareIndex.ts', [["'@/lib/compareSlug'", q(href('compareSlug.mjs'))]]))
put('compareRobots.mjs', transpile('../src/lib/compareRobots.ts', [
  ["'@/lib/strainCatalog'", q(href('catalogStub.mjs'))],
  ["'@/lib/strainComparisons'", q(href('comparisons.mjs'))],
  ["'@/lib/compareIndex'", q(href('compareIndex.mjs'))],
]))
put('listingPagination.mjs', transpile('../src/lib/listingPagination.ts'))
put('proxy.mjs', transpile('../src/proxy.ts', [
  ["from 'next/server'", "from 'next/server.js'"],
  ["'@/lib/compareSlug'", q(href('compareSlug.mjs'))],
  ["'@/lib/compareRobots'", q(href('compareRobots.mjs'))],
  ["'@/lib/strainRobots'", q(href('strainRobots.mjs'))],
]))

const slugLib = await import(href('compareSlug.mjs'))
const { getAllComparisonPairs, getComparisonPairsForStrain, getIndexableComparisonPairsForStrain, getIndexableComparisonPairsAmong } =
  await import(href('comparisons.mjs'))
const { shouldIndexCompareSlug } = await import(href('compareIndex.mjs'))
const { isIndexableCompareSlug } = await import(href('compareRobots.mjs'))
const pagination = await import(href('listingPagination.mjs'))
const { proxy } = await import(href('proxy.mjs'))

globalThis.__catalog = catalog
const thin = new Set(catalog.filter((s) => s.thin).map((s) => s.slug))
const pairs = getAllComparisonPairs(catalog)
const allowed = new Set(pairs.map((p) => p.slug))

// ── 1. sitemap <-> allowlist ───────────────────────────────────────────────

test('sitemap.ts builds compare URLs only from getAllComparisonPairs', () => {
  const src = read('../src/app/sitemap.ts')
  const pairTemplate = BT + DOLLAR_BRACE + 'baseUrl}/strains/compare/' + DOLLAR_BRACE + 'p.slug}' + BT
  assert.equal(src.split(pairTemplate).length - 1, 1, 'exactly one pair-URL template in sitemap.ts')
  assert.ok(/getAllComparisonPairs\(catalog\)\s*\.filter\([^\n]*indexableSlugs[^\n]*\)\s*\.map\(\(p\) => \(\{/.test(src), 'compare entries come from the capped set, minus pairs with a noindex strain')
  assert.equal(src.includes('?a='), false)
})

test('every sitemap compare URL is canonical, unique and indexable unless it holds a thin strain', () => {
  assert.ok(pairs.length >= 40 && pairs.length <= 50, 'capped compare set: ' + pairs.length)
  const seen = new Set()
  for (const p of pairs) {
    assert.equal(p.slug, slugLib.canonicalCompareSlug(p.a, p.b), 'alphabetical canonical: ' + p.slug)
    assert.equal(seen.has(p.slug), false, 'duplicate ' + p.slug)
    seen.add(p.slug)
    const hasThin = thin.has(p.a) || thin.has(p.b)
    assert.equal(shouldIndexCompareSlug(p.slug, allowed, thin), !hasThin, p.slug)
  }
})

test('indexable decision == allowlist minus thin; reverse order and strangers are not indexable', () => {
  for (const p of pairs) {
    const expected = !thin.has(p.a) && !thin.has(p.b)
    assert.equal(isIndexableCompareSlug(p.slug, catalog), expected, p.slug)
    const [left, right] = p.slug.split('-vs-')
    assert.equal(isIndexableCompareSlug(right + '-vs-' + left, catalog), false, 'reverse of ' + p.slug)
  }
  assert.equal(isIndexableCompareSlug('blue-dream-vs-not-a-real-strain', catalog), false)
  assert.equal(isIndexableCompareSlug('garbage', catalog), false)
  assert.ok(stranger)
  assert.equal(isIndexableCompareSlug(stranger, catalog), false)
})

test('no internal link generator returns a non-allowlisted or thin compare path', () => {
  for (const s of catalog) {
    for (const p of getComparisonPairsForStrain(s.slug, catalog)) assert.ok(allowed.has(p.slug), 'strain-page link ' + p.slug)
    for (const p of getIndexableComparisonPairsForStrain(s.slug, catalog, 8)) {
      assert.ok(allowed.has(p.slug), 'article link ' + p.slug)
      assert.equal(thin.has(p.a) || thin.has(p.b), false, 'thin strain in ' + p.slug)
    }
  }
  const sample = catalog.filter((s) => !s.thin).slice(0, 60).map((s) => s.slug)
  for (const p of getIndexableComparisonPairsAmong(sample, catalog, 50)) assert.ok(allowed.has(p.slug), p.slug)
})

test('no source file links to the ?a=&b= form except the picker helpers', () => {
  const hits = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (/\.(tsx?|mjs|json)$/.test(name)) {
        const txt = readFileSync(full, 'utf8')
        if (/compareQueryPath\(/.test(txt)) hits.push(relative(siteRoot, full).split('\\').join('/'))
      }
    }
  }
  walk(join(siteRoot, 'src'))
  for (const f of hits.concat(['src/app/sitemap.ts'])) {
    assert.equal(/(href|url)[=:][^\n]*\?a=/.test(readFileSync(join(siteRoot, f), 'utf8')), false, f + ' must not emit a ?a= link')
  }
  assert.deepEqual(hits.sort(), [
    'src/components/CompareAnotherStrain.tsx',
    'src/components/CompareNav.tsx',
    'src/lib/compareSlug.ts',
  ])
})

// ── 2. picker routing ──────────────────────────────────────────────────────

test('picker destination: any pair -> /strains/compare?a=&b= (either order); the server resolves allowlisted pairs to the path', () => {
  const [p] = pairs
  const [left, right] = p.slug.split('-vs-')
  const expected = '/strains/compare?a=' + left + '&b=' + right
  assert.equal(slugLib.compareQueryPath(left, right), expected)
  assert.equal(slugLib.compareQueryPath(right, left), expected)
  // what /strains/compare does with that URL: allowlisted+non-thin -> 307 to the clean path, else render noindex
  const sp = { a: left, b: right }
  const [a, b] = slugLib.parseCompareQuery(sp)
  const slug = slugLib.canonicalCompareSlug(a, b)
  assert.equal(isIndexableCompareSlug(slug, catalog), !thin.has(left) && !thin.has(right))
  assert.equal(slugLib.comparePath(a, b), '/strains/compare/' + p.slug)
  assert.equal(isIndexableCompareSlug(stranger, catalog), false)
})

test('compareQueryPath is alphabetical and URL-encoded; picker components use it', () => {
  assert.equal(slugLib.compareQueryPath('og-kush', 'blue-dream'), '/strains/compare?a=blue-dream&b=og-kush')
  assert.equal(slugLib.compareQueryPath('a b', 'c&d'), '/strains/compare?a=a%20b&b=c%26d')
  for (const f of ['../src/components/CompareAnotherStrain.tsx', '../src/components/CompareNav.tsx']) {
    const src = read(f)
    assert.ok(src.includes('compareQueryPath('), f)
    assert.equal(/comparePath\(/.test(src), false, f + ' must not build a path URL on the client')
  }
})

test('parseCompareQuery / hasCompareQuery', () => {
  assert.deepEqual(slugLib.parseCompareQuery({ a: 'Blue-Dream', b: ' og-kush ' }), ['blue-dream', 'og-kush'])
  assert.deepEqual(slugLib.parseCompareQuery({ a: ['x', 'y'], b: 'z' }), ['x', 'z'])
  assert.equal(slugLib.parseCompareQuery({ a: 'x', b: 'x' }), null)
  assert.equal(slugLib.parseCompareQuery({ a: 'x' }), null)
  assert.equal(slugLib.parseCompareQuery({ a: '', b: 'y' }), null)
  assert.equal(slugLib.hasCompareQuery({}), false)
  assert.equal(slugLib.hasCompareQuery({ a: '' }), true)
  assert.equal(slugLib.hasCompareQuery({ b: 'x' }), true)
})

test('/strains/compare page: noindex,nofollow, canonical hub, shared view, allowlist redirect', () => {
  const src = read('../src/app/strains/compare/page.tsx')
  assert.ok(src.includes('const robots = { index: false, follow: false }'))
  assert.ok(src.includes('canonical: ' + BT + DOLLAR_BRACE + 'baseUrl}/strains/compare' + BT))
  assert.ok(src.includes('redirect(comparePath('))
  assert.ok(src.includes('<CompareView a={a} b={b} />'))
  assert.ok(read('../src/app/strains/compare/[slug]/page.tsx').includes('<CompareView a={a} b={b} />'))
})

// ── 3. X-Robots-Tag via proxy.ts ───────────────────────────────────────────

const { NextRequest } = await import('next/server.js')
const call = async (path, headers = {}) => proxy(new NextRequest('https://strainreport.com' + path, { headers }))
const tag = (res) => res.headers.get('x-robots-tag')

const live = pairs.find((p) => !thin.has(p.a) && !thin.has(p.b))
const thinPair = pairs.find((p) => thin.has(p.a) || thin.has(p.b))
const slugsOk = catalog.map((s) => s.slug).filter((s) => !thin.has(s))
var stranger = ''
for (const a of slugsOk) { for (const b of slugsOk) { if (a < b && !allowed.has(a + '-vs-' + b)) { stranger = a + '-vs-' + b; break } } if (stranger) break }

test('proxy: allowlisted compare path sends no X-Robots-Tag', async () => {
  const res = await call('/strains/compare/' + live.slug)
  assert.equal(tag(res), null)
  assert.equal(res.headers.get('vary'), 'Accept')
})

test('proxy: non-allowlisted compare path sends X-Robots-Tag: noindex, follow', async () => {
  assert.ok(stranger)
  const res = await call('/strains/compare/' + stranger)
  assert.equal(tag(res), 'noindex, follow')
  assert.equal(res.status, 200)
})

test('proxy: thin-strain pair and unparseable slug are noindex too', async () => {
  if (thinPair) assert.equal(tag(await call('/strains/compare/' + thinPair.slug)), 'noindex, follow')
  assert.equal(tag(await call('/strains/compare/not-a-pair')), 'noindex, follow')
})

test('proxy: reverse order still 301s to the canonical path (no header on the redirect)', async () => {
  const res = await call('/strains/compare/' + live.b + '-vs-' + live.a)
  assert.equal(res.status, 301)
  assert.equal(new URL(res.headers.get('location')).pathname, '/strains/compare/' + live.slug)
  assert.equal(tag(res), null)
})

test('proxy: fails open (no header) when the catalog is unavailable', async () => {
  globalThis.__catalog = []
  try {
    assert.equal(tag(await call('/strains/compare/' + live.slug)), null)
    assert.equal(tag(await call('/strains/compare/' + stranger)), null)
  } finally { globalThis.__catalog = catalog }
})

test('proxy: /strains/compare?a=&b= is noindex, nofollow; the bare hub is not', async () => {
  assert.equal(tag(await call('/strains/compare?a=blue-dream&b=og-kush')), 'noindex, nofollow')
  assert.equal(tag(await call('/strains/compare?a=blue-dream')), 'noindex, nofollow')
  assert.equal(tag(await call('/strains/compare')), null)
  assert.equal(tag(await call('/strains/compare?utm_source=x')), null)
  assert.equal(tag(await call('/strains')), null)
  assert.equal(tag(await call('/strains/blue-dream')), null)
})

test('proxy: markdown variants are not tagged', async () => {
  assert.equal(tag(await call('/strains/compare/' + stranger + '.md')), null)
  assert.equal(tag(await call('/strains/compare/' + stranger, { accept: 'text/markdown' })), null)
})

test('robots.txt does not disallow /strains/compare (Google must crawl to see noindex)', () => {
  const candidates = ['../public/robots.txt', '../src/app/robots.ts'].filter((f) => existsSync(new URL(f, import.meta.url)))
  assert.ok(candidates.length)
  for (const f of candidates) assert.equal(/strains\/compare/.test(read(f)), false, f)
})

// ── 4. pagination ──────────────────────────────────────────────────────────

test('parseListingPage / paginationRobots', () => {
  assert.equal(pagination.parseListingPage(undefined), 1)
  assert.equal(pagination.parseListingPage('1'), 1)
  assert.equal(pagination.parseListingPage('0'), 1)
  assert.equal(pagination.parseListingPage('-3'), 1)
  assert.equal(pagination.parseListingPage('abc'), 1)
  assert.equal(pagination.parseListingPage('2'), 2)
  assert.equal(pagination.parseListingPage(['5', '7']), 5)
  assert.equal(pagination.paginationRobots(1), undefined)
  assert.deepEqual(pagination.paginationRobots(2), { index: false, follow: true })
})

test('withListingPagination: page 1 untouched; page 2+ noindex,follow with self canonical', () => {
  const base = { title: 'T', openGraph: { title: 'T', url: 'https://strainreport.com/strains/hybrid' }, alternates: { canonical: 'https://strainreport.com/strains/hybrid' } }
  assert.deepEqual(pagination.withListingPagination(base, '/strains/hybrid', undefined), base)
  assert.deepEqual(pagination.withListingPagination(base, '/strains/hybrid', '1'), base)
  const p2 = pagination.withListingPagination(base, '/strains/hybrid', '2')
  assert.deepEqual(p2.robots, { index: false, follow: true })
  assert.equal(p2.alternates.canonical, 'https://strainreport.com/strains/hybrid?page=2')
  assert.equal(p2.openGraph.url, 'https://strainreport.com/strains/hybrid?page=2')
  assert.equal(p2.title, 'T')
})

// Run the real generateMetadata of the four listing pages against stubs.
put('stubAny.mjs', 'export default function Stub() { return null }\nexport const getPopularStrains = () => []\nexport const getStrainCatalogSafe = async () => []\n')
put('supabaseStub.mjs', [
  'const chain = { select: () => chain, eq: () => chain, ilike: () => chain, then: (res) => res({ count: 100 }) }',
  'export const getSupabase = () => ({ from: () => chain })',
].join('\n') + '\n')
const stubs = (extra = []) => [
  ["'@/components/StrainsListing'", q(href('stubAny.mjs'))],
  ["'@/lib/listingPagination'", q(href('listingPagination.mjs'))],
  ...extra,
]
put('strainsPage.mjs', transpile('../src/app/strains/page.tsx', stubs([
  ["'@/lib/supabase'", q(href('supabaseStub.mjs'))],
  ["'@/components/PopularStrainsBlock'", q(href('stubAny.mjs'))],
  ["'@/lib/strainCatalog'", q(href('stubAny.mjs'))],
  ["'@/lib/strainComparisons'", q(href('stubAny.mjs'))],
])))
const hubs = { '/strains': await import(href('strainsPage.mjs')) }
for (const t of ['indica', 'sativa', 'hybrid']) {
  put(t + 'Page.mjs', transpile('../src/app/strains/' + t + '/page.tsx', stubs()))
  hubs['/strains/' + t] = await import(href(t + 'Page.mjs'))
}

for (const [path, mod] of Object.entries(hubs)) {
  test('generateMetadata ' + path + ': page 1 indexable, ?page=2+ noindex,follow', async () => {
    const meta = (sp) => mod.generateMetadata({ searchParams: Promise.resolve(sp) })
    for (const sp of [{}, { page: '1' }, { page: '0' }, { page: 'junk' }]) {
      const m = await meta(sp)
      assert.equal(m.robots, undefined, path + ' ' + JSON.stringify(sp))
      assert.equal(m.alternates.canonical, 'https://strainreport.com' + path)
    }
    for (const n of ['2', '3', '12']) {
      const m = await meta({ page: n })
      assert.deepEqual(m.robots, { index: false, follow: true }, path + ' page ' + n)
      assert.equal(m.alternates.canonical, 'https://strainreport.com' + path + '?page=' + n)
    }
  })
}

test('/strains keeps its existing noindex rules (?type=, ?compare=)', async () => {
  const meta = (sp) => hubs['/strains'].generateMetadata({ searchParams: Promise.resolve(sp) })
  assert.deepEqual((await meta({ type: 'indica' })).robots, { index: false, follow: true })
  assert.deepEqual((await meta({ compare: 'blue-dream' })).robots, { index: false, follow: true })
})

// ── 5. /disclaimer ─────────────────────────────────────────────────────────

const nextConfig = createRequire(import.meta.url)('../next.config.js')
const redirects = await nextConfig.redirects()
const rule = (src) => redirects.find((r) => r.source === src)

test('/disclaimer: one permanent hop to a live, non-redirecting page (no chain, no loop)', () => {
  const r = rule('/disclaimer')
  assert.ok(r)
  assert.equal(r.statusCode, 301)
  assert.equal(r.destination, '/terms-of-service')
  assert.equal(rule(r.destination), undefined, 'destination must not itself redirect')
  assert.ok(existsSync(new URL('../src/app/terms-of-service/page.tsx', import.meta.url)), 'destination route exists')
  assert.equal(existsSync(new URL('../src/app/disclaimer', import.meta.url)), false, 'no competing /disclaimer route')
  const sources = redirects.map((x) => x.source)
  for (const x of redirects) assert.equal(sources.includes(x.destination), false, x.source + ' -> ' + x.destination + ' chains')
})

test('/disclaimer.md redirects to the Terms markdown variant instead of serving a 200 duplicate', () => {
  const r = rule('/disclaimer.md')
  assert.ok(r)
  assert.equal(r.statusCode, 301)
  assert.equal(r.destination, '/terms-of-service.md')
})


// ── Core-update cleanup (Dec 2026): curated compare set only ───────────────

test('compare allowlist = hub pairs + Search Console demand pairs (capped); no auto-generated pairs', () => {
  const key = (a, b) => [a, b].sort().join('|')
  const hubSrc = read('../src/data/strainComparisonPairs.ts')
  const hub = [...hubSrc.matchAll(/\['([a-z0-9-]+)',\s*'([a-z0-9-]+)'\]/g)].map((m) => key(m[1], m[2]))
  const demand = JSON.parse(read('../src/data/compareDemand.json')).pairs.map((p) => key(p.a, p.b))
  const curated = new Set([...hub, ...demand])
  for (const p of pairs) assert.ok(curated.has(key(p.a, p.b)), 'not a curated pair: ' + p.slug)
  assert.ok(pairs.length <= curated.size)
  assert.equal(read('../src/lib/strainComparisons.ts').includes('AUTO_PAIRS_PER_STRAIN'), false)
})

test('strain pages link at most 3 compare pairs, all curated', () => {
  for (const s of catalog) {
    const links = getComparisonPairsForStrain(s.slug, catalog)
    assert.ok(links.length <= 3, s.slug + ' links ' + links.length)
    for (const p of links) assert.ok(allowed.has(p.slug), p.slug)
  }
})

// ── Round two (Jan 2027): unsourced strain profiles are noindex ────────────

test('proxy: unsourced strain profile gets X-Robots-Tag: noindex, follow; sourced one gets none', async () => {
  const sourced = catalog.find((s) => !s.thin)
  const unsourcedCatalog = catalog.map((s) => (s.slug === sourced.slug ? { ...s, sourced: false } : s))
  assert.equal(tag(await call('/strains/' + sourced.slug)), null)
  globalThis.__catalog = unsourcedCatalog
  try {
    assert.equal(tag(await call('/strains/' + sourced.slug)), 'noindex, follow')
    // hubs and unknown slugs are never tagged by the strain rule
    assert.equal(tag(await call('/strains/indica')), null)
    assert.equal(tag(await call('/strains/a-z')), null)
  } finally { globalThis.__catalog = catalog }
})

test('proxy: thin strain profile is noindex too; strain rule fails open without a catalog', async () => {
  const thinStrain = catalog.find((s) => s.thin)
  if (thinStrain) assert.equal(tag(await call('/strains/' + thinStrain.slug)), 'noindex, follow')
  globalThis.__catalog = []
  try {
    if (thinStrain) assert.equal(tag(await call('/strains/' + thinStrain.slug)), null)
  } finally { globalThis.__catalog = catalog }
})

test('compare pairs with an unsourced strain are not indexable and not linked', () => {
  const victim = pairs[0]
  const unsourcedCatalog = catalog.map((s) => (s.slug === victim.a ? { ...s, sourced: false } : s))
  assert.equal(isIndexableCompareSlug(victim.slug, unsourcedCatalog), false)
  for (const p of getAllComparisonPairs(unsourcedCatalog)) assert.ok(p.a !== victim.a && p.b !== victim.a, p.slug)
  for (const s of unsourcedCatalog) {
    for (const p of getComparisonPairsForStrain(s.slug, unsourcedCatalog)) assert.ok(p.a !== victim.a && p.b !== victim.a, 'linked ' + p.slug)
  }
})
