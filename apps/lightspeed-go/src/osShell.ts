import "./osShell.css";
import { mountAdaptiveWorkspace } from "./adaptiveWorkspace";
import "./cgxGeneratedGui.css";
import "./cgxImmersiveHomebase.css";
import { mountCgxImmersiveHomebase } from "./cgxImmersiveHomebase";
import "./cgxAchillesLocalShell.css";
import { mountAchillesLocalShell } from "./cgxAchillesLocalShell";
import cgxStudioSource from "../../../docs/architecture/CGX_UNISPACE_GO_FIVE_FACET_INTERFACE_20261122.json?raw";
import { compileCgxGeneratedGui, mountCgxGeneratedGui } from "./cgxGeneratedGui";
import { DEFAULT_DESKTOP_ORIGIN, readDesktopStatus, type Floor } from "./desktopBridge";
import {
  AGENT_ROLES,
  inferWorkflowStage,
  initialShellPanels,
  toggleShellPanel,
  type ShellPanelState,
  normalizeShellView,
  routeOperationalFloor,
  SHELL_SCHEMA,
  SHELL_VIEWS,
  UNISPACE_FACETS,
  resolveUniSpaceFacet,
  shellViewFromSearch,
  workflowStage,
  WORKFLOW_STAGES,
  type ShellView,
  type WorkflowStageId,
} from "./osShellModel";

const STORAGE_KEY = "lightspeed-cognigrex-os-shell-state-v1";

interface ShellState {
  activeView: ShellView;
  activeAgent: Floor;
  focusMode: boolean;
}

const defaultState: ShellState = {
  activeView: "command",
  activeAgent: "Neo",
  focusMode: false,
};

const readState = (): ShellState => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<ShellState>;
    const floor = AGENT_ROLES.some((agent) => agent.floor === parsed.activeAgent)
      ? parsed.activeAgent as Floor
      : defaultState.activeAgent;
    return {
      activeView: shellViewFromSearch(window.location.search, window.location.hash.slice(1) || parsed.activeView),
      activeAgent: floor,
      focusMode: Boolean(parsed.focusMode),
    };
  } catch {
    return { ...defaultState };
  }
};

let state = readState();

const writeState = (patch: Partial<ShellState>): void => {
  state = { ...state, ...patch };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
};

const escapeText = (value: string): string =>
  value.replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;",
  }[character] || character));

const setActiveView = (view: ShellView): void => {
  const button = document.querySelector<HTMLButtonElement>(`.tab[data-view="${view}"]`);
  if (button && !button.classList.contains("active")) button.click();
  writeState({ activeView: view });
  document.body.dataset.lsWorkspace = view;
  document.body.dataset.lsSpace = "unispace";
  const context = document.getElementById("ls-os-space-context");
  if (context) context.textContent = "UniSpace · one canonical workspace";
};

const setActiveAgent = (floor: Floor, focusInstruction = false): void => {
  writeState({ activeAgent: floor });
  document.body.dataset.lsAgent = floor;
  document.querySelectorAll<HTMLElement>("[data-ls-agent]").forEach((element) => {
    element.dataset.active = element.dataset.lsAgent === floor ? "true" : "false";
  });
  const target = document.getElementById("target-floor") as HTMLSelectElement | null;
  if (target) target.value = floor;
  if (focusInstruction) {
    setActiveView("command");
    (document.getElementById("instruction") as HTMLTextAreaElement | null)?.focus();
  }
};

const setWorkflowStage = (id: WorkflowStageId): void => {
  const selected = workflowStage(id);
  document.body.dataset.lsWorkflow = selected.id;
  document.querySelectorAll<HTMLElement>("[data-ls-stage]").forEach((element) => {
    element.dataset.active = element.dataset.lsStage === selected.id ? "true" : "false";
  });
  const detail = document.getElementById("ls-os-stage-detail");
  if (detail) {
    detail.innerHTML = `<strong>${escapeText(selected.label)}</strong><span>${escapeText(selected.description)}</span><small>${escapeText(selected.owner)} · receipt: ${escapeText(selected.receipt)}</small>`;
  }
};

