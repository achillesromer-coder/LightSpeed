/**
 * An overlapping-wave decision lens over the existing object-local activation
 * planner. This file creates NO timer, queue, runtime, worker, ownership transfer
 * or DBR. Callers must read native receipts and authority afresh every wave.
 */
import { planGrexActivationGroup, type GrexActivationCandidate, type GrexActivationKind } from "./cgxHydrationPolicy";

export type RoundResult =
  | "verified-success"
  | "retryable-failure"
  | "terminal-failure"
  | "in-flight"
  | "unknown";
export type RoundAttempt = {
  /** This identifier must be stable for this exact source and operation. */
  operationKey: string;
  sourceSha256: string;
  result: RoundResult;
  attempts: number;
  round: number;
  observedAtMs: number;
  /** An independently reopened native receipt, not an invented UI status. */
  receiptSha256?: string | null;
  receiptReadbackVerified?: boolean;
};
export type RoundWork = {
  candidate: GrexActivationCandidate;
  operationKey: string;
  sourceSha256: string;
  /** Object-local cadence controls when a new operation is due. */
  notBeforeMs: number;
  previous?: RoundAttempt | null;
};
export type RoundSlot = {
  objectId: string;
  capability: string;
  kind: GrexActivationKind;
  operationKey: string;
  sourceSha256: string;
  nextAttempt: number;
};
export type RoundDeferred = {
  objectId: string;
  operationKey: string;
  reason: string;
  retryAfterMs: number | null;
};
export type RoundPlan = {
  schema: "cgx.overlapping.object-round/1";
  state: "REVIEW_PLAN_ONLY";
  round: number;
  slots: readonly RoundSlot[];
  deferred: readonly RoundDeferred[];
  completed: readonly {objectId: string; operationKey: string; receiptSha256: string}[];
  newQueueCreated: false;
  runtimeDispatched: false;
  sourceReplayed: false;
};
const SHA = /^[0-9a-f]{64}$/;
const KEY = /^[a-zA-Z0-9_.:@/-]{1,160}$/;
const maxRetryCount = 3;
/** Exponential cooldown after a verified transient failure: 30s, 60s, 120s. */
export function nextRetryAt(attempts: number, lastEventAtMs: number): number | null {
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts >= maxRetryCount ||
    !Number.isSafeInteger(lastEventAtMs) || lastEventAtMs < 0) return null;
  return lastEventAtMs + Math.min(300000, 30000 * 2 ** (attempts - 1));
}
/**
 * Failed siblings return only on a later wave and when backoff expires.
 * Already successful *operations* are not replayed. A successful Grex can
 * run its next distinct source-bound operation independently of sibling failures.
 *
 * This is deliberately not an event store: state comes from each object's
 * signed native receipt ledger and existing canonical crosswalk.
 */
export function planOverlappingGrexRound(
  items: readonly RoundWork[],
  nowMs: number,
  round: number,
  maxConcurrent = 2,
): RoundPlan {
  const slots: RoundSlot[] = [];
  const deferred: RoundDeferred[] = [];
  const completed: {objectId: string; operationKey: string; receiptSha256: string}[] = [];
  const limit = Number.isInteger(maxConcurrent) && maxConcurrent > 0 ? Math.min(maxConcurrent, 4) : 0;
  const validClock = Number.isSafeInteger(nowMs) && nowMs >= 0 &&
    Number.isSafeInteger(round) && round >= 1;
  const seen = new Set<string>();
  for (const item of items.slice(0, 128)) {
    const id = item.candidate.objectId;
    const defer = (reason: string, retryAfterMs: number | null = null): void => {
      deferred.push({objectId:id,operationKey:item.operationKey,reason,retryAfterMs});
    };
    if (!validClock || !KEY.test(item.operationKey) || !SHA.test(item.sourceSha256) ||
      !Number.isSafeInteger(item.notBeforeMs) || item.notBeforeMs < 0) {
      defer("INVALID_SOURCE_OR_ROUND");
      continue;
    }
    // A sibling never consumes two simultaneous slots; no duplicate replay.
    if (seen.has(id)) {defer("SAME_GREX_ALREADY_CONSIDERED");continue;}
    seen.add(id);
    // The original eligibility planner remains the only authority gate here.
    const gate = planGrexActivationGroup([item.candidate],1);
    if (!gate.slots.length) {defer(gate.held[0]?.reason || "GATE_HOLD");continue;}
    const last = item.previous;
    if (last) {
      if (last.operationKey !== item.operationKey || last.sourceSha256 !== item.sourceSha256 ||
        !Number.isSafeInteger(last.attempts) || last.attempts < 1 ||
        !Number.isSafeInteger(last.round) || last.round < 1 || last.round > round ||
        !Number.isSafeInteger(last.observedAtMs) || last.observedAtMs < 0 ||
        last.observedAtMs > nowMs) {defer("ATTEMPT_LINEAGE_MISMATCH");continue;}
      if (last.result === "verified-success") {
        if (last.receiptReadbackVerified === true && SHA.test(last.receiptSha256 ?? "")) {
          completed.push({objectId:id,operationKey:item.operationKey,receiptSha256:last.receiptSha256!});
        } else defer("RECEIPT_READBACK_REQUIRED");
        continue;
      }
      if (last.result === "terminal-failure") {defer("TERMINAL_FAILURE_REVIEW");continue;}
      if (last.result === "in-flight" || last.result === "unknown") {
        defer("IN_FLIGHT_OR_UNKNOWN_RECONCILE_FIRST"); continue;
      }
      if (last.result !== "retryable-failure") {defer("UNKNOWN_OUTCOME");continue;}
      if (last.attempts >= maxRetryCount) {defer("RETRY_LIMIT_REACHED");continue;}
      if (last.round >= round) {defer("RETRY_NEXT_ROUND");continue;}
      const retryAt = nextRetryAt(last.attempts,last.observedAtMs);
      if (retryAt === null) {defer("INVALID_RETRY_TIME");continue;}
      if (nowMs < retryAt || nowMs < item.notBeforeMs) {
        defer("COOLDOWN",Math.max(retryAt,item.notBeforeMs));continue;
      }
    } else if (nowMs < item.notBeforeMs) {
      defer("CADENCE_NOT_DUE",item.notBeforeMs);continue;
    }
    if (slots.length >= limit) {defer("NEXT_BOUNDED_WAVE");continue;}
    slots.push({
      objectId:id,capability:item.candidate.capability,kind:item.candidate.kind,
      operationKey:item.operationKey,sourceSha256:item.sourceSha256,
      nextAttempt:(last?.attempts ?? 0)+1,
    });
  }
  return {
    schema:"cgx.overlapping.object-round/1",state:"REVIEW_PLAN_ONLY",round,
    slots,deferred,completed,
    newQueueCreated:false,runtimeDispatched:false,sourceReplayed:false,
  };
}
