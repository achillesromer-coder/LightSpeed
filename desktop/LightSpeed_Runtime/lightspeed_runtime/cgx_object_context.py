from __future__ import annotations

"""Read-only CGX object-context resolver.

Resolves a user/object name into the existing digital-twin lineage, child-domain
identity, Operations binding, source owner and representation/evidence boundary.
It does not create objects, mutate workbooks, promote evidence, or infer missing
semantic identities.
"""

from copy import deepcopy
import json
import hashlib
from pathlib import Path
import re
import unicodedata
from typing import Any


# Preserve the established standalone object-reader entry point used by the
# resident LOAD loop, while using one shared catalogue-location implementation.
if __package__ == "lightspeed_runtime":
    from lightspeed_runtime.cgx_catalogue_root import resolve_cgx_catalogue_root
else:
    import runpy
    resolve_cgx_catalogue_root = runpy.run_path(
        str(Path(__file__).resolve().with_name("cgx_catalogue_root.py"))
    )["resolve_cgx_catalogue_root"]
REPO_ROOT = resolve_cgx_catalogue_root(Path(__file__))
DEFAULT_LINEAGE_PATH = REPO_ROOT / "data" / "digital-twin" / "twin_record_source_lineage_2026-09-14.json"
DEFAULT_MANIFEST_PATH = REPO_ROOT / "data" / "digital-twin" / "complete_digital_asset_manifest_2026-09-12.json"
DEFAULT_DOMAIN_IDENTITY_PATH = REPO_ROOT / "cgx" / "domain_templates" / "domain_child_identity_registry.json"


class CGXObjectContextError(ValueError):
    """Raised when an object-context request cannot be resolved safely."""


