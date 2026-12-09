/** Integrates a qualified TIR/173 capsule into the EXISTING LOAD review-plan contract.
 * The adapter never consumes caller 'rights cleared' as native authority. */
import {validateCapsule,validateDictionary,TIRError} from './tir173_core.mjs';
export const LOAD_SEAM_SCHEMA='cgx.tir173.existing-load-seam/0.1';
export function planExistingLoadTIR(dictionary,capsule,loadPlan){
 validateDictionary(dictionary);validateCapsule(dictionary,capsule);
 if(!loadPlan||loadPlan.schema!=='UNISPACE-CGX-LOAD-LENS-PLAN/0.1'||loadPlan.state!=='PLAN_ONLY_NOT_HYDRATED'||loadPlan.alias!=='LOAD.cgx'||
  loadPlan.parent_filespace!=='Cognigrex.cgx'||loadPlan.object_id!==capsule.object_ref||loadPlan.native_admitted!==false||
  loadPlan.hydrated!==false||loadPlan.execution_performed!==false||loadPlan.public_publish_authorized!==false||loadPlan.canonical_mutation!==false||
  loadPlan.host_context_readback_authenticated!==false||loadPlan.source_rights_independently_verified!==false||loadPlan.client_scope_independently_authenticated!==false)
  throw new TIRError('EXISTING_LOAD_REVIEW_PLAN_REQUIRED');
 const levels=['H0','H1','H2','H3'];
 const requested=loadPlan.requested_hydration,planned=loadPlan.planned_hydration;
 if(!levels.includes(requested)||!levels.includes(planned))throw new TIRError('INVALID_HYDRATION_LEVEL');
 // The existing LOAD planner degrades offline H1-H3 to H0, never escalates.
 // This is caller-declared review metadata, not authentication of offline state.
 const degraded=loadPlan.offline_degraded;
 if((degraded!==undefined&&typeof degraded!=='boolean')||
    (requested===planned?degraded===true:!(degraded===true&&planned==='H0')))
  throw new TIRError('INCONSISTENT_LOAD_HYDRATION_REQUEST');
 return {schema:LOAD_SEAM_SCHEMA,identity:capsule.object_ref,parent:'Cognigrex.cgx',resolver_alias:'LOAD.cgx',
  grammar:capsule.schema,shape_role:capsule.shape_role,geometry_ref:capsule.geometry_ref,ordinal_address:capsule.ordinal_address,
  source_dictionary_sha256:dictionary.source_sha256,requested_level:loadPlan.requested_hydration,planned_level:loadPlan.planned_hydration,
  source_layer:'R0_REVIEW_PLAN',source_ref:capsule.source_ref,
  proposed_scales:capsule.scale_lenses,unknown_detail:capsule.scale_lenses?.fine?.status!=='HYDRATED',
  source_hydrated:false,source_bytes_transferred:0,native_admitted:false,execution_performed:false,signed_dbr:false,
  claim_boundary:'This is a typed LOAD planning crosswalk. Host must independently verify rights/lease/source checksum/ACL before any source access.'};
}

/** Project existing LOAD review plans as typed five-trit metadata.
 * A DBR draft describes provenance; it never verifies a source, signs, or grants access.
 */
import { wordFor, resolveWord, REGISTER } from './tir173_five_trit_register.mjs';
const REVIEWS = Object.freeze({
  UNRESOLVED:'evidence.unresolved', CONFLICT:'evidence.conflict',
  NO_DATA:'evidence.no_data', WITHHELD:'evidence.withheld',
  NOT_AUTHORISED:'evidence.not_authorized', SUPPORTED:'evidence.verify',
  REFUTED:'evidence.verify', INVALID:'evidence.unresolved', NOT_CACHED:'evidence.unresolved'
});
export const FIVE_TRIT_LOAD_SCHEMA='cgx.load.five-trit/1';
const textBound = s => typeof s==='string' && /^[A-Za-z0-9][A-Za-z0-9:./#_-]{0,149}$/.test(s);
const sha = v => typeof v==='string' && /^[0-9a-f]{64}$/.test(v);

export function planFiveTritLOAD({ dictionary, capsule, loadPlan, profile='LOAD', bibliography=null }={}) {
  if(!['LOAD','LOAD.Lite'].includes(profile)) throw new TIRError('LOAD_PROFILE_REQUIRED');
  const seam=planExistingLoadTIR(dictionary,capsule,loadPlan);
  const requested=Number(seam.requested_level.slice(1));
  const planned=Number(seam.planned_level.slice(1));
  // No second LOAD instance. Lite uses the same vocabulary and metadata ceiling.
  const depth=profile==='LOAD.Lite'?Math.min(1,planned):planned;
  const trits=seam.ordinal_address.split('/');
  const reason=capsule.state.validity;
  const allowedToDescribeSource=profile==='LOAD'&&depth>=2&&
    !['WITHHELD','NOT_AUTHORISED','UNRESOLVED','CONFLICT','NO_DATA','INVALID','NOT_CACHED'].includes(reason);
  let reference=null;
  if(allowedToDescribeSource&&bibliography!==null) {
    const {source_ref,source_sha256,source_version,previous_dbr}=bibliography;
    if(source_ref!==seam.source_ref||!sha(source_sha256)||!textBound(source_version)||
        (previous_dbr!==undefined&&!sha(previous_dbr))) throw new TIRError('EXACT_BIBLIOGRAPHY_REQUIRED');
    reference={source_ref,source_sha256,source_version,previous_dbr:previous_dbr??null};
  }
  return {schema:FIVE_TRIT_LOAD_SCHEMA,register:REGISTER,profile,
    target:seam.identity,shape:wordFor(seam.shape_role),
    // The legacy ordinal offset is not the register shape namespace.
    path:depth>0&&!['WITHHELD','NOT_AUTHORISED'].includes(reason)?trits.map(code=>({encoding:'TIR173_ORDINAL_V0_2',code})):[],
    hydration:{requested,planDepth:depth,sourceHydrated:false},
    bibliography:reference?[reference]:[],
    reasonLog:[
      {operation:wordFor('resolve.hydrate'),reason:depth<requested?'PLAN_DEPTH_REDUCED':'PLAN_ONLY'},
      {operation:wordFor(REVIEWS[reason]),reason}
    ],
    receipt:{kind:'UNSIGNED_DBR_DRAFT',signed:false,sourceBytesRead:0,operatorExecuted:false,
      canonicalWrite:false,nativeMint:false,retention:'bibliography-and-reasons-only'}};
}

/** Decode the typed request only; unknown or mutating operations cannot dispatch through LOAD. */
export function routeFiveTritLOAD(instruction={}) {
  const word=resolveWord(instruction.word);
  if(word.kind!=='control'||word.name!=='resolve.hydrate')
    throw new TIRError('LOAD_REVIEW_OPERATION_REQUIRED');
  return planFiveTritLOAD(instruction.input);
}
