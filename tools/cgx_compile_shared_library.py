"""Compile a private exact-byte library from the existing canonical Git source tree.
Packaging only: never import or execute collected sources. Carrier admission remains separate.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile
import zipfile

ROOTS = ("cgx/domain_templates", "cgx/component_atlas", "cgx/manufacturing",
         "cgx/runtime", "cgx/load_minimum", "desktop/LightSpeed_Runtime/lightspeed_runtime",
         "plugins/source", "apps/lightspeed-go/src", "UniSpace", "tools/windows")
SUFFIXES = {".py", ".json", ".md", ".mjs", ".mts", ".js", ".ts", ".tsx", ".html", ".css", ".ps1", ".txt"}
DENIED = re.compile(r"(^|[_.-])(secret|secrets|credential|credentials|token|password|private_key)([_.-]|$)", re.I)
MAX_FILE = 16 * 1024 * 1024
MAX_TOTAL = 128 * 1024 * 1024

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])

def eligible(name):
    p=PurePosixPath(name)
    return (not p.is_absolute() and not any(x in ("..", ".", "") for x in p.parts)
            and any(name.startswith(root + "/") for root in ROOTS)
            and p.suffix.lower() in SUFFIXES
            and not any(DENIED.search(x) or x.startswith(".") for x in p.parts))

def compile_library(repo: Path, revision: str, output: Path):
    repo=repo.resolve(strict=True)
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("exact Git commit required")
    if git(repo, "rev-parse", revision+"^{commit}").decode().strip() != revision:
        raise ValueError("commit mismatch")
    tree={}
    for raw in git(repo,"ls-tree","-r","-z",revision,"--",*ROOTS).split(b"\0"):
        if not raw: continue
        left,path=raw.split(b"\t",1)
        mode,kind,blob=left.decode("ascii").split()
        name=path.decode("utf-8")
        if mode in ("100644","100755") and kind=="blob" and eligible(name):
            tree[name]=blob
    if not tree:
        raise ValueError("no eligible source")
    output.mkdir(parents=True,exist_ok=False)
    cas=output/"blobs";cas.mkdir()
    rows=[];seen=set();total=0
    # Read the exact Git blobs directly; no checkout, archive filter or execution.
    with tempfile.TemporaryFile() as request:
        for blob in tree.values(): request.write(blob.encode("ascii")+b"\n")
        request.seek(0)
        with subprocess.Popen(["git","-C",str(repo),"cat-file","--batch"],stdin=request,stdout=subprocess.PIPE) as process:
            for name,blob in tree.items():
                header=process.stdout.readline().decode("ascii").strip().split()
                if len(header)!=3 or header[:2]!=[blob,"blob"]: raise ValueError("Git blob response mismatch")
                size=int(header[2])
                if size>MAX_FILE or total+size>MAX_TOTAL: raise ValueError("source library byte budget")
                raw=process.stdout.read(size)
                if len(raw)!=size or process.stdout.read(1)!=b"\n": raise ValueError("truncated Git blob")
                actual=hashlib.sha1(b"blob "+str(size).encode()+b"\0"+raw).hexdigest()
                if actual!=blob: raise ValueError("Git source blob mismatch: "+name)
                digest=sha(raw)
                if digest not in seen:
                    path=cas/digest
                    with path.open("xb") as f: f.write(raw)
                    if sha(path.read_bytes())!=digest: raise ValueError("source readback mismatch")
                    seen.add(digest)
                rows.append({"path":name,"git_blob":blob,"sha256":digest,"bytes":size,"payload":"blobs/"+digest})
                total+=size
            if process.wait()!=0: raise ValueError("Git source read failed")
    rows.sort(key=lambda x:x["path"])
    by={x["path"]:x for x in rows}
    routes_path="cgx/domain_templates/plugin_capability_routes.json"
    routes=json.loads((output/by[routes_path]["payload"]).read_bytes())["routes"]
    route_bindings=[]
    for name,route in sorted(routes.items()):
        handler=route.get("handler")
        source=None
        if isinstance(handler,str) and ":" in handler:
            module=handler.split(":",1)[0]
            if module.startswith("lightspeed_runtime."):
                path="desktop/LightSpeed_Runtime/"+module.replace(".","/")+".py"
                source=by.get(path)
        route_bindings.append({"route":name,"declared_state":route.get("state"),"handler":handler,
            "source":source["path"] if source else None,"source_sha256":source["sha256"] if source else None,
            "execution_authorized":False})
    result={"schema":"CGX-SHARED-SOURCE-LIBRARY/1","canonical_parent":"cgx:root:cognigrex",
            "source_revision":revision,"source_paths":len(rows),"unique_payloads":len(seen),"source_bytes":total,
            "routes":route_bindings,"files":rows,"source_executed":False,"native_admission":False,
            "scope":"PRIVATE_SOURCE_CUSTODY_ONLY","secret_scan_complete":False}
    (output/"manifest.json").write_text(json.dumps(result,sort_keys=True,indent=2)+"\n",encoding="utf-8")
    return result

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--repo",type=Path,required=True);p.add_argument("--revision",required=True);p.add_argument("--output",type=Path,required=True)
    a=p.parse_args();r=compile_library(a.repo,a.revision,a.output)
    print(json.dumps({k:v for k,v in r.items() if k not in ("routes","files")}))
