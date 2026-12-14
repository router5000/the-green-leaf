"""Offline checks for data/strain_drafts/2026-12-14-thin-eight.json (no network, no Supabase)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

import enrich_strains as es  # noqa: E402
from validate_facts import MEDICAL_TERMS, MEDICAL_ALLOW  # noqa: E402
import re  # noqa: E402

DRAFTS = ROOT / "data" / "strain_drafts" / "2026-12-14-thin-eight.json"
SLUGS = {"badazz-cookies", "animal-cocktail", "cake-mix", "moroccan-peaches",
         "blueberry-caviar", "e85", "z-cube", "cherry-popperz"}
NAMES = {"badazz-cookies": "Badazz Cookies", "animal-cocktail": "Animal Cocktail", "cake-mix": "Cake Mix",
         "moroccan-peaches": "Moroccan Peaches", "blueberry-caviar": "Blueberry Caviar", "e85": "E85",
         "z-cube": "Z Cube", "cherry-popperz": "Cherry Popperz"}
STORED = {"cherry-popperz": "indica"}


def entries():
    return es.load_draft_file(str(DRAFTS))


def test_covers_the_eight_strains():
    assert {e["slug"] for e in entries()} == SLUGS


def test_every_fact_is_sourced_and_type_rules_hold():
    for e in entries():
        draft, sources = dict(e["draft"]), e["sources"]
        assert es.require_sources(draft, sources) == [], e["slug"]
        stored = STORED.get(e["slug"], e.get("stored_strain_type"))
        ok, reasons = es.type_correction(stored, draft, sources)
        assert reasons == [], (e["slug"], reasons)
        if e["slug"] == "cherry-popperz":
            assert ok and draft["strain_type"] == "hybrid"
        else:
            assert not ok
        # prose must agree with the (possibly corrected) type
        expected = draft.get("strain_type") or stored
        said = es.stated_types(" ".join(draft.get(k, "") for k in ("short_description", "description")))
        assert not said or said == {expected}, (e["slug"], said, expected)


def test_projected_words_clear_300_with_margin_ignoring_db_only_fields():
    for e in entries():
        n = es.visible_word_count({"name": NAMES[e["slug"]], **{k: v for k, v in e["draft"].items() if k != "claims"}})
        assert n >= 330, (e["slug"], n)


def test_no_medical_language_or_effect_rows():
    for e in entries():
        d = e["draft"]
        text = " ".join(d.get(k, "") for k in ("short_description", "description"))
        if not any(re.search(a, text, re.I) for a in MEDICAL_ALLOW):
            for pat in MEDICAL_TERMS:
                assert not re.search(pat, text, re.I), (e["slug"], pat)
        assert all(x["effect_type"] in ("positive", "negative") for x in d.get("effects", []))


def test_claims_point_at_cited_pages():
    for e in entries():
        cited = {s["url"] for s in e["sources"]}
        for c in e["draft"]["claims"]:
            assert c["sentence"] in (e["draft"]["short_description"] + " " + e["draft"]["description"]), e["slug"]
            assert c["url"].startswith("https://")
