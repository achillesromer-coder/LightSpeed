/** Integrates a qualified TIR/173 capsule into the EXISTING LOAD review-plan contract.
 * The adapter never consumes caller 'rights cleared' as native authority. */
import {validateCapsule,validateDictionary,TIRError,verifyHybridShorthand} from './tir173_core.mjs';
export const LOAD_SEAM_SCHEMA='cgx.tir173.existing-load-seam/0.1';
// An R0 plan can carry scale requests, but no unverified payload or locator.
const reviewScale=lens=>lens===null?null:{
 level:lens.level,status:lens.status==='HYDRATED'?'UNRESOLVED':lens.status,source_ref:null,value:null
};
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
  frame:capsule.frame,unit:capsule.unit,source_revision:null,source_revision_verified:false,source_equivalence_verified:false,
  proposed_scales:{coarse:reviewScale(capsule.scale_lenses.coarse),fine:reviewScale(capsule.scale_lenses.fine)},unknown_detail:true,
  source_hydrated:false,source_bytes_transferred:0,native_admitted:false,execution_performed:false,signed_dbr:false,
  claim_boundary:'This is a typed LOAD planning crosswalk. Host must independently verify rights/lease/source checksum/ACL before any source access.'};
}

// Sparse local semantic requests; no mesh access or hydration authority.
export function planLoadLoci(dictionary,capsule,loadPlan,loci=[]){
 const seam=planExistingLoadTIR(dictionary,capsule,loadPlan);
 if(!Array.isArray(loci)||loci.length>173)throw new TIRError('LOAD_LOCUS_BUDGET');
 const seen=new Set();
 const requests=loci.map(l=>{
  if(!l||!['VERTEX','EDGE','FACE','INTERIOR','OBJECT'].includes(l.kind)||!Number.isInteger(l.index)||l.index<0||l.index>8191||(['INTERIOR','OBJECT'].includes(l.kind)&&l.index!==0)||!Number.isInteger(l.semantic_slot)||l.semantic_slot<1||l.semantic_slot>173)throw new TIRError('LOAD_LOCUS_INVALID');
  const key=[l.kind,l.index,l.semantic_slot].join(':');
  if(seen.has(key))throw new TIRError('LOAD_LOCUS_DUPLICATE');seen.add(key);
  return {kind:l.kind,index:l.index,semantic_slot:l.semantic_slot,state:'REFERENCE_ONLY',value:null};
 });
 return {...seam,schema:'cgx.tir173.load-locus-plan/0.1',local_path:[...capsule.local_path],requests,mesh_indices_verified:false,semantic_values_resolved:false,source_hydrated:false};
}

// Bind the compact reference to the full capsule before planning hydration.
export function planHybridLoadTIR(dictionary,capsule,reference,loadPlan,loci=[]){
 verifyHybridShorthand(dictionary,capsule,reference);
 const plan=planLoadLoci(dictionary,capsule,loadPlan,loci);
 return {...plan,hybrid_reference_verified:true,hydration_profile:'UNISPACE_LOAD_H0_H3',authority:'REVIEW_ONLY'};
}