const makeAgentRail = (): HTMLElement => {
  const rail = document.createElement("aside");
  rail.className = "ls-os-rail";
  rail.setAttribute("aria-label", "Cognigrex agent rail");
  rail.innerHTML = `
    <button class="ls-os-mark" type="button" data-ls-home title="UniSpace · Cognigrex" aria-label="UniSpace home">U</button>
    <div class="ls-os-agent-stack">
      ${AGENT_ROLES.map((agent) => `
        <button class="ls-os-agent" type="button" data-ls-agent="${agent.floor}" title="${escapeText(agent.floor)} — ${escapeText(agent.role)}">
          <span>${escapeText(agent.short)}</span><small>${escapeText(agent.floor)}</small>
        </button>
      `).join("")}
    </div>
    <button class="ls-os-focus" type="button" data-ls-focus title="Toggle focus mode">◫</button>
  `;
  rail.querySelectorAll<HTMLButtonElement>("[data-ls-agent]").forEach((button) => {
    button.addEventListener("click", () => setActiveAgent(button.dataset.lsAgent as Floor, true));
  });
  rail.querySelector<HTMLButtonElement>("[data-ls-home]")?.addEventListener("click", () => setActiveView("command"));
  rail.querySelector<HTMLButtonElement>("[data-ls-focus]")?.addEventListener("click", () => {
    const next = !state.focusMode;
    writeState({ focusMode: next });
    document.body.dataset.lsFocus = next ? "true" : "false";
  });
  return rail;
};

const makeStatusStrip = (): HTMLElement => {
  const strip = document.createElement("section");
  strip.className = "ls-os-status-strip";
  strip.setAttribute("aria-label", "UniSpace operating state");
  strip.innerHTML = `
    <div><span class="ls-os-status-dot" id="ls-os-runtime-dot"></span><strong id="ls-os-runtime">Desktop checking</strong><small>${DEFAULT_DESKTOP_ORIGIN}</small></div>
    <div><span class="ls-os-status-dot stable"></span><strong>Neo operational head</strong><small>specialist-agent orchestration</small></div>
    <div><span class="ls-os-status-dot guarded"></span><strong>Achilles oversight</strong><small>evidence · canon · release gate</small></div>
    <div><span class="ls-os-status-dot private"></span><strong>De Sporte</strong><small>private persistence sidecar · metadata only</small></div>
    <button type="button" id="ls-os-palette-open" aria-controls="ls-os-palette" aria-expanded="false" title="Open command palette (Ctrl/Cmd+K)">⌘K</button>
  `;
  return strip;
};

const makeWorkflow = (): HTMLElement => {
  const workflow = document.createElement("section");
  workflow.className = "ls-os-workflow";
  workflow.setAttribute("aria-label", "ACR3 operating workflow");
  workflow.innerHTML = `
    <div class="ls-os-workflow-track">
      ${WORKFLOW_STAGES.map((stage, index) => `
        <button type="button" data-ls-stage="${stage.id}" title="${escapeText(stage.description)}">
          <span>${String(index + 1).padStart(2, "0")}</span><strong>${escapeText(stage.label)}</strong><small>${escapeText(stage.owner)}</small>
        </button>
      `).join("")}
    </div>
    <div class="ls-os-stage-detail" id="ls-os-stage-detail"></div>
  `;
  workflow.querySelectorAll<HTMLButtonElement>("[data-ls-stage]").forEach((button) => {
    button.addEventListener("click", () => setWorkflowStage(button.dataset.lsStage as WorkflowStageId));
  });
  return workflow;
};

const makePalette = (): HTMLElement => {
  const palette = document.createElement("div");
  palette.className = "ls-os-palette";
  palette.id = "ls-os-palette";
  palette.hidden = true;
  palette.innerHTML = `
    <div class="ls-os-palette-card" role="dialog" aria-modal="true" aria-label="UniSpace command palette">
      <div class="ls-os-palette-head"><strong>UniSpace</strong><span>LightSpeed toolkit</span><button type="button" data-ls-close aria-label="Close">×</button></div>
      <input id="ls-os-palette-input" type="search" autocomplete="off" placeholder="Find a space, workspace, agent, or route an outcome…" />
      <div id="ls-os-palette-results" class="ls-os-palette-results"></div>
    </div>
  `;
  palette.addEventListener("click", (event) => {
    if (event.target === palette) closePalette();
  });
  palette.querySelector<HTMLButtonElement>("[data-ls-close]")?.addEventListener("click", () => closePalette());
  palette.querySelector<HTMLInputElement>("#ls-os-palette-input")?.addEventListener("input", () => renderPaletteResults());
  palette.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePalette();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(palette.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])"))
      .filter((element) => element.getClientRects().length > 0);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (!first || !last) { event.preventDefault(); return; }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  return palette;
};

let palettePreviousFocus: HTMLElement | null = null;

