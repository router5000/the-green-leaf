'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { compareQueryPath } from '@/lib/compareSlug'

type Props = {
  slugs: { slug: string; name: string }[]
  currentSlugA?: string
  currentSlugB?: string
}

export default function CompareAnotherStrain({ slugs, currentSlugA = '', currentSlugB = '' }: Props) {
  const router = useRouter()
  const nameOf = (slug: string) => slugs.find((s) => s.slug === slug)?.name ?? slug
  // Inputs show strain names; slugs are still accepted when typed.
  const [a, setA] = useState(currentSlugA ? nameOf(currentSlugA) : '')
  const [b, setB] = useState(currentSlugB ? nameOf(currentSlugB) : '')
  const [error, setError] = useState<string | null>(null)

  function resolveSlug(input: string): string | null {
    const trimmed = input.trim().toLowerCase()
    if (!trimmed) return null
    const byName = slugs.find((s) => s.name.toLowerCase() === trimmed)
    if (byName) return byName.slug
    const bySlug = slugs.find((s) => s.slug === trimmed)
    return bySlug ? bySlug.slug : null
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const sa = resolveSlug(a)
    const sb = resolveSlug(b)
    if (!sa || !sb) {
      const missing = [!sa && a.trim(), !sb && b.trim()].filter(Boolean)
      setError(missing.length
        ? `We couldn't find ${missing.map((m) => `"${m}"`).join(' or ')}. Pick a strain from the suggestions.`
        : 'Enter two strains to compare.')
      return
    }
    if (sa === sb) {
      setError('Pick two different strains.')
      return
    }
    setError(null)
    // No allowlist on the client: /strains/compare?a=&b= 307s to the clean
    // /strains/compare/<a>-vs-<b> path for allowlisted pairs and otherwise renders
    // the same comparison as noindex,nofollow (see strains/compare/page.tsx).
    router.push(compareQueryPath(sa, sb))
  }

  const inputClass =
    'w-full px-4 py-2.5 rounded-full border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-leaf-500'

  return (
    <form onSubmit={onSubmit} className="bg-white rounded-xl border border-gray-200 p-6 mt-6" noValidate>
      <h2 className="font-serif text-xl text-gray-900 mb-4">Compare another pair</h2>
      <datalist id="strain-name-list">
        {slugs.map((s) => (
          <option key={s.slug} value={s.name} />
        ))}
      </datalist>
      <div className="grid sm:grid-cols-[1fr_auto_1fr_auto] gap-3 items-center">
        <input
          list="strain-name-list"
          value={a}
          onChange={(e) => { setA(e.target.value); setError(null) }}
          onFocus={(e) => e.currentTarget.select()}
          placeholder="First strain (e.g. Blue Dream)"
          aria-label="First strain"
          autoComplete="off"
          spellCheck={false}
          className={inputClass}
        />
        <span className="text-gray-400 font-medium text-sm hidden sm:block">vs</span>
        <input
          list="strain-name-list"
          value={b}
          onChange={(e) => { setB(e.target.value); setError(null) }}
          onFocus={(e) => e.currentTarget.select()}
          placeholder="Second strain (e.g. OG Kush)"
          aria-label="Second strain"
          autoComplete="off"
          spellCheck={false}
          className={inputClass}
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-full bg-leaf-600 text-white text-sm font-medium hover:bg-leaf-700 transition-colors whitespace-nowrap"
        >
          Compare →
        </button>
      </div>
      <p role="status" aria-live="polite" className={`text-sm text-red-600 mt-3 ${error ? '' : 'sr-only'}`}>
        {error ?? ''}
      </p>
    </form>
  )
}
