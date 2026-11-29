import { describe, expect, it } from "vitest";
import {
  COMMAND_SCHEMA,
  createDesktopPresenceProbe,
  desktopPresence,
  type DesktopStatus,
  type DesktopPresence,
  createCommandEnvelope,
  nodeExchangePresentation,
  objectContextApiPath,
  sourceReviewApiPath,
  projectFileApiPath,
  remoteAccessPresentation,
  resolveDesktopOrigin,
  resultReceiptApiPath,
  reviewDecisionOutcomeMessage,
  routeInstruction,
} from "./desktopBridge";

const authorityContract = {
  canonical_gate_id: "gate-soft-launch",
  owner_decision_ref: "owner-decision-1",
  core_acceptance_ref: "core-acceptance-1",
  approval_or_hold_state: "operator_approved",
  authorised_scope: "all floors; private local review queue",
  prohibited_scope: "public publish; destructive filesystem operations",
};

describe("LS GO desktop command routing", () => {
  it("keeps the same-machine Desktop bridge as the default", () => {
    expect(resolveDesktopOrigin()).toBe("http://127.0.0.1:8765");
  });

  it("accepts a credential-free HTTPS private relay origin", () => {
    expect(resolveDesktopOrigin("  https://desktop.example.test  ")).toBe(
      "https://desktop.example.test",
    );
  });

  it("rejects insecure or credential-bearing remote origins", () => {
    expect(() => resolveDesktopOrigin("http://desktop.example.test")).toThrow(
      "Remote LightSpeed Desktop origins must use HTTPS",
    );
    expect(() => resolveDesktopOrigin("https://owner:secret@desktop.example.test")).toThrow(
      "must not contain credentials",
    );
    expect(() => resolveDesktopOrigin("https://desktop.example.test/api")).toThrow(
      "must not contain a path",
    );
  });

  it("does not present relay configuration as verified remote operation", () => {
    expect(remoteAccessPresentation({ state: "local_only" })).toEqual({
      label: "Local only",
      detail: "No private HTTPS relay origin is configured.",
    });
    expect(remoteAccessPresentation({ state: "credential_gate" }).label).toBe(
      "Credential held",
    );
    expect(remoteAccessPresentation({
      state: "ready_for_private_relay_verification",
      off_device_verified: false,
    }).label).toBe("Verify off-device");
  });

  it("keeps verified carriers distinct from peer compute", () => {
    const view = nodeExchangePresentation({
      node_id: "bouwerbase",
      transport: {
        mode: "content_addressed_verified_readback",
        verified_carriers: ["E-volume"],
        peer_transport_verified: false,
      },
      compute: {
        local_ready: true,
        peer_nodes: [],
        peer_compute_verified: false,
        lease_required: true,
        heavy_execution_default: false,
      },
      claim_boundary: "Carrier readback is not peer compute.",
      authority_transfer: false,
      canonical_promotion_authorized: false,
    });
    expect(view.transfer).toContain("Carrier readback verified");
    expect(view.transfer).toContain("peer transport unproven");
    expect(view.compute).toBe("Local compute ready · peer compute unproven");
    expect(view.boundary).toBe("Carrier readback is not peer compute.");
  });

  it("routes implementation work to Smith", () => {
    expect(routeInstruction("Update the Git branch, run the build and return a commit receipt")).toBe("Smith");
  });

  it("routes evidence work to Oracle", () => {
    expect(routeInstruction("Read the Drive workbook and reconcile the source evidence")).toBe("Oracle");
  });

  it("retains Achilles oversight in every envelope", () => {
    const command = createCommandEnvelope({
      instruction: "Prepare a reviewed mission architecture update",
      priority: "high",
      executionMode: "review",
      authorityContract,
    });
    expect(command.schema_version).toBe(COMMAND_SCHEMA);
    expect(command.oversight_floor).toBe("Achilles");
    expect(command.proof_required).toBe(true);
    expect(command.public_safe).toBe(true);
    expect(command.action_type).toBe("cognigrex_workflow");
    expect(command.target_floor).toBe("Architect");
    expect(command.canonical_gate_id).toBe("gate-soft-launch");
    expect(command.requested_scope).toBe("Architect private local review queue");
  });

  it("fails closed when the Desktop authority contract is unavailable", () => {
    expect(() => createCommandEnvelope({ instruction: "Run a bounded health check" })).toThrow(
      "Desktop authority contract is not available",
    );
  });

  it("encodes current object-context lookup without creating a second registry route", () => {
    expect(objectContextApiPath("M1 Elevated Bypass", "romer")).toBe(
      "/api/v1/object-context/M1%20Elevated%20Bypass?domain=romer",
    );
    expect(() => objectContextApiPath("   " )).toThrow("object query is required");
  });

  it("binds owner source reviews to existing object-context route", () => {
    const sha="a".repeat(64), other="b".repeat(64);
    expect(sourceReviewApiPath("twin")).toBe("/api/v1/object-context/index?review_mode=twin-index");
    const binding={mode:"twin" as const,occurrence_id:"intersol",task_id:"CGX-OBJ-004",
      index_sha256:sha,occurrence_sha256:other,source_sha256:null};
    expect(sourceReviewApiPath("twin",binding)).toBe("/api/v1/object-context/intersol?review_mode=twin&task_id=CGX-OBJ-004&expected_index_sha256="+sha+"&expected_occurrence_sha256="+other);
    expect(()=>sourceReviewApiPath("atlas",binding)).toThrow();
    expect(()=>sourceReviewApiPath("twin",{...binding,occurrence_id:"../intersol"})).toThrow();
    expect(()=>sourceReviewApiPath("twin",{...binding,index_sha256:"bad"})).toThrow();
  });

  it("encodes project file routes segment-by-segment", () => {
    expect(projectFileApiPath("project alpha", "results/a file.json")).toBe(
      "/api/v1/projects/project%20alpha/files/results/a%20file.json",
    );
  });

  it("encodes a result identity as one fixed route segment", () => {
    expect(resultReceiptApiPath()).toBe("/api/v1/results");
    expect(resultReceiptApiPath("LSGO RESULT/held")).toBe(
      "/api/v1/results/LSGO%20RESULT%2Fheld",
    );
  });

  it("binds FileSpace preview to its selected metadata revision", () => {
    const sha = "a".repeat(64);
    expect(projectFileApiPath("project","nested/read me.txt",sha)).toBe("/api/v1/projects/project/files/nested/read%20me.txt?expected_metadata_revision="+sha);
    expect(() => projectFileApiPath("project","file","bad")).toThrow();
  });

  it("binds receipt retrieval to its selected SHA-256", () => {
    const sha = "a".repeat(64);
    expect(resultReceiptApiPath("receipt", sha)).toBe("/api/v1/results/receipt?expected_sha256=" + sha);
    expect(() => resultReceiptApiPath("receipt", "bad")).toThrow();
    expect(() => resultReceiptApiPath(undefined, sha)).toThrow();
  });

  it("distinguishes local outbox staging from an owner-approved Drive write", () => {
    const pending = reviewDecisionOutcomeMessage("review-1", "approve", {
      accepted: true,
      receipt: { drive_writeback_mode: "local_outbox_pending_drive_sync" },
    });
    const drive = reviewDecisionOutcomeMessage("review-2", "hold", {
      accepted: true,
      receipt: { drive_writeback_mode: "owner_approved_exact_drive_target" },
    });
    expect(pending).toContain("Local outbox receipt staged; Drive sync remains pending");
    expect(pending).not.toContain("Drive decision receipt written");
    expect(drive).toContain("Owner-approved Drive decision receipt written");
  });
});