def _read_object(path: Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise CGXObjectContextError(f"expected JSON object: {path}")
    return payload


def _norm(value: Any) -> str:
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def _tokens(value: Any) -> set[str]:
    return {token for token in _norm(value).split() if token}


def _record_aliases(record: dict[str, Any], asset: dict[str, Any]) -> list[str]:
    binding = record.get("operations_binding") or {}
    values: list[Any] = [
        record.get("twin_id"),
        record.get("semantic_object_id"),
        record.get("source_name"),
        asset.get("asset_id"),
        binding.get("current_object_id"),
        binding.get("object_id"),
        *(binding.get("lineage_object_ids") or []),
    ]
    aliases = {
        "solar_hull": ["solar hull"],
        "free_flow_batteries": ["free flow battery", "free flow batteries"],
        "free_flow_capacitors": ["free flow capacitor", "free flow capacitors"],
        "free_flow_solenoid_stack": ["free flow solenoid", "solenoid stack"],
        "rfs_emff": ["rfs", "emff", "rfs emff"],
        "mark_1p": ["mark 1p"],
        "mark_i": ["mark i", "mark one", "terrestrial test chamber"],
        "mark_iii": ["mark iii", "mark 3", "mark three"],
        "luke_family": ["luke", "luke family", "luke ii", "apostle"],
        "maglev_luke_iv": ["luke iv", "maglev luke iv", "maglev"],
        "embedded_bio_blocks": ["bio blocks", "bio block", "embedded bio blocks"],
        "second_cycle": ["second cycle"],
        "intersol": ["intersol", "intersol hub"],
        "watchtower": ["watchtower", "watch tower"],
        "m1_elevated_bypass": ["m1", "m1 elevated bypass", "m1 smart hyperway", "t1 m1"],
        "romer_spaceport": ["romer spaceport", "spaceport"],
    }
    values.extend(aliases.get(str(record.get("twin_id")), []))
    return [str(value) for value in values if value not in (None, "")]


def _score(query: str, aliases: list[str]) -> tuple[int, int]:
    qn = _norm(query)
    qt = _tokens(query)
    best_exact = 0
    best_overlap = 0
    for alias in aliases:
        an = _norm(alias)
        if not an:
            continue
        if qn == an:
            best_exact = max(best_exact, 1000)
        elif qn and (qn in an or an in qn):
            best_exact = max(best_exact, 300)
        best_overlap = max(best_overlap, len(qt & _tokens(alias)))
    return best_exact, best_overlap


def _normalise_domain(domain: str | None) -> str | None:
    if domain is None:
        return None
    value = _norm(domain).replace(" ", "-")
    aliases = {
        "romer-grex": "romer",
        "romer": "romer",
        "eco-grex": "eco",
        "eco": "eco",
        "emassc": "emassc",
        "lightspeed": "lightspeed",
        "ls": "lightspeed",
    }
    return aliases.get(value, value)


def resolve_object_context(
    query: str,
    *,
    domain: str | None = None,
    lineage_path: Path = DEFAULT_LINEAGE_PATH,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
    domain_identity_path: Path = DEFAULT_DOMAIN_IDENTITY_PATH,
) -> dict[str, Any]:
    query = str(query or "").strip()
    if not query:
        raise CGXObjectContextError("query must be non-empty")

    lineage = _read_object(lineage_path)
    manifest = _read_object(manifest_path)
    identities = _read_object(domain_identity_path)
    return _resolve_context_documents(query,domain,lineage,manifest,identities)


def _resolve_context_documents(query,domain,lineage,manifest,identities,*,exact_twin=False):
    # Do not silently overwrite duplicate occurrence records.
    for rows in (lineage.get("records"),manifest.get("assets")):
        if (type(rows) is not list or not 1<=len(rows)<=2048
                or any(type(row) is not dict or type(row.get("twin_id")) is not str
                       or not row["twin_id"] for row in rows)
                or len({row["twin_id"] for row in rows})!=len(rows)):
            raise CGXObjectContextError("invalid or duplicate twin occurrences")
    assets = {
        str(item["twin_id"]): item
        for item in (manifest.get("assets") or [])
        if isinstance(item, dict) and item.get("twin_id")
    }
    records = [
        item for item in (lineage.get("records") or [])
        if isinstance(item, dict) and item.get("twin_id") in assets
    ]
    requested_domain = _normalise_domain(domain)

    candidates: list[dict[str, Any]] = []
    direct=[r for r in records if r["twin_id"]==query and
            (not requested_domain or r.get("semantic_domain")==requested_domain)]
    if exact_twin or direct:
        records=direct
    for record in records:
        semantic_domain = str(record.get("semantic_domain") or "")
        if requested_domain and semantic_domain != requested_domain:
            continue
        asset = assets[str(record["twin_id"])]
        aliases = _record_aliases(record, asset)
        if exact_twin or direct:
            exact_score, overlap_score = 1000, 0
        elif re.fullmatch(r"(?:cgx:[^\s]+|[A-Z]{1,8}-\d+(?:-[A-Z0-9]+)*)", query, re.IGNORECASE):
            binding = record.get("operations_binding") or {}
            registered_ids = (
                record.get("twin_id"), record.get("semantic_object_id"), asset.get("asset_id"),
                binding.get("current_object_id"), binding.get("object_id"),
                *(binding.get("lineage_object_ids") or ()),
            )
            if not any(isinstance(value, str) and value.casefold() == query.casefold()
                       for value in registered_ids):
                continue
            exact_score, overlap_score = 1000, 0
        else:
            exact_score, overlap_score = _score(query, aliases)
        if exact_score or overlap_score:
            candidates.append({
                "record": record,
                "asset": asset,
                "aliases": aliases,
                "exact_score": exact_score,
                "overlap_score": overlap_score,
            })

    candidates.sort(
        key=lambda item: (
            -int(item["exact_score"]),
            -int(item["overlap_score"]),
            str(item["record"]["twin_id"]),
        )
    )
    if not candidates:
        raise CGXObjectContextError(f"no current object match for {query!r}")

    top = candidates[0]
    if len(candidates) > 1:
        a = (top["exact_score"], top["overlap_score"])
        b = (candidates[1]["exact_score"], candidates[1]["overlap_score"])
        if (a == b or (a[0]==1000 and b[0]==1000)):
            raise CGXObjectContextError(
                "ambiguous object query; use a twin_id, semantic Object_ID, or more specific name"
            )

    record = deepcopy(top["record"])
    asset = deepcopy(top["asset"])
    semantic_domain = record.get("semantic_domain")
    child = ((identities.get("children") or {}).get(semantic_domain) or {})
    binding = deepcopy(record.get("operations_binding") or {})

    exact_semantic_id = record.get("semantic_object_id")
    resolution_state = "exact_semantic_object" if exact_semantic_id else "family_bound_only"
    if exact_semantic_id is None and binding.get("current_object_id"):
        # Operations family IDs are routing/context, not silently promoted semantic identity.
        resolution_state = "family_bound_only"

    return {
        "schema": "CGX-OBJECT-CONTEXT/0.1",
        "query": query,
        "resolved_twin_id": record["twin_id"],
        "semantic_domain": semantic_domain,
        "domain_identity": {
            "semantic_object_id": record.get("domain_semantic_object_id") or child.get("semantic_object_id"),
            "filespace": child.get("filespace"),
            "namespace": child.get("namespace"),
        },
        "semantic_resolution": {
            "state": resolution_state,
            "semantic_object_id": exact_semantic_id,
            "operations_current_object_id": binding.get("current_object_id") or binding.get("object_id"),
            "rule": (
                "Operations family/current IDs support routing and context but do not become an "
                "exact semantic Object_ID unless the lineage explicitly binds them."
            ),
        },
        "operations_binding": binding,
        "canonical_owner": deepcopy(record.get("canonical_owner") or {}),
        "source_name": record.get("source_name"),
        "family_state": record.get("family_state"),
        "representation": {
            "asset_id": asset.get("asset_id"),
            "file": asset.get("file"),
            "format": asset.get("format"),
            "representation_class": asset.get("representation_class"),
            "units": asset.get("units"),
            "vertices": asset.get("vertices"),
            "faces": asset.get("faces"),
            "watertight": asset.get("watertight"),
            "note": asset.get("note"),
            "sources": deepcopy(asset.get("sources") or []),
        },
        "geometry_authority": record.get("geometry_authority"),
        "lineage": {
            "generated_date": lineage.get("generated_date"),
            "last_reconciled_date": lineage.get("last_reconciled_date"),
            "record_count": lineage.get("record_count"),
            "representation_counts": deepcopy(lineage.get("representation_counts") or {}),
        },
        "evidence_boundary": (
            "Representation, Operations binding and source provenance do not promote engineering, "
            "manufacturing, physical-validation, site, regulatory, professional or release authority."
        ),
        "automatic_execution": False,
        "canonical_mutation": False,
    }


def _bound_twin_sources():
    sources={"lineage":DEFAULT_LINEAGE_PATH,"manifest":DEFAULT_MANIFEST_PATH,
             "identity":DEFAULT_DOMAIN_IDENTITY_PATH}
    parsed={};stamps={}
    def unique(pairs):
        result={}
        for key,value in pairs:
            if key in result:raise CGXObjectContextError("duplicate source JSON key")
            result[key]=value
        return result
    for name,path in sources.items():
        if not path.resolve().is_relative_to(REPO_ROOT.resolve()):
            raise CGXObjectContextError("twin source outside repository")
        with path.open("rb") as stream:raw=stream.read(5*1024*1024+1)
        if not 1<=len(raw)<=5*1024*1024:raise CGXObjectContextError("twin source budget")
        try:doc=json.loads(raw,object_pairs_hook=unique)
        except (ValueError,UnicodeError,RecursionError) as exc:
            raise CGXObjectContextError("invalid twin source") from exc
        if type(doc) is not dict:raise CGXObjectContextError("invalid twin source shape")
        parsed[name]=doc;stamps[name]=hashlib.sha256(raw).hexdigest()
    return parsed,stamps


def _canonical_digest(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(",",":"),
        ensure_ascii=True,allow_nan=False).encode("ascii")).hexdigest()