const openPalette = (): void => {
  const palette = document.getElementById("ls-os-palette");
  if (!palette) return;
  if (palette.hidden) {
    palettePreviousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  palette.hidden = false;
  document.getElementById("ls-os-palette-open")?.setAttribute("aria-expanded", "true");
  renderPaletteResults();
  window.setTimeout(() => {
    if (!palette.hidden) (document.getElementById("ls-os-palette-input") as HTMLInputElement | null)?.focus();
  }, 0);
};

const closePalette = (restoreFocus = true): void => {
  const palette = document.getElementById("ls-os-palette");
  if (palette) palette.hidden = true;
  document.getElementById("ls-os-palette-open")?.setAttribute("aria-expanded", "false");
  if (restoreFocus) palettePreviousFocus?.focus();
  palettePreviousFocus = null;
};

const renderPaletteResults = (): void => {
  const input = document.getElementById("ls-os-palette-input") as HTMLInputElement | null;
  const mount = document.getElementById("ls-os-palette-results");
  if (!input || !mount) return;
  const query = input.value.trim().toLowerCase();
  const facetItems = UNISPACE_FACETS
    .filter((facet) => !query || `${facet.label} ${facet.description}`.toLowerCase().includes(query))
    .map((facet) => `<button type="button" data-palette-facet="${facet.id}"><span>Space</span><strong>${escapeText(facet.label)}</strong><small>${escapeText(facet.description)}</small></button>`);
  const viewItems = SHELL_VIEWS
    .filter((view) => !query || view.includes(query))
    .map((view) => `<button type="button" data-palette-view="${view}"><span>Workspace</span><strong>${view}</strong><small>Open ${view} workspace</small></button>`);
  const agentItems = AGENT_ROLES
    .filter((agent) => !query || `${agent.floor} ${agent.role}`.toLowerCase().includes(query))
    .map((agent) => `<button type="button" data-palette-agent="${agent.floor}"><span>Agent</span><strong>${escapeText(agent.floor)}</strong><small>${escapeText(agent.role)}</small></button>`);
  const routeItem = query
    ? [`<button type="button" data-palette-route="true"><span>Neo route</span><strong>${escapeText(routeOperationalFloor(input.value))}</strong><small>Use this text as the command outcome and route it through Cognigrex.</small></button>`]
    : [];
  mount.innerHTML = [...facetItems, ...routeItem, ...viewItems, ...agentItems].slice(0, 18).join("");
  mount.querySelectorAll<HTMLButtonElement>("[data-palette-view]").forEach((button) => button.addEventListener("click", () => {
    setActiveView(normalizeShellView(button.dataset.paletteView));
    closePalette();
  }));
  mount.querySelectorAll<HTMLButtonElement>("[data-palette-facet]").forEach((button) => {
    const facet = resolveUniSpaceFacet(button.dataset.paletteFacet);
    if (!facet) return;
    button.addEventListener("click", () => {
      setActiveView(facet.view);
      const indicator = document.getElementById("ls-os-space-context");
      if (indicator) indicator.textContent = `${facet.label} · projection-only · ${facet.description}`;
      document.body.dataset.lsSpace = facet.id;
      closePalette();
    });
  });
  mount.querySelectorAll<HTMLButtonElement>("[data-palette-agent]").forEach((button) => button.addEventListener("click", () => {
    setActiveAgent(button.dataset.paletteAgent as Floor, true);
    closePalette(false);
  }));
  mount.querySelector<HTMLButtonElement>("[data-palette-route]")?.addEventListener("click", () => {
    const text = input.value.trim();
    const instruction = document.getElementById("instruction") as HTMLTextAreaElement | null;
    if (instruction && text) {
      instruction.value = text;
      instruction.dispatchEvent(new Event("input", { bubbles: true }));
      setActiveAgent(routeOperationalFloor(text));
      setWorkflowStage(inferWorkflowStage(text));
      instruction.focus();
    }
    setActiveView("command");
    closePalette(false);
  });
};

const alignLegacySurfaceCopy = (shell: HTMLElement): void => {
  const commandEyebrow = shell.querySelector<HTMLElement>("#view-command .command-panel .panel-head .eyebrow");
  if (commandEyebrow) commandEyebrow.textContent = "Neo intake";
  const commandHeading = shell.querySelector<HTMLElement>("#view-command .command-panel .panel-head h2");
  if (commandHeading) commandHeading.textContent = "State the outcome";
  const submit = shell.querySelector<HTMLButtonElement>("#command-form button.primary[type=submit]");
  if (submit) submit.textContent = "Send to runtime";

  const guardrailEyebrow = shell.querySelector<HTMLElement>("#view-command .guardrail-panel .eyebrow");
  if (guardrailEyebrow) guardrailEyebrow.textContent = "Cognigrex operating contract";
  const guardrailHeading = shell.querySelector<HTMLElement>("#view-command .guardrail-panel h2");
  if (guardrailHeading) guardrailHeading.textContent = "Neo-led work, durable proof";
  const contractItems = shell.querySelectorAll<HTMLElement>("#view-command .guardrail-panel .compact-list li");
  const contractCopy = [
    "Neo owns intake, decomposition, routing and aggregate workflow identity.",
    "Specialist floors execute only their bounded purpose and return receipts.",
    "Oracle, Smith and Morpheus preserve source, implementation and proof boundaries.",
    "Achilles governs evidence class, canonical promotion, safety and release.",
    "Accepted results return as compact canonical deltas rather than duplicate masters.",
  ];
  contractItems.forEach((item, index) => {
    if (contractCopy[index]) item.textContent = contractCopy[index];
  });

  const flow = shell.querySelector<HTMLElement>("#view-system .flow");
  if (flow) {
    flow.innerHTML = "<span>UniSpace</span><i>→</i><span>Neo</span><i>→</i><span>specialist floors</span><i>→</i><span>Morpheus proof</span><i>→</i><span>Achilles gate</span><i>→</i><span>canon / release</span>";
  }

  const agentGrid = shell.querySelector<HTMLElement>("#view-system .agent-grid");
  if (agentGrid) {
    const byName = new Map<string, HTMLElement>();
    agentGrid.querySelectorAll<HTMLElement>(".agent").forEach((card) => {
      const name = card.querySelector("strong")?.textContent?.trim();
      if (name) byName.set(name, card);
    });
    AGENT_ROLES.forEach((agent) => {
      const card = byName.get(agent.floor);
      if (card) agentGrid.append(card);
    });
  }

  shell.querySelectorAll<HTMLElement>(".panel-head").forEach((head) => {
    if (head.querySelector("h2")?.textContent?.trim() !== "Review queue") return;
    const eyebrow = head.querySelector<HTMLElement>(".eyebrow");
    if (eyebrow) eyebrow.textContent = "Achilles / owner gate";
  });
};

const bindExistingSurface = (): void => {
  document.querySelectorAll<HTMLButtonElement>(".tab[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      const view = normalizeShellView(button.dataset.view);
      writeState({ activeView: view });
      document.body.dataset.lsWorkspace = view;
      document.body.dataset.lsSpace = "unispace";
      const indicator = document.getElementById("ls-os-space-context");
      if (indicator) indicator.textContent = "UniSpace · one canonical workspace";
    });
  });

  const instruction = document.getElementById("instruction") as HTMLTextAreaElement | null;
  const routePreview = document.getElementById("route-preview");
  instruction?.addEventListener("input", () => {
    const floor = routeOperationalFloor(instruction.value);
    setActiveAgent(floor);
    setWorkflowStage(inferWorkflowStage(instruction.value));
    if (routePreview) {
      routePreview.innerHTML = `<strong>Neo route:</strong> ${escapeText(floor)} is the primary specialist. Achilles remains the evidence, canonical-promotion and release oversight gate.`;
    }
  });

  document.getElementById("ls-os-palette-open")?.addEventListener("click", () => openPalette());
};