describe("rolling desktop presence", () => {
  const now = Date.parse("2026-11-29T01:00:00Z");
  const fresh = {ok:true,time_utc:"2026-11-29T01:00:00Z"};
  it("requires fresh host time and never asserts authority", () => {
    expect(desktopPresence(fresh,now).state).toBe("observed");
    expect(desktopPresence(fresh,now).detail).toContain("authority separate");
    expect(desktopPresence({ok:true},now).state).toBe("stale");
    expect(desktopPresence(fresh,now+121000).state).toBe("stale");
    expect(desktopPresence({...fresh,ok:false},now).state).toBe("degraded");
  });
  it("serializes requests and discards late replies after suspension", async () => {
    let resolve!: (value: DesktopStatus)=>void;
    let calls=0; const seen: DesktopPresence[]=[];
    const probe=createDesktopPresenceProbe(()=>{calls++;return new Promise<DesktopStatus>(r=>{resolve=r;});},x=>seen.push(x),()=>now);
    const pending=probe.poll(); await probe.poll();
    expect(calls).toBe(1);probe.invalidate();resolve(fresh);await pending;
    expect(seen.map(x=>x.state)).toEqual(["stale"]);
    const next=probe.poll();resolve(fresh);await next;
    expect(seen.map(x=>x.state)).toEqual(["stale","observed"]);
  });
  it("marks failed read unavailable without replay",async()=>{
    const seen:DesktopPresence[]=[];
    const probe=createDesktopPresenceProbe(async()=>{throw Error("offline");},x=>seen.push(x),()=>now);
    await probe.poll();expect(seen[0].state).toBe("unavailable");expect(seen[0].detail).toContain("no work replayed");
  });
});
