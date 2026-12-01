import json
from pathlib import Path
import pytest
from cgx.manufacturing.shared_foundation import load_foundation, resolve_foundation, exact_number, combine_dimensions, assess_thread_pair

def test_element_identity_and_si():
    d = load_foundation()
    assert [x["atomic_number"] for x in d["elements"]] == list(range(1,119))
    assert len({x["symbol"] for x in d["elements"]}) == 118
    assert resolve_foundation("element:26")["symbol"] == "Fe"
    assert resolve_foundation("element:118")["symbol"] == "Og"
    assert len(d["units"]) == len(d["constants"]) == 7
    assert resolve_foundation("constant:c")["decimal"] == "299792458"
    assert all(x["exact"] for x in d["constants"])

def test_exact_numbers_and_dimensions():
    assert exact_number(2,-4) == exact_number(-1,2)
    assert resolve_foundation("number:6/8")["key"] == "number:3/4"
    assert exact_number(0,8)["key"] == "number:0/1"
    with pytest.raises(ValueError): exact_number(True)
    with pytest.raises(ValueError): exact_number(1,0)
    with pytest.raises(KeyError): resolve_foundation("element:119")
    assert combine_dimensions(resolve_foundation("unit:m")["dimension"], resolve_foundation("unit:s")["dimension"], "divide") == [1,0,-1,0,0,0,0]

def test_atlas_parent_and_fail_closed_thread_pair():
    doc=load_foundation()
    atlas=json.loads((Path(__file__).resolve().parents[1]/doc["sources"]["atlas"]["path"]).read_text(encoding="utf-8"))
    assert len(atlas["records"]) == 411
    assert all(x["atlas_parent"] in {r["ID"] for r in atlas["records"]} for x in doc["part_roles"])
    bolt={"thread_system":"metric","nominal_diameter":"8 mm","pitch":"1.25 mm"}
    assert assess_thread_pair(bolt, bolt)["state"] == "NOMINAL_MATCH_ONLY"
    assert not assess_thread_pair(bolt, bolt)["physical_qualification"]
    assert assess_thread_pair(bolt, {**bolt,"pitch":"1 mm"})["state"] == "HOLD_MISMATCH"
    assert assess_thread_pair(bolt, {})["state"] == "HOLD_MISSING"
    assert not doc["native_mint"]