const refreshRuntimeStatus = async (): Promise<void> => {
  const label = document.getElementById("ls-os-runtime");
  const dot = document.getElementById("ls-os-runtime-dot");
  if (!label || !dot) return;
  try {
    const status = await readDesktopStatus();
    const healthy = Boolean(status.ok && status.services?.merovingian !== false);
    label.textContent = healthy ? "Desktop online" : "Desktop degraded";
    dot.dataset.state = healthy ? "online" : "degraded";
    dot.title = status.time_utc ? `Last read ${status.time_utc}` : "Local status read";
  } catch {
    label.textContent = "Desktop offline / unproved";
    dot.dataset.state = "offline";
    dot.title = "No current localhost receipt from this browser.";
  }
};


/** Fold existing DOM surfaces, retaining their handlers, source bindings and IDs. */
const installConvergenceChrome = (shell: HTMLElement): void => {
  const rail = document.querySelector<HTMLElement>(".ls-os-rail");
  const workflow = shell.querySelector<HTMLElement>(".ls-os-workflow");
  const tabs = shell.querySelector<HTMLElement>(".tabs");
  if (!rail || !workflow || !tabs || document.getElementById("ls-os-commandbar")) return;
  rail.id = "ls-os-navigation";
  let panels = initialShellPanels(window.matchMedia("(min-width: 1180px)").matches);
  const bar = document.createElement("div");
  bar.id = "ls-os-commandbar";
  bar.className = "ls-os-commandbar";
  bar.setAttribute("aria-label", "UniSpace global controls");
  bar.innerHTML = `
    <button type="button" data-shell-panel="navigation" aria-controls="ls-os-navigation">Navigation</button>
    <strong>UniSpace</strong>
    <button type="button" data-shell-action="search">Search</button>
    <button type="button" data-shell-action="voice">Achilles / voice</button>
    <button type="button" data-shell-action="profile">Profile</button>
    <button type="button" data-shell-panel="inspector" aria-controls="ls-os-inspector">Inspector</button>
  `;
  shell.prepend(bar);
  const inspector = document.createElement("aside");
  inspector.id = "ls-os-inspector";
  inspector.className = "ls-os-inspector";
  inspector.setAttribute("aria-label", "UniSpace workflow and evidence inspector");
  const title = document.createElement("h2");
  title.textContent = "Operations inspector";
  inspector.append(title, workflow);
  const links = document.createElement("div");
  links.className = "ls-os-inspector-links";
  for (const [label, view] of [["Review queue", "activity"], ["Evidence and sources", "sources"], ["Objects / PrintSpace", "objects"], ["Connections", "system"]] as const) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.addEventListener("click", () => setActiveView(view));
    links.append(b);
  }
  inspector.append(links);
  tabs.before(inspector);
  // The two pre-existing source-qualified projections remain intact and can
  // be expanded in the central canvas. They are not duplicated or re-mounted.
  for (const [id, label] of [["ls-cgx-immersive-homebase", "Spatial workspace"], ["ls-cgx-generated-gui", "Interface Studio and facet tools"]] as const) {
    const existing = document.getElementById(id);
    if (!existing) continue;
    const disclosure = document.createElement("details");
    disclosure.className = "ls-os-projection-disclosure";
    const summary = document.createElement("summary");
    summary.textContent = label;
    existing.before(disclosure);
    disclosure.append(summary, existing);
    const button = document.createElement("button");
    button.type = "button"; button.textContent = label;
    button.addEventListener("click", () => { disclosure.open = true; summary.scrollIntoView({block:"nearest"}); summary.focus(); });
    links.append(button);
  }
  const render = (): void => {
    rail.hidden = !panels.navigation;
    inspector.hidden = !panels.inspector;
    document.body.dataset.lsNavigation = String(panels.navigation);
    document.body.dataset.lsInspector = String(panels.inspector);
    bar.querySelectorAll<HTMLButtonElement>("[data-shell-panel]").forEach(b => {
      const key = b.dataset.shellPanel as keyof ShellPanelState;
      b.setAttribute("aria-expanded", String(panels[key]));
    });
  };
  bar.querySelectorAll<HTMLButtonElement>("[data-shell-panel]").forEach(b => b.addEventListener("click", () => {
    panels = toggleShellPanel(panels, b.dataset.shellPanel as keyof ShellPanelState);
    // The top bar always remains available, even when the old focus rail is hidden.
    if (state.focusMode && panels.navigation) {
      writeState({focusMode:false}); document.body.dataset.lsFocus = "false";
    }
    render();
  }));
  bar.querySelector("[data-shell-action=search]")?.addEventListener("click", openPalette);
  bar.querySelector("[data-shell-action=profile]")?.addEventListener("click", () => {
    const profile=document.querySelector<HTMLDetailsElement>(".cgx-guios-profile");
    if(!profile){setActiveView("activity");return;}
    profile.open=!profile.open;
    if(profile.open)profile.scrollIntoView({block:"nearest"});
  });
  bar.querySelector("[data-shell-action=voice]")?.addEventListener("click", () => {
    setActiveView("command");
    document.getElementById("voice-grex")?.focus();
  });
  render();
};

