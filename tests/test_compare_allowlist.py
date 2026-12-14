"""Compare-page allowlist builder: canonicalisation, aggregation, thresholds, merge, CSV input."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import build_compare_allowlist as bca  # noqa: E402

U = "https://strainreport.com/strains/compare/"


def row(slug, clicks=0, impressions=0, position=10.0, host=U):
    return {"keys": [host + slug], "clicks": clicks, "impressions": impressions, "position": position}


def test_parse_and_canonical():
    assert bca.parse_compare_url(U + "og-kush-vs-blue-dream") == ("og-kush", "blue-dream")
    assert bca.canonical_slug("og-kush", "blue-dream") == "blue-dream-vs-og-kush"
    assert bca.parse_compare_url(U.rstrip("/")) is None            # hub
    assert bca.parse_compare_url(U + "a-vs-b-vs-c") is None        # not a pair
    assert bca.parse_compare_url(U + "a-vs-a") is None             # self pair
    assert bca.parse_compare_url("https://strainreport.com/strains/blue-dream") is None
    assert bca.parse_compare_url(U + "a-vs-b?utm=x") == ("a", "b")


def test_reverse_order_urls_are_summed_with_weighted_position():
    agg = bca.aggregate([
        row("og-kush-vs-blue-dream", clicks=1, impressions=10, position=4),
        row("blue-dream-vs-og-kush", clicks=2, impressions=30, position=8),
    ])
    assert list(agg) == ["blue-dream-vs-og-kush"]
    g = agg["blue-dream-vs-og-kush"]
    assert (g["clicks"], g["impressions"]) == (3, 40)
    assert g["position"] == 7.0


def test_select_thresholds():
    agg = bca.aggregate([
        row("a-vs-b", clicks=1, impressions=3, position=40),        # click -> yes
        row("c-vs-d", clicks=0, impressions=35, position=8),         # strong impressions -> yes
        row("e-vs-f", clicks=0, impressions=35, position=25),        # weak position -> no
        row("g-vs-h", clicks=0, impressions=10, position=3),         # too few impressions -> no
    ])
    assert set(bca.select(agg)) == {"a-vs-b", "c-vs-d"}


def test_merge_keeps_existing_unless_pruned():
    existing = [{"a": "x", "b": "y", "clicks": 1, "impressions": 2, "position": None, "asOf": "2026-11-30"}]
    chosen = {"a-vs-b": {"clicks": 2, "impressions": 20, "position": 5.0}}
    kept = bca.merge(existing, chosen, "2026-12-04")
    assert [(p["a"], p["b"]) for p in kept] == [("a", "b"), ("x", "y")]
    pruned = bca.merge(existing, chosen, "2026-12-04", prune=True)
    assert [(p["a"], p["b"]) for p in pruned] == [("a", "b")]
    # new stats replace old ones for the same pair
    again = bca.merge(kept, {"x-vs-y": {"clicks": 9, "impressions": 90, "position": 3.0}}, "2026-12-11")
    assert next(p for p in again if p["a"] == "x")["clicks"] == 9


def test_csv_export_and_main_roundtrip(tmp_path):
    csv_path = tmp_path / "pages.csv"
    csv_path.write_text(
        "Top pages,Clicks,Impressions,CTR,Position\n"
        f"{U}og-kush-vs-blue-dream,2,40,5%,6.5\n"
        f"{U}blue-dream-vs-og-kush,1,10,10%,7.5\n"
        f"{U}zzz-vs-yyy,0,4,0%,50\n"
        "https://strainreport.com/strains/compare,5,500,1%,8\n"
    )
    out = tmp_path / "pairs.json"
    assert bca.main(["--input", str(csv_path), "--end", "2026-12-04", "--out", str(out)]) == 0
    doc = json.loads(out.read_text())
    assert [(p["a"], p["b"], p["clicks"]) for p in doc["pairs"]] == [("blue-dream", "og-kush", 3)]
    assert doc["window"]["end"] == "2026-12-04"
    # second run unions with the file already there
    api_json = tmp_path / "api.json"
    api_json.write_text(json.dumps({"rows": [row("a-vs-b", clicks=1, impressions=5)]}))
    assert bca.main(["--input", str(api_json), "--end", "2026-12-11", "--out", str(out)]) == 0
    assert len(json.loads(out.read_text())["pairs"]) == 2


def test_merge_keeps_manual_pairs_even_when_pruning():
    manual = {"a": "afghan-kush", "b": "hindu-kush", "manual": True, "reason": "demand review", "asOf": "2026-12-14"}
    gsc = {"a": "acapulco-gold", "b": "blue-dream", "clicks": 1, "impressions": 46, "position": 6.2, "asOf": "2026-12-04"}
    out = bca.merge([manual, gsc], {}, "2026-12-11", prune=True)
    assert [(p["a"], p["b"]) for p in out] == [("afghan-kush", "hindu-kush")]   # GSC pair pruned, manual kept
    out = bca.merge([manual, gsc], {}, "2026-12-11", prune=False)
    assert len(out) == 2


def test_merge_keeps_the_manual_flag_when_search_console_later_selects_the_pair():
    manual = {"a": "afghan-kush", "b": "hindu-kush", "manual": True, "reason": "demand review", "asOf": "2026-12-14"}
    chosen = {"afghan-kush-vs-hindu-kush": {"clicks": 2, "impressions": 40, "position": 5.0}}
    (row,) = bca.merge([manual], chosen, "2026-12-20", prune=True)
    assert row["manual"] is True and row["reason"] == "demand review"
    assert row["clicks"] == 2 and row["asOf"] == "2026-12-20"
