import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeCapsule,slotName} from './tir173_core.mjs';
import {wordFor,resolveWord} from './tir173_five_trit_register.mjs';
import {routeFiveTritLOAD} from './tir173_load_bridge.mjs';
import { SCHEMA, searchLoad, resolveLoad, runLoadLanguageTrial } from '../../load_minimum/loadOnlineRegistry.mjs';
const registry={schema:SCHEMA,state:'GIT_SOURCE_ONLY_NOT_CANONICAL',records:[],frontier:[],source_registries:{},
 summary:{native_accepted:0,native_host_verified:false,source_bodies_copied:0}};
const digest='a'.repeat(64);
const dictionary={schema:'cgx.t173.shape_dictionary/0.2',source_sha256:digest,
 roles:Array.from({length:173},(_,i)=>({slot:i+1,role:slotName(i+1),name:'synthetic '+i,mesh_ref:'mesh:'+i,evidence:'fixture'}))};
const capsule=makeCapsule(dictionary,{object_ref:'local:fixture',source_ref:'local:source',
 state:{basis:'local:fixture',trit:1,validity:'SUPPORTED'}});
const loadPlan={schema:'UNISPACE-CGX-LOAD-LENS-PLAN/0.1',state:'PLAN_ONLY_NOT_HYDRATED',alias:'LOAD.cgx',
 parent_filespace:'Cognigrex.cgx',object_id:'local:fixture',native_admitted:false,hydrated:false,
 execution_performed:false,public_publish_authorized:false,canonical_mutation:false,
 host_context_readback_authenticated:false,source_rights_independently_verified:false,
 client_scope_independently_authenticated:false,requested_hydration:'H3',planned_hydration:'H3'};
const bibliography={source_ref:'local:source',source_sha256:digest,source_version:'v1',previous_dbr:'b'.repeat(64)};
const input={dictionary,capsule,loadPlan,bibliography};
const run=(patch={})=>routeFiveTritLOAD({word:wordFor('resolve.hydrate'),input:{...input,...patch}});
test('ordinary LOAD outputs typed words, provenance and an unsigned non-executing DBR draft',()=>{
 const r=run();assert.equal(resolveWord(r.shape).slot,1);assert.equal(r.path[0].code,'00000');
 assert.equal(r.bibliography[0].previous_dbr,'b'.repeat(64));
 assert.equal(r.receipt.signed,false);assert.equal(r.receipt.nativeMint,false);
 assert.equal(r.receipt.sourceBytesRead,0);assert.equal(r.hydration.sourceHydrated,false);
});
test('Lite and offline degradation do not reveal deeper metadata',()=>{
 const lite=run({profile:'LOAD.Lite'});assert.equal(lite.hydration.planDepth,1);assert.deepEqual(lite.bibliography,[]);
 const r=run({loadPlan:{...loadPlan,planned_hydration:'H0',offline_degraded:true}});
 assert.deepEqual(r.path,[]);assert.deepEqual(r.bibliography,[]);
});
test('wrong source, forged authority and mint instruction never dispatch',()=>{
 assert.throws(()=>run({bibliography:{...bibliography,source_ref:'local:other'}}),/EXACT_BIBLIOGRAPHY/);
 assert.throws(()=>run({loadPlan:{...loadPlan,native_admitted:true}}),/EXISTING_LOAD_REVIEW/);
 assert.throws(()=>routeFiveTritLOAD({word:wordFor('authority.mint'),input}),/LOAD_REVIEW_OPERATION/);
});
test('unresolved and not-authorized source descriptions carry only scoped status',()=>{
 for(const validity of ['UNRESOLVED','NOT_AUTHORISED','WITHHELD']){
  const c=makeCapsule(dictionary,{object_ref:'local:fixture',source_ref:'local:source',
   state:{basis:'local:fixture',trit:0,validity}});
  const r=run({capsule:c});assert.deepEqual(r.bibliography,[]);assert.equal(r.reasonLog[1].reason,validity);
 }
});

test('existing LOAD can find and run the explicitly selected Five-Trit entry without changing defaults',()=>{
 assert.equal(searchLoad(registry,{category:'language',query:'five-trit'}).total,1);
 assert.equal(searchLoad(registry).total,0);
 const entry=resolveLoad(registry,{category:'language',sourceKey:'five-trit'});
 assert.equal(entry.status,'REFERENCE_ONLY');
 assert.equal(entry.native_object_id,null);
 assert.equal(runLoadLanguageTrial(registry,{language:'five-trit',instruction:{word:wordFor('resolve.hydrate'),input}}).receipt.canonicalWrite,false);
 assert.throws(()=>runLoadLanguageTrial(registry,{language:'wrong'}),/NOT_AVAILABLE/);
});
