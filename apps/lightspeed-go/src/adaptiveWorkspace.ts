import "./adaptiveWorkspace.css";
import {
  DEPTHS, DEFAULT_ADAPTIVE_INPUT, FAMILIES, MODES,
  existingShellWorkspace, selectAdaptivePlan,
  type AdaptiveInput, type Depth, type Family, type Mode,
} from "./adaptiveWorkspaceModel";

const KEY = "cgx-adaptive-workspace-local-preferences-v1";
const LABELS: Record<string, string> = {
  "filespace-tree": "FileSpace tree", "topology-graph": "Relationship graph",
  "hybrid-canonical-cells": "Operational overview",
  "active-object-inspector": "Object inspector",
  "evidence-claim": "Evidence and claims", "timeline-dbr": "Timeline and DBR",
  "map-spatial": "Geographic map", "twin-3d": "Spatial / first-person",
  "network-runtime": "Runtime network", matrix: "Matrix",
  publication: "Publication projection",
};
const DESCRIPTIONS: Record<string, string> = {
  "filespace-tree": "Browse canonical source identities, families and references. No duplicate folder authority.",
  "topology-graph": "Follow independently verified typed relationships between canonical objects.",
  "hybrid-canonical-cells": "Compact overview of accepted state and next review actions; expand when needed.",
  "active-object-inspector": "Focus one approved object, its evidence and surrounding relationships.",
  "evidence-claim": "Distinguish documented claims, source receipts, tests and unresolved Frontiers.",
  "timeline-dbr": "Trace version history and DBR ancestry without rewriting canonical sources.",
  "map-spatial": "Position verified geospatial objects in their source coordinate frames.",
  "twin-3d": "Traverse an admitted three-dimensional source/twin rather than synthesise false geometry.",
  "network-runtime": "Inspect existing LightSpeed node and job state with a separately verified consumer.",
  matrix: "Compare approved records along typed dimensions.",
  publication: "Generate only a reviewed and approved publication representation.",
};
const optionTags = (values: readonly string[]): string =>
  values.map((v) => `<option value="${v}">${v.replace(/_/g, " ")}</option>`).join("");

const readPrefs = (): Pick<AdaptiveInput, "family" | "mode" | "depth"> => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, unknown>;
    return {
      family: FAMILIES.includes(raw.family as Family) ? raw.family as Family : DEFAULT_ADAPTIVE_INPUT.family,
      mode: MODES.includes(raw.mode as Mode) ? raw.mode as Mode : DEFAULT_ADAPTIVE_INPUT.mode,
      depth: DEPTHS.includes(raw.depth as Depth) ? raw.depth as Depth : DEFAULT_ADAPTIVE_INPUT.depth,
    };
  } catch {
    return { family: "FileSpace", mode: "browse", depth: "overview" };
  }
};

