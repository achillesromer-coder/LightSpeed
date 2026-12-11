import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeCapsule} from '../../../cgx/runtime/tir173/tir173_core.mjs';
import {publicTirDictionary,publicTirComponentEvidenceState,publicTirTypedRole,requestPublicTirLoad,verifyPublicTirReviewReadback} from './tir173PublicPreview';
const source=readFileSync(new URL('../../../docs/agent-ingestion/local-agent-homes/Z+2_Neo/pilots/raphael_temporal/geometry_language/T173_NEO_ROLE_PROJECTION.review.json',import.meta.url));
test('public dictionary binds exact source bytes, not reserialized JSON',async()=>{
 const d=await publicTirDictionary();assert.equal(d.source_sha256,createHash('sha256').update(source).digest('hex'));
 assert.equal(d.roles.length,173);assert.equal(d.sentinel,null);
});
test('public roles cannot fabricate a LOAD context or escalate to hydration',()=>{
 for(const h of ['H0','H1','H2','H3'])for(const offline of [true,false]){
  const out=requestPublicTirLoad('review:public:shape:1',h,offline);
  assert.equal(out.requested_hydration,h);assert.equal(out.planner_result.state,'HOLD');
  assert.equal(out.planner_result.hold_code,'EXACT_OBJECT_CHILD_CONTEXT_UNVERIFIED');
  assert.equal(out.source_hydrated,false);assert.equal(out.native_admitted,false);assert.equal(out.execution_performed,false);
 }
});
test('single lazy Objects inspector, no replacement app or standalone tab',()=>{
 const main=readFileSync(new URL('./main.ts',import.meta.url),'utf8');
 const ui=readFileSync(new URL('./tir173PublicPreview.ts',import.meta.url),'utf8');
 assert.match(main,/<details class="panel" id="tir173-object-inspector">/);
 assert.equal((main.match(/id="tir173-object-mount"/g)||[]).length,1);
 assert.match(main,/import\("\.\/tir173PublicPreview"\)/);
 assert.doesNotMatch(main,/data-view="(?:tir173|geometry|language|physics)"/);
 assert.match(ui,/planAtlasInteraction\(componentAtlas,cap,lens\.context/);
 assert.doesNotMatch(ui,/planned_hydration:h|client_scope_independently_authenticated:false/);
});


test('public inspector preserves shorthand and holds full evidence on the authorised route',()=>{
 const ui=readFileSync(new URL('./tir173PublicPreview.ts',import.meta.url),'utf8');
 for(const id of ['tir-component-evidence','tir-intent-command','tir-neo-file','tir-neo-case'])
  assert.equal((ui.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(ui,/bindTirIntentToExistingPlans\(d,cap,lens\.context/);
 assert.match(ui,/loadPlan:null,atlas:componentAtlas/);
 assert.doesNotMatch(ui,/reviewTirComponentArchetype|reviewTirExistingInstance|component_geometry_atlas|component_physical_proof_ladder|component_instance_build_packet_contract|component_instance_population/);
 assert.match(ui,/component_evidence:componentEvidence/);
 assert.doesNotMatch(ui,/archetype_review|instance_review/);
 assert.match(ui,/requestPublicTirLoad\(cap\.object_ref,h,!navigator\.onLine\)/);
 assert.match(ui,/sourceDigest\(neoProjectionRaw\)/);
 assert.match(ui,/review:public:secondary-shape:/);
 assert.doesNotMatch(ui,/eval\(|new Function\(|planned_hydration:h/);
});
test('user-selected Neo evidence stays in memory and stale reads cannot win',()=>{
 const ui=readFileSync(new URL('./tir173PublicPreview.ts',import.meta.url),'utf8');
 assert.match(ui,/file\.size>200_000/);
 assert.match(ui,/reviewLocalNeoBatch\(JSON\.parse\(raw\)\)/);
 assert.match(ui,/if\(selection!==localSelection\)return/);
 assert.match(ui,/UNTRUSTED_LOCAL_PREVIEW_ONLY/);
 assert.match(ui,/model_weights_verified_by_browser:false/);
 assert.doesNotMatch(ui,/fetch\(|localStorage|sessionStorage|indexedDB/);
 const exportRecord=ui.slice(ui.indexOf('   last={'),ui.indexOf("   el(root,'tir-display')"));
 assert.doesNotMatch(exportRecord,/localReview|localFileSha/);
});

test('public component evidence export contains only the review hold',()=>{
 assert.deepEqual(publicTirComponentEvidenceState(),{
  status:'AUTHORISED_EVIDENCE_REVIEW_REQUIRED',source_hydrated:false,
  physical_state:'UNVERIFIED',native_admitted:false,execution_performed:false,
 });
});

test('the existing Objects inspector presents the role word separately from the display word and full path',()=>{
 const role=publicTirTypedRole('T173:001');
 assert.deepEqual(role,{kind:'geometry-role',role:'T173:001',atlas_display_word:'00001',geometry_wire:'00000',authority:'REVIEW_ONLY',executable:false});
 assert.equal(publicTirTypedRole('T173:173').geometry_wire,'20101');
 assert.throws(()=>publicTirTypedRole('T173:174'));
 assert.throws(()=>publicTirTypedRole('00001'));
 const ui=readFileSync(new URL('./tir173PublicPreview.ts',import.meta.url),'utf8');
 assert.equal((ui.match(/id="tir-typed-language"/g)||[]).length,1);
 assert.match(ui,/const typedLanguage=publicTirTypedRole\(cap\.shape_role\)/);
 assert.match(ui,/object path \$\{cap\.ordinal_address\}/);
 assert.equal((ui.match(/typed_language:typedLanguage/g)||[]).length,2);
 assert.doesNotMatch(ui,/describeCutoverBinding\(/);
});

test('exact review bytes reopen under the same dictionary without implying a native receipt',async()=>{
 const d=await publicTirDictionary(), capsule=makeCapsule(d,{path:[1,173],shape:173,label:d.roles[172].name,
  object_ref:'review:public:shape:173',source_ref:'review:neo:public'});
 const data={capsule,typed_language:publicTirTypedRole('T173:173')};
 const pack=(value)=>new TextEncoder().encode(JSON.stringify(value)).buffer;
 const sha=(b)=>createHash('sha256').update(new Uint8Array(b)).digest('hex');
 const bytes=pack(data);
 const result=await verifyPublicTirReviewReadback(bytes,sha(bytes),d);
 assert.equal(result.status,'REVIEW_BYTES_AND_TYPED_REFERENCE_VERIFIED');
 assert.equal(result.ordinal_address,'00000/20101');
 assert.equal(result.native_admitted,false);
 assert.equal(result.receipt_verified,false);
 const wrong=pack({...data,typed_language:{...data.typed_language,geometry_wire:'00000'}});
 await assert.rejects(verifyPublicTirReviewReadback(wrong,sha(bytes),d),/does not match the sender/);
 await assert.rejects(verifyPublicTirReviewReadback(wrong,sha(wrong),d),/does not match the existing encoder/);
 const foreign=pack({...data,capsule:{...capsule,object_ref:'review:public:shape:1'}});
 await assert.rejects(verifyPublicTirReviewReadback(foreign,sha(foreign),d),/public review reference/);
 const authority=pack({...data,capsule:{...capsule,native_admitted:true}});
 await assert.rejects(verifyPublicTirReviewReadback(authority,sha(authority),d),/CAPSULE_AUTHORITY/);
 const drift={...d,source_sha256:'0'.repeat(64)};
 await assert.rejects(verifyPublicTirReviewReadback(bytes,sha(bytes),drift),/CAPSULE_DICTIONARY_HASH_MISMATCH/);
 await assert.rejects(verifyPublicTirReviewReadback(new ArrayBuffer(200_001),sha(bytes),d),/200 KB/);
 await assert.rejects(verifyPublicTirReviewReadback(bytes,'',d),/sender/);
});