def twin_source_review_index():
    """Review identities and source hashes only; no object mint or provider grant."""
    docs,stamps=_bound_twin_sources()
    lineage=docs["lineage"];manifest=docs["manifest"];identities=docs["identity"]
    refs={};aliases={}
    if type(lineage.get("records")) is not list or not 1<=len(lineage["records"])<=2048:
        raise CGXObjectContextError("invalid lineage shape")
    for row in lineage["records"]:
        if type(row) is not dict or type(row.get("twin_id")) is not str or type(row.get("semantic_domain")) is not str:
            raise CGXObjectContextError("invalid twin identity")
        twin=row["twin_id"];domain=row["semantic_domain"]
        if twin in refs:raise CGXObjectContextError("duplicate twin identity")
        context=_resolve_context_documents(twin,domain,lineage,manifest,identities,exact_twin=True)
        sid=context["semantic_resolution"]["semantic_object_id"]
        if sid is not None:
            if type(sid) is not str or not sid:raise CGXObjectContextError("invalid semantic identity")
            aliases.setdefault((domain,sid),[]).append(twin)
        refs[twin]={"semantic_domain":domain,"semantic_object_id":sid,
            "resolution_state":context["semantic_resolution"]["state"],
            "occurrence_sha256":_canonical_digest(context),
            "representation_class":context["representation"]["representation_class"]}
    index={"schema":"CGX-TWIN-SOURCE-REVIEW/0.1","source_sha256":stamps,
        "references":dict(sorted(refs.items())),
        "shared_semantic_identities":[{"domain":d,"semantic_object_id":sid,"occurrences":sorted(rows)}
            for (d,sid),rows in sorted(aliases.items()) if len(rows)>1],
        "execution_authorized":False,"native_admitted":False}
    return {**index,"review_sha256":_canonical_digest(index)}


