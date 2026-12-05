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
const { buildStateMetaDescription, STATE_DESC_MAX } = await load('../src/lib/stateSeoText.ts')
const { statesData } = await load('../src/data/statesData.ts')
const REVIEWED = 'November 2026'

test('every state description is answer-first, under 155 characters and ends cleanly', () => {
  assert.ok(statesData.length >= 50)
  for (const s of statesData) {
    const d = buildStateMetaDescription(s, REVIEWED)
    assert.ok(d.length <= STATE_DESC_MAX && d.length < 155, `${s.slug} ${d.length}: ${d}`)
    assert.match(d, /[.]$/, d)
    assert.ok(d.includes(s.name), d)
    const first = d.split('.')[0]
    if (s.legalStatus === 'recreational') assert.match(first, /^Yes, adult-use cannabis is legal in /, d)
    if (s.legalStatus === 'medical') assert.match(first, /allows medical cannabis only; adult-use is not legal$/, d)
    if (s.legalStatus === 'illegal') assert.match(first, /^No, cannabis is not legal in /, d)
  }
})

test('every state description keeps the review date', () => {
  for (const s of statesData) {
    assert.match(buildStateMetaDescription(s, REVIEWED), /Reviewed November 2026\.$/, s.slug)
  }
})

test('descriptions only state facts present in the data', () => {
  const ar = statesData.find((s) => s.slug === 'arkansas')
  assert.match(buildStateMetaDescription(ar, REVIEWED), /^Arkansas allows medical cannabis only; adult-use is not legal\. Possession: 2\.5 oz per 14-day period\./)
  // a limit too long to fit is dropped whole, never cut at a ';' (that could change its meaning)
  const wa = statesData.find((s) => s.slug === 'washington')
  assert.doesNotMatch(buildStateMetaDescription(wa, REVIEWED), /Possession:/)
  const id = statesData.find((s) => s.slug === 'idaho')
  assert.doesNotMatch(buildStateMetaDescription(id, REVIEWED), /Possession:|Home grow:/)
  const ak = statesData.find((s) => s.slug === 'alaska')
  assert.match(buildStateMetaDescription(ak, REVIEWED), /Possession: 1 oz in public; up to 1 lb at home\./)
})
