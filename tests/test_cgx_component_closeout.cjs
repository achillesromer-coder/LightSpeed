const assert=require('node:assert/strict'),fs=require('node:fs'),F=require('../cgx/domain_templates/cgx_planetary_body_facet.js'),C=require('../cgx/domain_templates/cgx_component_closeout_facet.js');
const source=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../cgx/domain_templates/cgx_component_closeout_crosswalk.review.json'),'utf8'));let checks=0;
function ck(v){assert.ok(v);checks++}function eq(a,b){assert.deepEqual(a,b);checks++}function throws(fn,pattern){assert.throws(fn,pattern);checks++}
const facets=C.validateCrosswalk(source);eq(facets.length,24);eq(source.parent,'Cognigrex.cgx');eq(source.authority,'REVIEW_ONLY_NO_NATIVE_REGISTRATION');eq(Object.keys(C.ROUTES).length,12);
for(const id of ['earth','mars','saturn']){
 const st=C.inspect(source,id,F);eq(st.facets.length,24);eq(st.body_id,id);ck(st.native_registered===false&&!st.minted&&!st.model_trained);
 eq(st.facets.reduce((a,f)=>(a[f.state]=(a[f.state]||0)+1,a),{}),st.counts);
 for(const f of st.facets){ck(f.existing_route in C.ROUTES);ck(!!f.kind);ck(!!f.semantic_owner);ck(!f.has_native_receipt);ck(!f.ready_for_mint);ck(!!f.reason);ck(typeof f.review_state==='string');let n=C.preflight(st,f.facet,'native-admit');eq(n.state,'HOLD_EXTERNAL_AUTHORITY');ck(n.required.includes('DBR_RECEIPT'));}
 for(const action of ['mint','deploy','release','train']){const p=C.preflight(st,'Planetary body kernel',action);eq(p.state,'HOLD_EXTERNAL_AUTHORITY');eq(p.claims_native_success,false)}
 const out=C.exportReview(st);eq(out.production_ready,false);eq(out.facets.length,24);eq(out.native_registered,false);
}
const earth=C.inspect(source,'earth',F),mars=C.inspect(source,'mars',F),saturn=C.inspect(source,'saturn',F);
eq(mars.facets.find(x=>x.facet==='Earth HD globe').state,'NOT_APPLICABLE');eq(saturn.facets.find(x=>x.facet==='Terrain / bathymetry').state,'NOT_APPLICABLE');eq(saturn.facets.find(x=>x.facet==='Eco-Grex habitat').state,'HELD');eq(mars.facets.find(x=>x.facet==='Embedded Bio-Blocks').state,'HELD');eq(earth.facets.find(x=>x.facet==='Planetary body kernel').state,'PORTABLE_REVIEW_TESTED');
const eq0={facet:'Planetary body kernel',source_ref:'test:public-fixture',digest:'a'.repeat(64),summary:'bounded local source review'};
const added=C.appendEvidence([],source,eq0);eq(added.length,1);eq(added[0].authority,'UNSIGNED_LOCAL_REVIEW');
const snap=C.inspect(source,'earth',F,added);eq(snap.facets.find(x=>x.facet===eq0.facet).local_review_evidence,1);eq(C.exportReview(snap).review_records.length,1);
const conflicts=C.inspect(source,'earth',F,C.appendEvidence(added,source,{...eq0,digest:'b'.repeat(64)}));eq(conflicts.issues[0].kind,'CONFLICTING_LOCAL_SOURCE_DIGEST');
const duplicate=C.inspect(source,'earth',F,C.appendEvidence(added,source,eq0));eq(duplicate.issues[0].kind,'DUPLICATE_REVIEW_EVIDENCE');
for(const bad of [null,[],{}, {parent:'fake',authority:source.authority,facet_bindings:source.facet_bindings}, {...source,facet_bindings:[source.facet_bindings[0],source.facet_bindings[0]]}])throws(()=>C.validateCrosswalk(bad));
for(const bad of [{...eq0,digest:'fake'},{...eq0,facet:'native minted'},{...eq0,summary:''},{...eq0,secret:'leak'}])throws(()=>C.appendEvidence([],source,bad));
throws(()=>C.executePortable(F,{action:'mint',body_id:'earth'}),/OPERATION_NOT_REGISTERED_PORTABLY/);
throws(()=>C.executePortable(F,{action:'distance',body_id:'saturn',p:{lat:0,lon:0},q:{lat:0,lon:90}}),/NO_SOLID_SURFACE_ROUTE/);
throws(()=>C.executePortable(F,{action:'distance',body_id:'mars',p:{lat:100,lon:0},q:{lat:0,lon:90}}),/INVALID_PLANETOCENTRIC_COORDINATES/);
for(const body of ['earth','mars']){let d=C.executePortable(F,{action:'distance',body_id:body,p:{lat:0,lon:0},q:{lat:0,lon:90}});ck(d.distance_km>5000&&d.distance_km<11000);eq(d.not_ground_route,true)}
let q=C.executePortable(F,{action:'body-fixed',body_id:'mars',latitude_deg:0,longitude_deg:0});ck(q.x_km>3390&&q.x_km<3400);
let l=C.executePortable(F,{action:'location',body_id:'earth',latitude_deg:3,longitude_deg:370});eq(l.longitude_deg,10);
for(let i=0;i<140;i++){let b=['earth','mars','saturn'][i%3];let s=C.inspect(source,b,F);eq(s.native_registered,false);eq(s.minted,false);eq(s.facets[0].existing_route,'cgx.resolve_context');}
console.log(JSON.stringify({status:'PASS',checks,facetCount:facets.length,bodies:['earth','mars','saturn'],native:false}));