def resolve_scoped_twin_context(twin_id,*,task_id,scope_revision,expected_index_sha256,
                               expected_occurrence_sha256,authorise):
    """Reconstruct the exact selected twin under independently provided scope.

    Source bytes are read locally from fixed repository locations. Callback
    authorization is not provider authentication; no live authority is inferred.
    """
    token=lambda v:type(v) is str and bool(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}",v))
    stamp=lambda v:type(v) is str and bool(re.fullmatch(r"[a-f0-9]{64}",v))
    if not all(token(x) for x in (twin_id,task_id,scope_revision)) or not all(stamp(x) for x in (expected_index_sha256,expected_occurrence_sha256)):
        raise CGXObjectContextError("invalid scoped twin request")
    def check():
        if authorise(task_id,twin_id,scope_revision,expected_index_sha256,expected_occurrence_sha256) is not True:
            raise PermissionError("twin occurrence denied or revoked")
    check()
    index=twin_source_review_index()
    ref=index["references"].get(twin_id)
    if (index["review_sha256"]!=expected_index_sha256 or ref is None
            or ref["occurrence_sha256"]!=expected_occurrence_sha256):
        raise CGXObjectContextError("twin occurrence revision mismatch")
    check()
    docs,stamps=_bound_twin_sources()
    if stamps!=index["source_sha256"]:raise CGXObjectContextError("twin source changed during review")
    context=_resolve_context_documents(twin_id,ref["semantic_domain"],docs["lineage"],
        docs["manifest"],docs["identity"],exact_twin=True)
    if _canonical_digest(context)!=expected_occurrence_sha256:
        raise CGXObjectContextError("twin resolved context mismatch")
    check()
    return context,{"task_id":task_id,"scope_revision":scope_revision,"twin_id":twin_id,
        "index_sha256":expected_index_sha256,"occurrence_sha256":expected_occurrence_sha256,
        "source_sha256":stamps,"provider_authentication_performed":False,
        "execution_authorized":False,"native_admitted":False}


__all__ = ["CGXObjectContextError", "resolve_object_context",
           "twin_source_review_index","resolve_scoped_twin_context"]


def read_internal_load_payload(carrier: Path, digest: str, *, max_bytes: int = 64 * 1024 * 1024) -> bytes:
    """Read exact internal LOAD content for a trusted local caller; no external fallback.
    This is not an authentication, rights, public API or native admission boundary.
    """
    import zipfile
    if not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise CGXObjectContextError("invalid payload digest")
    if type(max_bytes) is not int or max_bytes < 1:
        raise CGXObjectContextError("invalid read budget")
    name = "library/content_objects.json"
    member = "store/blobs/" + digest[:2] + "/" + digest
    with zipfile.ZipFile(carrier) as z:
        if z.namelist().count(name) != 1 or z.namelist().count(member) != 1:
            raise CGXObjectContextError("internal index or payload missing or ambiguous")
        if z.getinfo(name).file_size > 32 * 1024 * 1024:
            raise CGXObjectContextError("internal index exceeds read budget")
        index = z.read(name)
        manifest = json.loads(z.read("cgx/manifest.json"))
        pins = [x for x in manifest["files"] if x["path"] == name]
        if len(pins) != 1 or pins[0]["sha256"] != hashlib.sha256(index).hexdigest():
            raise CGXObjectContextError("internal index digest mismatch")
        rows = [x for x in json.loads(index)["objects"] if x["content_sha256"] == digest]
        if len(rows) != 1 or rows[0].get("internal_payload") != member:
            raise CGXObjectContextError("payload not uniquely bound by internal index")
        size = rows[0]["bytes"]
        if type(size) is not int or size < 0 or size > max_bytes or z.getinfo(member).file_size != size:
            raise CGXObjectContextError("payload size mismatch or read budget exceeded")
        data = z.read(member)
        if len(data) != size or hashlib.sha256(data).hexdigest() != digest:
            raise CGXObjectContextError("internal payload digest mismatch")
        return data


