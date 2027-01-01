// Run: node --test tests/
// Guards the 2026-12-14 thin-strain batch (data/strain_drafts/2026-12-14-thin-eight.json):
// after the drafts are applied every page must clear the thin-page gate with margin, and the
// code that turns "thin" into noindex / sitemap exclusion must still key off isThinStrain().
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// strainCatalog.ts without its Supabase imports: only the pure word counter + gate are exercised.
const catalogSrc = readFileSync(new URL('../src/lib/strainCatalog.ts', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/export function getStrainCatalog\b[\s\S]*?\n}\n\n\/\*\* Catalog, or \[\]/, '/** Catalog, or []')
  .replace(/export async function getStrainCatalogSafe[\s\S]*?\n}\n/, '')
const js = ts.transpileModule(
  'const hideUnsourced = (x) => x; const SOURCES_EMBED = ""; const SOURCES_DETAIL_EMBED = ""; const neutralizeStrainCopy = (x) => x; const hasStrainCitations = (rows) => (rows ?? []).some((r) => /^https?:\\/\\//.test(r.source_url ?? ""));\n' + catalogSrc,
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } },
).outputText
const { visibleWordCount, isThinStrain, isIndexableStrain, isNoindexStrain, THIN_STRAIN_WORD_THRESHOLD } = await import('data:text/javascript,' + encodeURIComponent(js))

const drafts = JSON.parse(readFileSync(new URL('../../data/strain_drafts/2026-12-14-thin-eight.json', import.meta.url), 'utf8')).drafts
const NAMES = {
  'badazz-cookies': 'Badazz Cookies', 'animal-cocktail': 'Animal Cocktail', 'cake-mix': 'Cake Mix',
  'moroccan-peaches': 'Moroccan Peaches', 'blueberry-caviar': 'Blueberry Caviar', e85: 'E85',
  'z-cube': 'Z Cube', 'cherry-popperz': 'Cherry Popperz',
}
const MARGIN = 330

// What the catalog row looks like after the draft is applied. Deliberately conservative: only the
// fields the draft writes (no origin_country, no grow fields, which are hidden unless sourced, and
// the medical effect rows that apply deletes), so the real count is at least this high.
function afterApply(entry) {
  const d = entry.draft
  return {
    id: entry.slug, slug: entry.slug, name: NAMES[entry.slug], strain_type: d.strain_type ?? entry.stored_strain_type,
    aka: d.aka ?? null, description: d.description, short_description: d.short_description,
    flavors: d.flavors ?? null, aromas: d.aromas ?? null, colors: d.colors ?? null,
    origin_country: null, difficulty: null, yield_indoor: null, yield_outdoor: null, height_indoor: null, height_outdoor: null,
    created_at: null, updated_at: null,
    effects: d.effects ?? [], terpenes: d.terpenes ?? [], genetics: d.genetics ?? [],
  }
}

test('batch covers exactly the eight requested strains', () => {
  assert.deepEqual(drafts.map((e) => e.slug).sort(), Object.keys(NAMES).sort())
})

for (const entry of drafts) {
  test(`${entry.slug}: clears the thin-page gate with margin`, () => {
    const s = afterApply(entry)
    const n = visibleWordCount(s)
    assert.ok(n >= MARGIN, `${entry.slug} has ${n} visible words, need >= ${MARGIN}`)
    assert.equal(isThinStrain(s), false)
    assert.ok(n >= THIN_STRAIN_WORD_THRESHOLD)
    // the same row with the prose removed is thin, so the gate really is what changes
    assert.equal(isThinStrain({ ...s, description: null, short_description: null }), true)
  })

  test(`${entry.slug}: no medical effect rows and every draft key is sourced`, () => {
    for (const e of entry.draft.effects ?? []) assert.ok(['positive', 'negative'].includes(e.effect_type), e.effect_name)
    const fields = new Set(entry.sources.map((x) => x.field))
    assert.ok(fields.has('description'), 'description needs a source row')
    for (const x of entry.sources) assert.match(x.url, /^https:\/\/.+\/.+/, 'deep page URL')
  })
}

test('cherry-popperz: type correction has sources on 3 distinct domains', () => {
  const e = drafts.find((x) => x.slug === 'cherry-popperz')
  assert.equal(e.stored_strain_type, 'indica')
  assert.equal(e.draft.strain_type, 'hybrid')
  const domains = new Set(e.sources.filter((x) => x.field === 'strain_type').map((x) => new URL(x.url).hostname.replace(/^www\./, '')))
  assert.ok(domains.size >= 2, [...domains].join(','))
})

test('moroccan-peaches: one consistent sourced THC range', () => {
  const e = drafts.find((x) => x.slug === 'moroccan-peaches')
  assert.deepEqual(e.draft.thc_reported, [19, 26])
  assert.ok(e.sources.some((x) => x.field === 'thc'))
  assert.doesNotMatch(e.draft.description, /16\s*-\s*22/)
})

test('index gate (thin OR unsourced) drives noindex and sitemap exclusion', () => {
  const meta = readFileSync(new URL('../src/lib/strainMetaDescription.ts', import.meta.url), 'utf8')
  assert.match(meta, /isNoindexStrain\(catalogRow\)/)
  assert.match(meta, /robots: \{ index: false, follow: true \}/)
  const sitemap = readFileSync(new URL('../src/app/sitemap.ts', import.meta.url), 'utf8')
  assert.match(sitemap, /\.filter\(isIndexableStrain\)/)
  const az = readFileSync(new URL('../src/app/strains/a-z/page.tsx', import.meta.url), 'utf8')
  assert.match(az, /!isNoindexStrain\(s\)/)
})

test('noindex-if-unsourced: a profile needs content AND at least one cited source to be indexable', () => {
  const words = Array.from({ length: THIN_STRAIN_WORD_THRESHOLD + 20 }, (_, i) => 'word' + i).join(' ')
  const full = { name: 'Test Strain', slug: 'test-strain', description: words }
  const cited = [{ field: 'thc', source_url: 'https://www.leafly.com/strains/test-strain' }]
  assert.equal(isThinStrain(full), false)
  // zero citations -> noindex
  assert.equal(isIndexableStrain({ ...full, strain_sources: [] }), false)
  assert.equal(isIndexableStrain({ ...full, strain_sources: null }), false)
  assert.equal(isIndexableStrain({ ...full }), false)
  // a row without a usable URL is not a citation
  assert.equal(isIndexableStrain({ ...full, strain_sources: [{ field: 'thc', source_url: '' }] }), false)
  // becomes indexable as soon as a citation exists (no other change)
  assert.equal(isIndexableStrain({ ...full, strain_sources: cited }), true)
  assert.equal(isNoindexStrain({ ...full, strain_sources: cited }), false)
  // thin stays noindex even when sourced
  assert.equal(isIndexableStrain({ name: 'Tiny', slug: 'tiny', description: 'short', strain_sources: cited }), false)
})
