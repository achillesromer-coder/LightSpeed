/**
 * CGX adaptive workspace: one semantic state, one primary view, progressive detail.
 * Source contracts: cgx/domain_templates/view_selection_policy.json,
 * semantic_view_lens_registry.json, work_modes.json, layout_convergence_contract.md.
 * This is a UI projection, not new object identity, approval or execution authority.
 */
export const CGX_ADAPTIVE_SCHEMA = "CGX-ADAPTIVE-WORKSPACE/0.1" as const;

export const FAMILIES = ["FileSpace", "Cognigrex", "UniSpace", "LOAD", "LightSpeed", "CCC", "Romer", "Eco"] as const;
export type Family = (typeof FAMILIES)[number];
export const MODES = ["browse", "operate", "engineer", "ecology", "validate", "runtime", "audit", "publish", "mobile_quicklook"] as const;
export type Mode = (typeof MODES)[number];
export const DEPTHS = ["overview", "inspect", "proof"] as const;
export type Depth = (typeof DEPTHS)[number];
export type Lens = "filespace-tree" | "topology-graph" | "hybrid-canonical-cells" |
  "active-object-inspector" | "evidence-claim" | "timeline-dbr" |
  "map-spatial" | "twin-3d" | "network-runtime" | "matrix" | "publication";

export interface AdaptiveInput {
  family: Family;
  mode: Mode;
  intent: string;
  depth: Depth;
  device: "desktop" | "mobile";
  authorised: boolean;
  spatialSourceVerified: boolean;
  twinSourceVerified: boolean;
  topologyVerified: boolean;
  publishApproved: boolean;
}
export interface AdaptivePlan {
  schema: typeof CGX_ADAPTIVE_SCHEMA;
  family: Family;
  mode: Mode;
  primary: Lens;
  secondary: Lens[];
  depth: Depth;
  palette: string;
  layout: "single-view" | "single-view-plus-inspector";
  evidenceCeiling: "metadata-only" | "authorised-source-view";
  gate: string | null;
  sourceRoot: string;
  canonicalMutation: false;
}
export const DEFAULT_ADAPTIVE_INPUT: AdaptiveInput = {
  family: "FileSpace", mode: "browse", intent: "", depth: "overview",
  device: "desktop", authorised: false, spatialSourceVerified: false,
  twinSourceVerified: false, topologyVerified: false, publishApproved: false,
};

const DEFAULT_LENS: Record<Mode, Lens> = {
  browse: "filespace-tree", operate: "hybrid-canonical-cells",
  engineer: "active-object-inspector", ecology: "map-spatial",
  validate: "evidence-claim", runtime: "network-runtime",
  audit: "evidence-claim", publish: "publication",
  mobile_quicklook: "hybrid-canonical-cells",
};
const FAMILY_PALETTES: Record<Family, string> = {
  FileSpace: "sea", Cognigrex: "azure", UniSpace: "indigo",
  LOAD: "amber", LightSpeed: "teal", CCC: "violet",
  Romer: "slate", Eco: "forest",
};

const requestedLens = (text: string): Lens | null => {
  // Only determine presentation, never mutate the source or select a tool.
  const s = text.toLowerCase().slice(0, 500);
  if (/\b(map|geograph|habitat|location|geospatial)\b/.test(s)) return "map-spatial";
  if (/\b(3d|first.person|spatial scene|walkthrough|digital twin|immersive)\b/.test(s)) return "twin-3d";
  if (/\b(graph|relationship|dependencies|connections|network map)\b/.test(s)) return "topology-graph";
  if (/\b(timeline|history|chronolog|receipt trail)\b/.test(s)) return "timeline-dbr";
  if (/\b(evidence|audit|proof|verify|validation)\b/.test(s)) return "evidence-claim";
  if (/\b(tree|folder|file list|directory|browse)\b/.test(s)) return "filespace-tree";
  if (/\b(runtime|agents running|heartbeat|live stack)\b/.test(s)) return "network-runtime";
  return null;
};

export const selectAdaptivePlan = (input: AdaptiveInput): AdaptivePlan => {
  const candidate = requestedLens(input.intent) ?? DEFAULT_LENS[input.mode];
  let primary: Lens = candidate;
  let gate: string | null = null;
  // Precedence: security/admission > task intent > domain/mode > device.
  if (!input.authorised && ["network-runtime", "active-object-inspector", "publication"].includes(primary)) {
    primary = "hybrid-canonical-cells";
    gate = "Owner authentication and source ACL required for detailed or operational views.";
  }
  if (candidate === "publication" && !input.publishApproved) {
    primary = "evidence-claim";
    gate = "Publication has not been approved; evidence review only.";
  }
  if (candidate === "map-spatial" && !input.spatialSourceVerified) {
    primary = "filespace-tree";
    gate = "Spatial evidence is not verified; a map must not invent positions.";
  }
  if (candidate === "twin-3d" && !input.twinSourceVerified) {
    primary = "filespace-tree";
    gate = "No accepted 3D twin for this scope; retain the source/file view.";
  }
  if (candidate === "topology-graph" && !input.topologyVerified) {
    primary = "filespace-tree";
    gate = "Typed topology has not been verified; relationships cannot be inferred.";
  }
  // One primary only. Proof and detail are opt-in, not a permanent wall of panels.
  const secondary: Lens[] = input.depth === "overview" ? []
    : input.depth === "inspect" ? ["active-object-inspector"]
    : ["evidence-claim", "timeline-dbr"];
  const safeSecondary = input.authorised ? secondary
    : secondary.filter((lens) => lens === "evidence-claim");
  return {
    schema: CGX_ADAPTIVE_SCHEMA, family: input.family, mode: input.mode,
    primary, secondary: safeSecondary,
    depth: input.depth, palette: FAMILY_PALETTES[input.family],
    layout: safeSecondary.length ? "single-view-plus-inspector" : "single-view",
    evidenceCeiling: input.authorised ? "authorised-source-view" : "metadata-only",
    gate, sourceRoot: input.family + ".cgx",
    canonicalMutation: false,
  };
};

export const existingShellWorkspace = (lens: Lens): "command" | "activity" | "objects" | "system" | "sources" => {
  if (["filespace-tree", "topology-graph", "active-object-inspector", "map-spatial", "twin-3d", "matrix"].includes(lens)) return "objects";
  if (["network-runtime", "hybrid-canonical-cells"].includes(lens)) return "system";
  if (["evidence-claim", "timeline-dbr", "publication"].includes(lens)) return "sources";
  return "command";
};
