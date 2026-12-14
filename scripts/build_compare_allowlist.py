#!/usr/bin/env python3
"""Rebuild the compare-page index allowlist from Google Search Console data.

/strains/compare/<a>-vs-<b> pages are noindex unless the pair is on the
allowlist (see site/src/lib/compareIndex.ts and PR #65). The allowlist for
search-earned pairs lives in site/src/data/searchTrafficPairs.json; this script
regenerates it.

A pair is selected when, over the window, its canonical URL (alphabetical slug
order; reverse-order URLs are summed into it) has
  * >= --min-clicks clicks, OR
  * >= --min-impressions impressions at an average position <= --max-position.
Defaults: 1 click, or 30 impressions at position 10 or better.

Thin strains are NOT filtered here: the site gates them at request time, so a
pair that includes a thin strain stays noindex (and out of the sitemap) until
that strain is fleshed out, then becomes indexable with no further change.

Existing pairs are kept (union) so a quiet week never silently noindexes a page
that earned traffic before; pass --prune to drop pairs not selected this run. Pairs
flagged "manual": true (added by hand) survive --prune.

Inputs (pick one):
  --input FILE   GSC API response ({"rows": [{"keys": [url], "clicks": ..,
                 "impressions": .., "position": ..}]}) or a list of those rows,
                 or a Search Console "Pages" CSV export
                 (Top pages, Clicks, Impressions, CTR, Position).
  --api          Query the Search Console API directly. Needs the OAuth setup
                 described in gsc_tracker.py (gsc_credentials.json). Not available
                 in CI: no GSC credentials are stored as repo secrets.

Manual weekly refresh:
  1. Search Console > Performance > Pages, filter "Page contains /strains/compare/",
     last 28 days (or custom), Export > CSV.  (or use --api locally)
  2. python scripts/build_compare_allowlist.py --input pages.csv --end YYYY-MM-DD
  3. Review the diff of site/src/data/searchTrafficPairs.json and open a PR.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DEFAULT = ROOT / "site" / "src" / "data" / "searchTrafficPairs.json"
SITE_URL = "sc-domain:strainreport.com"
MARKER = "/strains/compare/"
SEP = "-vs-"


def canonical_slug(a: str, b: str) -> str:
    """Alphabetical order, matching canonicalCompareSlug() in site/src/lib/compareSlug.ts."""
    left, right = sorted([a, b])
    return f"{left}{SEP}{right}"


def parse_compare_url(url: str) -> tuple[str, str] | None:
    """Return the (a, b) strain slugs of a compare URL/path, or None (hub, junk, 3-way)."""
    if MARKER not in url:
        return None
    tail = url.split(MARKER, 1)[1].split("?", 1)[0].split("#", 1)[0].strip("/")
    parts = tail.split(SEP)
    if len(parts) != 2 or not parts[0] or not parts[1] or parts[0] == parts[1]:
        return None
    return parts[0], parts[1]


def aggregate(rows: list[dict]) -> dict[str, dict]:
    """Sum rows per canonical pair; position is impression-weighted."""
    acc: dict[str, dict] = defaultdict(lambda: {"clicks": 0, "impressions": 0, "pos_w": 0.0})
    for r in rows:
        keys = r.get("keys") or [r.get("page", "")]
        pair = parse_compare_url(str(keys[0]))
        if not pair:
            continue
        g = acc[canonical_slug(*pair)]
        imp = int(r.get("impressions", 0) or 0)
        g["clicks"] += int(r.get("clicks", 0) or 0)
        g["impressions"] += imp
        g["pos_w"] += float(r.get("position", 0) or 0) * imp
    out = {}
    for slug, g in acc.items():
        pos = g["pos_w"] / g["impressions"] if g["impressions"] else None
        out[slug] = {"clicks": g["clicks"], "impressions": g["impressions"],
                     "position": round(pos, 1) if pos is not None else None}
    return out


def select(agg: dict[str, dict], min_clicks: int = 1, min_impressions: int = 30,
           max_position: float = 10.0) -> dict[str, dict]:
    chosen = {}
    for slug, g in agg.items():
        by_clicks = g["clicks"] >= min_clicks
        by_impr = (g["impressions"] >= min_impressions and g["position"] is not None
                   and g["position"] <= max_position)
        if by_clicks or by_impr:
            chosen[slug] = g
    return chosen


def merge(existing: list[dict], chosen: dict[str, dict], as_of: str, prune: bool = False) -> list[dict]:
    """Union of existing pairs and newly chosen ones (new stats win). prune drops the rest.

    Hand-added pairs ("manual": true, e.g. from a search-demand review rather than Search
    Console) are never pruned, and keep their manual flag and reason if Search Console later
    selects the same pair.
    """
    by_slug: dict[str, dict] = {}
    for p in existing:
        if not prune or p.get("manual"):
            by_slug[canonical_slug(p["a"], p["b"])] = dict(p)
    for slug, g in chosen.items():
        a, b = slug.split(SEP)
        row = {"a": a, "b": b, "clicks": g["clicks"], "impressions": g["impressions"],
               "position": g["position"], "asOf": as_of}
        prior = by_slug.get(slug)
        if prior and prior.get("manual"):
            row["manual"] = True
            if prior.get("reason"):
                row["reason"] = prior["reason"]
        by_slug[slug] = row
    return sorted(by_slug.values(), key=lambda p: (p["a"], p["b"]))


# ── input loaders ──────────────────────────────────────────────────────────

def load_rows(path: Path) -> list[dict]:
    text = path.read_text(encoding="utf-8-sig")
    stripped = text.lstrip()
    if stripped[:1] in "{[":
        data = json.loads(stripped)
        return data["rows"] if isinstance(data, dict) else data
    rows = []
    for rec in csv.DictReader(io.StringIO(text)):
        low = {k.strip().lower(): v for k, v in rec.items() if k}
        page = low.get("top pages") or low.get("page") or low.get("pages") or ""
        pos = (low.get("position") or "0").replace(",", "")
        rows.append({
            "keys": [page],
            "clicks": int((low.get("clicks") or "0").replace(",", "") or 0),
            "impressions": int((low.get("impressions") or "0").replace(",", "") or 0),
            "position": float(pos or 0),
        })
    return rows


def fetch_rows_api(start: str, end: str) -> list[dict]:
    sys.path.insert(0, str(ROOT))
    from gsc_tracker import get_gsc_service  # lazy: needs google libs + local OAuth

    svc = get_gsc_service()
    rows, offset = [], 0
    while True:
        body = {
            "startDate": start, "endDate": end, "dimensions": ["page"], "rowLimit": 25000,
            "startRow": offset, "dataState": "all",
            "dimensionFilterGroups": [{"filters": [
                {"dimension": "page", "operator": "contains", "expression": MARKER}]}],
        }
        batch = svc.searchanalytics().query(siteUrl=SITE_URL, body=body).execute().get("rows", [])
        rows.extend(batch)
        if len(batch) < 25000:
            return rows
        offset += 25000


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--input", type=Path, help="GSC API JSON or Pages CSV export")
    src.add_argument("--api", action="store_true", help="query the Search Console API (local OAuth)")
    ap.add_argument("--start", help="window start YYYY-MM-DD (--api; recorded for --input)")
    ap.add_argument("--end", help="window end YYYY-MM-DD (default: 3 days ago)")
    ap.add_argument("--min-clicks", type=int, default=1)
    ap.add_argument("--min-impressions", type=int, default=30)
    ap.add_argument("--max-position", type=float, default=10.0)
    ap.add_argument("--prune", action="store_true", help="drop existing pairs not selected this run")
    ap.add_argument("--out", type=Path, default=OUT_DEFAULT)
    ap.add_argument("--dry-run", action="store_true", help="print the summary, do not write")
    args = ap.parse_args(argv)

    end = args.end or (date.today() - timedelta(days=3)).isoformat()
    start = args.start or (date.fromisoformat(end) - timedelta(days=27)).isoformat()
    rows = fetch_rows_api(start, end) if args.api else load_rows(args.input)

    agg = aggregate(rows)
    chosen = select(agg, args.min_clicks, args.min_impressions, args.max_position)
    existing = []
    if args.out.exists():
        existing = json.loads(args.out.read_text()).get("pairs", [])
    pairs = merge(existing, chosen, end, prune=args.prune)

    before = {canonical_slug(p["a"], p["b"]) for p in existing}
    after = {canonical_slug(p["a"], p["b"]) for p in pairs}
    print(f"compare URLs seen: {len(rows)}  canonical pairs: {len(agg)}  selected this run: {len(chosen)}")
    print(f"allowlist: {len(before)} -> {len(after)}  (+{len(after - before)} / -{len(before - after)})")

    doc = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": f"Google Search Console, {SITE_URL}, pages containing {MARKER}",
        "window": {"start": start, "end": end},
        "criteria": {"minClicks": args.min_clicks, "minImpressions": args.min_impressions,
                     "maxPosition": args.max_position, "pruned": bool(args.prune)},
        "note": "Generated by scripts/build_compare_allowlist.py. Thin-strain pairs are gated at "
                "request time (site/src/lib/compareIndex.ts); do not filter them here. Entries with "
                "manual=true were added by hand (not from Search Console) and are kept even with --prune.",
        "pairs": pairs,
    }
    if args.dry_run:
        return 0
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {args.out.relative_to(ROOT) if args.out.is_relative_to(ROOT) else args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
