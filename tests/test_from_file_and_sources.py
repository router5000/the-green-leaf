"""--from-file drafts, source requirement, strain_type correction. No network."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

import enrich_strains as es  # noqa: E402

L = "https://www.leafly.com/strains/x"
A = "https://www.allbud.com/marijuana-strains/hybrid/x"


def test_unsourced_fact_rejected():
    r = es.require_sources({"flavors": ["grape"], "description": "X."}, [{"field": "description", "url": L}])
    assert any("flavors" in x for x in r)


def test_all_sourced_passes():
    d = {"description": "X.", "short_description": "X.", "flavors": ["grape"],
         "genetics": [{"parent_strain_name": "A", "parent_type": "mother"}], "thc_reported": [20, 24]}
    s = [{"field": f, "url": L} for f in ("description", "flavors", "genetics", "thc")]
    assert es.require_sources(d, s) == []


def test_homepage_and_bad_parent_type_rejected():
    r = es.require_sources({"genetics": [{"parent_strain_name": "A", "parent_type": "parent"}]},
                           [{"field": "genetics", "url": "https://leafly.com/"}])
    assert any("not a page URL" in x for x in r) and any("mother|father" in x for x in r)


def test_type_correction_needs_two_domains():
    d = {"strain_type": "indica", "short_description": "X is an indica."}
    ok, r = es.type_correction("hybrid", d, [{"field": "strain_type", "url": L}])
    assert not ok and r
    ok, r = es.type_correction("hybrid", d, [{"field": "strain_type", "url": L}, {"field": "strain_type", "url": A}])
    assert ok and r == []


def test_type_correction_blocked_by_prose():
    d = {"strain_type": "indica", "short_description": "X is a sativa."}
    ok, r = es.type_correction("hybrid", d, [{"field": "strain_type", "url": L}, {"field": "strain_type", "url": A}])
    assert not ok


def test_from_file_dry_run(tmp_path, monkeypatch):
    monkeypatch.setattr(es, "REPORT_DIR", tmp_path)
    monkeypatch.setattr(es, "sb_conf", lambda: (None, None))
    f = tmp_path / "d.json"
    f.write_text(json.dumps([
        {"slug": "good", "draft": {"flavors": ["grape"]}, "sources": [{"field": "flavors", "url": L}]},
        {"slug": "bad", "draft": {"flavors": ["grape"]}, "sources": []},
    ]))
    assert es.main(["--from-file", str(f)]) == 1
    rep = json.loads(next(tmp_path.glob("strains_from_file_*.json")).read_text())
    assert [x["slug"] for x in rep["passed_dry_run"]] == ["good"]
    assert [x["slug"] for x in rep["blocked"]] == ["bad"]


def test_source_rows_mapping():
    rows = es.to_source_rows({"id": "u", "slug": "x"}, [{"field": "flavors", "url": L, "value": "grape",
                                                         "fetched_at": "2026-11-02"}])
    assert rows[0]["source_url"] == L and rows[0]["source_name"] == "Leafly" and rows[0]["slug"] == "x"
    assert rows[0]["retrieved_at"] == "2026-11-02"


# ── --strict: hand-made drafts get the research path's gates ────────────────

def _long_draft(text_type="hybrid"):
    desc = " ".join(["Word"] * 300)
    return {"short_description": f"X is a {text_type}.", "description": desc,
            "claims": [{"sentence": f"X is a {text_type}.", "url": L}]}


def test_strict_passes_clean_long_draft():
    r = es.strict_reasons("X", None, _long_draft(), "hybrid",
                          bundle_fn=lambda d: {"sources": []}, validator=lambda a, b: [])
    assert r == []


def test_strict_blocks_validator_errors_short_pages_and_type_conflicts():
    errs = [{"rule": "unsupported", "detail": "no source snippet"}]
    r = es.strict_reasons("X", None, _long_draft(), "hybrid",
                          bundle_fn=lambda d: {"sources": []}, validator=lambda a, b: errs)
    assert any("[unsupported]" in x for x in r)
    short = {"short_description": "X.", "description": "Short.", "claims": []}
    r = es.strict_reasons("X", None, short, "hybrid", bundle_fn=lambda d: {"sources": []},
                          validator=lambda a, b: [])
    assert any(x.startswith(es.INSUFFICIENT) for x in r)
    r = es.strict_reasons("X", None, _long_draft("sativa"), "indica",
                          bundle_fn=lambda d: {"sources": []}, validator=lambda a, b: [])
    assert any(x.startswith(es.TYPE_CONFLICT) for x in r)


def test_strict_allows_type_only_correction_without_prose():
    def boom(*a, **k):
        raise AssertionError("prose gates must not run for a type-only draft")
    r = es.strict_reasons("X", None, {"strain_type": "hybrid", "strain_type_correction": True}, "indica",
                          bundle_fn=boom, validator=boom)
    assert r == []
    # ...but type_correction() still demands 2 domains.
    ok, why = es.type_correction("indica", {"strain_type": "hybrid"}, [{"field": "strain_type", "url": L}])
    assert not ok and why


def test_from_file_strict_flag_runs_gates(tmp_path, monkeypatch):
    monkeypatch.setattr(es, "REPORT_DIR", tmp_path)
    monkeypatch.setattr(es, "sb_conf", lambda: (None, None))
    seen = []
    monkeypatch.setattr(es, "strict_reasons", lambda *a, **k: seen.append(a[0]) or ["[x] blocked"])
    f = tmp_path / "d.json"
    f.write_text(json.dumps([{"slug": "good", "draft": {"flavors": ["grape"]},
                              "sources": [{"field": "flavors", "url": L}]}]))
    assert es.main(["--from-file", str(f), "--strict"]) == 1
    assert seen == ["Good"]
    assert es.main(["--from-file", str(f)]) == 0   # not strict: unchanged behaviour
