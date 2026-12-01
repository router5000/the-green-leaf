// Curated list of popular strain comparisons. Expand based on real traffic.
// COMPARISON_PAIRS is what /strains/compare renders under "Popular Comparisons".
// SEARCH_TRAFFIC_PAIRS is merged into the sitemap / allowlist by
// getAllComparisonPairs but is not shown on the hub (so the hub stays short).
//
// SEARCH_TRAFFIC_PAIRS: unsitemaped pairs that earned ≥1 Google Search click
// in Nov 1–30, 2026. Each tuple is in canonical alphabetical slug order.
// Pairs involving a thin or unpublished strain are omitted — they stay
// noindex until the thin strain is fleshed out (or the pair is added here).

export const COMPARISON_PAIRS: [string, string][] = [
  ['blue-dream',         'og-kush'],
  ['sour-diesel',        'blue-dream'],
  ['og-kush',            'girl-scout-cookies'],
  ['granddaddy-purple',  'northern-lights'],
  ['wedding-cake',       'gelato'],
  ['pineapple-express',  'sour-diesel'],
  ['gorilla-glue',       'og-kush'],
  ['white-widow',        'ak-47'],
  ['jack-herer',         'sour-diesel'],
  ['bubba-kush',         'afghan-kush'],
  ['green-crack',        'sour-diesel'],
  ['purple-haze',        'amnesia-haze'],
  ['chemdawg',           'og-kush'],
  ['trainwreck',         'jack-herer'],
  ['northern-lights',    'bubba-kush'],
]

