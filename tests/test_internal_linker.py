"""Strain links in articles: thin (noindex) strains are never linked, and existing links are removed."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import internal_linker as il  # noqa: E402
import refresh_strain_index as rsi  # noqa: E402


def write_index(tmp_path, strains):
    p = tmp_path / "strain_index.json"
    p.write_text(json.dumps({"source": "supabase", "strains": strains}))
    return p


STRAINS = [
    {"name": "Blue Dream", "slug": "blue-dream", "thin": False},
    {"name": "Dutch Treat", "slug": "dutch-treat", "thin": True},
    {"name": "Papaya Cake", "slug": "papaya-cake", "thin": True},
    {"name": "Wedding Cake", "slug": "wedding-cake"},  # no flag (site-scrape cache) = not thin
]


def test_load_strain_index_skips_thin_by_default(tmp_path):
    p = write_index(tmp_path, STRAINS)
    assert [s["slug"] for s in il.load_strain_index(p)] == ["blue-dream", "wedding-cake"]
    assert [s["slug"] for s in il.load_strain_index(p, include_thin=True)] == [
        "blue-dream", "dutch-treat", "papaya-cake", "wedding-cake"]
    assert il.load_thin_strain_slugs(p) == {"dutch-treat", "papaya-cake"}


def test_load_strain_index_missing_file_is_empty(tmp_path):
    assert il.load_strain_index(tmp_path / "nope.json") == []
    assert il.load_thin_strain_slugs(tmp_path / "nope.json") == set()


def test_add_strain_links_never_links_a_thin_strain(tmp_path):
    strains = il.load_strain_index(write_index(tmp_path, STRAINS))
    body = "Try Blue Dream, Dutch Treat and Papaya Cake, or Wedding Cake."
    new_body, links = il.add_strain_links(body, strains=strains)
    assert "(/strains/blue-dream)" in new_body and "(/strains/wedding-cake)" in new_body
    assert "dutch-treat" not in new_body and "papaya-cake" not in new_body
    assert {l["target_slug"] for l in links} == {"blue-dream", "wedding-cake"}


def test_remove_noindex_strain_links_keeps_anchor_text():
    thin = {"dutch-treat", "papaya-cake"}
    body = (
        "Like [Jack Herer](/strains/jack-herer) or [Dutch Treat](/strains/dutch-treat).\n"
        "A strain like **[Papaya Cake](/strains/papaya-cake)** (myrcene).\n"
        "Abs [Dutch Treat](https://strainreport.com/strains/dutch-treat#effects) too.\n"
    )
    new_body, removed = il.remove_noindex_strain_links(body, thin)
    assert new_body == (
        "Like [Jack Herer](/strains/jack-herer) or Dutch Treat.\n"
        "A strain like **Papaya Cake** (myrcene).\n"
        "Abs Dutch Treat too.\n"
    )
    assert [r["slug"] for r in removed] == ["dutch-treat", "papaya-cake", "dutch-treat"]


def test_remove_noindex_strain_links_leaves_indexable_hubs_and_code_alone():
    thin = {"dutch-treat"}
    fence = chr(96) * 3
    body = (
        "[Blue Dream](/strains/blue-dream) [all](/strains/compare) [A-Z](/strains/a-z) "
        "[Dutch Treat Guide](/articles/dutch-treat-guide)\n"
        + fence + "\n[Dutch Treat](/strains/dutch-treat)\n" + fence + "\n"
    )
    new_body, removed = il.remove_noindex_strain_links(body, thin)
    assert new_body == body and removed == []
    assert il.remove_noindex_strain_links(body, set()) == (body, [])


def test_visible_word_count_matches_the_site_rules():
    s = {
        "name": "Blue Dream", "short_description": "a b", "description": "one two three",
        "aka": ["Azure Haze"], "effects": [{"effect_name": "Happy"}], "terpenes": [{"terpene_name": "Beta Pinene"}],
        "genetics": [{"parent_strain_name": "Blueberry"}], "flavors": ["Sweet Berry"], "aromas": ["Pine"],
        "colors": [], "origin_country": "USA", "difficulty": "easy medium", "yield_indoor": "400 g",
        "strain_sources": [{"field": "yield_indoor"}],
    }
    # unsourced difficulty is hidden; sourced yield_indoor counts
    assert rsi.visible_word_count(s) == 2 + 2 + 3 + 2 + 1 + 2 + 1 + 2 + 1 + 1 + 2
    assert not rsi.is_thin_strain({"description": " ".join(["w"] * 300)})
    assert rsi.is_thin_strain({"description": " ".join(["w"] * 299)})


def test_committed_strain_index_has_thin_flags_and_valid_slugs():
    data = json.loads((ROOT / "strain_index.json").read_text())
    assert data["source"] == "supabase"
    strains = data["strains"]
    assert strains and all(isinstance(s.get("thin"), bool) for s in strains)
    assert any(s["thin"] for s in strains) and any(not s["thin"] for s in strains)
    assert len({s["slug"] for s in strains}) == len(strains)


def test_no_article_links_to_a_thin_or_unknown_strain():
    strains = json.loads((ROOT / "strain_index.json").read_text())["strains"]
    thin = {s["slug"] for s in strains if s["thin"]}
    known = {s["slug"] for s in strains}
    hubs = {"compare", "a-z", "indica", "sativa", "hybrid"}
    for path in sorted((ROOT / "site" / "content" / "posts").glob("*.md")):
        for slug in re.findall(r"/strains/([a-z0-9-]+)", path.read_text(encoding="utf-8")):
            if slug in hubs:
                continue
            assert slug in known, f"{path.name} links to unknown strain {slug}"
            assert slug not in thin, f"{path.name} links to noindex strain {slug}"
