/**
 * Source-qualified shared-environment continuity over independent CGX objects.
 * The existing CGX crosswalk and each owning object's DBR remain authoritative.
 * These pure functions plan projections only: no worker, scheduler, queue, wallet,
 * room claim, authority grant, publication, or new persistence layer is created.
 */
import {planOverlappingGrexRound, type RoundPlan, type RoundWork} from "./cgxOverlappingRounds";

export const SHARED_CONTINUITY_SCHEMA = "cgx.shared.continuity.projection/1" as const;
export const DESPORTE_OBJECT_ID = "cgx:local:4005d9ba269169d77ea66b3e" as const;
const ID=/^cgx:(?:local|root|domain|phase-a):[a-zA-Z0-9._-]{1,96}$/;
const SHA=/^[a-f0-9]{64}$/;
const MIN_DAY_MS=24*60*60*1000;
type Sha256=string;

export interface SharedEdgeEvidence {
  /** Existing owning DBR, not a copy of the shared observation. */
  readonly environmentId:string;
  readonly ownerObjectId:string;
  readonly peerObjectId:string;
  readonly receiptSha256:Sha256;
  readonly sourceRevisionSha256:Sha256;
  readonly observedAtMs:number;
  readonly receiptReadbackVerified:boolean;
  readonly crosswalkAdmissionVerified:boolean;
  readonly ownerScopeCurrent:boolean;
  readonly peerScopeCurrent:boolean;
}
export interface SharedReceiptReference {
  readonly environmentId:string;
  readonly ownerObjectId:string;
  readonly peerObjectId:string;
  readonly receiptRef:string;
  readonly sourceRevisionSha256:string;
  readonly observedAtMs:number;
}
export interface GrexContinuityEvidence {
  readonly objectId:string;
  readonly identityVerified:boolean;
  readonly ownerStop:boolean;
  readonly nativeGrantCurrent:boolean;
  readonly nativeLeaseCurrent:boolean;
  readonly lastNativeReceiptMs:number|null;
  /** At least one independently verified native operational DBR in each hour. */
  readonly verifiedOperationalHours:readonly number[];
  readonly independentlyReopenedNativeReceipts:number;
  readonly unresolvedCriticalFailures:number;
}
export interface SharedEnvironmentEvidence {
  readonly environmentId:string;
  readonly members:readonly GrexContinuityEvidence[];
  readonly edges:readonly SharedEdgeEvidence[];
  readonly requiresDeSporte:boolean;
  readonly deSporteIdentityVerified:boolean;
  readonly deSporteHeartbeatReadbackVerified:boolean;
  readonly deSporteResidentClaimsVerified:boolean;
  readonly externalReadRequested:boolean;
  readonly externalReadPermissionVerified:boolean;
  /** Independently verified source equivalence, not an intake scan count. */
  readonly semanticContentEquivalenceVerified:boolean;
  readonly nativeBacklogVerifiedEmpty:boolean;
  readonly rollbackReadbackVerified:boolean;
}
export interface SharedContinuityProjection {
  readonly schema:typeof SHARED_CONTINUITY_SCHEMA;
  readonly state:"REVIEW_PROJECTION_ONLY";
  readonly environmentId:string;
  readonly round:RoundPlan;
  readonly sharedReferences:readonly SharedReceiptReference[];
  readonly heldEdges:readonly {ownerObjectId:string;peerObjectId:string;reason:string}[];
  readonly independentlyEligible:readonly string[];
  readonly heldMembers:readonly {objectId:string;reason:string}[];
  readonly prestige:{
    readonly state:"EVIDENCE_READY_FOR_OWNER_REVIEW"|"HOLD";
    readonly blockers:readonly string[];
  };
  readonly externalReadReleased:false;
  readonly nativeDispatched:false;
  readonly newSharedQueueCreated:false;
  readonly sourcesReplayed:false;
}
const validTime=(n:number):boolean=>Number.isSafeInteger(n)&&n>=0;
/**
 * Eligible only if the object has operational DBR readbacks covering the last
 * 24 complete hourly bins, not merely a first and last receipt 24h apart.
 * GUIOS does not issue any mint or prestige action.
 */
