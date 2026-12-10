import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {makeCapsule} from '../../../../cgx/runtime/tir173/tir173_core.mjs';
const dictionary={schema:'cgx.t173.shape_dictionary/0.2',source_sha256:'a'.repeat(64),roles:Array.from({length:173},(_,i)=>({slot:i+1,role:'T173:'+String(i+1).padStart(3,'0'),name:'fixture',mesh_ref:'fixture',evidence:'fixture'}))};
const capsule=makeCapsule(dictionary),graph={inputs:[{id:'a',value:7,unit:capsule.unit,frame:capsule.frame,source_ref:'fixture:a'}],nodes:[{id:'b',operator:'SUM',args:['a','a']}],outputs:['b']};
const client=new Client({name:'tir173-review-test',version:'0.1.0'},{capabilities:{}});
try {
 await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.mjs',import.meta.url))],stderr:'pipe'}));
 const tools=await client.listTools();assert(tools.tools.some(t=>t.name==='cgx_tir173_integer_review'));
 const call=async request_json=>client.callTool({name:'cgx_tir173_integer_review',arguments:{request_json}});
 const r=await call(JSON.stringify({dictionary,capsule,graph}));assert(!r.isError,JSON.stringify(r));const v=JSON.parse(r.content[0].text);assert.equal(v.result.outputs[0].value,'14');assert.equal(v.exact_roundtrip,true);assert.equal(v.native_admitted,false);assert.equal(v.canonical_mutation,false);assert.equal(v.source_authenticated,false);
 for(const bad of ['{',JSON.stringify({dictionary,capsule,graph:{...graph,outputs:['missing']}}),'x'.repeat(262145)])assert.equal((await call(bad)).isError,true);
 console.log('PASS live MCP integer review, reconstruction, authority boundary and three negative cases');
} finally {await client.close();}