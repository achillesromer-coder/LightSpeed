import { ROLE_COUNT, SENTINEL, slotName } from './tir173_core.mjs';

export const REGISTER = 'cgx.five-trit.register/1';
const controls = [
  [
    "view",
    [
      "human",
      "specialist",
      "raphael"
    ]
  ],
  [
    "resolve",
    [
      "lookup",
      "relate",
      "hydrate",
      "inspect",
      "select",
      "traverse",
      "bind",
      "describe"
    ]
  ],
  [
    "geometry",
    [
      "transform",
      "compose",
      "decompose",
      "intersect",
      "contain",
      "measure",
      "project",
      "render"
    ]
  ],
  [
    "compute",
    [
      "evaluate",
      "differentiate",
      "integrate",
      "sample",
      "simulate",
      "compare",
      "reduce",
      "quantify",
      "check_units",
      "propose_revision"
    ]
  ],
  [
    "evidence",
    [
      "present",
      "absent",
      "unresolved",
      "conflict",
      "withheld",
      "not_authorized",
      "no_data",
      "verify",
      "replay",
      "receipt"
    ]
  ],
  [
    "continuity",
    [
      "revision",
      "checkpoint",
      "restore",
      "rollback",
      "suspend",
      "resume",
      "deduplicate",
      "migrate"
    ]
  ],
  [
    "exchange",
    [
      "ingest",
      "export",
      "offer",
      "transfer",
      "receive",
      "readback",
      "negotiate",
      "peer_bind"
    ]
  ],
  [
    "authority",
    [
      "request",
      "authorize",
      "deny",
      "revoke",
      "expire",
      "claim",
      "release",
      "admit",
      "mint",
      "publish"
    ]
  ],
  [
    "extension",
    [
      "feature",
      "namespace",
      "schema_version"
    ]
  ]
];
const entries = [{ slot:0, kind:'reserved', name:'reserved.zero' }];
for(let slot=1;slot<=ROLE_COUNT;slot++) entries.push({slot,kind:'shape',name:slotName(slot)});
entries.push({slot:SENTINEL,kind:'marker',name:'marker.noncanonical'});
for(const [group,names] of controls) for(const name of names) {
  entries.push({slot:entries.length,kind:'control',name:`${group}.${name}`});
}
if(entries.length!==243 || new Set(entries.map(x=>x.name)).size!==243) throw new Error('REGISTER_NOT_TOTAL');
export const register=Object.freeze(entries.map(x=>Object.freeze({
  ...x, code:x.slot.toString(3).padStart(5,'0')
})));
const byName=new Map(register.map(x=>[x.name,x]));

export function resolveWord({schema, kind, code}={}) {
  if(schema!==REGISTER || typeof code!=='string' || !/^[012]{5}$/.test(code))
    throw new TypeError('REGISTER_OR_CODE_INVALID');
  const word=register[Number.parseInt(code,3)];
  if(word.kind!==kind) throw new TypeError('WORD_NAMESPACE_MISMATCH');
  return word;
}

export function wordFor(name) {
  const word=byName.get(name);
  if(!word) throw new RangeError('WORD_UNASSIGNED');
  return {schema:REGISTER,kind:word.kind,code:word.code};
}

// Pure diagnostic. A proposal is not a mutation, a lease or a mint.
export function proposeRevision(snapshot, requirements) {
  if(!snapshot || typeof snapshot.identity!=='string' || !snapshot.identity ||
      typeof snapshot.revision!=='string' || !snapshot.revision ||
      !/^[0-9a-f]{64}$/.test(snapshot.contentRoot) ||
      !Array.isArray(snapshot.verifiedBindings) || !Array.isArray(requirements) ||
      requirements.length===0 || requirements.length>64 ||
      ![...snapshot.verifiedBindings,...requirements].every(x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,79}$/.test(x)))
    throw new TypeError('INVALID_REVISION_EVIDENCE');
  const declared=new Set(snapshot.verifiedBindings);
  const missing=[...new Set(requirements)].filter(x=>!declared.has(x)).sort();
  return {schema:'cgx.five-trit.revision-proposal/1',operation:wordFor('compute.propose_revision'),
    subject:snapshot.identity,baseRevision:snapshot.revision,baseContentRoot:snapshot.contentRoot,
    missing,disposition:missing.length?'BINDINGS_MISSING':'READY_FOR_REVIEW',
    writesPerformed:false,authorityIssued:false,nativeMintPerformed:false};
}

// Read-only interpreter entry point. Higher-effect words must fail closed until a
// registered host adapter validates the grant and commits its own result/receipt.
export function executeReview(instruction) {
  const {word, input}=instruction??{};
  const op=resolveWord(word);
  if(op.kind!=='control') throw new TypeError('CONTROL_WORD_REQUIRED');
  let result;
  if(op.name==='resolve.describe') result=resolveWord(input?.word);
  else if(op.name==='compute.propose_revision')
    result=proposeRevision(input?.snapshot,input?.requirements);
  else return {schema:'cgx.five-trit.run/1', operation:op.name, disposition:'HELD_NO_ADMITTED_HANDLER', writesPerformed:false};
  return {schema:'cgx.five-trit.run/1', operation:op.name, disposition:'REVIEW_RESULT',writesPerformed:false,result};
}
