/* CGX component closeout facet: reusable read-only capability + evidence planner.
   Source of facet names is existing MPS review crosswalk, NOT a second CGX registry.
   This module does not mint, deploy, train, publish or sign a DBR receipt. */
(function(scope,factory){'use strict';const x=factory();if(typeof module==='object'&&module&&module.exports)module.exports=x;if(scope)scope.CGXCompletionFacet=x;})(typeof globalThis==='object'?globalThis:undefined,function(){'use strict';
const FACET_STATUS=new Set(['REVIEW_LINKED','PORTABLE_TESTED','RETAINED_TESTED','CONTRACT_TESTED','CONTRACT_ONLY','HOST_HELD','NOT_IMPLEMENTED']);
const SHA=/^[0-9a-f]{64}$/i;const BAD_KEY=new Set(['__proto__','prototype','constructor']);
const ROUTES=Object.freeze({
  'cgx.resolve_context':'Cognigrex context resolution','cgx.object_context':'Typed object context',
  'cgx.plan_query':'Bounded query planning','cgx.cross_analysis':'Cross-domain analysis planning',
  'extensions.plan':'Existing CCC capability routing','sources.envelope':'Native source envelope',
  'tests.plan':'Regression planning','science.query':'Existing scientific query route',
  'receipts.list':'Receipt discovery','receipts.open':'Receipt inspection',
  'node.exchange.status':'Existing host / peer status','consequence.preflight':'Consequence preflight'
});
const BIND=Object.freeze([
  {match:/^(planetary body kernel|geometry composition)$/i,layer:'globe',route:'science.query',kind:'BODY_GEOMETRY'},
  {match:/^(Earth HD globe|Mars globe|Saturn 1-bar globe)$/i,layer:'globe',route:'cgx.object_context',kind:'RENDER'},
  {match:/^ECW weather$/i,layer:'weather',route:'sources.envelope',kind:'ATMOSPHERIC_FIELD'},
  {match:/^Atmospheric layers$/i,layer:'atmosphere',route:'science.query',kind:'ATMOSPHERE'},
  {match:/^Terrain \/ bathymetry$/i,layer:'terrain',route:'sources.envelope',kind:'SPATIAL'},
  {match:/^(Eco-Grex habitat|Embedded Bio-Blocks|Second Cycle)$/i,layer:'ecology',route:'science.query',kind:'ECOLOGY'},
  {match:/^(MPL \/ GMAT trajectory|InterSol \/ launch sites)$/i,layer:'trajectory',route:'science.query',kind:'MISSION'},
  {match:/^(Raphael T173)$/i,layer:null,route:'cgx.object_context',kind:'FRACTAL'},
  {match:/^(Athene)$/i,layer:null,route:'cgx.cross_analysis',kind:'INTELLIGENCE'},
  {match:/^(LightSpeed \/ LS)$/i,layer:null,route:'node.exchange.status',kind:'RUNTIME'},
  {match:/^(LOAD \/ CCC|FileSpace \/ DataSpace)$/i,layer:null,route:'sources.envelope',kind:'HYDRATION'},
  {match:/^(CGX parent \/ CCC|UniSpace GUI|SocialSpace)$/i,layer:null,route:'cgx.resolve_context',kind:'PLATFORM'}
]);
function reject(message){throw Error(message)}
function s(x,max=256){return typeof x==='string'&&x.length>0&&x.length<=max&&!/[\u0000-\u001f]/.test(x)&&!BAD_KEY.has(x)}
function body(F,id){if(!F||typeof F.body!=='function')reject('MISSING_EXISTING_PLANETARY_KERNEL');return F.body(id)}
function validateCrosswalk(x){
 if(!x||typeof x!=='object'||Array.isArray(x)||x.parent!=='Cognigrex.cgx'||x.authority!=='REVIEW_ONLY_NO_NATIVE_REGISTRATION'||!Array.isArray(x.facet_bindings)||x.facet_bindings.length<1||x.facet_bindings.length>512)reject('UNAUTHORISED_OR_INVALID_CROSSWALK');
 const seen=new Set();return x.facet_bindings.map((f,i)=>{if(!f||!s(f.facet)||!s(f.semantic_owner)||!s(f.remaining_gate,1024)||!s(f.shared_mechanism,2048)||!FACET_STATUS.has(f.review_state)||seen.has(f.facet))reject('INVALID_OR_DUPLICATED_FACET_'+i);seen.add(f.facet);return Object.freeze({facet:f.facet,semantic_owner:f.semantic_owner,mechanism:f.shared_mechanism,review_state:f.review_state,remaining_gate:f.remaining_gate})});
}
function family(name){for(const x of BIND)if(x.match.test(name))return {kind:x.kind,layer:x.layer,route:x.route};return {kind:'DOMAIN_SPECIALIST',layer:null,route:'extensions.plan'};}
function contextualStatus(record,bodyId,F){
 const map=family(record.facet),key=record.facet.toLowerCase();let c=null;
 if(map.layer)c=F.capability(bodyId,map.layer);
 if(bodyId!=='earth'){
  if(/^earth hd globe$/i.test(record.facet))return {state:'NOT_APPLICABLE',reason:'Earth imagery does not represent this body'};
  if(/^mars globe$/i.test(record.facet)&&bodyId!=='mars')return {state:'NOT_APPLICABLE',reason:'Mars procedural preview only'};
  if(/^saturn 1-bar globe$/i.test(record.facet)&&bodyId!=='saturn')return {state:'NOT_APPLICABLE',reason:'Saturn pressure-reference preview only'};
  if(/^(eco-grex habitat|embedded bio-blocks|second cycle|intersol \/ launch sites)$/i.test(record.facet))return {state:'HELD',reason:'Existing Earth source models do not transfer to this body without new evidence'};
  if(/^MPL \/ GMAT trajectory$/i.test(record.facet))return {state:'HELD',reason:'Body/epoch/frame solver and verified receipt required'};
 }
 if(c&&c.state==='NOT_APPLICABLE')return {state:'NOT_APPLICABLE',reason:c.reason};
 if(c&&c.state==='HOLD_NO_EVIDENCE')return {state:'HELD',reason:c.reason};
 if(c&&c.state==='HOLD_SOURCE_OR_RUNTIME')return {state:'HELD',reason:c.reason};
 if(record.review_state==='NOT_IMPLEMENTED')return {state:'UNIMPLEMENTED',reason:record.remaining_gate};
 if(record.review_state==='HOST_HELD'||record.review_state==='CONTRACT_ONLY')return {state:'HELD',reason:record.remaining_gate};
 if(record.review_state==='CONTRACT_TESTED'||record.review_state==='REVIEW_LINKED')return {state:'CONTRACT_REVIEW',reason:record.remaining_gate};
 return {state:'PORTABLE_REVIEW_TESTED',reason:record.remaining_gate};
}
function inspect(crosswalk,bodyId,F,records=[]){
 body(F,bodyId);const rows=validateCrosswalk(crosswalk);if(!Array.isArray(records)||records.length>512)reject('INVALID_REVIEW_LEDGER');
 const seen=new Set();const issues=[];const ledger=records.map((r,i)=>{
  if(!r||!s(r.facet)||!rows.find(z=>z.facet===r.facet)||!s(r.source_ref)||typeof r.digest!=='string'||!SHA.test(r.digest)||!s(r.summary,1000)||r.authority!=='UNSIGNED_LOCAL_REVIEW')reject('INVALID_REVIEW_RECORD_'+i);
  const key=r.facet+'|'+r.source_ref+'|'+r.digest.toLowerCase();if(seen.has(key))issues.push({facet:r.facet,kind:'DUPLICATE_REVIEW_EVIDENCE'});seen.add(key);
  return Object.freeze({facet:r.facet,source_ref:r.source_ref,digest:r.digest.toLowerCase(),summary:r.summary,authority:'UNSIGNED_LOCAL_REVIEW'});
 });
 const facets=rows.map(r=>{const m=family(r.facet),c=contextualStatus(r,bodyId,F),refs=ledger.filter(x=>x.facet===r.facet);const bySource=new Map();for(const x of refs){if(bySource.has(x.source_ref)&&bySource.get(x.source_ref)!==x.digest)issues.push({facet:r.facet,kind:'CONFLICTING_LOCAL_SOURCE_DIGEST',source_ref:x.source_ref});bySource.set(x.source_ref,x.digest)}
 return Object.freeze({...r,kind:m.kind,existing_route:m.route,body_id:bodyId,state:c.state,reason:c.reason,local_review_evidence:refs.length,has_native_receipt:false,ready_for_mint:false});});
 const counts=facets.reduce((a,f)=>(a[f.state]=(a[f.state]||0)+1,a),{});
 return Object.freeze({schema:'CGX-COMPONENT-CLOSEOUT-REVIEW/1',parent:'Cognigrex.cgx',body_id:bodyId,facets:Object.freeze(facets),counts:Object.freeze(counts),issues:Object.freeze(issues),review_records:Object.freeze(ledger),source_authority:'EXISTING_CGX_AND_DOMAIN_OWNERS',native_registered:false,host_accepted:false,minted:false,model_trained:false,can_export_unsigned_review:true});
}
function appendEvidence(records,crosswalk,entry){
 if(!Array.isArray(records)||records.length>=512||!entry||typeof entry!=='object')reject('INVALID_REVIEW_EVIDENCE');
 const fields=['facet','source_ref','digest','summary'];if(Object.keys(entry).some(k=>!fields.includes(k))||!fields.every(k=>typeof entry[k]==='string'))reject('CLOSED_REVIEW_EVIDENCE_SCHEMA');
 if(!validateCrosswalk(crosswalk).some(x=>x.facet===entry.facet)||!s(entry.source_ref)||!SHA.test(entry.digest)||!s(entry.summary,1000))reject('INVALID_REVIEW_EVIDENCE_FIELDS');
 return [...records,{facet:entry.facet,source_ref:entry.source_ref,digest:entry.digest.toLowerCase(),summary:entry.summary,authority:'UNSIGNED_LOCAL_REVIEW'}];
}
function preflight(snapshot,facet,requested){
 if(!snapshot||!Array.isArray(snapshot.facets))reject('INVALID_SNAPSHOT');const f=snapshot.facets.find(x=>x.facet===facet);if(!f)reject('UNKNOWN_FACET');
 if(!['inspect','portable-demo','native-admit','mint','deploy','release','train'].includes(requested))reject('UNKNOWN_ACTION');
 const plans=Object.freeze({inspect:['EXISTING_SOURCE_READ_ONLY'], 'portable-demo':['PORTABLE_TESTS_AND_SOURCE_BOUNDARIES'], 'native-admit':['SIGNED_OWNER_SCOPE','EXACT_SOURCE_READBACK','NATIVE_ABI_PARITY','LEASE_ACL','INDEPENDENT_TESTS','DBR_RECEIPT'],mint:['NATIVE_ADMISSION','SIGNED_MINT_AUTHORITY','DBR_RECEIPT'],deploy:['NATIVE_ADMISSION','HOST_LEASE','ROLLBACK_PROOF','DEPLOY_APPROVAL'],release:['RIGHTS','LICENCE','SECURITY_REVIEW','OWNER_RELEASE_APPROVAL'],train:['DATA_RIGHTS','WEIGHT_UPDATE_JOB','DATA_SPLITS','EVALUATION_AND_BIAS_AUDIT','MODEL_ARTIFACT_RECEIPT']});
 const hard=['native-admit','mint','deploy','release','train'].includes(requested);
 return Object.freeze({facet,action:requested,state:hard?'HOLD_EXTERNAL_AUTHORITY':requested==='portable-demo'&&f.state!=='PORTABLE_REVIEW_TESTED'?'HOLD_INSUFFICIENT_PORTABLE_PROOF':'READ_ONLY_ELIGIBLE',required:Object.freeze(plans[requested]),claims_native_success:false});
}
function executePortable(F,{action,body_id,p,q,latitude_deg,longitude_deg,height_km=0}){
 body(F,body_id);
 if(action==='location')return F.location(body_id,latitude_deg,longitude_deg);
 if(action==='body-fixed')return F.bodyFixedXYZ(body_id,latitude_deg,longitude_deg,height_km);
 if(action==='distance')return F.greatCircleKm(body_id,p,q);
 reject('OPERATION_NOT_REGISTERED_PORTABLY');
}
function exportReview(snapshot){if(!snapshot||snapshot.native_registered!==false||snapshot.minted!==false)reject('INVALID_UNSIGNED_REVIEW_EXPORT');return {schema:snapshot.schema,parent:snapshot.parent,body_id:snapshot.body_id,state:'UNSIGNED_LOCAL_REVIEW_ONLY',counts:snapshot.counts,issues:snapshot.issues,facets:snapshot.facets.map(x=>({facet:x.facet,semantic_owner:x.semantic_owner,kind:x.kind,existing_route:x.existing_route,state:x.state,remaining_gate:x.remaining_gate})),review_records:snapshot.review_records,native_registered:false,minted:false,rights_approved:false,production_ready:false};}
return Object.freeze({ROUTES,validateCrosswalk,family,inspect,appendEvidence,preflight,executePortable,exportReview});
});
