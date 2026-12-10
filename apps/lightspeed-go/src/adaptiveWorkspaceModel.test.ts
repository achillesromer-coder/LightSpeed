import { describe, expect, it } from "vitest";
import { DEFAULT_ADAPTIVE_INPUT, existingShellWorkspace, selectAdaptivePlan } from "./adaptiveWorkspaceModel";

describe("FileSpace adaptive view selection", () => {
  it("starts with one uncluttered tree and no privileged data", () => {
    const p = selectAdaptivePlan(DEFAULT_ADAPTIVE_INPUT);
    expect(p.primary).toBe("filespace-tree");
    expect(p.secondary).toEqual([]);
    expect(p.layout).toBe("single-view");
    expect(p.evidenceCeiling).toBe("metadata-only");
    expect(p.canonicalMutation).toBe(false);
  });
  it("routes a source-grounded geographic request into a map only when verified", () => {
    const input = { ...DEFAULT_ADAPTIVE_INPUT, family: "Eco" as const, mode: "ecology" as const, intent: "show habitat map" };
    expect(selectAdaptivePlan(input).primary).toBe("filespace-tree");
    expect(selectAdaptivePlan(input).gate).toContain("Spatial evidence");
    const yes = selectAdaptivePlan({ ...input, spatialSourceVerified: true });
    expect(yes.primary).toBe("map-spatial");
    expect(yes.palette).toBe("forest");
  });
  it("does not hallucinate first-person or 3D geometry", () => {
    const p = selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, mode: "engineer", intent: "first-person 3D warehouse" });
    expect(p.primary).toBe("filespace-tree");
    expect(p.gate).toContain("No accepted 3D");
    expect(selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, intent: "3D twin", twinSourceVerified: true }).primary).toBe("twin-3d");
  });
  it("requires typed edges before showing a relationship graph", () => {
    expect(selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, intent: "dependency graph" }).primary).toBe("filespace-tree");
    expect(selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, intent: "dependency graph", topologyVerified: true }).primary).toBe("topology-graph");
  });
  it("does not grant runtime or publication power through preferences", () => {
    const x = selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, mode: "runtime" });
    expect(x.primary).toBe("hybrid-canonical-cells");
    expect(x.gate).toContain("authentication");
    const y = selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, mode: "publish", authorised: true });
    expect(y.primary).toBe("evidence-claim");
    expect(y.gate).toContain("not been approved");
  });
  it("progressively discloses at most proof plus history, never permanent panes", () => {
    expect(selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, depth: "inspect" }).secondary).toEqual([]);
    expect(selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, depth: "proof" }).secondary).toEqual(["evidence-claim"]);
    expect(selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, depth: "proof", authorised: true }).secondary).toEqual(["evidence-claim", "timeline-dbr"]);
  });
  it("uses unchanged host workspaces rather than a second renderer or runtime", () => {
    expect(existingShellWorkspace("filespace-tree")).toBe("objects");
    expect(existingShellWorkspace("network-runtime")).toBe("system");
    expect(existingShellWorkspace("evidence-claim")).toBe("sources");
  });
  it("keeps family mode separate from authorisation", () => {
    const x = selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, family: "Cognigrex", authorised: false });
    const y = selectAdaptivePlan({ ...DEFAULT_ADAPTIVE_INPUT, family: "Cognigrex", authorised: true });
    expect(x.sourceRoot).toEqual(y.sourceRoot);
    expect(x.palette).toBe("azure");
    expect(x.evidenceCeiling).not.toBe(y.evidenceCeiling);
  });
});