def construct_digital_mesh_object(identity: str, raw: bytes, expected_digest: str, *, units: str) -> dict[str, Any]:
    """Construct a digital mesh object from actual OBJ data, not a physical qualification."""
    import math
    if not identity or not units or hashlib.sha256(raw).hexdigest() != expected_digest:
        raise CGXObjectContextError("identity, units or source digest mismatch")
    vertices, faces = [], []
    for line in raw.decode("utf-8-sig").splitlines():
        parts = line.split()
        if not parts or parts[0].startswith("#"):
            continue
        if parts[0] == "v":
            if len(parts) != 4:
                raise CGXObjectContextError("unsupported vertex layout")
            point = [float(v) for v in parts[1:]]
            if not all(math.isfinite(v) for v in point):
                raise CGXObjectContextError("non-finite vertex")
            vertices.append(point)
        elif parts[0] == "f":
            face = []
            for token in parts[1:]:
                i = int(token.split("/")[0])
                if i == 0:
                    raise CGXObjectContextError("invalid face index")
                face.append(i - 1 if i > 0 else len(vertices) + i)
            if len(face) < 3:
                raise CGXObjectContextError("invalid face")
            faces.append(face)
    if not vertices or not faces or any(i < 0 or i >= len(vertices) for f in faces for i in f):
        raise CGXObjectContextError("empty or invalid mesh")
    bounds = [[min(v[i] for v in vertices), max(v[i] for v in vertices)] for i in range(3)]
    return {"schema": "CGX-DIGITAL-MESH-OBJECT/1", "object_id": identity,
            "geometry": {"vertices": vertices, "faces": faces, "units": units},
            "data": {"bounds": bounds, "vertex_count": len(vertices), "face_count": len(faces)},
            "functions": ["bounds", "vertex_count", "face_count"],
            "source_sha256": expected_digest, "representation_class": "INTERACTION_PROXY",
            "physical_qualification": False, "native_admission": False}


def evaluate_digital_mesh_object(obj: dict[str, Any], operation: str) -> Any:
    """Execute a supported geometric query from stored geometry, not cached metadata."""
    if obj.get("schema") != "CGX-DIGITAL-MESH-OBJECT/1":
        raise CGXObjectContextError("unsupported object schema")
    g = obj["geometry"]
    v, f = g["vertices"], g["faces"]
    if operation == "bounds":
        return [[min(p[i] for p in v), max(p[i] for p in v)] for i in range(3)]
    if operation == "vertex_count":
        return len(v)
    if operation == "face_count":
        return len(f)
    raise CGXObjectContextError("unsupported geometric operation")


