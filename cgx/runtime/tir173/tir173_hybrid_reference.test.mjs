import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCapsule,encodeOrdinal,decodeOrdinal,projectHybridShorthand,verifyHybridShorthand} from './tir173_core.mjs';
const d={schema:'cgx.t173.shape_dictionary/0.2',source_sha256:'a'.repeat(64),roles:Array.from({length:173},(_,i)=>({slot:i+1,role:'T173:'+String(i+1).padStart(3,'0'),name:'fixture',mesh_ref:'fixture',evidence:'fixture'}))};
test('hybrid shorthand preserves existing trit5 convention and review boundary',()=>{
 for(let i=1;i<=173;i++)assert.equal(decodeOrdinal(encodeOrdinal(i)),i);
 assert.equal(encodeOrdinal(1),'00000');assert.throws(()=>encodeOrdinal(174));
 const c=makeCapsule(d,{path:[1,173],shape:173}),r=projectHybridShorthand(d,c);
 assert.equal(r.tri,c.ordinal_address);assert.equal(r.z,'T174');assert.equal(verifyHybridShorthand(d,c,r),true);
 for(const delta of [{geom:'T173:174'},{tri:'00000'},{t:1},{native_admitted:true},{extra:true}])assert.throws(()=>verifyHybridShorthand(d,c,{...r,...delta}));
});
