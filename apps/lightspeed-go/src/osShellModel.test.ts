import { describe, expect, it } from "vitest";
import {
  AGENT_ROLES,
  inferWorkflowStage,
  normalizeShellView,
  routeOperationalFloor,
  shellViewFromSearch,
  WORKFLOW_STAGES,
  UNISPACE_FACETS,
  resolveUniSpaceFacet,
  initialShellPanels,
  toggleShellPanel,
} from "./osShellModel";

describe("Cognigrex OS shell model", () => {
  it("keeps Neo as operational head and Achilles as governance", () => {
    expect(AGENT_ROLES[0]?.floor).toBe("Neo");
    expect(AGENT_ROLES[AGENT_ROLES.length - 1]?.floor).toBe("Achilles");
  });

  it("preserves the complete intake-to-release workflow", () => {
    expect(WORKFLOW_STAGES.map((stage) => stage.id)).toEqual([
      "intake",
      "analyse",
      "route",
      "workshop",
      "proof",
      "consolidate",
      "release",
    ]);
  });

  it("maps blank and unknown operational work to Neo while preserving explicit governance", () => {
    expect(routeOperationalFloor("")).toBe("Neo");
    expect(routeOperationalFloor("coordinate this bounded work")).toBe("Neo");
    expect(routeOperationalFloor("prepare dinner notes")).toBe("Neo");
    expect(routeOperationalFloor("audit the evidence conflict")).toBe("Morpheus");
    expect(routeOperationalFloor("send this to the Achilles governance gate")).toBe("Achilles");
  });

  it("infers workflow stage without elevating release state", () => {
    expect(inferWorkflowStage("reconcile these source files")).toBe("analyse");
    expect(inferWorkflowStage("run the model and generate a mesh")).toBe("workshop");
    expect(inferWorkflowStage("verify provenance and claims")).toBe("proof");
    expect(inferWorkflowStage("consolidate accepted deltas into canon")).toBe("consolidate");
    expect(inferWorkflowStage("prepare a public-ready export")).toBe("release");
  });

  it("fails safely to the command workspace", () => {
    expect(normalizeShellView("objects")).toBe("objects");
    expect(normalizeShellView("not-a-view")).toBe("command");
    expect(normalizeShellView(null)).toBe("command");
  });

  it("opens a bounded workspace requested by a compatibility URL", () => {
    expect(shellViewFromSearch("?view=system", "activity")).toBe("system");
    expect(shellViewFromSearch("view=not-a-view", "activity")).toBe("command");
    expect(shellViewFromSearch("", "filespace")).toBe("filespace");
    expect(shellViewFromSearch("?view=filespace", "activity")).toBe("filespace");
    expect(shellViewFromSearch("", "activity")).toBe("activity");
  });

  it("resolves seven UI contexts to existing views, never to privileged authority", () => {
    expect(UNISPACE_FACETS.map(({ id }) => id)).toEqual([
      "profilespace", "filespace", "dataspace", "socialspace",
      "printspace", "intelligencespace", "systemspace",
    ]);
    expect(resolveUniSpaceFacet("filespace")?.view).toBe("filespace");
    for (const facet of UNISPACE_FACETS) {
      expect(["command", "activity", "objects", "system", "sources", "filespace"]).toContain(facet.view);
      expect(facet.status).toBe("projection-only");
      expect(resolveUniSpaceFacet(facet.id)).toBe(facet);
    }
    expect(resolveUniSpaceFacet("mintspace")).toBeUndefined();
    expect(resolveUniSpaceFacet(null)).toBeUndefined();
  });
});

describe("converged shell presentation", () => {
  it("keeps navigation and inspector independently retractable", () => {
    const start = initialShellPanels(true);
    const left = toggleShellPanel(start, "navigation");
    expect(left).toEqual({navigation:false, inspector:true});
    expect(toggleShellPanel(left, "inspector")).toEqual({navigation:false, inspector:false});
    expect(start).toEqual({navigation:true, inspector:true});
    expect(toggleShellPanel(left, "navigation")).toEqual(start);
  });
  it("starts compact on narrow screens without changing the six existing views", () => {
    expect(initialShellPanels(false)).toEqual({navigation:false, inspector:false});
    expect(normalizeShellView("filespace")).toBe("filespace");
    expect(normalizeShellView("activity")).toBe("activity");
  });
});
