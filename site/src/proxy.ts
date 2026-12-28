import { NextResponse, type NextRequest } from 'next/server'
import { canonicalizeCompareSlug, hasCompareQuery } from '@/lib/compareSlug'
import { isNoindexCompareSlug, isDroppedCompareSlug } from '@/lib/compareRobots'

/**
 * Markdown for Agents: requests that prefer text/markdown (or end in .md)
 * are rewritten to /api/markdown, which renders the same page as Markdown.
 * Browsers and search crawlers keep getting HTML; all responses carry
 * `Vary: Accept` so caches keep the two variants apart.
 */
function wantsMarkdown(accept: string): boolean {
  if (!accept.includes('text/markdown')) return false
  // Only when markdown is preferred over HTML (or HTML not requested).
  const parts = accept.split(',').map(p => p.trim())
  const q = (type: string) => {
    const p = parts.find(x => x.startsWith(type))
    if (!p) return -1
    const m = p.match(/;\s*q=([0-9.]+)/)
    return m ? parseFloat(m[1]) : 1
  }
  return q('text/markdown') >= q('text/html')
}

export async function proxy(req: NextRequest) {
  if (req.headers.get('x-agent-md') === '1') return NextResponse.next()
  const { pathname } = req.nextUrl

  // One canonical direction per compare pair (alphabetical slugs). 301 the reverse
  // so GSC stops seeing A-vs-B and B-vs-A as two indexable URLs.
  const compareMatch = pathname.match(/^\/strains\/compare\/([^/]+?)(\.md)?$/)

  // Phase 2: compare path URLs that are not on the allowlist are gone for good.
  // 410 Gone (rather than 404) tells crawlers the removal is intentional, which
  // drops them from the index faster. Decided on the canonical form BEFORE the
  // reverse-order 301, so b-vs-a of a non-allowlisted pair returns 410 directly
  // (no 301 -> 410 chain). Reverse-order allowlisted pairs still 301 below.
  // Fails open when the catalog can't be loaded. robots.txt is unchanged so
  // Google can crawl these URLs and see the 410. Ad-hoc comparisons live at
  // /strains/compare?a=&b= (noindex,nofollow) and are unaffected.
  if (compareMatch && (await isDroppedCompareSlug(compareMatch[1]))) {
    return new NextResponse(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Comparison removed | The Strain Report</title></head><body><h1>This comparison is no longer available</h1><p>Compare any two strains with the <a href="/strains/compare">strain comparison tool</a>.</p></body></html>',
      {
        status: 410,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': 'noindex',
          'Cache-Control': 'public, max-age=0, must-revalidate',
          Vary: 'Accept',
        },
      },
    )
  }

  if (compareMatch) {
    const raw = compareMatch[1]
    const ext = compareMatch[2] ?? ''
    const canonical = canonicalizeCompareSlug(raw)
    if (canonical && canonical !== raw) {
      const url = req.nextUrl.clone()
      url.pathname = `/strains/compare/${canonical}${ext}`
      return NextResponse.redirect(url, 301)
    }
  }

  // X-Robots-Tag mirrors the page's <meta robots> as an HTTP header so Google sees
  // noindex without rendering. Kept crawlable in robots.txt on purpose: a
  // Disallow would stop Google from ever fetching the page to see the noindex.
  //  - /strains/compare/<a>-vs-<b>: noindex only when the pair is NOT on the
  //    allowlist (allowlisted pairs send no header). Fails open if the catalog
  //    can't be loaded.
  //  - /strains/compare?a=&b=: always noindex,nofollow.
  let robotsTag: string | null = null
  if (compareMatch && !compareMatch[2] && !wantsMarkdown(req.headers.get('accept') || '') && (await isNoindexCompareSlug(compareMatch[1]))) {
    robotsTag = 'noindex'
  } else if (pathname === '/strains/compare' && hasCompareQuery({
    a: req.nextUrl.searchParams.get('a') ?? undefined,
    b: req.nextUrl.searchParams.get('b') ?? undefined,
  })) {
    robotsTag = 'noindex, nofollow'
  }

  const isMdPath = pathname.endsWith('.md') && pathname !== '/.md'
  if (isMdPath || wantsMarkdown(req.headers.get('accept') || '')) {
    let target = isMdPath ? pathname.slice(0, -3) : pathname
    if (target === '/index' || target === '') target = '/'
    const url = req.nextUrl.clone()
    url.pathname = `/api/markdown/${isMdPath ? '_md' : '_neg'}${target === '/' ? '' : target}`
    url.search = ''
    return NextResponse.rewrite(url)
  }
  const res = NextResponse.next()
  res.headers.set('Vary', 'Accept')
  if (robotsTag) res.headers.set('X-Robots-Tag', robotsTag)
  return res
}

export const config = {
  matcher: ['/((?!_next/|api/|.well-known/|favicon|images/|.*\\.(?:png|jpe?g|gif|svg|ico|webp|avif|xml|txt|json|js|css|map|woff2?)$).*)'],
}