const installShell = (): void => {
  if (document.documentElement.dataset.lsOsShell === SHELL_SCHEMA) return;
  const shell = document.querySelector<HTMLElement>(".shell");
  if (!shell) return;

  document.documentElement.dataset.lsOsShell = SHELL_SCHEMA;
  document.body.classList.add("ls-os-enabled");
  document.body.dataset.lsFocus = state.focusMode ? "true" : "false";
  document.title = "UniSpace · Cognigrex";

  document.body.prepend(makeAgentRail());
  shell.prepend(makeWorkflow());
  shell.prepend(makeStatusStrip());
  mountAdaptiveWorkspace(shell, setActiveView);
  document.body.append(makePalette());

  // Mount the existing source-qualified .cgx Interface Studio projection inside
  // the SAME UniSpace shell. It never replaces legacy views or hosts a runtime.
  const tabRail = shell.querySelector<HTMLElement>(".tabs");
  if (tabRail) {
    const generated = document.createElement("section");
    generated.id = "ls-cgx-generated-gui";
    generated.className = "ls-cgx-generated-gui";
    generated.setAttribute("aria-label", "Generated Cognigrex FileSpace operator interface");
    tabRail.after(generated);
    // AR-first spatial workspace is a continuous overlay over the exact same
    // generated Studio facet plan, not a second runtime or a second root.
    const spatial = document.createElement("section");
    spatial.id = "ls-cgx-immersive-homebase";
    spatial.setAttribute("aria-label", "AR-first spatial Cognigrex home base");
    tabRail.after(spatial);
    try {
      mountCgxImmersiveHomebase(
        spatial,
        compileCgxGeneratedGui(cgxStudioSource),
        (view) => setActiveView(view),
      );
    } catch {
      spatial.textContent = "Spatial layout held: source schema or local view invalid. Existing UniSpace workspaces remain operational.";
      spatial.dataset.sourceState = "held";
    }
    try {
      mountCgxGeneratedGui(generated, cgxStudioSource, (view) => setActiveView(view));
    } catch {
      // A damaged or unqualified contract must never prevent the old shell
      // from loading; there is no auto-fetch, execution or silent fallback.
      generated.textContent = "Generated .cgx layout held: review the source schema. Existing UniSpace views remain available.";
      generated.dataset.sourceState = "held";
    }
  }

  const heading = shell.querySelector(".topbar h1");
  if (heading) heading.textContent = "UniSpace";
  const eyebrow = shell.querySelector(".topbar .eyebrow");
  if (eyebrow) eyebrow.textContent = "Cognigrex · powered by LightSpeed";
  const lede = shell.querySelector(".topbar .lede");
  if (lede) lede.textContent = "Your Cognigrex workspace for .cgx objects, local tools and evidence. Neo coordinates specialist agents through LightSpeed; Achilles governs evidence and release.";

  const contextLine = document.createElement("p");
  contextLine.id = "ls-os-space-context";
  contextLine.setAttribute("role", "status");
  contextLine.textContent = "UniSpace · one canonical workspace";
  contextLine.style.cssText = "font-size:12px;color:var(--muted);margin-top:6px;line-height:1.4";
  shell.querySelector(".topbar .lede")?.after(contextLine);

  // Ancillary SystemSpace projection of the existing Achilles localhost shell.
  // It never replaces desktopBridge (8765), controls the service or adds a root.
  const systemView = document.querySelector<HTMLElement>("#view-system");
  if (systemView && !document.getElementById("ls-achilles-local-oversight")) {
    const oversight = document.createElement("article");
    oversight.id = "ls-achilles-local-oversight";
    oversight.className = "ls-achilles-local-panel";
    oversight.setAttribute("aria-label", "Achilles local agent oversight endpoint");
    systemView.prepend(oversight);
    mountAchillesLocalShell(oversight);
  }

  alignLegacySurfaceCopy(shell);
  installConvergenceChrome(shell);
  bindExistingSurface();
  setActiveView(state.activeView);
  setActiveAgent(state.activeAgent);

  const instruction = document.getElementById("instruction") as HTMLTextAreaElement | null;
  if (instruction) {
    instruction.dispatchEvent(new Event("input", { bubbles: true }));
  } else {
    setWorkflowStage("intake");
    setActiveAgent("Neo");
  }
  refreshRuntimeStatus().catch(() => undefined);
  window.setInterval(() => refreshRuntimeStatus().catch(() => undefined), 30000);

  window.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openPalette();
      return;
    }
    if (event.key === "Escape") closePalette();
    if ((event.ctrlKey || event.metaKey) && /^[1-6]$/.test(event.key)) {
      event.preventDefault();
      setActiveView(SHELL_VIEWS[Number(event.key) - 1] || "command");
    }
  });
};

queueMicrotask(installShell);
