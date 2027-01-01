// Run: node --test tests/
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const src = readFileSync(new URL('../src/lib/sourcedFields.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const { hideUnsourced, groupStrainCitations, hasStrainCitations } = await import('data:text/javascript,' + encodeURIComponent(js))

const base = {
  name: 'X', flowering_time_days: 62, yield_indoor: '1.5-2 oz/ft²', yield_outdoor: '14-18 oz/plant',
  height_indoor: 'Medium', height_outdoor: 'Tall', difficulty: 'moderate',
  terpenes: [{ terpene_name: 'Myrcene', percentage: 0.5 }],
}

test('hides grow fields and terpene % with no sources', () => {
  const r = hideUnsourced({ ...base, strain_sources: [] })
  for (const f of ['flowering_time_days', 'yield_indoor', 'yield_outdoor', 'height_indoor', 'height_outdoor', 'difficulty'])
    assert.equal(r[f], null, f)
  assert.equal(r.terpenes[0].percentage, null)
  assert.equal(r.terpenes[0].terpene_name, 'Myrcene')
  assert.equal(base.yield_indoor, '1.5-2 oz/ft²') // input not mutated
})

test('keeps backed fields', () => {
  const r = hideUnsourced({ ...base, strain_sources: [{ field: 'yield_indoor' }, { field: 'terpene_pct' }, { field: 'description' }] })
  assert.equal(r.yield_indoor, '1.5-2 oz/ft²')
  assert.equal(r.flowering_time_days, null)
  assert.equal(r.terpenes[0].percentage, 0.5)
})

test('missing embed = unsourced', () => {
  assert.equal(hideUnsourced({ ...base }).difficulty, null)
})

test('groupStrainCitations: one citation per URL with the claims it backs', () => {
  const rows = [
    { field: 'thc', source_url: 'https://www.leafly.com/strains/blue-dream', source_name: 'Leafly', retrieved_at: '2026-11-02T00:00:00Z' },
    { field: 'description', source_url: 'https://www.leafly.com/strains/blue-dream', source_name: 'Leafly', retrieved_at: '2026-11-03T00:00:00Z' },
    { field: 'genetics', source_url: 'https://www.allbud.com/marijuana-strains/sativa-dominant-hybrid/blue-dream', source_name: null },
  ]
  const c = groupStrainCitations(rows)
  assert.equal(c.length, 2)
  assert.equal(c[0].name, 'Leafly')
  assert.deepEqual(c[0].claims, ['overview (history, breeder & background)', 'THC range'])
  assert.equal(c[0].retrievedAt, '2026-11-03T00:00:00Z')
  assert.equal(c[1].name, 'allbud.com') // falls back to the host, never an invented name
  assert.deepEqual(c[1].claims, ['genetics & lineage'])
})

test('groupStrainCitations: no rows / bad URLs -> nothing to render', () => {
  assert.deepEqual(groupStrainCitations(null), [])
  assert.deepEqual(groupStrainCitations([{ field: 'thc' }]), [])
  assert.deepEqual(groupStrainCitations([{ field: 'thc', source_url: 'javascript:alert(1)' }, { field: 'thc', source_url: 'not a url' }]), [])
})

test('hasStrainCitations: true only with a usable http(s) source URL', () => {
  assert.equal(hasStrainCitations([]), false)
  assert.equal(hasStrainCitations(null), false)
  assert.equal(hasStrainCitations([{ field: 'thc', source_url: '' }, { field: 'thc', source_url: 'ftp://x.org/a' }]), false)
  assert.equal(hasStrainCitations([{ field: 'thc', source_url: 'https://www.leafly.com/strains/x' }]), true)
})
