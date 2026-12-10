import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCapsule,encodeBinaryTransport,decodeBinaryTransport} from './tir173_core.mjs';
import {reviewIntegerComposition,reviewIntegerGraph,packIntegerGraphReview,unpackIntegerGraphReview} from './tir173_composition.mjs';
const d={schema:'cgx.t173.shape_dictionary/0.2',source_sha256:'a'.repeat(64),roles:Array.from({length:173},(_,i)=>({slot:i+1,role:'T173:'+String(i+1).padStart(3,'0'),name:'fixture',mesh_ref:'fixture',evidence:'fixture'}))};
test('exact bounded composition preserves frame, units and provenance',()=>{
 const c=makeCapsule(d),q=value=>({value,unit:c.unit,frame:c.frame,source_ref:'fixture:input'}),run=(operator,inputs)=>reviewIntegerComposition(d,c,{operator,inputs});
 assert.equal(run('SUM',[q(Number.MAX_SAFE_INTEGER),q(2)]).value,'9007199254740993');
 assert.equal(run('MIN',[q(4),q(-3)]).value,'-3');assert.equal(run('MAX',[q(4),q(-3)]).value,'4');
 assert.equal(run('SUM',[q(1)]).native_admitted,false);
 for(const [op,inputs] of [['EXEC',[q(1)]],['SUM',[]],['SUM',[q(0.5)]],['SUM',[{...q(1),unit:'s'}]],['SUM',[{...q(1),frame:'other'}]],['SUM',Array(174).fill(q(1))]])assert.throws(()=>run(op,inputs));
});

test('multi-output integer graph preserves exact intermediate values and rejects forward references',()=>{
 const c=makeCapsule(d),q=(id,value)=>({id,value,unit:c.unit,frame:c.frame,source_ref:'fixture:'+id});
 const g={inputs:[q('a',Number.MAX_SAFE_INTEGER),q('b',2)],nodes:[{id:'sum',operator:'SUM',args:['a','b']},{id:'max',operator:'MAX',args:['sum','a']}],outputs:['sum','max','b']};
 const r=reviewIntegerGraph(d,c,g);assert.deepEqual(r.outputs.map(o=>o.value),['9007199254740993','9007199254740993','2']);assert.deepEqual(r.outputs[0].source_refs,['fixture:a','fixture:b']);assert.equal(r.native_admitted,false);
 assert.throws(()=>reviewIntegerGraph(d,c,{...g,nodes:[...g.nodes].reverse()}));assert.throws(()=>reviewIntegerGraph(d,c,{...g,outputs:['sum','sum']}));assert.throws(()=>reviewIntegerGraph(d,c,{...g,nodes:[{id:'a',operator:'SUM',args:['b']}]}));
});
test('integer program transport reconstructs and recomputes, rejecting altered results and identity',()=>{
 const c=makeCapsule(d),g={inputs:[{id:'a',value:7,unit:c.unit,frame:c.frame,source_ref:'fixture:a'}],nodes:[{id:'b',operator:'SUM',args:['a','a']}],outputs:['b']};
 const bytes=packIntegerGraphReview(d,c,g),r=unpackIntegerGraphReview(d,c,bytes);assert.deepEqual(r.program,g);assert.equal(r.result.outputs[0].value,'14');assert.equal(r.exact_roundtrip,true);
 const p=decodeBinaryTransport(bytes);p.result.outputs[0].value='15';assert.throws(()=>unpackIntegerGraphReview(d,c,encodeBinaryTransport(p)));
 assert.throws(()=>unpackIntegerGraphReview(d,makeCapsule(d,{object_ref:'other'}),bytes));assert.throws(()=>unpackIntegerGraphReview(d,c,new Uint8Array(1048577)));
});