const { execSync } = require('child_process')

// Build-time "content last changed" dates for sitemap lastmod (see
// src/lib/contentDates.ts). Each group is the newest git commit date that
// touched the files holding that page's CONTENT (data files, or the page file
// itself for hand-written pages). Shared templates/components are deliberately
// NOT included: a layout or styling change is not a content change, and bumping
// hundreds of lastmods at once teaches Google to ignore them. When git history
// is unavailable (no .git, or the paths predate a shallow clone) the group is
// omitted and the sitemap leaves lastmod out instead of using the build time.
function gitDate(paths) {
  try {
    const out = execSync(`git log -1 --format=%cI -- ${paths.map((p) => `"${p}"`).join(' ')}`, {
      cwd: __dirname,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString().trim()
    return out ? new Date(out).toISOString() : null
  } catch {
    return null
  }
}
/** First commit that added the file (publish date), or null. */
function gitFirstDate(file) {
  try {
    const out = execSync(`git log --diff-filter=A --format=%cI -- "${file}"`, {
      cwd: __dirname,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString().trim().split('\n').filter(Boolean)
    return out.length ? new Date(out[out.length - 1]).toISOString() : null
  } catch {
    return null
  }
}
// Publish dates (first commit of the content file), used for JSON-LD datePublished.
const CONTENT_FIRST_DATES = {
  statesPublished: gitFirstDate('src/data/statesData.ts'),
}
const CONTENT_DATE_GROUPS = {
  states: ['src/data/statesData.ts', 'src/data/statesContent.ts', 'src/data/statesCompare.ts'],
  terpenes: ['src/lib/terpenes.ts'],
  about: ['src/app/about/page.tsx'],
  methodology: ['src/app/methodology/page.tsx'],
  contact: ['src/app/contact/page.tsx'],
  privacy: ['src/app/privacy-policy/page.tsx'],
  terms: ['src/app/terms-of-service/page.tsx'],
  affiliate: ['src/app/affiliate-disclosure/page.tsx'],
  topics: ['src/app/topics/topicClusters.ts'],
  compareHub: ['src/data/strainComparisonPairs.ts', 'src/data/searchTrafficPairs.json'],
}
const CONTENT_DATES = JSON.stringify(
  Object.fromEntries(
    Object.entries(CONTENT_DATE_GROUPS)
      .map(([k, paths]) => [k, gitDate(paths)])
      .concat(Object.entries(CONTENT_FIRST_DATES))
      .filter(([, v]) => v),
  ),
)

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { CONTENT_DATES },
  output: 'standalone',
  trailingSlash: false,
  async headers() {
    const link = [
      '</llms.txt>; rel="describedby"; type="text/markdown"',
      '</.well-known/api-catalog>; rel="api-catalog"',
      '</openapi.json>; rel="service-desc"; type="application/openapi+json"',
      '</sitemap.xml>; rel="sitemap"; type="application/xml"',
    ].join(', ')
    return [
      { source: '/', headers: [{ key: 'Link', value: link }] },
      { source: '/((?!api/|_next/).*)', headers: [{ key: 'Vary', value: 'Accept' }] },
    ]
  },
  async redirects() {
    return [
      // Typo/nickname 404 that still ranks for "thunder clap strain".
      // Confirmed live: /strains/alaskan-thunder-fuck is 200; /strains/thunder-clap is 404.
      { source: '/strains/thunder-clap', destination: '/strains/alaskan-thunder-fuck', statusCode: 301 },
      // GSC 404 (first detected Nov 27): /about linked here, but no /disclaimer page exists.
      // Terms already includes a Disclaimers and Limitations section; confirmed live 200.
      { source: '/disclaimer', destination: '/terms-of-service', statusCode: 301 },
      // The Markdown-for-Agents variant (proxy.ts) used to answer 200 with the
      // Terms text at /disclaimer.md, a second live URL for the retired page.
      { source: '/disclaimer.md', destination: '/terms-of-service.md', statusCode: 301 },
    ]
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        pathname: '/vi/**',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
        pathname: '/**',
      },
    ],
  },
}

module.exports = nextConfig