export function hasFullOperationalDay(member:GrexContinuityEvidence,nowMs:number):boolean {
  if(!validTime(nowMs)||member.lastNativeReceiptMs===null||!validTime(member.lastNativeReceiptMs)
     || member.lastNativeReceiptMs>nowMs||nowMs-member.lastNativeReceiptMs>60*60*1000
     ||member.independentlyReopenedNativeReceipts<24)return false;
  const currentHour=Math.floor(nowMs/3600000);
  const hours=new Set(member.verifiedOperationalHours.filter(validTime));
  // Require 24 *completed* hourly buckets, not just 24 observations over 23h.
  for(let age=1;age<=24;age++) if(!hours.has(currentHour-age)) return false;
  return true;
}
export function planSharedContinuity(
  evidence:SharedEnvironmentEvidence,
  operations:readonly RoundWork[],
  nowMs:number,
  roundNumber:number,
  maxConcurrent=2,
):SharedContinuityProjection {
  const round=planOverlappingGrexRound(operations,nowMs,roundNumber,maxConcurrent);
  const blockers:string[]=[];
  const memberHolds:{objectId:string;reason:string}[]=[];
  const eligible:string[]=[];
  const refs:SharedReceiptReference[]=[];
  const heldEdges:{ownerObjectId:string;peerObjectId:string;reason:string}[]=[];
  const validEnv=ID.test(evidence.environmentId);
  if(!validEnv)blockers.push("ENVIRONMENT_ID_UNVERIFIED");
  const ids=new Set<string>();
  for(const m of evidence.members){
    let reason="";
    if(!ID.test(m.objectId)||ids.has(m.objectId)) reason="INVALID_OR_DUPLICATE_MEMBER";
    else if(m.ownerStop) reason="OWNER_STOP";
    else if(!m.identityVerified) reason="MEMBER_IDENTITY_UNVERIFIED";
    ids.add(m.objectId);
    if(reason)memberHolds.push({objectId:m.objectId,reason});
    else eligible.push(m.objectId);
    if(!hasFullOperationalDay(m,nowMs))blockers.push("OPERATIONAL_DAY_NOT_VERIFIED:"+m.objectId);
    if(!m.nativeGrantCurrent||!m.nativeLeaseCurrent)
      blockers.push("NATIVE_GRANT_OR_LEASE_MISSING:"+m.objectId);
    if(m.unresolvedCriticalFailures!==0)
      blockers.push("CRITICAL_FAILURES_UNRESOLVED:"+m.objectId);
    if(reason)blockers.push(reason+":"+m.objectId);
  }
  if(evidence.members.length===0)blockers.push("NO_ADMITTED_MEMBERS");
  const keys=new Set<string>();
  for(const edge of evidence.edges){
    let reason="";
    const key=edge.ownerObjectId+":"+edge.peerObjectId+":"+edge.receiptSha256;
    if(!validEnv||edge.environmentId!==evidence.environmentId)reason="EDGE_ENVIRONMENT_MISMATCH";
    else if(!ids.has(edge.ownerObjectId)||!ids.has(edge.peerObjectId)
       ||edge.ownerObjectId===edge.peerObjectId)reason="UNKNOWN_OR_SELF_PEER";
    else if(!SHA.test(edge.receiptSha256)||!SHA.test(edge.sourceRevisionSha256)
       ||!validTime(edge.observedAtMs)||edge.observedAtMs>nowMs)reason="UNQUALIFIED_SOURCE_OR_TIME";
    else if(!edge.receiptReadbackVerified||!edge.crosswalkAdmissionVerified)
      reason="NATIVE_DBR_OR_CROSSWALK_NOT_VERIFIED";
    else if(!edge.ownerScopeCurrent||!edge.peerScopeCurrent)
      reason="EDGE_AUTHORITY_NOT_CURRENT";
    else if(keys.has(key))reason="DUPLICATE_SHARED_RECEIPT";
    if(reason){
      heldEdges.push({ownerObjectId:edge.ownerObjectId,peerObjectId:edge.peerObjectId,reason});
      continue;
    }
    keys.add(key);
    refs.push({
      environmentId:edge.environmentId,ownerObjectId:edge.ownerObjectId,
      peerObjectId:edge.peerObjectId,receiptRef:"dbr-sha256:"+edge.receiptSha256,
      sourceRevisionSha256:edge.sourceRevisionSha256,observedAtMs:edge.observedAtMs,
    });
  }
  if(refs.length===0&&evidence.members.length>1)blockers.push("NO_VERIFIED_SHARED_EDGE");
  if(heldEdges.length>0)blockers.push("SHARED_EDGE_RECONCILIATION_OPEN");
  if(evidence.requiresDeSporte){
    if(evidence.environmentId!==DESPORTE_OBJECT_ID||!evidence.deSporteIdentityVerified)
      blockers.push("DESPORTE_IDENTITY_NOT_VERIFIED");
    if(!evidence.deSporteHeartbeatReadbackVerified)
      blockers.push("DESPORTE_HEARTBEAT_NOT_VERIFIED");
    if(!evidence.deSporteResidentClaimsVerified)
      blockers.push("DESPORTE_ROOM_CLAIMS_NOT_ATTESTED");
  }
  if(evidence.externalReadRequested&&!evidence.externalReadPermissionVerified)
    blockers.push("EXTERNAL_READ_PERMISSION_MISSING");
  if(!evidence.semanticContentEquivalenceVerified)
    blockers.push("SOURCE_CONTENT_EQUIVALENCE_UNVERIFIED");
  if(!evidence.nativeBacklogVerifiedEmpty)
    blockers.push("NATIVE_BACKLOG_NOT_RECONCILED");
  if(!evidence.rollbackReadbackVerified)
    blockers.push("ROLLBACK_READBACK_UNVERIFIED");
  if(round.slots.length>0 || round.deferred.some(d=>d.reason!=="CADENCE_NOT_DUE"))
    blockers.push("OPERATIONS_OR_RECOVERIES_PENDING");
  // Even when the evidence is sufficient, a separate owner-approved mint
  // and immutable DBR receipt are required; this projection performs neither.
  return {
    schema:SHARED_CONTINUITY_SCHEMA,state:"REVIEW_PROJECTION_ONLY",
    environmentId:evidence.environmentId,round,
    sharedReferences:refs,heldEdges,independentlyEligible:eligible,heldMembers:memberHolds,
    prestige:{
      state:blockers.length?"HOLD":"EVIDENCE_READY_FOR_OWNER_REVIEW",
      blockers:[...new Set(blockers)],
    },
    externalReadReleased:false,nativeDispatched:false,newSharedQueueCreated:false,
    sourcesReplayed:false,
  };
}
