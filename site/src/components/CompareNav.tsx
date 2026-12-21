'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { compareQueryPath } from '@/lib/compareSlug'
import { Suspense } from 'react'

/**
 * Compare-flow navigation that never emits a crawlable `?compare=` href
 * or a precomputed `/strains/compare/<a>-vs-<b>` path in SSR/RSC HTML. Pair
 * destinations are `/strains/compare?a=&b=` (built on click), which the server
 * sends on to the clean path when the pair is allowlisted.
 * Crawlers see either a <button> or a plain <a href={href}>; pair URLs are
 * built on click, client-side, from the two slugs.
 */

/** Link whose crawlable href is clean; on click, `?compare=` is carried over. */
export function CompareAwareLink({
  href,
  compareSlug,
  className,
  children,
  ...rest
}: {
  href: string
  compareSlug?: string
  className?: string
  children: React.ReactNode
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'>) {
  const router = useRouter()
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        if (!compareSlug || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        const url = new URL(href, window.location.origin)
        url.searchParams.set('compare', compareSlug)
        router.push(`${url.pathname}?${url.searchParams.toString()}`)
      }}
      {...rest}
    >
      {children}
    </a>
  )
}

type CompareButtonProps = {
  className?: string
  ariaLabel?: string
  children: React.ReactNode
} & (
  | { to: string; pair?: undefined }
  | { to?: undefined; pair: [string, string] }
)

/** Button that navigates on click (no href). Pass `pair` for a compare-page
 *  destination so the compare URL is built in the
 *  click handler, not serialized into RSC/HTML. */
export function CompareButton({
  to,
  pair,
  className,
  ariaLabel,
  children,
}: CompareButtonProps) {
  const router = useRouter()
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={className}
      onClick={() => router.push(pair ? compareQueryPath(pair[0], pair[1]) : to!)}
    >
      {children}
    </button>
  )
}

const STRAIN_COMPARE_CLASS =
  'inline-flex items-center gap-2 px-4 py-2 rounded-full bg-leaf-600 text-white text-sm font-medium hover:bg-leaf-700 transition-colors cursor-pointer'

function StrainCompareInner({ slug }: { slug: string }) {
  const sp = useSearchParams()
  const other = sp.get('compare')
  const active = other && other !== slug
  return (
    <CompareButton
      {...(active && other
        ? { pair: [other, slug] as [string, string] }
        : { to: `/strains?compare=${slug}` })}
      className={STRAIN_COMPARE_CLASS}
    >
      {active ? `Compare with ${other} →` : 'Compare with another strain →'}
    </CompareButton>
  )
}

/** Compare button on a strain profile; reads ?compare client-side so the
 *  profile itself can be statically rendered. */
export function StrainCompareButton({ slug }: { slug: string }) {
  return (
    <Suspense
      fallback={
        <CompareButton to={`/strains?compare=${slug}`} className={STRAIN_COMPARE_CLASS}>
          Compare with another strain →
        </CompareButton>
      }
    >
      <StrainCompareInner slug={slug} />
    </Suspense>
  )
}
