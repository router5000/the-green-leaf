// Confirms /strains?compare= listing cards do not serialize pair paths
// into rendered HTML. Run: node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import ts from 'typescript'

const siteRoot = fileURLToPath(new URL('..', import.meta.url))
const tmp = join(siteRoot, '.tmp-tests')
mkdirSync(tmp, { recursive: true })

function transpile(rel, replacements = []) {
  let src = readFileSync(new URL(rel, import.meta.url), 'utf8')
  for (const [from, to] of replacements) src = src.replace(from, to)
  return ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText
}

writeFileSync(join(tmp, 'compareSlug.mjs'), transpile('../src/lib/compareSlug.ts'))
writeFileSync(join(tmp, 'next-nav-stub.mjs'), `
export function useRouter() { return { push() {} } }
export function useSearchParams() { return new URLSearchParams() }
`)
writeFileSync(
  join(tmp, 'CompareNav.mjs'),
  transpile('../src/components/CompareNav.tsx', [
    ["from 'next/navigation'", `from ${JSON.stringify(pathToFileURL(join(tmp, 'next-nav-stub.mjs')).href)}`],
    ["from '@/lib/compareSlug'", `from ${JSON.stringify(pathToFileURL(join(tmp, 'compareSlug.mjs')).href)}`],
  ]),
)

const { CompareButton } = await import(pathToFileURL(join(tmp, 'CompareNav.mjs')).href)

test('CompareButton with pair slugs does not render a /strains/compare/ path', () => {
  const html = renderToString(
    createElement(
      CompareButton,
      { pair: ['strawberry-cough', 'acapulco-gold'], ariaLabel: 'Compare strawberry-cough with Acapulco Gold' },
      'Compare with this',
    ),
  )
  assert.equal(html.includes('/strains/compare/'), false, html)
  assert.equal(html.includes('strawberry-cough-vs-acapulco-gold'), false, html)
  assert.match(html, /<button/)
  assert.match(html, /Compare with this/)
})

test('CompareButton with a listing `to` still has no pair path', () => {
  const html = renderToString(
    createElement(CompareButton, { to: '/strains?compare=strawberry-cough' }, 'Compare'),
  )
  assert.equal(html.includes('/strains/compare/'), false, html)
  assert.match(html, /<button/)
})

const cardSrc = readFileSync(new URL('../src/components/StrainCard.tsx', import.meta.url), 'utf8')
test('StrainCard source does not precompute comparePath or pair hrefs', () => {
  assert.equal(cardSrc.includes('comparePath'), false)
  assert.equal(/to=\{href\}/.test(cardSrc), false)
})

writeFileSync(join(tmp, 'formatRange.mjs'), transpile('../src/lib/formatRange.ts'))
writeFileSync(join(tmp, 'link-stub.mjs'), `
import { createElement } from 'react'
export default function Link({ href, children, ...rest }) {
  return createElement('a', { href, ...rest }, children)
}
`)
writeFileSync(
  join(tmp, 'StrainCard.mjs'),
  transpile('../src/components/StrainCard.tsx', [
    ["from 'next/link'", `from ${JSON.stringify(pathToFileURL(join(tmp, 'link-stub.mjs')).href)}`],
    ["from '@/components/CompareNav'", `from ${JSON.stringify(pathToFileURL(join(tmp, 'CompareNav.mjs')).href)}`],
    ["from '@/lib/formatRange'", `from ${JSON.stringify(pathToFileURL(join(tmp, 'formatRange.mjs')).href)}`],
  ]),
)
const { default: StrainCard } = await import(pathToFileURL(join(tmp, 'StrainCard.mjs')).href)

const sampleStrain = {
  id: '1',
  name: 'Acapulco Gold',
  slug: 'acapulco-gold',
  strain_type: 'sativa',
  thc_min: 18,
  thc_max: 24,
  short_description: 'A classic sativa.',
  flavors: ['earthy'],
}

test('StrainCard on a ?compare= listing does not emit pair paths in HTML', () => {
  const html = renderToString(
    createElement(StrainCard, {
      strain: sampleStrain,
      compare: { compareSlug: 'strawberry-cough', basePath: '/strains', preserveParams: {} },
    }),
  )
  assert.equal(html.includes('/strains/compare/'), false, html)
  assert.equal(html.includes('strawberry-cough-vs-acapulco-gold'), false, html)
  assert.equal(html.includes('acapulco-gold-vs-strawberry-cough'), false, html)
  assert.match(html, /Compare with this/)
})
