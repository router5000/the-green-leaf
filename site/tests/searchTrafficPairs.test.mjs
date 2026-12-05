// Run: node --test tests/*.mjs
// Sanity checks for the generated compare allowlist (scripts/build_compare_allowlist.py).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync(new URL('../src/data/searchTrafficPairs.json', import.meta.url), 'utf8'))

test('allowlist file has pairs and generation metadata', () => {
  assert.ok(Array.isArray(data.pairs) && data.pairs.length > 0)
  assert.match(data.window.start, /^\d{4}-\d{2}-\d{2}$/)
  assert.match(data.window.end, /^\d{4}-\d{2}-\d{2}$/)
})

test('pairs are valid, canonical (alphabetical), unique and not self-pairs', () => {
  const seen = new Set()
  for (const p of data.pairs) {
    assert.match(p.a, /^[a-z0-9-]+$/)
    assert.match(p.b, /^[a-z0-9-]+$/)
    assert.notEqual(p.a, p.b)
    assert.ok(p.a.localeCompare(p.b) < 0, `${p.a} / ${p.b} not in canonical order`)
    assert.ok(!p.a.includes('-vs-') && !p.b.includes('-vs-'), `${p.a}-vs-${p.b} contains -vs-`)
    const k = `${p.a}-vs-${p.b}`
    assert.ok(!seen.has(k), `duplicate ${k}`)
    seen.add(k)
  }
})

test('every pair earned traffic (clicks, or impressions at the recorded threshold)', () => {
  const { minImpressions } = data.criteria
  for (const p of data.pairs) {
    assert.ok(p.clicks >= 1 || p.impressions >= minImpressions, `${p.a}-vs-${p.b}`)
  }
})
