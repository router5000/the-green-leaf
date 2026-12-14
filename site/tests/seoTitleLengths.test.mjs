// Run: node --test tests/*.mjs
// Length checks for the Dec 2026 CTR rewrites: /states titles and descriptions,
// and article document titles and meta descriptions.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import ts from 'typescript'

const load = async (rel) => {
  const src = readFileSync(new URL(rel, import.meta.url), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
  return import('data:text/javascript,' + encodeURIComponent(js))
}
const { buildStateTitle, buildStateMetaDescription, STATE_TITLE_MAX, STATE_DESC_MAX, MEDICAL_POSSESSION_SHORT } =
  await load('../src/lib/stateSeoText.ts')
const { articleDocumentTitle, ARTICLE_TITLE_MAX } = await load('../src/lib/articleTitle.ts')
const { statesData } = await load('../src/data/statesData.ts')
const { STATES_LAST_REVIEWED } = await load('../src/data/statesContent.ts')

const TITLE_MAX = 60
const DESC_MAX = 155

const STATE_PATTERN = {
  recreational: (n) => `Is Weed Legal in ${n}? 2026 Laws & Limits`,
  medical: (n) => `Is Weed Legal in ${n}? Medical-Only Rules (2026)`,
  illegal: (n) => `Is Weed Legal in ${n}? 2026 Laws & Penalties`,
}

test('every state title follows the pattern for its legal status and is <= 60 chars', () => {
  assert.ok(statesData.length >= 50)
  assert.equal(STATE_TITLE_MAX, TITLE_MAX)
  for (const s of statesData) {
    const t = buildStateTitle(s)
    assert.equal(t, STATE_PATTERN[s.legalStatus](s.name), s.slug)
    assert.ok(t.length <= TITLE_MAX, `${s.slug} title ${t.length}: ${t}`)
    assert.doesNotMatch(t, /Strain Report/, `${s.slug}: brand must not be in the state title`)
  }
})

test('a hypothetical state name too long for the pattern falls back to a shorter title', () => {
  const t = buildStateTitle({ name: 'Commonwealth of Pennsylvania', legalStatus: 'medical' })
  assert.ok(t.length <= TITLE_MAX, t)
})

test('layout.tsx has no title template, so page titles render as written', () => {
  const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(layout, /template\s*:/)
})

test('every state description is <= 155 chars, and medical-only states are not left on the bare line', () => {
  for (const s of statesData) {
    const d = buildStateMetaDescription(s, STATES_LAST_REVIEWED)
    assert.ok(d.length <= STATE_DESC_MAX && d.length <= DESC_MAX, `${s.slug} ${d.length}: ${d}`)
    if (s.legalStatus === 'medical') {
      const bare = `${s.name} allows medical cannabis only; adult-use is not legal. Reviewed ${STATES_LAST_REVIEWED}.`
      assert.notEqual(d, bare, `${s.slug} fell back to the bare line`)
      assert.match(d, / (Possession|Home grow): /, `${s.slug}: ${d}`)
    }
  }
})

test('short medical possession phrases only exist for medical-only states', () => {
  for (const slug of Object.keys(MEDICAL_POSSESSION_SHORT)) {
    const s = statesData.find((x) => x.slug === slug)
    assert.ok(s, `unknown state ${slug}`)
    assert.equal(s.legalStatus, 'medical', slug)
  }
})

const CTR_ARTICLES = {
  'cannabis-hash-types-explained': 'Hash Types Explained: Bubble, Rosin, Kief & More',
  'blue-dream-strain-effects-review': 'Blue Dream Strain Review: Effects, THC & Flavor',
  'limonene-terpene-cannabis-effects': 'Limonene in Cannabis: Effects, Aroma & Top Strains',
  'gorilla-glue-4-strain-review': 'Gorilla Glue #4 (GG4) Strain: Effects, THC & Review',
  'best-beginner-friendly-low-thc-strains': 'Best Low-THC Strains for Beginners (2026)',
  'best-cbd-thc-ratios-for-insomnia': 'Best CBD:THC Ratios for Sleep and Insomnia: A Guide',
  'what-does-cannabis-potency-mean': 'What Does Cannabis Potency Mean? THC % Explained',
  'sour-diesel-strain-review': 'Sour Diesel: Indica or Sativa? Strain Review & Effects',
  'best-strains-for-anxiety-and-stress': 'Best CBD & Calming Strains for Stress and Anxiety',
  'dabbing-cannabis-concentrates-guide': 'Dabbing 101: Concentrates and Dabs for Beginners',
  'indica-vs-sativa-vs-hybrid-explained': "Indica vs Sativa vs Hybrid: What's the Real Difference?",
  'how-to-germinate-cannabis-seeds': 'How to Germinate Cannabis Seeds: 5 Easy Methods',
}

const frontmatter = (slug) => {
  const text = readFileSync(fileURLToPath(new URL(`../content/posts/${slug}.md`, import.meta.url)), 'utf8')
  const fm = text.match(/^---\n([\s\S]*?)\n---/)[1]
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*"([^"]*)"`, 'm')) || [])[1]
  return { title: get('title'), description: get('meta_description'), locked: /^seo_locked:\s*true\s*$/m.test(fm) }
}

test('the 12 CTR articles keep their rewritten titles, render <= 60 chars, and are seo_locked', () => {
  assert.equal(Object.keys(CTR_ARTICLES).length, 12)
  for (const [slug, title] of Object.entries(CTR_ARTICLES)) {
    const fm = frontmatter(slug)
    assert.equal(fm.title, title, slug)
    assert.ok(fm.locked, `${slug} should be seo_locked so regeneration keeps the rewrite`)
    const doc = articleDocumentTitle(fm.title)
    assert.ok(doc.length <= ARTICLE_TITLE_MAX, `${slug} rendered title ${doc.length}: ${doc}`)
    assert.ok(fm.description && fm.description.length <= DESC_MAX, `${slug} description ${fm.description?.length}`)
  }
})

test('article suffix is kept only when the rendered title stays <= 60 chars', () => {
  assert.equal(articleDocumentTitle('Indica vs Sativa vs Hybrid Explained'), 'Indica vs Sativa vs Hybrid Explained - The Strain Report')
  assert.equal(articleDocumentTitle('Hash Types Explained: Bubble, Rosin, Kief & More'), 'Hash Types Explained: Bubble, Rosin, Kief & More')
  assert.equal(articleDocumentTitle('Cannabis Hash Types Explained | The Strain Report'), 'Cannabis Hash Types Explained - The Strain Report')
  const postsDir = fileURLToPath(new URL('../content/posts', import.meta.url))
  for (const f of readdirSync(postsDir).filter((f) => f.endsWith('.md'))) {
    const m = readFileSync(path.join(postsDir, f), 'utf8').match(/^title:\s*"([^"]+)"/m)
    if (!m) continue
    const doc = articleDocumentTitle(m[1])
    const base = doc.replace(/ - The Strain Report$/, '')
    assert.ok(doc.length <= TITLE_MAX || base.length > TITLE_MAX, `${f}: ${doc.length} ${doc}`)
  }
})