def render_local_load(carrier: Path, expected_sha256: str, output: Path) -> dict[str, Any]:
    """Render the actual local object bodies in a network-disabled browser document."""
    import base64, html, zipfile, math
    if not re.fullmatch(r"[0-9a-f]{64}",expected_sha256):
        raise CGXObjectContextError("expected carrier digest required")
    cards=[]; cad=[]
    with carrier.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest()!=expected_sha256:
            raise CGXObjectContextError("carrier digest mismatch")
        f.seek(0)
        with zipfile.ZipFile(f) as z:
            if len(z.namelist())!=len(set(z.namelist())):
                raise CGXObjectContextError("duplicate archive member")
            def read(path,limit=32*1024*1024):
                if z.getinfo(path).file_size>limit: raise CGXObjectContextError("member exceeds read budget")
                return z.read(path)
            has_atlas="library/component_archetypes.json" in z.namelist()
            boot=json.loads(read("cgx/bootstrap.json"))
            manifest=json.loads(read("cgx/manifest.json"))
            pins={x["path"]:x for x in manifest["files"]}
            if len(pins)!=len(manifest["files"]): raise CGXObjectContextError("duplicate manifest path")
            def checked(path):
                b=read(path)
                if hashlib.sha256(b).hexdigest()!=pins[path]["sha256"] or len(b)!=pins[path]["size_bytes"]:
                    raise CGXObjectContextError("manifest member mismatch")
                return b
            if "library/cad_configurations.json" in z.namelist():
                configs=json.loads(checked("library/cad_configurations.json"))["configurations"]
                if len(configs)>64 or len({x["configuration_id"] for x in configs})!=len(configs):
                    raise CGXObjectContextError("invalid CAD configuration index")
                for c in configs:
                    raw=checked(c["object_body"]); body=json.loads(raw)
                    if hashlib.sha256(raw).hexdigest()!=c["object_body_sha256"] or body["configuration_id"]!=c["configuration_id"] or len(body["objects"])!=c["object_count"]:
                        raise CGXObjectContextError("CAD configuration mismatch")
                    validate_cad_configuration(body)
                    cad.append(body)
            index=json.loads(checked("library/semantic_objects.json"))["objects"]
            if not index or len(index)>512 or len({x["object_id"] for x in index})!=len(index):
                raise CGXObjectContextError("invalid object catalogue")
            for item in index:
                raw=checked(item["path"]); obj=json.loads(raw)
                if hashlib.sha256(raw).hexdigest()!=item["sha256"] or obj["object_id"]!=item["object_id"]:
                    raise CGXObjectContextError("object pin mismatch")
                values={op:evaluate_digital_mesh_object(obj,op) for op in obj["functions"]}
                if any(v!=obj["data"][op] for op,v in values.items()): raise CGXObjectContextError("geometry query mismatch")
                previews=[x for x in obj["facets"] if x["role"]=="preview"]
                if len(previews)!=1: raise CGXObjectContextError("preview missing or ambiguous")
                preview=previews[0]; h=preview["sha256"]; path="store/blobs/"+h[:2]+"/"+h
                if not re.fullmatch(r"[0-9a-f]{64}",h) or path!=preview["internal_payload"]: raise CGXObjectContextError("invalid preview path")
                b=read(path,16*1024*1024)
                if len(b)!=preview["bytes"] or hashlib.sha256(b).hexdigest()!=h or not b.startswith(b"\x89PNG\r\n\x1a\n"): raise CGXObjectContextError("preview mismatch")
                cards.append({"object":obj,"preview":"data:image/png;base64,"+base64.b64encode(b).decode("ascii")})
    atlas=[]
    if has_atlas:
        table=read_component_atlas(carrier,expected_sha256)
        atlas=[resolve_component_archetype(table,i)["data"] for i in table["objects"]]
    atlas_data=json.dumps(atlas,ensure_ascii=True,separators=(",",":"),allow_nan=False).replace("<","\\u003c").replace(">","\\u003e").replace("&","\\u0026")
    cad_data=json.dumps(cad,ensure_ascii=True,separators=(",",":"),allow_nan=False).replace("<","\\u003c").replace(">","\\u003e").replace("&","\\u0026")
    data=json.dumps(cards,ensure_ascii=True,separators=(",",":"),allow_nan=False).replace("<","\\u003c").replace(">","\\u003e").replace("&","\\u0026")
    state=html.escape(str(boot["state_id"])); ident=html.escape(str(boot["object_id"]))
    page="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>UniSpace | LOAD objects</title><style>body{background:#101917;color:#dcebe5;font:16px system-ui;margin:0}main{max-width:1100px;margin:auto;padding:24px}small,p{color:#b2c9bf}select,button{background:#20372f;color:#e5fff1;border:1px solid #608576;border-radius:6px;padding:8px;margin:4px}canvas,img{width:100%;max-width:640px;background:#0a1410;border:1px solid #415d51;border-radius:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:24rem;overflow:auto}section{border-top:1px solid #415d51;padding:16px 0}.split{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px}</style>
