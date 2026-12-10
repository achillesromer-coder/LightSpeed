from lightspeed_runtime.cgx_object_context import CGXObjectContextError, _resolve_context_documents

import pytest


@pytest.fixture
def catalogue():
    lineage = {"records": [
        {"twin_id": "studio", "semantic_domain": "romer", "semantic_object_id": "DEMO-001", "source_name": "Garden Studio"},
        {"twin_id": "annex", "semantic_domain": "romer", "semantic_object_id": "DEMO-002", "source_name": "DEMO-003"},
    ]}
    manifest = {"assets": [{"twin_id": "studio"}, {"twin_id": "annex"}]}
    return lineage, manifest, {}


@pytest.mark.parametrize("query,twin", [
    ("DEMO-001", "studio"), ("demo-001", "studio"), ("inspect Garden Studio", "studio"),
    ("studio", "studio"),
])
def test_identity_lookup_and_natural_language_remain_separate(catalogue, query, twin):
    assert _resolve_context_documents(query, None, *catalogue)["resolved_twin_id"] == twin


@pytest.mark.parametrize("query", ["DEMO-003", "DEMO-004", "cgx:example:garden"])
def test_unregistered_ids_remain_unresolved(catalogue, query):
    with pytest.raises(CGXObjectContextError, match="no current object match"):
        _resolve_context_documents(query, None, *catalogue)


def test_duplicate_registered_identity_is_ambiguous(catalogue):
    catalogue[0]["records"][1]["semantic_object_id"] = "DEMO-001"
    with pytest.raises(CGXObjectContextError, match="ambiguous object query"):
        _resolve_context_documents("DEMO-001", None, *catalogue)
