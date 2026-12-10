import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {makeCapsule,projectHybridShorthand} from '../../../../cgx/runtime/tir173/tir173_core.mjs';
import {packIntegerGraphReview} from '../../../../cgx/runtime/tir173/tir173_composition.mjs';
const dictionary={schema:'cgx.t173.shape_dictionary/0.2',source_sha256:'a'.repeat(64),roles:Array.from({length:173},(_,i)=>({slot:i+1,role:'T173:'+String(i+1).padStart(3,'0'),name:'fixture',mesh_ref:'fixture',evidence:'fixture'}))};
const capsule=makeCapsule(dictionary),graph={inputs:[{id:'a',value:7,unit:capsule.unit,frame:capsule.frame,source_ref:'fixture:a'}],nodes:[{id:'b',operator:'SUM',args:['a','a']}],outputs:['b']};
const client=new Client({name:'tir173-review-test',version:'0.1.0'},{capabilities:{}});
try {
 await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.mjs',import.meta.url))],stderr:'pipe'}));
 const tools=await client.listTools();assert(tools.tools.some(t=>t.name==='cgx_tir173_integer_review'));
 const call=async request_json=>client.callTool({name:'cgx_tir173_integer_review',arguments:{request_json}});
 const r=await call(JSON.stringify({dictionary,capsule,graph}));assert(!r.isError,JSON.stringify(r));const v=JSON.parse(r.content[0].text);assert.equal(v.result.outputs[0].value,'14');assert.equal(v.exact_roundtrip,true);assert.equal(v.native_admitted,false);assert.equal(v.canonical_mutation,false);assert.equal(v.source_authenticated,false);
 for(const bad of ['{',JSON.stringify({dictionary,capsule,graph:{...graph,outputs:['missing']}}),'x'.repeat(262145)])assert.equal((await call(bad)).isError,true);
 const reference=projectHybridShorthand(dictionary,capsule),base={dictionary,capsule};
 const loadPlan={schema:'UNISPACE-CGX-LOAD-LENS-PLAN/0.1',state:'PLAN_ONLY_NOT_HYDRATED',alias:'LOAD.cgx',parent_filespace:'Cognigrex.cgx',object_id:capsule.object_ref,requested_hydration:'H3',planned_hydration:'H0',offline_degraded:true};
 for(const k of ['native_admitted','hydrated','execution_performed','public_publish_authorized','canonical_mutation','host_context_readback_authenticated','source_rights_independently_verified','client_scope_independently_authenticated'])loadPlan[k]=false;
 const geometry={planes:[[-1,0,0,0],[0,-1,0,0],[0,0,-1,0],[1,1,1,10]],vertices:[[1,2,3]]};
 const packet=Buffer.from(packIntegerGraphReview(dictionary,capsule,graph)).toString('base64');
 const cases=[['reference',{reference},{reference:{...reference,z:'T173'}},v=>v.supplied_reference_verified],['hydration',{reference,loadPlan},{reference,loadPlan:{...loadPlan,hydrated:true}},v=>v.source_hydrated===false&&v.planned_level==='H0'],['geometry',{geometry},{geometry:{...geometry,vertices:[[.1,0,0]]}},v=>v.contained===true],['transport',{packet},{packet:'!!!!'},v=>v.exact_roundtrip===true&&v.result.outputs[0].value==='14']];
 for(const [name,good,bad,check] of cases){const invoke=async q=>client.callTool({name:`cgx_tir173_${name}_review`,arguments:{request_json:JSON.stringify({...base,...q})}});const r=await invoke(good);assert(!r.isError,JSON.stringify(r));const v=JSON.parse(r.content[0].text);assert(check(v.result));assert.equal(v.native_admitted,false);assert.equal(v.source_authenticated,false);assert.equal(v.canonical_mutation,false);assert.equal((await invoke(bad)).isError,true);console.log('PASS '+name);}
 console.log('PASS live MCP integer review, reconstruction, authority boundary and three negative cases');
} finally {await client.close();}