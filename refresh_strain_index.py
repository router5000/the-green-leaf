"""
Refresh strain_index.json (name/slug map used by internal_linker strain links).

The content pipeline has no DB credentials in CI, so the index is a committed
cache. Refresh it locally (or anywhere Supabase read access exists) with:

    NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... python refresh_strain_index.py

Falls back to scraping https://strainreport.com/sitemap.xml + /strains/a-z when
no Supabase env is set (names then come from the A–Z page link text).
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(__file__).parent / "strain_index.json"


# Mirrors site/src/lib/strainCatalog.ts (THIN_STRAIN_WORD_THRESHOLD, visibleWordCount,
# isThinStrain) and the grow-field gating in site/src/lib/sourcedFields.ts. A thin strain
# is noindexed on the site, so the internal linker must not point articles at it.
THIN_STRAIN_WORD_THRESHOLD = 300
GATED_GROW_FIELDS = ("yield_indoor", "yield_outdoor", "height_indoor", "height_outdoor", "difficulty")
SELECT = (
    "name,slug,strain_type,aka,description,short_description,flavors,aromas,colors,origin_country,"
    "difficulty,yield_indoor,yield_outdoor,height_indoor,height_outdoor,"
    "effects(effect_name),terpenes(terpene_name),genetics(parent_strain_name),"
    "strain_sources!strain_sources_strain_id_fkey(field)"
)


def _words(value) -> int:
    return len(value.split()) if isinstance(value, str) else 0


def visible_word_count(s: dict) -> int:
    """Words of strain-specific content rendered on /strains/<slug> (same terms as the site)."""
    sourced = {r.get("field") for r in (s.get("strain_sources") or [])}
    n = _words(s.get("name")) + _words(s.get("short_description")) + _words(s.get("description"))
    n += sum(_words(a) for a in (s.get("aka") or []))
    n += sum(_words(e.get("effect_name")) for e in (s.get("effects") or []))
    n += sum(_words(t.get("terpene_name")) for t in (s.get("terpenes") or []))
    n += sum(_words(g.get("parent_strain_name")) for g in (s.get("genetics") or []))
    for key in ("flavors", "aromas", "colors"):
        n += sum(_words(x) for x in (s.get(key) or []))
    n += _words(s.get("origin_country"))
    for key in GATED_GROW_FIELDS:  # hidden on the site unless a strain_sources row backs it
        if key in sourced:
            n += _words(s.get(key))
    return n


def is_thin_strain(s: dict) -> bool:
    return visible_word_count(s) < THIN_STRAIN_WORD_THRESHOLD


def from_supabase(url: str, key: str):
    rows, offset = [], 0
    while True:
        req = urllib.request.Request(
            f"{url}/rest/v1/strains?select={urllib.parse.quote(SELECT, safe=',()!=')}&published=eq.true&order=name",
            headers={"apikey": key, "Authorization": f"Bearer {key}",
                     "Range": f"{offset}-{offset + 999}", "Range-Unit": "items"},
        )
        with urllib.request.urlopen(req, timeout=60) as r:
            batch = json.load(r)
        rows.extend(batch)
        if len(batch) < 1000:
            return rows
        offset += 1000


def from_site():
    html = urllib.request.urlopen("https://strainreport.com/strains/a-z", timeout=30).read().decode()
    rows = re.findall(r'href="/strains/([a-z0-9-]+)"[^>]*>([^<]+)</a>', html)
    skip = {"indica", "sativa", "hybrid", "compare", "a-z"}
    seen, out = set(), []
    for slug, name in rows:
        if slug in skip or slug in seen:
            continue
        seen.add(slug)
        out.append({"name": name.strip(), "slug": slug})
    return out


def main():
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or os.environ.get("SUPABASE_URL")
    key = os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY") or os.environ.get("SUPABASE_ANON_KEY")
    strains = from_supabase(url, key) if url and key else from_site()
    if not strains:
        sys.exit("no strains fetched; leaving strain_index.json unchanged")
    from_db = bool(url and key)
    out = []
    for s in strains:
        row = {"name": s["name"], "slug": s["slug"]}
        if from_db:  # the site-scrape fallback cannot tell which strains are thin
            row["thin"] = is_thin_strain(s)
        out.append(row)
    data = {"source": "supabase" if from_db else "site", "strains": out}
    OUT.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    thin = sum(1 for r in out if r.get("thin"))
    print(f"wrote {len(strains)} strains to {OUT.name} ({thin} thin/noindex)")


if __name__ == "__main__":
    main()
