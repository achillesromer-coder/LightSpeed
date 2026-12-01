"""Bounded CGX-IM L5 functional geometry; private review kernel, not a lease or mint service."""
from collections import defaultdict, deque
from fractions import Fraction
from hashlib import sha256
from itertools import permutations
import json

MAX_DEPTH = 5
MAX_INT = 10**18
OPS = frozenset(("add", "sub", "mul", "div"))
STATES = frozenset(("verified", "unverified", "revoked"))


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def _det(a, b, c):
    return a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0])


class Geometry:
    """Exact cone subdivision fixture; no T173 shape assignments or authority inferred."""
    def __init__(self, depth=5):
        require(type(depth) is int and 1 <= depth <= MAX_DEPTH, "depth")
        self.depth = depth
        self.scale = 3**depth
        self.volumes = {}
        faces = defaultdict(list)
        def build(p, t):
            self.volumes[p] = _det(*t)
            if len(p) == depth:
                for a, b in zip(t, t[1:]+t[:1]):
                    faces[tuple(sorted((a,b)))].append((p,a,b))
                return
            a,b,c = t
            sums = tuple(sum(x) for x in zip(a,b,c))
            require(all(x%3 == 0 for x in sums), "centroid")
            g = tuple(x//3 for x in sums)
            for i, child in enumerate(((a,b,g),(b,c,g),(c,a,g))):
                build(p+str(i), child)
        s = self.scale
        build("", ((s,0,0),(0,s,0),(0,0,s)))
        self.leaves = frozenset(p for p in self.volumes if len(p)==depth)
        adjacency = defaultdict(set)
        for v in faces.values():
            require(len(v) in (1,2), "nonmanifold")
            if len(v)==2:
                (x,a,b),(y,c,d)=v
                require((a,b)==(d,c), "orientation")
                adjacency[x].add(y); adjacency[y].add(x)
        self.edges = frozenset((x,y) for x in adjacency for y in adjacency[x])
        self.adj = {x:tuple(sorted(adjacency[x])) for x in self.leaves}
        require(all(v>0 for v in self.volumes.values()), "volume")
        require(all(sum(self.volumes[p+str(i)] for i in range(3))==v for p,v in self.volumes.items() if len(p)<depth), "conservation")

    def route(self, start, end, allowed, budget=243):
        require(type(budget) is int and 1<=budget<=243, "budget")
        require(start in self.leaves and end in self.leaves, "address")
        allowed=frozenset(allowed)
        require(allowed <= self.edges, "nonincident edge")
        q=deque([(start,(start,))]); seen={start}
        while q:
            x,p=q.popleft()
            if x==end:return p
            if len(p)>=budget:continue
            for y in self.adj[x]:
                if (x,y) in allowed and y not in seen:
                    seen.add(y);q.append((y,p+(y,)))
        return None


def quantity(n, d=1, unit="1", frame="fixture", scope="fixture"):
    require(type(n) is int and type(d) is int and abs(n)<=MAX_INT and 0<d<=MAX_INT, "rational bounds")
    require(all(type(x) is str and 0<len(x)<=128 for x in (unit,frame,scope)), "quantity metadata")
    f=Fraction(n,d)
    return {"n":f.numerator,"d":f.denominator,"unit":unit,"frame":frame,"scope":scope}


def validate(q):
    require(type(q) is dict and set(q)=={"n","d","unit","frame","scope"}, "quantity schema")
    require(q==quantity(q["n"],q["d"],q["unit"],q["frame"],q["scope"]), "canonical quantity")
    return q


def calculate(op,a,b):
    require(op in OPS,"unknown operation")
    validate(a);validate(b)
    require(a["scope"]==b["scope"] and a["frame"]==b["frame"],"boundary metadata")
    require(a["unit"]==b["unit"] if op in ("add","sub") else b["unit"]=="1","units")
    x,y=Fraction(a["n"],a["d"]),Fraction(b["n"],b["d"])
    require(op!="div" or y!=0,"division by zero")
    z={"add":lambda:x+y,"sub":lambda:x-y,"mul":lambda:x*y,"div":lambda:x/y}[op]()
    return quantity(z.numerator,z.denominator,a["unit"],a["frame"],a["scope"])


def compose(geometry, inputs, steps, *, allowed, scope, budget=243):
    """Pure DAG in topological order. Allowed edges are fixture policy, NOT real grants.
    All values (including caller inputs) are bound to fixture scope; no external dispatch.
    """
    require(type(geometry) is Geometry and scope=="fixture","review scope only")
    require(type(budget) is int and 1<=budget<=243,"budget")
    require(type(inputs) is dict and 0<len(inputs)<=243 and type(steps) in (list,tuple) and 0<len(steps)<=243,"graph bounds")
    allowed=frozenset(allowed)
    require(allowed<=geometry.edges,"invalid boundary")
    known={}
    def key(x):
        require(type(x) is str and 0<len(x)<=64,"facet id")
        return x
    for k,v in inputs.items():
        key(k);require(type(v) is dict and set(v)=={"at","value"},"input schema")
        require(v["at"] in geometry.leaves and validate(v["value"])["scope"]==scope,"input boundary")
        known[k]={"at":v["at"],"value":dict(v["value"])}
    trace=[];remaining=budget
    for s in steps:
        require(type(s) is dict and set(s)=={"id","at","op","args"},"step schema")
        k=key(s["id"]);at=s["at"];args=s["args"]
        require(k not in known and at in geometry.leaves,"duplicate or missing address")
        require(type(args) in (list,tuple) and len(args)==2 and all(type(x) is str and x in known for x in args),"unresolved dependency")
        paths=[]
        for arg in args:
            require(remaining>0,"aggregate budget")
            p=geometry.route(known[arg]["at"],at,allowed,remaining)
            require(p is not None,"boundary held")
            remaining-=len(p);paths.append(list(p))
        value=calculate(s["op"],*(known[x]["value"] for x in args))
        known[k]={"at":at,"value":value}
        trace.append({"id":k,"at":at,"op":s["op"],"args":list(args),"inputs":[dict(known[x]["value"]) for x in args],"paths":paths,"value":dict(value)})
    record={"scope":scope,"initial_inputs":{k:{"at":v["at"],"value":dict(v["value"])} for k,v in inputs.items()},"trace":trace,"cost":budget-remaining}
    return {"record":record,"sha256":digest(record)}


def perspectives(ids):
    require(type(ids) in (tuple,list) and len(ids)==3 and all(type(x) is str and x for x in ids) and len(set(ids))==3,"identities")
    return {x:{"Me":x,"Myself":ids[(i+1)%3],"I":ids[(i+2)%3]} for i,x in enumerate(ids)}


def reconcile(votes):
    require(type(votes) in (tuple,list) and len(votes)==3 and all(x in ("yes","no","maybe") for x in votes),"ternary")
    return votes[0] if len(set(votes))==1 else "maybe"


def make_event(previous, seq, facet, status, value, evidence):
    require(type(seq) is int and 0<=seq<4096 and type(facet) is str and 0<len(facet)<=64,"event bounds")
    require(status in STATES and type(evidence) is str and 0<len(evidence)<=128,"event state")
    require(previous is None or (type(previous) is str and len(previous)==64),"parent")
    require((status=="verified" and type(value) is dict and validate(value)["scope"]=="fixture") or (status!="verified" and value is None),"evidence value")
    body={"seq":seq,"prev":previous,"facet":facet,"status":status,"value":dict(value) if value else None,"evidence":evidence,"scope":"fixture"}
    return {"body":body,"sha256":digest(body)}


def replay(events, expected_head):
    """Integrity and anti-truncation relative to supplied trusted head; no signature validation."""
    require(type(events) in (list,tuple) and len(events)<=4096,"history bounds")
    prev=None;state={}
    for i,e in enumerate(events):
        require(type(e) is dict and set(e)=={"body","sha256"},"event envelope")
        b=e["body"]
        require(type(b) is dict and set(b)=={"seq","prev","facet","status","value","evidence","scope"},"event schema")
        reconstructed=make_event(prev,i,b["facet"],b["status"],b["value"],b["evidence"])
        require(e==reconstructed,"history integrity")
        prev=e["sha256"]
        state[b["facet"]]={"status":b["status"],"value":dict(b["value"]) if b["value"] else None,"event":prev}
    require(prev==expected_head,"head mismatch")
    return state

def reciprocal_evidence_review(identity, evidence, assess, *, may_continue=lambda: True, order=("A1","A2","A3")):
    """Bounded three-perspective review of exact evidence, not a lease or mint.
    Each centre sees the same evidence and its relative labels, not peer votes.
    The callback is a capability provider, not proof of independent intelligence.
    Unknown dispatch outcomes and malformed assessments hold, without replay.
    """
    import re
    from copy import deepcopy
    require(type(identity) is str and re.fullmatch(r"cgx:[A-Za-z0-9_.:-]{1,120}",identity) is not None,"parent identity")
    ids=("A1","A2","A3")
    require(type(order) in (list,tuple) and len(order)==3 and set(order)==set(ids),"review order")
    require(type(evidence) is dict and callable(assess) and callable(may_continue),"review contract")
    raw=json.dumps(evidence,sort_keys=True,separators=(",",":"),allow_nan=False)
    require(1<=len(raw.encode())<=16384,"evidence budget")
    bound=json.loads(raw); h=digest(bound); views=perspectives(ids)
    assessments={}
    for centre in order:
        if may_continue() is not True:
            break
        packet={"parent_identity":identity,"centre":centre,"view":views[centre],"evidence_sha256":h,"evidence":deepcopy(bound)}
        try:
            value=assess(deepcopy(packet))
            require(type(value) is dict and set(value)=={"centre","evidence_sha256","vote","reasons"},"assessment schema")
            require(value["centre"]==centre and value["evidence_sha256"]==h,"assessment binding")
            require(value["vote"] in ("yes","no","maybe"),"assessment vote")
            require(type(value["reasons"]) is list and 1<=len(value["reasons"])<=8 and all(type(x) is str and 0<len(x)<=300 for x in value["reasons"]),"assessment reasons")
        except Exception as exc:
            assessments[centre]={"status":"held","error_type":type(exc).__name__}
            break
        assessments[centre]={"status":"returned","assessment":deepcopy(value)}
    complete=all(assessments.get(c,{}).get("status")=="returned" for c in ids)
    decision=reconcile([assessments[c]["assessment"]["vote"] for c in ids]) if complete else "maybe"
    body={"schema":"CGX-IM-RECIPROCAL-EVIDENCE-REVIEW/1","parent_identity":identity,"views":views,
          "evidence_sha256":h,"assessments":assessments,"complete":complete,
          "reconciliation":decision,"independent_peer_verified":False,
          "execution_authorized":False,"native_admitted":False}
    return {"review":body,"sha256":digest(body)}


def experience_expectation(identity, ref, evidence_sha256, observation_class, prior=None):
    """A bounded prediction before a new review; no prior is an explicit unknown."""
    import re
    require(type(identity) is str and re.fullmatch(r"cgx:[A-Za-z0-9_.:-]{1,120}",identity) is not None,"identity")
    require(type(ref) is str and 0<len(ref)<=256 and type(evidence_sha256) is str and re.fullmatch(r"[0-9a-f]{64}",evidence_sha256),"evidence binding")
    require(type(observation_class) is str and 0<len(observation_class)<=256,"observation class")
    if prior is not None:
        require(type(prior) is dict and set(prior)=={"body","sha256"} and digest(prior["body"])==prior["sha256"],"prior integrity")
        require(prior["body"]["identity"]==identity and prior["body"]["ref"]!=ref,"prior identity")
    comparable=prior is not None and prior["body"]["observation_class"]==observation_class and prior["body"]["observation"]["complete"] is True
    body={"identity":identity,"ref":ref,"evidence_sha256":evidence_sha256,"observation_class":observation_class,
          "prior_sha256":prior["sha256"] if prior else None,
          "predicted_reconciliation":prior["body"]["observation"]["reconciliation"] if comparable else None,
          "basis":"prior_comparable_observation" if comparable else "no_comparable_prior",
          "execution_authorized":False}
    return {"body":body,"sha256":digest(body)}


def experiential_observation(identity, ref, original_receipt_sha256, reciprocal, *, observation_class, observed_utc, prior=None, expectation=None):
    """Hash-bound experience of the review outcome, not an invented action or causal proof.

    Historical outcomes may be retained without a prediction; new predictions
    must already be stored before dispatch by the resident coordinator.
    """
    from datetime import datetime
    require(type(reciprocal) is dict and set(reciprocal)=={"review","sha256"} and digest(reciprocal["review"])==reciprocal["sha256"],"reciprocal integrity")
    review=reciprocal["review"]
    require(review["parent_identity"]==identity and review["execution_authorized"] is False and review["native_admitted"] is False,"review identity/authority")
    require(type(review["complete"]) is bool and review["reconciliation"] in ("yes","no","maybe"),"review outcome")
    parsed=datetime.fromisoformat(observed_utc)
    require(parsed.tzinfo is not None and parsed.utcoffset() is not None,"observation timestamp")
    expected=experience_expectation(identity,ref,original_receipt_sha256,observation_class,prior)
    if expectation is not None:require(expectation==expected,"expectation mismatch")
    prediction=expected["body"]["predicted_reconciliation"] if expectation is not None else None
    outcome=review["reconciliation"]
    comparison="not_predicted" if prediction is None else ("consistent" if prediction==outcome else "divergent")
    body={"schema":"CGX-IM-EXPERIENTIAL-OBSERVATION/1","identity":identity,"ref":ref,"observed_utc":observed_utc,
        "observation_class":observation_class,"original_receipt_sha256":original_receipt_sha256,
        "previous_event_sha256":prior["sha256"] if prior else None,
        "expectation":expectation,"observation":{"reciprocal_sha256":reciprocal["sha256"],"complete":review["complete"],"reconciliation":outcome},
        "comparison":comparison,"correction_state":"requires_review" if comparison=="divergent" or not review["complete"] else "retained",
        "causality_established":False,"semantic_learning_qualified":False,"execution_authorized":False,"native_admitted":False}
    return {"body":body,"sha256":digest(body)}


def experiential_hull(events, expected_head, *, as_of, days=90):
    """Verify the supplied lineage and project a rolling window, never erase history."""
    from datetime import datetime,timedelta
    require(type(events) in (list,tuple) and len(events)<=100000 and type(days) is int and 1<=days<=365,"hull bounds")
    now=datetime.fromisoformat(as_of);require(now.tzinfo is not None and now.utcoffset() is not None,"hull timestamp")
    previous=None;identity=None;refs=set();selected=[]
    for event in events:
        require(type(event) is dict and set(event)=={"body","sha256"} and digest(event["body"])==event["sha256"],"experience integrity")
        b=event["body"];require(b["schema"]=="CGX-IM-EXPERIENTIAL-OBSERVATION/1" and b["previous_event_sha256"]==previous,"experience chain")
        require(b["execution_authorized"] is False and b["native_admitted"] is False,"experience authority")
        identity=identity or b["identity"];require(b["identity"]==identity and b["ref"] not in refs,"experience identity")
        refs.add(b["ref"]);previous=event["sha256"]
        ts=datetime.fromisoformat(b["observed_utc"]);require(ts.tzinfo is not None and ts<=now,"experience time")
        if now-timedelta(days=days)<=ts:selected.append({"ref":b["ref"],"sha256":event["sha256"],"comparison":b["comparison"]})
    require(previous==expected_head,"experience head mismatch")
    body={"schema":"CGX-IM-EXPERIENTIAL-HULL/1","identity":identity,"as_of":as_of,"days":days,"head_sha256":expected_head,
        "history_count":len(events),"window":selected,"history_preserved":True,"execution_authorized":False}
    return {"body":body,"sha256":digest(body)}


def rvur_review_context(profile, mode):
    """Shared advisory rubric for Achilles work and P.A.; never an authority grant."""
    require(type(profile) is dict and mode in ("work","personal_assistant"),"RVUR context")
    require(profile.get("identity",{}).get("agent")=="Achilles","RVUR identity")
    require(profile.get("authority",{}).get("agent_can_self_approve") is False and
            profile.get("authority",{}).get("default_execution_class")=="READ_ONLY","RVUR authority")
    r=profile.get("rvur_evidence_review")
    require(type(r) is dict and r.get("schema")=="CGX-RVUR-EVIDENCE-REVIEW/1" and r.get("status")=="SOURCE_DERIVED_ADVISORY_NOT_CALIBRATED","RVUR schema")
    require(r.get("historical_alias_ruvr")=="UNRESOLVED_DO_NOT_EQUATE","RVUR alias")
    require(all(r.get(k) is False for k in ("automatic_acceptance","execution_authorized","authority_transfer","native_admitted")),"RVUR privilege")
    dims=r.get("dimensions");contexts=r.get("contexts")
    require(type(dims) is dict and set(dims)=={"provenance","units_uncertainty","replication","economics","physics","safety","bias_and_coverage","custodial_effect"},"RVUR dimensions")
    require(type(contexts) is dict and set(contexts)=={"work","personal_assistant"},"RVUR contexts")
    require(all(type(s) is str and 1<=len(s)<=512 for s in list(dims.values())+list(contexts.values())),"RVUR guidance")
    require(r.get("dts")=={"numeric_score":None,"calibration":"UNRESOLVED","noncompensating_gates":True},"RVUR calibration")
    require(r.get("claim_states")==["documented_claim","observed","verified","derived","modelled","assumed","target","hypothesis","contested","unresolved"],"RVUR claim states")
    return {"policy_sha256":digest(r),"mode":mode,"guidance":" ".join(dims[k] for k in sorted(dims))+" "+contexts[mode],
            "claim_states":r["claim_states"],"numeric_score":None,"execution_authorized":False,"native_admitted":False}