/** Binds to existing LightSpeed shell only; never creates a second scheduler or identity store. */
export const mountAdaptiveWorkspace = (
  shell: HTMLElement,
  openExistingView: (view: "command" | "activity" | "objects" | "system" | "sources") => void,
): void => {
  if (shell.querySelector("#cgx-adaptive")) return;
  let input: AdaptiveInput = { ...DEFAULT_ADAPTIVE_INPUT, ...readPrefs() };
  const panel = document.createElement("section");
  panel.id = "cgx-adaptive";
  panel.className = "cgx-adaptive";
  panel.setAttribute("aria-label", "Task-adaptive FileSpace workspace");
  panel.innerHTML = `
    <div class="cgx-adaptive-header">
      <div><small>CGX · Task-selected workspace</small><h2>One space. The right view.</h2></div>
      <label class="cgx-adaptive-switch"><input type="checkbox" id="cgx-advanced"> Show full LightSpeed controls</label>
    </div>
    <div class="cgx-adaptive-controls">
      <label>Family <select id="cgx-family">${optionTags(FAMILIES)}</select></label>
      <label>Work mode <select id="cgx-mode">${optionTags(MODES)}</select></label>
      <label class="cgx-adaptive-intent">What do you want to inspect?
        <input id="cgx-intent" type="search" autocomplete="off" placeholder="Source tree, agent stack, habitat map, 3D twin, evidence…">
      </label>
    </div>
    <div class="cgx-adaptive-depth" role="group" aria-label="Level of disclosure">
      ${DEPTHS.map((depth, i) => `<button type="button" data-cgx-depth="${depth}" title="Press ${i + 1} outside inputs">${i + 1} · ${depth}</button>`).join("")}
    </div>
    <div class="cgx-adaptive-result" aria-live="polite">
      <div><small id="cgx-basis"></small><h3 id="cgx-primary"></h3><p id="cgx-description"></p></div>
      <p class="cgx-adaptive-gate" id="cgx-gate" hidden></p>
      <p id="cgx-secondary"></p>
      <button id="cgx-open-existing" type="button">Open in existing LightSpeed</button>
    </div>
    <small class="cgx-adaptive-disclaimer">Family modes change presentation only—not accounts, access, source evidence or permissions.
      Tree, map, graph and spatial views hydrate only from verified source data. Personal intent text stays in this session.</small>
  `;
  shell.prepend(panel);
  const family = panel.querySelector<HTMLSelectElement>("#cgx-family")!;
  const mode = panel.querySelector<HTMLSelectElement>("#cgx-mode")!;
  const intent = panel.querySelector<HTMLInputElement>("#cgx-intent")!;
  const advanced = panel.querySelector<HTMLInputElement>("#cgx-advanced")!;
  const primary = panel.querySelector<HTMLElement>("#cgx-primary")!;
  const description = panel.querySelector<HTMLElement>("#cgx-description")!;
  const gate = panel.querySelector<HTMLElement>("#cgx-gate")!;
  const secondary = panel.querySelector<HTMLElement>("#cgx-secondary")!;
  const basis = panel.querySelector<HTMLElement>("#cgx-basis")!;
  family.value = input.family;
  mode.value = input.mode;
  const savePrefs = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ family: input.family, mode: input.mode, depth: input.depth }));
    } catch { /* Storage disabled: continue with in-memory presentation state. */ }
  };
  const refresh = () => {
    const plan = selectAdaptivePlan(input);
    document.body.dataset.cgxPalette = plan.palette;
    document.body.dataset.cgxFamily = plan.family.toLowerCase();
    document.body.dataset.cgxAdaptive = "true";
    primary.textContent = LABELS[plan.primary];
    description.textContent = DESCRIPTIONS[plan.primary];
    basis.textContent = `${plan.family} · ${plan.mode} · ${plan.depth} · ${plan.evidenceCeiling}`;
    gate.hidden = !plan.gate;
    gate.textContent = plan.gate || "";
    secondary.textContent = plan.secondary.length
      ? "Optional on request: " + plan.secondary.map((x) => LABELS[x]).join(" · ")
      : "All other panels remain closed until requested.";
    panel.querySelectorAll<HTMLButtonElement>("[data-cgx-depth]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.cgxDepth === plan.depth));
    });
    panel.querySelector<HTMLButtonElement>("#cgx-open-existing")!.onclick =
      () => openExistingView(existingShellWorkspace(plan.primary));
    savePrefs();
  };
  family.addEventListener("change", () => { input = { ...input, family: family.value as Family }; refresh(); });
  mode.addEventListener("change", () => { input = { ...input, mode: mode.value as Mode }; refresh(); });
  intent.addEventListener("input", () => { input = { ...input, intent: intent.value }; refresh(); });
  advanced.addEventListener("change", () => {
    document.body.dataset.cgxAdvanced = advanced.checked ? "true" : "false";
  });
  panel.querySelectorAll<HTMLButtonElement>("[data-cgx-depth]").forEach((button) => button.addEventListener("click", () => {
    input = { ...input, depth: button.dataset.cgxDepth as Depth };
    refresh();
  }));
  window.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || target?.matches("input, textarea, select, [contenteditable=true]")) return;
    const index = Number(event.key) - 1;
    if (index >= 0 && index < DEPTHS.length && String(index + 1) === event.key) {
      input = { ...input, depth: DEPTHS[index] };
      refresh();
    }
  });
  refresh();
};
