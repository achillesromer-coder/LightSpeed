import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCapsule} from './tir173_core.mjs';
import {resolveInternalLoci,validateInternalCells,projectInternalIncidence,transformInternalBounds,reviewConvexContainment,reconcileFaceOrientation,screenRaphaelConvexity,deriveRaphaelHalfSpaces} from './tir173_composition.mjs';
const d={schema:'cgx.t173.shape_dictionary/0.2',source_sha256:'a'.repeat(64),roles:Array.from({length:173},(_,i)=>({slot:i+1,role:'T173:'+String(i+1).padStart(3,'0'),name:'fixture',mesh_ref:'fixture',evidence:'fixture'}))};
test('sparse loci preserve identity and reject sentinel and duplicate slots',()=>{
 const c=makeCapsule(d);
 const r=resolveInternalLoci(d,c,[{slot:1,dimension:3,state:'REFERENCE_ONLY',semantic_slots:[2,1,2]}]);
 assert.equal(r.object_ref,c.object_ref);assert.equal(r.domain_sentinel,174);assert.deepEqual(r.loci[0].semantic_slots,[1,2]);assert.equal(r.source_hydrated,false);
 for(const slot of [0,174])assert.throws(()=>resolveInternalLoci(d,c,[{slot,dimension:3,state:'RESERVED'}]));
 assert.throws(()=>resolveInternalLoci(d,c,[{slot:1,dimension:3,state:'RESERVED'},{slot:1,dimension:2,state:'RESERVED'}]));
 assert.throws(()=>resolveInternalLoci(d,c,[{slot:1,dimension:3,state:'HYDRATED'}]));
});

test('recursive box containment and sparse local addresses',()=>{
 const c=makeCapsule(d),bounds=[[0,1],[0,1],[0,1]],a={slot:1,bounds:[[0,.5],[0,1],[0,1]]},b={slot:2,bounds:[[.5,1],[0,1],[0,1]]};
 const r=validateInternalCells(d,c,{bounds,cells:[{...a,children:[{...a,slot:1}]},b]});
 assert.equal(r.cell_count,3);assert.deepEqual(r.cells[0].children[0].address,[1,1,1]);assert.equal(r.archetype_containment_verified,false);
 for(const cells of [[a,{...a,slot:2}],[{...a,slot:174}],[{...a,children:[b]}],[{...a,bounds:[[0,Infinity],[0,1],[0,1]]}],[a,a]])assert.throws(()=>validateInternalCells(d,c,{bounds,cells}));
 assert.equal(validateInternalCells(d,c,{bounds}).cell_count,0);
});

test('box incidence and face edge point contact',()=>{
 const c=makeCapsule(d),bounds=[[0,2],[0,2],[0,2]];
 const r=projectInternalIncidence(d,c,{bounds,cells:[{slot:1,bounds:[[0,1],[0,1],[0,1]]},{slot:2,bounds:[[1,2],[0,1],[0,1]]},{slot:3,bounds:[[1,2],[1,2],[1,2]]}]});
 assert.equal(r.regions.length,4);assert.equal(r.regions[0].vertices.length,8);assert.equal(r.regions[0].edges.length,12);assert.equal(r.regions[0].faces.length,6);
 assert.ok(r.regions[0].faces.every(f=>f.vertices.length===4&&f.edges.length===4));
 assert.deepEqual(r.contacts.map(c=>c.dimension),[2,0,1]);assert.equal(r.archetype_incidence_verified,false);
});

test('box-preserving frame transform and inverse',()=>{
 const bounds=[[0,2],[1,3],[-1,1]];
 const r=transformInternalBounds(bounds,{axes:[2,0,1],scale:[-2,4,2],offset:[3,1,-2]});
 assert.deepEqual(r.bounds,[[1,5],[1,9],[0,4]]);
 assert.deepEqual(transformInternalBounds(r.bounds,r.inverse).bounds,bounds);
 for(const t of [{axes:[0,0,2]},{scale:[0,1,1]},{offset:[Infinity,0,0]},{scale:[1e308,1,1]}])assert.throws(()=>transformInternalBounds(bounds,t));
});

test('exact convex half-space containment rejects points inside box but outside tetrahedron',()=>{
 const c=makeCapsule(d),planes=[[-1,0,0,0],[0,-1,0,0],[0,0,-1,0],[1,1,1,10]];
 const r=reviewConvexContainment(d,c,{planes,vertices:[[1,2,3],[0,0,10]]});
 assert.equal(r.contained,true);assert.equal(r.boundary.length,3);assert.equal(r.archetype_containment_verified,false);
 assert.deepEqual(reviewConvexContainment(d,c,{planes,vertices:[[8,8,8]]}).outside,[[0,3]]);
 assert.throws(()=>reviewConvexContainment(d,c,{planes,vertices:[[.1,0,0]]}));
 assert.throws(()=>reviewConvexContainment(d,c,{planes:[[0,0,0,1],...planes],vertices:[[0,0,0]]}));
});

test('orientation correction is reversible and preserves source',()=>{
 const mesh={v:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],f:[[0,1,2],[0,1,3],[1,2,3],[2,0,3]]};
 const original=JSON.stringify(mesh),r=reconcileFaceOrientation(mesh);
 assert.equal(r.status,'CONSISTENT');assert.ok(r.flips.length>0);assert.equal(JSON.stringify(mesh),original);
 assert.deepEqual(reconcileFaceOrientation({...mesh,f:r.faces}).flips,[]);
 assert.throws(()=>reconcileFaceOrientation({...mesh,f:mesh.f.slice(1)}));
});

test('supporting plane screen distinguishes planar tetrahedron and warped face',()=>{
 const m={v:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],f:[[0,1,2],[0,1,3],[1,2,3],[2,0,3]]};
 assert.equal(screenRaphaelConvexity(m).status,'SUPPORTING_PLANE_SCREEN_PASS');
 const w={v:[[0,0,0],[1,0,0],[1,1,.2],[0,1,0],[.5,.5,1]],f:[[0,1,2,3],[0,4,1],[1,4,2],[2,4,3],[3,4,0]]};
 assert.ok(screenRaphaelConvexity(w).nonplanar.includes(0));
});

test('derive candidate half spaces with cyclic vertex links',()=>{
 const m={v:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],f:[[0,1,2],[0,1,3],[1,2,3],[2,0,3]]};
 const r=deriveRaphaelHalfSpaces(m);assert.equal(r.status,'HULL_PLANES_REVIEW');assert.equal(r.planes.length,4);
 assert.ok(r.planes.every(p=>m.v.every(v=>p[0]*v[0]+p[1]*v[1]+p[2]*v[2]<=p[3]+r.tolerance)));
 assert.equal(r.source_authenticated,false);
});

test('frame transform rejects non-collapsing binary64 round-trip loss',()=>{
 const bounds=[[1,3],[0,1],[0,1]];
 assert.throws(()=>transformInternalBounds(bounds,{offset:[2**53,0,0]}),{code:'FRAME_ROUND_TRIP_LOSS'});
 assert.deepEqual(bounds,[[1,3],[0,1],[0,1]]);
 const representable=[[0,4],[0,1],[0,1]];
 const exact=transformInternalBounds(representable,{offset:[2**53,0,0]});
 assert.deepEqual(transformInternalBounds(exact.bounds,exact.inverse).bounds,representable);
});