export const SEARCH_TRAFFIC_PAIRS: [string, string][] = [
  ['acapulco-gold',        'blue-dream'],  // 1 click, 36 impressions
  ['acapulco-gold',        'bruce-banner'],  // 1 click, 2 impressions
  ['acapulco-gold',        'colombian-gold'],  // 2 clicks, 42 impressions
  ['acapulco-gold',        'green-crack'],  // 1 click, 9 impressions
  ['acapulco-gold',        'purple-haze'],  // 1 click, 3 impressions
  ['acapulco-gold',        'strawberry-cough'],  // 3 clicks, 10 impressions
  ['acdc',                 'girl-scout-cookies'],  // 1 click, 1 impression
  ['acdc',                 'jack-herer'],  // 1 click, 2 impressions
  ['aceh',                 'malawi-gold'],  // 1 click, 2 impressions
  ['afghan-kush',          'candy-rain'],  // 1 click, 2 impressions
  ['ak-47',                'alien-og'],  // 1 click, 1 impression
  ['ak-47',                'amnesia-haze'],  // 1 click, 10 impressions
  ['ak-47',                'banana-kush'],  // 1 click, 2 impressions
  ['ak-47',                'kali-mist'],  // 1 click, 5 impressions
  ['ak-47',                'mac-1'],  // 1 click, 6 impressions
  ['ak-47',                'pre-98-bubba-kush'],  // 2 clicks, 10 impressions
  ['ak-47',                'white-fire-og'],  // 1 click, 3 impressions
  ['alaskan-thunder-fuck', 'blue-dream-auto'],  // 1 click, 9 impressions
  ['alien-og',             'black-truffle'],  // 1 click, 5 impressions
  ['alien-og',             'oreoz'],  // 1 click, 6 impressions
  ['alien-og',             'permanent-marker'],  // 1 click, 5 impressions
  ['alien-og',             'runtz'],  // 1 click, 19 impressions
  ['amnesia-haze',         'purple-gushers'],  // 1 click, 3 impressions
  ['amnesia-haze',         'super-silver-haze'],  // 2 clicks, 81 impressions
  ['amnesia-haze',         'violator-kush'],  // 1 click, 4 impressions
  ['animal-cookies',       'apple-fritter'],  // 1 click, 2 impressions
  ['animal-cookies',       'runtz'],  // 1 click, 15 impressions
  ['animal-cookies',       'strawberry-shortcake'],  // 1 click, 9 impressions
  ['animal-cookies',       'wedding-cake'],  // 1 click, 9 impressions
  ['animal-mints',         'trainwreck'],  // 1 click, 1 impression
  ['animal-mints',         'zkittlez'],  // 1 click, 22 impressions
  ['apple-fritter',        'gelato-auto'],  // 1 click, 4 impressions
  ['apple-fritter',        'gorilla-glue'],  // 2 clicks, 8 impressions
  ['apple-fritter',        'granddaddy-purple'],  // 1 click, 7 impressions
  ['apple-fritter',        'green-crack'],  // 1 click, 6 impressions
  ['apple-fritter',        'jack-herer'],  // 1 click, 8 impressions
  ['apple-fritter',        'northern-lights'],  // 1 click, 5 impressions
  ['apple-fritter',        'permanent-marker'],  // 1 click, 4 impressions
  ['apple-fritter',        'pineapple-express'],  // 1 click, 6 impressions
  ['apple-fritter',        'purple-haze'],  // 1 click, 1 impression
  ['apple-fritter',        'skunk-1'],  // 1 click, 8 impressions
  ['apple-fritter',        'skywalker-og'],  // 1 click, 1 impression
  ['apple-fritter',        'watermelon'],  // 1 click, 8 impressions
  ['apples-and-bananas',   'gelato-33'],  // 1 click, 13 impressions
  ['apples-and-bananas',   'pave'],  // 1 click, 3 impressions
  ['banana-kush',          'biscotti'],  // 1 click, 3 impressions
  ['banana-kush',          'bubba-kush'],  // 1 click, 6 impressions
  ['banana-kush',          'cherry-pie'],  // 1 click, 6 impressions
  ['banana-kush',          'fire-og'],  // 1 click, 5 impressions
  ['banana-kush',          'green-crack'],  // 1 click, 3 impressions
  ['banana-kush',          'peach-ringz'],  // 1 click, 6 impressions
  ['banana-kush',          'runtz'],  // 1 click, 6 impressions
  ['banana-kush',          'white-truffle'],  // 1 click, 5 impressions
  ['birthday-cake',        'oreoz'],  // 1 click, 8 impressions
  ['birthday-cake',        'skywalker-og'],  // 1 click, 4 impressions
  ['birthday-cake',        'wedding-pie'],  // 1 click, 2 impressions
  ['biscotti',             'blue-cheese'],  // 1 click, 5 impressions
  ['biscotti',             'blue-dream'],  // 1 click, 4 impressions
  ['biscotti',             'blueberry-auto'],  // 1 click, 3 impressions
  ['biscotti',             'fire-og'],  // 1 click, 5 impressions
  ['biscotti',             'skywalker-og'],  // 1 click, 7 impressions
  ['biscotti',             'watermelon-runtz'],  // 1 click, 1 impression
  ['biscotti',             'white-rhino'],  // 1 click, 3 impressions
  ['blue-cheese',          'zkittlez-auto'],  // 1 click, 6 impressions
  ['blue-dream',           'cereal-milk'],  // 2 clicks, 23 impressions
  ['blue-dream',           'pink-runtz'],  // 1 click, 6 impressions
  ['blueberry-muffins',    'cherry-pie'],  // 1 click, 6 impressions
  ['candy-rain',           'cheetah-piss'],  // 1 click, 3 impressions
  ['chemdawg',             'stardawg'],  // 1 click, 11 impressions
  ['chocolope',            'kilimanjaro'],  // 1 click, 2 impressions
  ['gelato',               'rs11'],  // 1 click, 8 impressions
  ['ghost-train-haze',     'green-crack'],  // 1 click, 6 impressions
  ['haze',                 'malawi-gold'],  // 1 click, 7 impressions
  ['tigers-blood',         'wedding-cake'],  // 1 click, 18 impressions
]