<main><small>UNISPACE / LOCAL LOAD / VERIFIED CARRIER BYTES</small><h1>ObjectSpace</h1><p>STATE """+state+""" / """+ident+"""</p><p>Digital interaction proxies; not physical qualification or distributed mint.</p>
<label for="select">Select object</label><select id="select"></select><h2 id="name"></h2><div class="split"><div><canvas id="view" width="640" height="420"></canvas><p><button id="left">Rotate left</button><button id="right">Rotate right</button></p></div><img id="preview" alt="Verified original preview"></div>
<section><h3>Execute geometry query</h3><div id="ops"></div><pre id="result" aria-live="polite"></pre></section><section><h3>Internal design data</h3><p id="source"></p><details><summary>Inspect object body and workbook cells</summary><pre id="body"></pre></details></section><section id="atlas-section" hidden><h3>Component archetypes</h3><label for="atlas-select">Select archetype</label><select id="atlas-select"></select><pre id="atlas-body"></pre><p>Source-defined archetypes, not qualified physical instances.</p></section><section id="cad-section" hidden><h3>Native CAD configuration data</h3><label>Configuration <select id="cad-config"></select></label><label>Object <select id="cad-object"></select></label><p id="cad-status"></p><pre id="cad-body"></pre><p>Exact source properties and shape-payload bindings; not a FreeCAD solver or certified solid render.</p></section></main>
<script id="objects" type="application/json">"""+data+"""</script><script id="atlas-data" type="application/json">"""+atlas_data+"""</script><script id="cad-data" type="application/json">"""+cad_data+"""</script><script>
'use strict';const rows=JSON.parse(document.getElementById('objects').textContent),$=id=>document.getElementById(id);
let angle=.5;const select=$('select');rows.forEach((r,i)=>select.add(new Option(r.object.twin_id||r.object.object_id,String(i))));
function active(){return rows[Number(select.value)]}
function range(v,i){let lo=Infinity,hi=-Infinity;for(const p of v){lo=Math.min(lo,p[i]);hi=Math.max(hi,p[i])}return [lo,hi]}
function draw(){const g=active().object.geometry,v=g.vertices,f=g.faces,ctx=$('view').getContext('2d');ctx.clearRect(0,0,640,420);
const points=v.map(([x,y,z])=>[x*Math.cos(angle)+z*Math.sin(angle),.3*x+.85*y-.3*z]);const bounds=[0,1].map(i=>range(points,i));const extent=Math.max(bounds[0][1]-bounds[0][0],bounds[1][1]-bounds[1][0],1e-12),scale=380/extent;
ctx.strokeStyle='#71d7a6';for(const face of f){ctx.beginPath();face.forEach((i,j)=>{const p=points[i],x=320+(p[0]-(bounds[0][0]+bounds[0][1])/2)*scale,y=210-(p[1]-(bounds[1][0]+bounds[1][1])/2)*scale;j?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.stroke()}}
function compute(op){const g=active().object.geometry;if(op==='vertex_count')return g.vertices.length;if(op==='face_count')return g.faces.length;if(op==='bounds')return [0,1,2].map(i=>range(g.vertices,i));throw Error('Unsupported operation')}
function show(){const r=active(),o=r.object;$('name').textContent=o.object_id;$('preview').src=r.preview;$('source').textContent=o.source_data.state+' / '+(o.source_data.workbook_cells?.length||0)+' structured sheets / '+o.geometry.units;$('body').textContent=JSON.stringify(o,null,2);$('ops').replaceChildren();for(const op of o.functions){const b=document.createElement('button');b.textContent=op;b.onclick=()=>{$('result').textContent=JSON.stringify(compute(op),null,2)};$('ops').append(b)}$('result').textContent=JSON.stringify(compute('bounds'));draw()}
select.onchange=show;$('left').onclick=()=>{angle-=.2;draw()};$('right').onclick=()=>{angle+=.2;draw()};show();
const atlasRows=JSON.parse($('atlas-data').textContent);if(atlasRows.length){const a=$('atlas-select');atlasRows.forEach((x,i)=>a.add(new Option(x.ID+' / '+x['Component Archetype'],String(i))));const inspect=()=>{$('atlas-body').textContent=JSON.stringify(atlasRows[Number(a.value)],null,2)};a.onchange=inspect;$('atlas-section').hidden=false;inspect()}

const cadRows=JSON.parse($('cad-data').textContent);if(cadRows.length){const c=$('cad-config'),o=$('cad-object');cadRows.forEach((x,i)=>c.add(new Option(x.configuration_id,String(i))));function inspectCad(){const obj=cadRows[Number(c.value)].objects[Number(o.value)];$('cad-status').textContent=obj.properties.length+' properties / '+obj.shape_payloads.length+' shape members';$('cad-body').textContent=JSON.stringify(obj,null,2)}function selectCad(){o.replaceChildren();cadRows[Number(c.value)].objects.forEach((x,i)=>o.add(new Option(x.name+' / '+x.label,String(i))));inspectCad()}c.onchange=selectCad;o.onchange=inspectCad;$('cad-section').hidden=false;selectCad()}
</script></html>"""
    output.write_text(page,encoding="utf-8")
    return {"ok":True,"state_id":boot["state_id"],"object_id":boot["object_id"],"objects":len(cards),"visuals_verified":len(cards),"output":str(output),"native_admitted":False,"offline_view":True}



def _atlas_record_digest(record):
    return hashlib.sha256(json.dumps(record,ensure_ascii=True,sort_keys=True,separators=(",",":"),allow_nan=False).encode()).hexdigest()


def encode_component_atlas(atlas):
    """Lossless shared-string encoding; archetype identities are not T173 shape roles."""
    if atlas.get("schema")!="CGX-COMPONENT-GEOMETRY-ATLAS/0.1":
        raise CGXObjectContextError("unsupported atlas")
    headers=atlas["headers"]; records=atlas["records"]
    if len(headers)!=len(set(headers)) or "ID" not in headers or len(records)!=atlas["record_count"]:
        raise CGXObjectContextError("atlas shape mismatch")
    dictionary=[]; indices={}; objects={}
    for row in records:
        if set(row)!=set(headers) or not all(isinstance(row[k],str) for k in headers):
            raise CGXObjectContextError("atlas record shape mismatch")
        identity=row["ID"]
        if not re.fullmatch(r"CGA-[A-Z0-9]+-\d{3}",identity) or identity in objects:
            raise CGXObjectContextError("invalid or duplicate archetype")
        cells=[]
        for k in headers:
            v=row[k]
            if v not in indices: indices[v]=len(dictionary);dictionary.append(v)
            cells.append(indices[v])
        objects[identity]={"cells":cells,"sha256":_atlas_record_digest(row)}
    return {"schema":"CGX-LOSSLESS-ARCHETYPE-TABLE/1","headers":headers,"dictionary":dictionary,
            "objects":objects,"metadata":{k:v for k,v in atlas.items() if k not in ("records","headers")},
            "physical_qualification":False,"native_admission":False}


def resolve_component_archetype(table, identity):
    if table.get("schema")!="CGX-LOSSLESS-ARCHETYPE-TABLE/1":
        raise CGXObjectContextError("unsupported archetype table")
    entry=table["objects"][identity];headers=table["headers"];dictionary=table["dictionary"];cells=entry["cells"]
    if len(headers)!=len(set(headers)) or len(cells)!=len(headers) or any(type(i) is not int or i<0 or i>=len(dictionary) for i in cells):
        raise CGXObjectContextError("invalid shorthand")
    row=dict(zip(headers,(dictionary[i] for i in cells)))
    if row.get("ID")!=identity or _atlas_record_digest(row)!=entry["sha256"]:
        raise CGXObjectContextError("archetype integrity mismatch")
    return {"schema":"CGX-COMPONENT-ARCHETYPE-OBJECT/1","object_id":identity,"data":row,
            "representation_class":"SOURCE_DEFINED_ARCHETYPE","geometry_parameters":row["Geometric Parameters"],
            "physical_qualification":False,"native_admission":False}


def read_component_atlas(carrier: Path, expected_sha256: str):
    """Resolve internal object bodies from a receipt-pinned local carrier."""
    import zipfile
    if not re.fullmatch(r"[0-9a-f]{64}",expected_sha256):
        raise CGXObjectContextError("expected carrier digest required")
    name="library/component_archetypes.json"
    with carrier.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest()!=expected_sha256:raise CGXObjectContextError("carrier digest mismatch")
        f.seek(0)
        with zipfile.ZipFile(f) as z:
            if z.namelist().count(name)!=1 or z.getinfo(name).file_size>16*1024*1024:
                raise CGXObjectContextError("archetype table missing or oversized")
            raw=z.read(name);m=json.loads(z.read("cgx/manifest.json"))
            pins=[x for x in m["files"] if x["path"]==name]
            if len(pins)!=1 or pins[0]["size_bytes"]!=len(raw) or pins[0]["sha256"]!=hashlib.sha256(raw).hexdigest():
                raise CGXObjectContextError("archetype table digest mismatch")
    table=json.loads(raw)
    for identity in table["objects"]:resolve_component_archetype(table,identity)
    return table

def validate_cad_configuration(body):
    """Check scoped object identities without asserting solver or physical qualification."""
    if body.get("schema")!="CGX-CONFIGURATION-SCOPED-CAD-OBJECTS/1":
        raise CGXObjectContextError("unsupported CAD configuration")
    config=body["configuration_id"]
    seen=set()
    for o in body["objects"]:
        name=o["name"]
        if not name or o["object_id"]!=config+":"+name or name in seen or o["declaration"].get("name")!=name:
            raise CGXObjectContextError("invalid scoped CAD object")
        seen.add(name)
        if not isinstance(o["properties"],list) or not isinstance(o["shape_payloads"],list):
            raise CGXObjectContextError("invalid CAD property body")
        for f in o["shape_payloads"]:
            if not re.fullmatch(r"[0-9a-f]{64}",f["sha256"]) or type(f["bytes"]) is not int or f["bytes"]<0:
                raise CGXObjectContextError("invalid CAD shape evidence")
    return len(seen)


if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("--render-local-load",type=Path,required=True)
    parser.add_argument("--expected-sha256",required=True)
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    print(json.dumps(render_local_load(args.render_local_load,args.expected_sha256,args.output)))
