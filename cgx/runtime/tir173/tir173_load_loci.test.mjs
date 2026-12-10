import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCapsule} from './tir173_core.mjs';
import {planLoadLoci} from './tir173_load_bridge.mjs';
const d={schema:'cgx.t173.shape_dictionary/0.2',source_sha256:'a'.repeat(64),roles:Array.from({length:173},(_,i)=>({slot:i+1,role:'T173:'+String(i+1).padStart(3,'0'),name:'fixture',mesh_ref:'fixture',evidence:'fixture'}))};
function planFor(c){
 const p={schema:'UNISPACE-CGX-LOAD-LENS-PLAN/0.1',state:'PLAN_ONLY_NOT_HYDRATED',alias:'LOAD.cgx',parent_filespace:'Cognigrex.cgx',object_id:c.object_ref,requested_hydration:'H2',planned_hydration:'H0',offline_degraded:true};
 for(const k of ['native_admitted','hydrated','execution_performed','public_publish_authorized','canonical_mutation','host_context_readback_authenticated','source_rights_independently_verified','client_scope_independently_authenticated'])p[k]=false;
 return p;
}
test('LOAD locus requests preserve identity and never hydrate',()=>{
 const c=makeCapsule(d),p=planFor(c);
 const l={kind:'FACE',index:0,semantic_slot:173},r=planLoadLoci(d,c,p,[l]);
 assert.equal(r.identity,c.object_ref);assert.equal(r.planned_level,'H0');assert.equal(r.requests[0].value,null);assert.equal(r.mesh_indices_verified,false);
 for(const ls of [[l,l],[{...l,semantic_slot:174}],[{...l,index:-1}]])assert.throws(()=>planLoadLoci(d,c,p,ls));
 assert.throws(()=>planLoadLoci(d,c,{...p,hydrated:true},[l]));
});

test('LOAD retains declared frame and units without promoting caller hydration or shorthand',()=>{
 const a=makeCapsule(d,{frame:'local',unit:'m',fine:{level:2,status:'HYDRATED',source_ref:'local:review',value:{unverified:17}}});
 const b=makeCapsule(d,{frame:'alternate',unit:'mm'});
 const supplied={...planFor(a),source_revision:'caller-claim',shorthand_matches:true};
 const x=planLoadLoci(d,a,supplied),y=planLoadLoci(d,b,planFor(b));
 assert.equal(x.identity,y.identity);
 assert.deepEqual([x.frame,x.unit,y.frame,y.unit],['local','m','alternate','mm']);
 assert.equal(x.source_revision,null);
 assert.equal(x.source_revision_verified,false);
 assert.equal(x.source_equivalence_verified,false);
 assert.equal(x.source_hydrated,false);
 assert.equal(x.unknown_detail,true);
 assert.deepEqual(x.proposed_scales.fine,{level:2,status:'UNRESOLVED',source_ref:null,value:null});
 assert.equal(JSON.stringify(x).includes('unverified'),false);
});
