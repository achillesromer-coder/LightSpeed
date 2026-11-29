import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { NeoTemporalPilot } from "./neo_temporal_pilot.mjs";
const hash = text => createHash("sha256").update(text).digest("hex");
test("only Neo can occupy the pilot", () => {
  assert.throws(() => new NeoTemporalPilot({hash,agentId:"Achilles"}));
});
test("full lifecycle yields valid hash-linked provisional receipts", () => {
  const p=new NeoTemporalPilot({hash});
  const phases=["retrieve","interpret","document","receipt","close"];
  const values=[{source_ref:"local://evidence"},{claim:"inference"},{text:"draft"},{note:"provisional"},{reason:"done"}];
  phases.forEach((phase,i)=>p.advance({taskId:"T1",phase,payload:values[i],expectedSeq:i}));
  assert.equal(p.history().length,5);
  assert.equal(p.verify(),true);
  assert.equal(p.rehydrate().stages.T1,4);
  assert.equal(p.history().at(-1).epistemic,"workflow-complete-not-fact-validation");
});
test("source, order and stale sequence fail closed", () => {
  const p=new NeoTemporalPilot({hash});
  assert.throws(()=>p.advance({taskId:"T",phase:"interpret",expectedSeq:0}));
  assert.throws(()=>p.advance({taskId:"T",phase:"retrieve",expectedSeq:0}));
  p.advance({taskId:"T",phase:"retrieve",payload:{source_ref:"x"},expectedSeq:0});
  assert.throws(()=>p.advance({taskId:"T",phase:"interpret",payload:{claim_status:"verified"},expectedSeq:1}));
  assert.throws(()=>p.advance({taskId:"T",phase:"interpret",expectedSeq:0}));
});
test("retrospective fork cannot rewrite main and conflicting proposal preserves both tips",()=>{
  const p=new NeoTemporalPilot({hash});
  p.advance({taskId:"T",phase:"retrieve",payload:{source_ref:"x"},expectedSeq:0});
  p.advance({taskId:"T",phase:"interpret",payload:{meaning:"x"},expectedSeq:1});
  p.advance({taskId:"T",phase:"document",payload:{text:"main"},expectedSeq:2});
  const mainTip=p.history().at(-1).receipt_hash;
  p.fork({from:"main",branchId:"past-offset",atSeq:2});
  p.advance({branchId:"past-offset",taskId:"T",phase:"document",payload:{text:"alternative"},expectedSeq:3});
  const proposal=p.proposeMerge({source:"past-offset",target:"main"});
  assert.equal(p.history().at(-1).receipt_hash,mainTip);
  assert.deepEqual(proposal.conflict_task_ids,["T"]);
  assert.equal(proposal.state,"PROPOSAL_ONLY");
  assert.equal(proposal.dual_parent_receipts.length,2);
  assert.equal(p.verify("past-offset"),true);
});
test("independent changes remain proposal, and quiet monitoring is nonmutating",()=>{
  const p=new NeoTemporalPilot({hash});
  p.fork({from:"main",branchId:"side",atSeq:0});
  p.advance({taskId:"A",phase:"retrieve",payload:{source_ref:"A"},expectedSeq:0});
  p.advance({branchId:"side",taskId:"B",phase:"retrieve",payload:{source_ref:"B"},expectedSeq:1});
  assert.deepEqual(p.proposeMerge({source:"side",target:"main"}).conflict_task_ids,[]);
  const n=p.history().length;
  assert.equal(p.idleTick().mode,"STILL_MONITORING");
  assert.equal(p.idleTick({signals:["frontier-change"]}).mode,"WAKE_REVIEW");
  assert.equal(p.history().length,n);
});
test("rehydrated views cannot mutate receipt state",()=>{
  const p=new NeoTemporalPilot({hash});
  p.advance({taskId:"T",phase:"retrieve",payload:{source_ref:"x"},expectedSeq:0});
  const view=p.rehydrate();view.events[0].payload.source_ref="tampered";
  assert.equal(p.history()[0].payload.source_ref,"x");
  assert.equal(p.verify(),true);
});
test("own JSON keys including __proto__ survive canonical receipts and distinct hashes",()=>{
  const payload=JSON.parse('{"source_ref":"x","__proto__":{"evidence":"one"}}');
  const p=new NeoTemporalPilot({hash}),q=new NeoTemporalPilot({hash});
  const a=p.advance({taskId:"T",phase:"retrieve",payload,expectedSeq:0});
  const b=q.advance({taskId:"T",phase:"retrieve",payload:{source_ref:"x"},expectedSeq:0});
  assert.equal(Object.hasOwn(a.payload,"__proto__"),true);
  assert.equal(a.payload["__proto__"].evidence,"one");
  assert.notEqual(a.receipt_hash,b.receipt_hash);
  assert.equal(p.verify(),true);
  assert.equal(Object.prototype.evidence,undefined);
});
test("task IDs are literal keys, including inherited object names, across forks",()=>{
  const p=new NeoTemporalPilot({hash});
  for(const [i,taskId] of ["__proto__","constructor","toString"].entries())
    p.advance({taskId,phase:"retrieve",payload:{source_ref:"x"},expectedSeq:i});
  p.fork({branchId:"side",atSeq:3});
  p.advance({branchId:"side",taskId:"__proto__",phase:"interpret",payload:{claim:"review"},expectedSeq:4});
  assert.equal(p.rehydrate().stages["__proto__"],0);
  assert.equal(p.rehydrate("side").stages["__proto__"],1);
  assert.equal(p.verify("side"),true);
});
test("payload capacity measures UTF-8 bytes and rejection leaves no event",()=>{
  const payload={source_ref:"😀😀😀"};
  const cap=JSON.stringify(payload).length;
  const p=new NeoTemporalPilot({hash,maxPayloadBytes:cap});
  assert.throws(()=>p.advance({taskId:"T",phase:"retrieve",payload,expectedSeq:0}),/bounded-payload-capacity/);
  assert.equal(p.history().length,0);
  for(const invalid of [0,-1,NaN,Infinity,1.5])
    assert.throws(()=>new NeoTemporalPilot({hash,maxPayloadBytes:invalid}),/invalid-pilot-capacity/);
});
test("failed fork does not register a partial branch",()=>{
  const p=new NeoTemporalPilot({hash,maxPayloadBytes:1});
  assert.throws(()=>p.fork({branchId:"failed",atSeq:0}),/bounded-payload-capacity/);
  assert.throws(()=>p.history("failed"),/unknown-branch/);
  assert.equal(p.history().length,0);
});
