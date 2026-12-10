import test from 'node:test';
import a from 'node:assert/strict';
import {reviewClosedSurface} from './tir173_raphael_surface_review.mjs';
const tetra={v:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],f:[[0,2,1],[0,1,3],[1,2,3],[2,0,3]]};
test('tetrahedron has a closed orientable abstract surface',()=>{const r=reviewClosedSurface(tetra);a.equal(r.closedSurface,true);a.equal(r.orientation,'CONSISTENT');a.equal(r.embeddedGeometryVerified,false);});
test('closed edge incidence alone does not detect two shells touching at one vertex',()=>{const f=[...tetra.f,...tetra.f.map(row=>row.map(i=>i===0?0:i+3))];const r=reviewClosedSurface({v:[...tetra.v,...tetra.v.slice(1)],f});a.deepEqual(r.badEdges,[]);a.deepEqual(r.badVertices,[{vertex:0,reason:'DISCONNECTED_LINK'}]);a.equal(r.closedSurface,false);});
test('open surfaces and invalid indices remain distinct',()=>{const r=reviewClosedSurface({...tetra,f:tetra.f.slice(1)});a.equal(r.badEdges.length,3);a.equal(r.orientation,'NOT_EVALUATED');a.throws(()=>reviewClosedSurface({...tetra,f:[[0,1,8]]}),/MESH_FACE_INDEX/);});
