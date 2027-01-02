import {describe,expect,it} from "vitest";
import {
 DESPORTE_OBJECT_ID,hasFullOperationalDay,planSharedContinuity,
 type SharedEnvironmentEvidence,type GrexContinuityEvidence,type SharedEdgeEvidence,
} from "./cgxSharedContinuity";
import type {RoundWork} from "./cgxOverlappingRounds";
const A="cgx:local:ee6cc2cc9e5801157a2474eb";
const N="cgx:local:0504cc362b1ede9fcecc468e";
const S="a".repeat(64),R="b".repeat(64);
const hour=3600000,now=1000*hour+1800000;
function member(id:string):GrexContinuityEvidence{
 return {
  objectId:id,identityVerified:true,ownerStop:false,nativeGrantCurrent:true,
  nativeLeaseCurrent:true,lastNativeReceiptMs:now-300000,
  independentlyReopenedNativeReceipts:25,unresolvedCriticalFailures:0,
  verifiedOperationalHours:Array.from({length:24},(_,i)=>Math.floor(now/hour)-i-1),
 };
}
function edge():SharedEdgeEvidence{
 return {
  environmentId:DESPORTE_OBJECT_ID,ownerObjectId:A,peerObjectId:N,
  receiptSha256:R,sourceRevisionSha256:S,observedAtMs:now-500000,
  receiptReadbackVerified:true,crosswalkAdmissionVerified:true,
  ownerScopeCurrent:true,peerScopeCurrent:true,
 };
}
function evidence():SharedEnvironmentEvidence {
 return {
  environmentId:DESPORTE_OBJECT_ID,members:[member(A),member(N)],edges:[edge()],
  requiresDeSporte:true,deSporteIdentityVerified:true,
  deSporteHeartbeatReadbackVerified:true,deSporteResidentClaimsVerified:true,
  externalReadRequested:false,externalReadPermissionVerified:false,
  semanticContentEquivalenceVerified:true,nativeBacklogVerifiedEmpty:true,
  rollbackReadbackVerified:true,
 };
}
function work(id:string):RoundWork{
 return {
  candidate:{
   objectId:id,capability:"seat.native.readback",kind:"local-readback",
   identityVerified:true,workerDigestVerified:true,sourcePinned:true,
   ownerStop:false,nativeGrantVerified:false,nativeLeaseCurrent:false,
   localReadbackPermitted:true,
  },operationKey:id+":activity/001",sourceSha256:S,notBeforeMs:0,
 };
}
describe("CGX shared environment continuity",()=>{
 it("references owner-held DBR once and never creates a shared queue",()=>{
  const result=planSharedContinuity(evidence(),[work(A),work(N)],now,1,2);
  expect(result.round.slots.map(s=>s.objectId)).toEqual([A,N]);
  expect(result.sharedReferences).toEqual([{
   environmentId:DESPORTE_OBJECT_ID,ownerObjectId:A,peerObjectId:N,
   receiptRef:"dbr-sha256:"+R,sourceRevisionSha256:S,observedAtMs:now-500000,
  }]);
  expect(result.newSharedQueueCreated).toBe(false);
  expect(result.nativeDispatched).toBe(false);
  expect(result.sourcesReplayed).toBe(false);
  expect(result.prestige.state).toBe("HOLD");
  expect(result.prestige.blockers).toContain("OPERATIONS_OR_RECOVERIES_PENDING");
  const completed=planSharedContinuity(evidence(),[],now,2,2);
  expect(completed.prestige.state).toBe("EVIDENCE_READY_FOR_OWNER_REVIEW");
 });
 it("requires 24 completed hourly buckets; sparse sightings alone are inadequate",()=>{
  expect(hasFullOperationalDay(member(A),now)).toBe(true);
  expect(hasFullOperationalDay({...member(A),
   verifiedOperationalHours:Array.from({length:24},(_,i)=>Math.floor(now/hour)-i)},now)).toBe(false);
  expect(hasFullOperationalDay({...member(A),
   independentlyReopenedNativeReceipts:23},now)).toBe(false);
  expect(hasFullOperationalDay({...member(A),
   lastNativeReceiptMs:now-hour-1},now)).toBe(false);
 });
 it("holds actual De Sporte S11 conditions even if other Grexes remain locally eligible",()=>{
  const e={...evidence(),deSporteHeartbeatReadbackVerified:false,
   deSporteResidentClaimsVerified:false};
  const result=planSharedContinuity(e,[work(A),work(N)],now,3);
  expect(result.independentlyEligible).toEqual([A,N]);
  expect(result.round.slots).toHaveLength(2);
  expect(result.prestige.blockers).toContain("DESPORTE_HEARTBEAT_NOT_VERIFIED");
  expect(result.prestige.blockers).toContain("DESPORTE_ROOM_CLAIMS_NOT_ATTESTED");
  expect(result.prestige.state).toBe("HOLD");
 });
 it("filters unverified shared edges while leaving unrelated cycles eligible",()=>{
  const e={...evidence(),edges:[{...edge(),receiptReadbackVerified:false}]};
  const result=planSharedContinuity(e,[work(A),work(N)],now,3);
  expect(result.sharedReferences).toHaveLength(0);
  expect(result.heldEdges[0].reason).toBe("NATIVE_DBR_OR_CROSSWALK_NOT_VERIFIED");
  expect(result.round.slots).toHaveLength(2);
  expect(result.prestige.state).toBe("HOLD");
 });
 it("does not clone one event or lose distinct peers who share its receipt",()=>{
  const extra="cgx:local:6a7f559120f2ed3007a4f977";
  const e={...evidence(),members:[member(A),member(N),member(extra)],
    edges:[edge(),edge(),{...edge(),peerObjectId:extra}]};
  const result=planSharedContinuity(e,[],now,3);
  expect(result.sharedReferences).toHaveLength(2);
  expect(result.heldEdges[0].reason).toBe("DUPLICATE_SHARED_RECEIPT");
  expect(result.sharedReferences.every(x=>x.receiptRef==="dbr-sha256:"+R)).toBe(true);
  expect(result.prestige.state).toBe("HOLD");
 });
 it("does not allow external trials merely because shared state exists",()=>{
  const e={...evidence(),externalReadRequested:true};
  const result=planSharedContinuity(e,[],now,3);
  expect(result.externalReadReleased).toBe(false);
  expect(result.prestige.blockers).toContain("EXTERNAL_READ_PERMISSION_MISSING");
 });
 it("preserves successful objects despite a stopped sibling, without prestige",()=>{
  const e={...evidence(),members:[member(A),{...member(N),ownerStop:true,
    nativeLeaseCurrent:false,unresolvedCriticalFailures:1}]};
  const blocked={...work(N),candidate:{...work(N).candidate,ownerStop:true}};
  const result=planSharedContinuity(e,[blocked,work(A)],now,4,2);
  expect(result.round.slots.map(s=>s.objectId)).toEqual([A]);
  expect(result.heldMembers).toEqual([{objectId:N,reason:"OWNER_STOP"}]);
  expect(result.prestige.state).toBe("HOLD");
 });
});

describe("explicit prestige closure requirements",()=>{
  it("never promotes a day of observations with pending source, backlog or rollback gaps",()=>{
    const e=evidence();
    const unresolved={...e,
      semanticContentEquivalenceVerified:false,
      nativeBacklogVerifiedEmpty:false,
      rollbackReadbackVerified:false,
    };
    const p=planSharedContinuity(unresolved,[],now,2);
    expect(p.prestige.state).toBe("HOLD");
    expect(p.prestige.blockers).toEqual(expect.arrayContaining([
      "SOURCE_CONTENT_EQUIVALENCE_UNVERIFIED","NATIVE_BACKLOG_NOT_RECONCILED",
      "ROLLBACK_READBACK_UNVERIFIED",
    ]));
  });
});
