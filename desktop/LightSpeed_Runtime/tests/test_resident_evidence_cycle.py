import hashlib,json
import pytest
from lightspeed_runtime.source_intake import qualify_manual_source_pointer,SourceIntakeError
from lightspeed_runtime.achilles.native_geometry import reciprocal_evidence_review,experience_expectation,experiential_observation,experiential_hull
from lightspeed_runtime.cgx_cross_analysis import pack_nested_review_payload,hydrate_nested_review_payload

ID="cgx:local:fixture"; H="a"*64
def pointer(data=b"abc",**kw):
    d={"schema":"CGX-MANUAL-INTAKE-SOURCE-REVIEW/0.1","relative":"a.txt","original_path":"fixture/a.txt","disposition":"TEXT_SOURCE_REVIEWED_NOT_ACCEPTED","sha256":hashlib.sha256(data).hexdigest(),"size":len(data),"mtime_ns":1,"evidence":"OWNER_SOURCE_UNVALIDATED","native_admission":False,"executable_authority":False}
    d.update(kw);raw=json.dumps(d).encode();return raw,hashlib.sha256(raw).hexdigest()
def test_exact_and_ternary():
    raw,h=pointer();result=qualify_manual_source_pointer(raw,h,read_source=lambda *a:(b"abc",1))
    assert result["state"]=="byte_integrity_verified" and not result["semantic_review_completed"]
    b=json.dumps(result,sort_keys=True).encode();root,objects=pack_nested_review_payload(b)
    assert hydrate_nested_review_payload(root,objects.__getitem__,allowed_prefixes=("",),max_bytes=8192)[0]==b
@pytest.mark.parametrize("kw,reason",[({"sha256":None},"NO_PRIOR_SOURCE_DIGEST"),({"size":9999999},"BYTE_BUDGET"),({"size":True},"INVALID_SOURCE_STAT")])
def test_no_unqualified_read(kw,reason):
    raw,h=pointer(**kw)
    r=qualify_manual_source_pointer(raw,h,read_source=lambda *a:pytest.fail("read"),max_bytes=1024)
    assert r["reason"]==reason
@pytest.mark.parametrize("data,mtime",[(b"bad",1),(b"abc",2)])
def test_changed(data,mtime):
    raw,h=pointer();assert qualify_manual_source_pointer(raw,h,read_source=lambda *a:(data,mtime))["reason"]=="SOURCE_REVISION_MISMATCH"
def test_pointer_authority_and_hash():
    raw,h=pointer(native_admission=True)
    with pytest.raises(SourceIntakeError):qualify_manual_source_pointer(raw,h,read_source=lambda *a:pytest.fail("read"))
    with pytest.raises(SourceIntakeError):qualify_manual_source_pointer(raw,H,read_source=lambda *a:pytest.fail("read"))
def review(v):
    return reciprocal_evidence_review(ID,{"receipt":H},lambda p:{"centre":p["centre"],"evidence_sha256":p["evidence_sha256"],"vote":v,"reasons":["fixture"]})
def obs(ref,v,ts,prior=None,expectation=None):
    return experiential_observation(ID,ref,H,review(v),observation_class="held:unregistered",observed_utc=ts,prior=prior,expectation=expectation)
def test_prior_prediction_and_divergence():
    a=obs("a","maybe","2026-08-01T00:00:00+00:00")
    assert a["body"]["comparison"]=="not_predicted"
    pred=experience_expectation(ID,"b",H,"held:unregistered",a)
    assert pred["body"]["predicted_reconciliation"]=="maybe"
    b=obs("b","no","2026-12-01T00:00:00+00:00",a,pred)
    assert b["body"]["comparison"]=="divergent" and b["body"]["correction_state"]=="requires_review"
    hull=experiential_hull([a,b],b["sha256"],as_of="2026-12-02T00:00:00+00:00")
    assert hull["body"]["history_count"]==2 and [x["ref"] for x in hull["body"]["window"]]==["b"]
def test_tamper_and_truncation():
    a=obs("a","yes","2026-12-01T00:00:00+00:00")
    with pytest.raises(ValueError):experiential_hull([],a["sha256"],as_of="2026-12-02T00:00:00+00:00")
    a["body"]["ref"]="changed"
    with pytest.raises(ValueError):experiential_hull([a],a["sha256"],as_of="2026-12-02T00:00:00+00:00")
def test_no_retroactive_prediction():
    a=obs("a","yes","2026-11-30T00:00:00+00:00")
    b=obs("b","no","2026-12-01T00:00:00+00:00",a)
    assert b["body"]["expectation"] is None and b["body"]["comparison"]=="not_predicted"
def test_wrong_expectation():
    a=obs("a","yes","2026-11-30T00:00:00+00:00")
    x=experience_expectation(ID,"wrong",H,"held:unregistered",a)
    with pytest.raises(ValueError):obs("b","yes","2026-12-01T00:00:00+00:00",a,x)
