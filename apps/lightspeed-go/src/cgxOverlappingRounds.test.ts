import { describe, expect, it } from "vitest";
import { nextRetryAt, planOverlappingGrexRound, type RoundWork } from "./cgxOverlappingRounds";
const A="cgx:local:ee6cc2cc9e5801157a2474eb";
const L="cgx:local:3c71f4133c53fecbbb1d7ac7";
const N="cgx:local:0504cc362b1ede9fcecc468e";
const H="a".repeat(64), R="b".repeat(64);
const work=(id:string,key:string):RoundWork=>({
  candidate:{objectId:id,capability:"seat.native.readback",kind:"local-readback",identityVerified:true,
    workerDigestVerified:true,sourcePinned:true,ownerStop:false,nativeGrantVerified:false,
    nativeLeaseCurrent:false,localReadbackPermitted:true},
  operationKey:key,sourceSha256:H,notBeforeMs:1000,
});
describe("overlapping object-local operational rounds",()=>{
  it("continues successful siblings on new work while failed sibling retries later",()=>{
    const done={...work(A,"achilles:cycle/001"),previous:{
      operationKey:"achilles:cycle/001",sourceSha256:H,result:"verified-success" as const,
      attempts:1,round:1,observedAtMs:1000,receiptReadbackVerified:true,receiptSha256:R,
    }};
    const failed={...work(L,"load:cycle/001"),previous:{
      operationKey:"load:cycle/001",sourceSha256:H,result:"retryable-failure" as const,
      attempts:1,round:1,observedAtMs:1000,
    }};
    const plan=planOverlappingGrexRound([done,failed,work(N,"neo:cycle/001")],31000,2,2);
    expect(plan.completed.map(x=>x.objectId)).toEqual([A]);
    expect(plan.slots.map(x=>x.objectId)).toEqual([L,N]);
    expect(plan.slots[0].nextAttempt).toBe(2);
    const next=planOverlappingGrexRound([work(A,"achilles:cycle/002"),failed],32000,2,2);
    expect(next.slots.map(x=>x.objectId)).toEqual([A,L]);
    expect(next.sourceReplayed).toBe(false);
  });
  it("isolates cooldown and in-flight uncertainty, never duplicates unknown work",()=>{
    const retry={...work(L,"load:cycle/001"),previous:{
      operationKey:"load:cycle/001",sourceSha256:H,result:"retryable-failure" as const,
      attempts:1,round:1,observedAtMs:1000,
    }};
    const unknown={...work(A,"achilles:cycle/001"),previous:{
      operationKey:"achilles:cycle/001",sourceSha256:H,result:"unknown" as const,
      attempts:1,round:1,observedAtMs:1000,
    }};
    const p=planOverlappingGrexRound([retry,unknown,work(N,"neo:cycle/001")],5000,2,2);
    expect(p.slots.map(x=>x.objectId)).toEqual([N]);
    expect(p.deferred.map(x=>x.reason)).toEqual(["COOLDOWN","IN_FLIGHT_OR_UNKNOWN_RECONCILE_FIRST"]);
    expect(p.deferred[0].retryAfterMs).toBe(31000);
  });
  it("requires reopened verified receipts before a completion can be credited",()=>{
    const item={...work(A,"achilles:cycle/001"),previous:{
      operationKey:"achilles:cycle/001",sourceSha256:H,result:"verified-success" as const,
      attempts:1,round:1,observedAtMs:1000,receiptSha256:R,receiptReadbackVerified:false,
    }};
    const p=planOverlappingGrexRound([item],5000,2);
    expect(p.completed).toHaveLength(0);
    expect(p.deferred[0].reason).toBe("RECEIPT_READBACK_REQUIRED");
  });
  it("does not retry native work without its fresh scoped lease or bypass STOP",()=>{
    const p=planOverlappingGrexRound([
      {...work(A,"achilles:native/001"),candidate:{...work(A,"x").candidate,kind:"native-work"}},
      {...work(L,"load:read/001"),candidate:{...work(L,"x").candidate,ownerStop:true}},
      work(N,"neo:read/001"),
    ],5000,2);
    expect(p.slots.map(x=>x.objectId)).toEqual([N]);
    expect(p.deferred.map(x=>x.reason)).toEqual(["NATIVE_GRANT_OR_LEASE_MISSING","OWNER_STOP"]);
  });
  it("caps retry budget and allows recovery only in a later round",()=>{
    expect(nextRetryAt(1,1000)).toBe(31000);
    expect(nextRetryAt(2,1000)).toBe(61000);
    expect(nextRetryAt(3,1000)).toBeNull();
    const exhausted={...work(L,"load:cycle/001"),previous:{
      operationKey:"load:cycle/001",sourceSha256:H,result:"retryable-failure" as const,
      attempts:3,round:3,observedAtMs:1000,
    }};
    expect(planOverlappingGrexRound([exhausted],100000,4).deferred[0].reason).toBe("RETRY_LIMIT_REACHED");
  });
  it("plans no execution and respects per-wave parallelism and source lineage",()=>{
    const p=planOverlappingGrexRound([work(A,"a:001"),work(L,"l:001"),work(N,"n:001")],5000,1,2);
    expect(p.slots).toHaveLength(2);
    expect(p.deferred[0].reason).toBe("NEXT_BOUNDED_WAVE");
    expect(p.runtimeDispatched).toBe(false);
    expect(p.newQueueCreated).toBe(false);
  });
});