// Run: node --test tests/*.mjs   (transpiles the TS helper with the repo's typescript)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

const siteRoot = fileURLToPath(new URL('..', import.meta.url))
const tmp = join(siteRoot, '.tmp-tests')
mkdirSync(tmp, { recursive: true })

function transpile(rel) {
  const src = readFileSync(new URL(rel, import.meta.url), 'utf8')
  return ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  }).outputText
}

writeFileSync(join(tmp, 'compareSlug.mjs'), transpile('../src/lib/compareSlug.ts'))
const indexJs = transpile('../src/lib/compareIndex.ts').replace(
  /from ['"]@\/lib\/compareSlug['"]/,
  `from ${JSON.stringify(pathToFileURL(join(tmp, 'compareSlug.mjs')).href)}`,
)
writeFileSync(join(tmp, 'compareIndex.mjs'), indexJs)

const { shouldIndexCompareSlug } = await import(pathToFileURL(join(tmp, 'compareIndex.mjs')).href)

test('indexes an allowlisted, non-thin canonical pair', () => {
  assert.equal(
    shouldIndexCompareSlug('blue-dream-vs-og-kush', ['blue-dream-vs-og-kush'], []),
    true,
  )
})

test('noindexes a pair that is not on the allowlist', () => {
  assert.equal(
    shouldIndexCompareSlug('blue-dream-vs-pure-michigan', ['blue-dream-vs-og-kush'], []),
    false,
  )
})

test('noindexes when either strain is thin', () => {
  assert.equal(
    shouldIndexCompareSlug(
      'blue-dream-vs-pure-michigan',
      ['blue-dream-vs-pure-michigan'],
      ['pure-michigan'],
    ),
    false,
  )
})

test('noindexes the reverse (non-canonical) slug', () => {
  assert.equal(
    shouldIndexCompareSlug('og-kush-vs-blue-dream', ['blue-dream-vs-og-kush'], []),
    false,
  )
})

test('noindexes an invalid slug', () => {
  assert.equal(shouldIndexCompareSlug('not-a-pair', ['not-a-pair'], []), false)
})
