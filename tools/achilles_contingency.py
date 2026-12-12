"""Bounded reconciliation of rejected Achilles source intake, not a worker.
Original jobs are immutable. Only exact verified bytes are staged; a single
deterministic successor is admitted through the existing LS GO API.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import tempfile
import time
import urllib.request
import msvcrt

LS = Path(r"D:\LightSpeed")
CGX = Path(r"C:\CGX")
STATE = CGX / "Cognigrex/State/Review"
DB = LS / "Data/db/lightspeed_unified.db"
BRIDGE = "http://127.0.0.1:8765"
LIMIT = 8 * 1024**2
REASON = "SourceIntakeError: source is outside the configured intake roots"
EXT = {".md", ".txt", ".json", ".csv", ".yaml", ".yml", ".xml"}
SECRET = re.compile(rb"-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret)\s*[\"']?\s*[:=]\s*[\"']?[^\s\"',}]{8,}", re.I)
DENY = re.compile(r"credential|secret|password|token|keystore|wallet|\.env|private[_-]?key", re.I)
AUTH = ("canonical_gate_id","owner_decision_ref","core_acceptance_ref",
        "approval_or_hold_state","authorised_scope","prohibited_scope")

def sha(data):
    return hashlib.sha256(data).hexdigest()

def utc():
    return dt.datetime.now(dt.timezone.utc).isoformat()

def atomic(path, value):
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(json.dumps(value, indent=2).encode())
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp,path)
    finally:
        Path(tmp).unlink(missing_ok=True)

def classify(error):
    if error == REASON: return "STAGE_EXACT_SOURCE"
    if "multi-floor" in (error or ""): return "WAIT_POOL_ADMISSION"
    if "token" in (error or ""): return "WAIT_BUDGET_AND_COUNTERS"
    if "byte ceiling" in (error or ""): return "WAIT_DECOMPOSITION"
    if "untyped" in (error or ""): return "WAIT_TYPED_CONTRACT"
    if "missing" in (error or ""): return "WAIT_PREREQUISITE"
    return "REVIEW_RECEIPT"

def safe_read(path, root, expected):
    if not re.fullmatch(r"[0-9a-f]{64}", expected):
        raise ValueError("invalid source digest")
    p = path.resolve(strict=True)
    if not p.is_relative_to(root) or p.suffix.lower() not in EXT:
        raise ValueError("source requires explicit qualification")
    if any(DENY.search(n) for n in p.relative_to(root).parts):
        raise ValueError("sensitive path requires review")
    if not p.is_file() or p.stat().st_size > LIMIT:
        raise ValueError("source type or size requires review")
    with p.open("rb") as f:
        raw = f.read(LIMIT+1)
    if len(raw)>LIMIT or sha(raw)!=expected:
        raise ValueError("source bytes changed")
    raw.decode("utf-8-sig")
    if SECRET.search(raw):
        raise ValueError("possible credential requires review")
    return p,raw

def stage(root, name, raw, digest):
    base = root / "Achilles.Contingency" / digest
    if base.resolve() != base or not base.is_relative_to(root):
        raise ValueError("staging path redirected")
    base.mkdir(parents=True, exist_ok=True)
    target = base / name
    if target.exists():
        if target.resolve()!=target or target.read_bytes()!=raw:
            raise ValueError("staging conflict")
    else:
        fd,tmp=tempfile.mkstemp(dir=base)
        try:
            with os.fdopen(fd,"wb") as f:
                f.write(raw); f.flush(); os.fsync(f.fileno())
            # Windows rename refuses an existing destination.
            os.rename(tmp,target)
        finally:
            Path(tmp).unlink(missing_ok=True)
    if sha(target.read_bytes())!=digest:
        raise ValueError("staging verification failed")
    return target

def req(path, body=None):
    data=None if body is None else json.dumps(body).encode()
    r=urllib.request.Request(BRIDGE+path,data=data,headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(r,timeout=10) as f:
        return json.load(f)

def read_db(sql,args=()):
    with sqlite3.connect(DB.as_uri()+"?mode=ro",uri=True,timeout=5) as c:
        return c.execute(sql,args).fetchall()

def successor(job,digest):
    return f"LSGO-PSI-REPAIR-{job}-{digest}"

def lookup(cid):
    return read_db("select task_id,job_id,queue_state from ls_go_command_identities where command_id=?",(cid,))

def selftest():
    with tempfile.TemporaryDirectory() as t:
        root=Path(t).resolve()
        p=root/"source.md"; raw=b"source preservation test"
        p.write_bytes(raw); h=sha(raw)
        assert safe_read(p,root,h)[1]==raw
        assert stage(root,p.name,raw,h).read_bytes()==raw
        assert stage(root,p.name,raw,h).read_bytes()==raw
        for bad in ("0"*64,"x"):
            try: safe_read(p,root,bad)
            except ValueError: pass
            else: raise AssertionError("bad hash admitted")
        p.write_bytes(b"api_key: abcdef123456789")
        try: safe_read(p,root,sha(p.read_bytes()))
        except ValueError: pass
        else: raise AssertionError("credential admitted")
        assert len(successor(490123,h))<=96
        assert classify(REASON)=="STAGE_EXACT_SOURCE"
        assert classify("multi-floor live execution")=="WAIT_POOL_ADMISSION"
    print("PASS: exact bytes, idempotent stage, digest rejection, credential hold, successor and classification")

def run(apply, minutes):
    intake=Path(json.loads((LS/"Core/config/agent_home.json").read_bytes())["environment"]["assimilation_source_root"]).resolve(strict=True)
    approved=(CGX/"CGX_Manual_Intake").resolve(strict=True)
    deadline=time.monotonic()+minutes*60
    lock=None
    if apply:
        lock=(STATE/"ACHILLES_CONVERGENCE.lock").open("a+b")
        lock.seek(0)
        if os.fstat(lock.fileno()).st_size==0:
            lock.write(b"0"); lock.flush()
        lock.seek(0)
        try: msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:
            lock.close()
            raise SystemExit("Existing convergence feeder active; stop it before apply.")
    ledger=STATE/"ACHILLES_CONTINGENCY_ATTEMPTS.json"
    attempts=json.loads(ledger.read_bytes()) if ledger.exists() else {}
    report_path=STATE/("ACHILLES_CONTINGENCY_LIVING.json" if apply else "ACHILLES_CONTINGENCY_PREFLIGHT.json")
    try:
        while True:
            rows=read_db("select id,status,error,params_json from jobs where job_type='ls_go_command' and status in ('blocked','held') order by id")
            report={"schema":"achilles.contingency/1","utc":utc(),"apply":apply,"rows":[]}
            submitted=0
            for job,status,error,params in rows:
                entry={"original_job":job,"original_status":status,"class":classify(error)}
                report["rows"].append(entry)
                if error!=REASON: continue
                try:
                    data=json.loads(params)
                    if data.get("action_type")!="source_preserving_intake" or not data.get("command_id","").startswith("LSGO-PSI-INTAKE-"):
                        raise ValueError("not an eligible convergence command")
                    payload=data["action_payload"]
                    digest=payload["source_sha256"]
                    cid=successor(job,digest)
                    entry["successor_command"]=cid
                    prior=lookup(cid)
                    if prior:
                        entry["successor_readback"]=prior[0]
                        entry["provenance"]=attempts.get(cid)
                        continue
                    if cid in attempts:
                        entry["state"]="WAIT_REVIEW_UNCERTAIN_SUBMISSION"
                        continue
                    p,raw=safe_read(Path(payload["source_path"]),approved,digest)
                    entry.update({"source":str(p),"sha256":digest,"bytes":len(raw),"state":"QUALIFIED_LOCAL_REVIEW"})
                    if not apply or submitted>=4 or time.monotonic()>=deadline: continue
                    s=req("/api/v1/status")
                    a=s["authority_contract"]
                    pending=read_db("select count(*) from jobs where job_type='ls_go_command' and status in ('queued','pending','running','claimed')")[0][0]
                    if pending>=16 or not s["resources"]["bounded_work_allowed"] or s["canonical_queue_indexes"]["command_identity"]["state"]!="available" or a["approval_or_hold_state"]!="approved":
                        entry["state"]="WAIT_ADMISSION"; continue
                    if shutil.disk_usage(intake).free<25*1024**3:
                        entry["state"]="WAIT_DISK"; continue
                    target=stage(intake,p.name,raw,digest)
                    entry["staged_path"]=str(target)
                    # Persist provenance before network submission.
                    attempts[cid]={"original_job":job,"source":str(p),"sha256":digest,"staged_path":str(target),"utc":utc()}
                    atomic(ledger,attempts)
                    atomic(report_path,report)
                    body={"schema_version":"lightspeed-go-command-v2","command_id":cid,
                          "title":f"Achilles source repair {job}",
                          "instruction":f"Preserve exact source bytes and derive the registered source envelope. Successor of job {job}.",
                          "target_floor":"Neo","oversight_floor":"Achilles","priority":"low",
                          "execution_mode":"queue","action_type":"source_preserving_intake",
                          "allow_heavy":False,"proof_required":True,"public_safe":True,
                          "requested_scope":"internal bounded execution",
                          "action_payload":{"source_path":str(target),"source_sha256":digest,"declared_source_name":p.name}}
                    body.update({k:a[k] for k in AUTH})
                    result=req("/api/v1/ls-go/commands",body)
                    entry["successor_readback"]=lookup(cid)
                    if not result.get("accepted") or not entry["successor_readback"]:
                        raise ValueError("admission not independently confirmed")
                    submitted+=1
                    entry["state"]="SUCCESSOR_ADMITTED"
                except (OSError,ValueError,KeyError,TypeError) as e:
                    entry["state"]="REVIEW_REQUIRED"
                    entry["reason"]=str(e)[:200]
            atomic(report_path,report)
            print(json.dumps({"rows":len(rows),"submitted":submitted,"qualified":sum(r.get("state")=="QUALIFIED_LOCAL_REVIEW" for r in report["rows"]),"successors":sum(bool(r.get("successor_readback")) for r in report["rows"])}),flush=True)
            if not apply or time.monotonic()>=deadline: break
            time.sleep(min(60,max(0,deadline-time.monotonic())))
    finally:
        if lock:
            lock.seek(0); msvcrt.locking(lock.fileno(),msvcrt.LK_UNLCK,1); lock.close()

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--selftest",action="store_true")
    p.add_argument("--apply",action="store_true")
    p.add_argument("--minutes",type=int,default=1,choices=range(1,241))
    a=p.parse_args()
    if a.selftest: selftest()
    else: run(a.apply,a.minutes)
