import "./styles.css";
import "./guiosProfile.css";
import { mountGuiosProfile } from "./guiosProfile";
import { mountCgxHydrationPolicies } from "./cgxHydrationPolicy";
import { mountCgxDeSporteContext } from "./cgxDeSporteContext";
import { mountCgxSemanticWorkbench } from "./cgxSemanticWorkbench";
import "./mobile.css";
import "./projectFiles.css";
import "./resultReceipts.css";
import "./ownerAuth.css";
import { bindVoiceDraft, applyConversationalContext, conversationalGrexContext, grexDraftStatus, grexContextFromSearch, VOICE_GREX_SELECTORS, type DraftSpeechConstructor } from "./voiceDraft";
import {
  createCommandEnvelope,
  createDesktopPresenceProbe,
  changeDesktopOwnerPassword,
  decideDesktopReview,
  decideRepresentationReview,
  DEFAULT_DESKTOP_ORIGIN,
  DesktopRequestError,
  downloadCommand,
  FLOORS,
  listDesktopProjects,
  listDesktopProjectFiles,
  listDesktopReviews,
  listDesktopResults,
  listDesktopTasks,
  listRepresentationGraphs,
  loginDesktopOwner,
  logoutDesktopOwner,
  openDesktopProjectFile,
  openDesktopResult,
  nodeExchangePresentation,
  planNodeCompute,
  planNodeTransfer,
  readDesktopStatus,
  readCgxDynamicSurface,
  readCgxFamilyTopology,
  readPendingCommands,
  remoteAccessPresentation,
  removePendingCommand,
  routeInstruction,
  reviewDecisionOutcomeMessage,
  storePendingCommand,
  submitDesktopCommand,
  type AuthorityContract,
  type CommandEnvelope,
  type ExecutionMode,
  type Floor,
  type LocalResultsResponse,
  type OwnerAuthResponse,
  type Priority,
  type ProjectRecord,
  type RepresentationDecision,
  type RepresentationGraph,
  type ReviewDecision,
  type ReviewRecord,
} from "./desktopBridge";
import { escapeHtml, loadNeoExchange, renderExchangePanel } from "./neoExchange";
import { mountCgxNativeCheckpointUi } from "./cgxNativeCheckpointUi";
import {
  bindProjectBrowseButtons,
  bindProjectFileOpenButtons,
  renderProjectCards,
  renderProjectFileOpenResult,
  renderProjectFiles,
  renderProjectFilesError,
} from "./projectFiles";
import {
  bindResultReceiptButtons,
  renderResultReceiptOpen,
  renderResultReceipts,
  renderResultReceiptsError,
} from "./resultReceipts";
import { renderRepresentationGraphs } from "./representationGraphs";
import { loadType1CatalogueProjection, type Type1CatalogueProjection } from "./utpCatalogue";
import { bindCgxReviewProjection, loadCgxReviewProjection, type CgxReviewProjection } from "./cgxReview";
import { bindObjectReview, loadObjectReview, type ComponentAtlas, type ObjectReviewCatalogue } from "./objectReview";
import { sourceLinks } from "./sourceRegistry";
import { facilityRecords, twinZones, workbookTabs } from "./spaceportTwin";

const app = document.getElementById("app");
if (!app) throw new Error("UniSpace mount node #app not found.");

const agentRows = [
  ["Achilles", "governance, proof and release"],
  ["Neo", "task routing and handoff"],
  ["Architect", "projects, plans and dependencies"],
  ["TheConstruct", "simulation and digital twins"],
  ["Morpheus", "claim proof and conflict resolution"],
  ["Oracle", "sources, evidence and knowns"],
  ["Smith", "Git, code, schemas and execution"],
  ["Merovingian", "health, storage, projects and recovery"],
  ["Trinity", "interface and visual implementation"],
] as const;

app.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <div>
        <p class="eyebrow">Cognigrex · powered by LightSpeed</p>
        <h1>UniSpace</h1>
        <p class="lede">Achilles-governed commands, Desktop execution, project visibility, review receipts and source continuity.</p>
      </div>
      <div class="connection-pill" id="desktop-pill" data-state="checking">
        <span class="status-dot"></span>
        <div><strong>Desktop</strong><small id="desktop-pill-text">checking local runtime</small><small id="desktop-presence" role="status" aria-live="polite">Freshness not checked</small></div>
      </div>
    </header>

    <nav class="tabs" aria-label="UniSpace views">
      <button class="tab active" data-view="command">Command</button>
      <button class="tab" data-view="activity">Activity</button>
      <button class="tab" data-view="objects">Objects</button>
      <button class="tab" data-view="filespace">FileSpace</button>
      <button class="tab" data-view="system">System</button>
      <button class="tab" data-view="sources">Sources</button>
    </nav>

    <section class="view" id="view-filespace"><p role="status" id="filespace-load"></p><iframe id="filespace-reader" title="CGX FileSpace reader" sandbox="allow-scripts allow-downloads" style="width:100%;height:76vh;border:0"></iframe></section>
    <section class="view active" id="view-command">
      <div class="command-layout">
        <article class="panel command-panel">
          <div class="panel-head">
            <div><p class="eyebrow">Achilles assistant</p><h2>State the outcome</h2></div>
            <span class="badge">review-gated</span>
          </div>
          <form id="command-form">
            <div class="cgx-conversation-line">
              <label for="voice-grex">Ask</label>
              <select id="voice-grex" aria-label="Conversational Grex context">${VOICE_GREX_SELECTORS.map(s => `<option value="${s}">${s}</option>`).join("")}</select>
              <span>about…</span>
              <button id="voice-grex-apply" type="button">Use context</button>
            </div>
            <label class="field field-wide"><span>Conversation draft</span><textarea id="instruction" rows="5" placeholder="Ask a question, describe an outcome, or mention @raphael or another Grex in your sentence." required></textarea></label>
            <div class="actions">
              <button id="voice-draft" type="button">Dictate draft</button>
              <small id="voice-draft-status" role="status" aria-live="polite">Optional browser speech recognition may use your browser provider's speech service. It only edits the command draft; nothing is submitted automatically.</small>
              <small id="voice-grex-status" role="status" aria-live="polite">No explicit Grex context.</small>
            </div>
            <details class="cgx-conversation-options"><summary>Execution options · review before sending</summary>
            <div class="form-grid">
              <label class="field"><span>Route</span><select id="target-floor">${FLOORS.map((floor) => `<option value="${floor}">${floor}</option>`).join("")}</select></label>
              <label class="field"><span>Priority</span><select id="priority"><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option><option value="low">Low</option></select></label>
              <label class="field"><span>Mode</span><select id="execution-mode"><option value="review">Prepare for review</option><option value="queue">Queue on Desktop</option></select></label>
            </div>
            </details>
            <div class="route-preview" id="route-preview"></div>
            <div class="actions">
              <button class="primary" type="submit">Send to Desktop</button>
              <button type="button" id="save-command">Save envelope</button>
              <button type="button" id="copy-command">Copy JSON</button>
            </div>
          </form>
          <div id="command-result" class="result" aria-live="polite"></div>
          <div class="actions"><button id="voice-read-status" type="button">Read submission status aloud</button><button id="voice-stop-status" type="button">Stop speaking</button></div>
          <small id="voice-playback-status" role="status" aria-live="polite">Optional browser speech playback reads submission status only, not a live agent response. It may use a browser speech provider.</small>
        </article>

        <aside class="panel guardrail-panel">
          <p class="eyebrow">Operating contract</p>
          <h2>Local work, durable proof</h2>
          <ol class="compact-list">
            <li>Achilles remains the oversight floor.</li>
            <li>Neo routes one primary floor at a time.</li>
            <li>Architect exposes the canonical project registry.</li>
            <li>Merovingian records health, storage and receipts.</li>
            <li>Project work returns here for approve, hold or reject.</li>
          </ol>
          <div class="boundary"><strong>No destructive autonomy.</strong><span>Cleanup is evidence-gated; Web, publication, payments and direct public execution remain outside this loop.</span></div>
        </aside>
      </div>
    </section>

    <section class="view" id="view-activity">
      <article class="panel owner-auth-panel">
        <div class="panel-head">
          <div><p class="eyebrow">NCNB owner access</p><h2>Local credential gate</h2></div>
          <span class="badge" id="owner-auth-state">Checking credential</span>
        </div>
        <form id="owner-login-form" class="owner-auth-form">
          <label class="field"><span>Username</span><input id="owner-username" autocomplete="username" value="NCNB" maxlength="64"></label>
          <label class="field"><span>Password</span><input id="owner-password" type="password" autocomplete="current-password" maxlength="1024"></label>
          <button class="primary" type="submit">Sign in</button>
          <button id="owner-logout" type="button" hidden>Sign out</button>
        </form>
        <form id="owner-change-form" class="owner-auth-form" hidden>
          <label class="field"><span>Current password</span><input id="owner-current-password" type="password" autocomplete="current-password" maxlength="1024"></label>
          <label class="field"><span>New password</span><input id="owner-new-password" type="password" autocomplete="new-password" maxlength="1024"></label>
          <label class="field"><span>Confirm new password</span><input id="owner-confirm-password" type="password" autocomplete="new-password" maxlength="1024"></label>
          <button class="primary" type="submit">Change password</button>
        </form>
        <div id="owner-auth-result" class="result" aria-live="polite"></div>
        <p class="muted">Sessions remain in memory and expire when this page closes. The Achilles reference stores only the non-secret rotation ID and due dates.</p>
      </article>
      <div class="metric-grid">
        <article class="metric"><span>Desktop API</span><strong id="desktop-state">Checking</strong><small>${DEFAULT_DESKTOP_ORIGIN}</small></article>
        <article class="metric"><span>Merovingian</span><strong id="merovingian-state">Checking</strong><small>database · storage · health</small></article>
        <article class="metric"><span>Projects</span><strong id="project-count">0</strong><small>Desktop-visible project roots</small></article>
        <article class="metric"><span>Remote review</span><strong id="remote-access-state">Checking</strong><small id="remote-access-detail">private relay gate</small></article>
        <article class="metric"><span>Pending fallback</span><strong id="pending-count">0</strong><small>saved command envelopes</small></article>
      </div>
      <div class="two-column">
        <article class="panel"><div class="panel-head"><div><p class="eyebrow">Desktop</p><h2>Latest tasks</h2></div><button id="refresh-desktop">Refresh</button></div><div id="desktop-tasks" class="stack-list"><p class="muted">Desktop tasks appear when the local runtime is available.</p></div></article>
        <article class="panel"><div class="panel-head"><div><p class="eyebrow">Fallback</p><h2>Saved commands</h2></div></div><div id="pending-commands" class="stack-list"></div></article>
      </div>
      <div class="two-column">
        <article class="panel"><div class="panel-head"><div><p class="eyebrow">Architect + Merovingian</p><h2>Available projects</h2></div></div><div id="desktop-projects" class="stack-list"><p class="muted">Project registry appears when Desktop is online.</p></div></article>
        <article class="panel"><div class="panel-head"><div><p class="eyebrow">Nathaniel / Achilles gate</p><h2>Review queue</h2></div></div><div id="desktop-reviews" class="stack-list"><p class="muted">Project receipts appear here for approval.</p></div></article>
      </div>
      <article class="panel result-receipts-panel"><div class="panel-head"><div><p class="eyebrow">Neo + Smith durable proof</p><h2>Local results</h2></div><span class="badge" id="result-auth-state">Checking owner gate</span></div><div id="desktop-results"><p class="muted">Reading fixed local result metadata…</p></div></article>
      <article class="panel"><div class="panel-head"><div><p class="eyebrow">Neo exchange</p><h2>Public-safe projection</h2></div></div><div id="neo-exchange"><p class="muted">Reading bounded exchange projection…</p></div></article>
    </section>

    <section class="view" id="view-objects">
      <article class="panel definition">
        <div><p class="eyebrow">Canonical representation edge</p><h2>Identity, evidence, horizon, review</h2></div>
        <p>Three bounded local candidates prove the complete intake route. Drive becomes canonical only after owner decision, promotion, and exact readback.</p>
      </article>
      <div id="object-review-catalogue" class="graph-stack">
        <article class="panel"><p class="muted">Reading the CGX object review catalogue…</p></article>
      </div>
      <details class="panel" id="tir173-object-inspector">
        <summary>TIR/173 · contextual geometry and evidence</summary>
        <div id="tir173-object-mount"><p class="muted">Open to load the existing review-only geometry lens.</p></div>
      </details>
      <div id="cgx-review-lens" class="graph-stack">
        <article class="panel"><p class="muted">Reading the internal .cgx review projection…</p></article>
      </div>
      <div id="type1-catalogue-projection" class="graph-stack">
        <article class="panel"><p class="muted">Reading the bounded Type-I catalogue projection…</p></article>
      </div>
      <div id="representation-graphs" class="graph-stack">
        <article class="panel"><p class="muted">Reading feature-gated object graphs from Desktop…</p></article>
      </div>
    </section>

    <section class="view" id="view-system">
      <article class="panel"><p class="eyebrow">Application and toolkit</p><h2>UniSpace on LightSpeed</h2><p>UniSpace brings your Cognigrex workspace together. LightSpeed provides the local tools, agent routing and runtime services; .cgx carries object identity, provenance and evidence.</p><p class="muted">Connections and capabilities are reported below from the active runtime. A listed tool or plugin is usable only when its connection and permissions are ready.</p></article>
      <article class="panel definition">
        <div><p class="eyebrow">cognigrex</p><h2>Common goal, distinct agents</h2></div>
        <p>The system coordinates GO, Desktop, Git, Drive, agents and human oversight while retaining separate authority, resource limits and reviewable receipts.</p>
      </article>
      <div class="agent-grid">${agentRows.map(([name, role]) => `<article class="agent"><strong>${name}</strong><span>${role}</span></article>`).join("")}</div>
      <article class="panel" id="cgx-capability-surface"><p class="eyebrow">Backend-derived CGX capabilities</p><h2>Owner sign-in required</h2><p class="muted">Route and role metadata are read from the current authenticated Desktop registry, not a separate UI catalogue.</p></article>
      <div class="two-column">
        <article class="panel"><p class="eyebrow">Execution path</p><h2>One project, one receipt chain</h2><div class="flow"><span>UniSpace</span><i>→</i><span>Achilles</span><i>→</i><span>Neo + floor</span><i>→</i><span>Desktop project</span><i>→</i><span>Drive receipt</span><i>→</i><span>GO decision</span></div></article>
        <article class="panel"><p class="eyebrow">Existing twin context</p><h2>Spaceport contract retained</h2><p class="muted">${twinZones.length} zones · ${facilityRecords.length} facility records · ${workbookTabs.length} workbook tabs. The twin remains bounded context, not the command-centre homepage.</p></article>
      </div>
      <article class="panel">
        <div class="panel-head"><div><p class="eyebrow">Corpus test cascade</p><h2 id="cascade-mode">Checking Desktop contract</h2></div><span class="badge" id="cascade-activation">Activation gated</span></div>
        <div class="flow"><span>Blocked</span><i>→</i><span>Ready</span><i>→</i><span>Underway</span><i>→</i><span>Partial</span><i>→</i><span>Complete</span></div>
        <p class="muted" id="cascade-boundary">Corpus supplies verified inputs and dependency lineage. Results remain unknown until receipted execution; downstream propagation waits for proof, verified readback and commit.</p>
      </article>

      <article class="panel" id="node-exchange-panel">
        <div class="panel-head">
          <div><p class="eyebrow">CGX node exchange</p><h2 id="node-exchange-node">Checking node identity</h2></div>
          <span class="badge" id="node-exchange-peer">Peer compute unproven</span>
        </div>
        <div class="two-column">
          <div><strong>Transfer</strong><p class="muted" id="node-exchange-transfer">Checking content-addressed transport.</p></div>
          <div><strong>Compute</strong><p class="muted" id="node-exchange-compute">Checking leased compute capability.</p></div>
        </div>
        <p class="muted" id="node-exchange-boundary">Carrier readback and compute capability are verified independently. Copying data never transfers authority.</p>

        <div class="two-column">
          <details>
            <summary>Plan content transfer</summary>
            <form id="node-transfer-form">
              <label class="field field-wide"><span>Source reference</span><input id="node-transfer-source-ref" placeholder="cgx://… or provider reference" required></label>
              <label class="field field-wide"><span>SHA-256</span><input id="node-transfer-sha" minlength="64" maxlength="64" required></label>
              <div class="form-grid">
                <label class="field"><span>Bytes</span><input id="node-transfer-bytes" type="number" min="0" required></label>
                <label class="field"><span>File name</span><input id="node-transfer-file" required></label>
                <label class="field"><span>Source node</span><input id="node-transfer-source-node" value="bouwerbase" required></label>
                <label class="field"><span>Target node</span><input id="node-transfer-target-node" required></label>
                <label class="field"><span>Source root</span><input id="node-transfer-source-root" value="local-source" required></label>
                <label class="field"><span>Target root</span><input id="node-transfer-target-root" value="node-staging" required></label>
              </div>
              <button class="primary" type="submit">Plan transfer</button>
              <div id="node-transfer-result" class="result" aria-live="polite"></div>
            </form>
          </details>

          <details>
            <summary>Plan delegated compute</summary>
            <form id="node-compute-form">
              <label class="field field-wide"><span>Instruction</span><textarea id="node-compute-instruction" rows="4" required></textarea></label>
              <div class="form-grid">
                <label class="field"><span>Task ID</span><input id="node-compute-task" required></label>
                <label class="field"><span>Run ID</span><input id="node-compute-run" required></label>
                <label class="field"><span>Target node</span><input id="node-compute-target" value="bouwerbase" required></label>
                <label class="field"><span>Capability</span><input id="node-compute-capability" value="cognigrex-supervised-workflow" required></label>
                <label class="field field-wide"><span>Execution lease</span><input id="node-compute-lease" required></label>
              </div>
              <button class="primary" type="submit">Plan compute</button>
              <div id="node-compute-result" class="result" aria-live="polite"></div>
            </form>
          </details>
        </div>
      </article>
    </section>

    <section class="view" id="view-sources">
      <div class="source-grid">${sourceLinks.map(([name, url, role]) => `<a class="source-card" href="${url}" target="_blank" rel="noreferrer"><strong>${name}</strong><span>${role}</span><em>Open ↗</em></a>`).join("")}</div>
      <article class="panel"><p class="eyebrow">Authority order</p><h2>Where each truth lives</h2><div class="authority-grid"><div><strong>Drive</strong><span>evidence, workbooks and review receipts</span></div><div><strong>Git</strong><span>code, schemas, tests and implementation receipts</span></div><div><strong>Desktop</strong><span>projects, local execution, state and jobs</span></div><div><strong>UniSpace</strong><span>owner commands, review and bounded decisions</span></div></div></article>
    </section>
  </main>
`;

// Expose De Sporte persistence as a typed draft context in the existing command form.
mountCgxDeSporteContext(app);
// Hydration policy is a review-only local facet; no implicit runtime privileges.
mountCgxHydrationPolicies(app);
// Reuse existing views and handlers; GUIOS only composes their presentation.
mountGuiosProfile(app);
// Attach semantic source/LLM review to the ORIGINAL command form; no new agent or queue.
const semanticDraft = document.querySelector<HTMLTextAreaElement>("#instruction");
const semanticForm = document.querySelector<HTMLElement>("#command-form");
if(semanticDraft && semanticForm) mountCgxSemanticWorkbench(semanticForm,semanticDraft);

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
};

const instruction = byId<HTMLTextAreaElement>("instruction");
const targetFloor = byId<HTMLSelectElement>("target-floor");
const priority = byId<HTMLSelectElement>("priority");
const executionMode = byId<HTMLSelectElement>("execution-mode");
const routePreview = byId<HTMLDivElement>("route-preview");
const resultBox = byId<HTMLDivElement>("command-result");
let currentCommand: CommandEnvelope | null = null;
let currentAuthorityContract: AuthorityContract | null = null;
let currentReviews: ReviewRecord[] = [];
let currentRepresentationGraphs: RepresentationGraph[] = [];
let ownerSessionToken = "";
let receiptViewGeneration = 0;
let fileViewGeneration = 0;
const clearReceiptView = (): void => {
  receiptViewGeneration++;
  fileViewGeneration++;
  document.querySelectorAll(".result-receipt-detail, .project-file-result").forEach((el) => { el.textContent = ""; });
};
let ownerPasswordChangeToken = "";
let ownerUsername = "NCNB";

const ownerAuthMessage = (tone: "good" | "warn" | "bad", message: string): void => {
  const mount = byId("owner-auth-result");
  mount.dataset.tone = tone;
  mount.textContent = message;
};

const applyOwnerAuth = (response: OwnerAuthResponse): void => {
  const loginForm = byId<HTMLFormElement>("owner-login-form");
  const changeForm = byId<HTMLFormElement>("owner-change-form");
  const logoutButton = byId<HTMLButtonElement>("owner-logout");
  ownerUsername = response.credential?.username || ownerUsername;
  clearReceiptView();
  ownerSessionToken = response.session_token || "";
  ownerPasswordChangeToken = response.password_change_token || "";
  byId<HTMLInputElement>("owner-password").value = "";
  if (response.authenticated && ownerSessionToken) {
    changeForm.hidden = true;
    logoutButton.hidden = false;
    byId("owner-auth-state").textContent = `${ownerUsername} signed in`;
    ownerAuthMessage("good", `Owner session active until ${response.expires_utc || "page close"}.`);
    return;
  }
  logoutButton.hidden = true;
  changeForm.hidden = !response.change_required;
  loginForm.hidden = false;
  byId("owner-auth-state").textContent = response.change_required
    ? "Password change required"
    : "Sign-in required";
  ownerAuthMessage(
    "warn",
    response.change_required
      ? "The bootstrap password was verified. Enter it again with a new password to complete first login."
      : "Owner sign-in is required for unredacted files, receipts, and decisions.",
  );
};

const requireOwnerSession = (): string => {
  if (ownerSessionToken) return ownerSessionToken;
  ownerAuthMessage("warn", "Sign in as NCNB before performing this owner-gated action.");
  return "";
};

byId<HTMLFormElement>("owner-login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = byId<HTMLInputElement>("owner-username").value.trim();
  const passwordInput = byId<HTMLInputElement>("owner-password");
  try {
    applyOwnerAuth(await loginDesktopOwner(username, passwordInput.value));
    if (ownerSessionToken) void refreshDesktop();
  } catch (error) {
    passwordInput.value = "";
    ownerAuthMessage("bad", error instanceof Error ? error.message : "Owner sign-in failed.");
  }
});

byId<HTMLFormElement>("owner-change-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const current = byId<HTMLInputElement>("owner-current-password");
  const next = byId<HTMLInputElement>("owner-new-password");
  const confirmation = byId<HTMLInputElement>("owner-confirm-password");
  if (next.value !== confirmation.value) {
    ownerAuthMessage("bad", "The new passwords do not match.");
    return;
  }
  const token = ownerPasswordChangeToken || ownerSessionToken;
  if (!token) {
    ownerAuthMessage("bad", "Sign in before changing the password.");
    return;
  }
  try {
    const response = await changeDesktopOwnerPassword(
      ownerUsername,
      current.value,
      next.value,
      token,
      Boolean(ownerPasswordChangeToken),
    );
    current.value = "";
    next.value = "";
    confirmation.value = "";
    applyOwnerAuth(response);
  } catch (error) {
    current.value = "";
    next.value = "";
    confirmation.value = "";
    ownerAuthMessage("bad", error instanceof Error ? error.message : "Password change failed.");
  }
});

byId<HTMLButtonElement>("owner-logout").addEventListener("click", async () => {
  const token = ownerSessionToken;
  ownerSessionToken = "";
  clearReceiptView();
  ownerPasswordChangeToken = "";
  if (token) {
    try { await logoutDesktopOwner(token); } catch { /* The local session is already cleared. */ }
  }
  byId<HTMLButtonElement>("owner-logout").hidden = true;
  byId("owner-auth-state").textContent = "Signed out";
  ownerAuthMessage("warn", "Owner session cleared from this page.");
  byId("cgx-capability-surface").textContent = "Owner session cleared; capability projection hidden.";
});

const setNodePlanResult = (
  id: "node-transfer-result" | "node-compute-result",
  tone: "good" | "warn" | "bad",
  message: string,
): void => {
  const mount = byId(id);
  mount.dataset.tone = tone;
  mount.textContent = message;
};

byId<HTMLFormElement>("node-transfer-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const session = requireOwnerSession();
  if (!session) {
    setNodePlanResult("node-transfer-result", "warn", "Owner sign-in is required to plan private transfer.");
    return;
  }
  const sizeBytes = Number(byId<HTMLInputElement>("node-transfer-bytes").value);
  try {
    const response = await planNodeTransfer({
      source_ref: byId<HTMLInputElement>("node-transfer-source-ref").value.trim(),
      source_sha256: byId<HTMLInputElement>("node-transfer-sha").value.trim(),
      size_bytes: sizeBytes,
      file_name: byId<HTMLInputElement>("node-transfer-file").value.trim(),
      source_node_id: byId<HTMLInputElement>("node-transfer-source-node").value.trim(),
      target_node_id: byId<HTMLInputElement>("node-transfer-target-node").value.trim(),
      source_root_id: byId<HTMLInputElement>("node-transfer-source-root").value.trim(),
      target_root_id: byId<HTMLInputElement>("node-transfer-target-root").value.trim(),
    }, session);
    const transferId = String(response.plan?.transfer_id || "planned");
    setNodePlanResult(
      "node-transfer-result",
      "good",
      `${transferId} planned. DIGITAL_WRITE lease required; no bytes moved and no authority transferred.`,
    );
  } catch (error) {
    setNodePlanResult(
      "node-transfer-result",
      "bad",
      error instanceof Error ? error.message : "Transfer plan failed.",
    );
  }
});

byId<HTMLFormElement>("node-compute-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const session = requireOwnerSession();
  if (!session) {
    setNodePlanResult("node-compute-result", "warn", "Owner sign-in is required to plan private compute.");
    return;
  }
  try {
    const response = await planNodeCompute({
      instruction: byId<HTMLTextAreaElement>("node-compute-instruction").value.trim(),
      task_id: byId<HTMLInputElement>("node-compute-task").value.trim(),
      run_id: byId<HTMLInputElement>("node-compute-run").value.trim(),
      target_node_id: byId<HTMLInputElement>("node-compute-target").value.trim(),
      capability_id: byId<HTMLInputElement>("node-compute-capability").value.trim(),
      lease_ref: byId<HTMLInputElement>("node-compute-lease").value.trim(),
      input_receipts: [],
      resource_budget: { allow_heavy: false },
    }, session);
    const requestId = String(response.request?.request_id || "planned");
    setNodePlanResult(
      "node-compute-result",
      "good",
      `${requestId} planned. COMPUTE_ONLY lease must validate before the existing runtime executes anything.`,
    );
  } catch (error) {
    setNodePlanResult(
      "node-compute-result",
      "bad",
      error instanceof Error ? error.message : "Compute plan failed.",
    );
  }
});

const renderRoute = (): void => {
  const routed = routeInstruction(instruction.value || "governance");
  targetFloor.value = routed;
  const gate = currentAuthorityContract?.canonical_gate_id;
  routePreview.innerHTML = `<strong>Achilles route:</strong> ${routed} is primary. Neo coordinates and proof returns to this gate.${gate ? ` <small>Authority: ${escapeHtml(gate)}</small>` : " <small>Waiting for the Desktop authority contract.</small>"}`;
};
const renderVoiceGrex = (): void => {
  const context = conversationalGrexContext(instruction.value);
  if (context.selector) {
    byId<HTMLSelectElement>("voice-grex").value = context.selector;
    byId("voice-grex-status").textContent = "Requested context: @" + context.selector + ". Desktop execution routing remains separately governed.";
  } else {
    byId("voice-grex-status").textContent = context.ambiguous ? "Multiple or unknown contexts: clarify before dispatch. No automatic routing." : grexDraftStatus(instruction.value);
  }
};
instruction.addEventListener("input", renderRoute);
instruction.addEventListener("input", renderVoiceGrex);
byId("voice-grex-apply").addEventListener("click", () => {
  try {
    instruction.value = applyConversationalContext(instruction.value, byId<HTMLSelectElement>("voice-grex").value);
    executionMode.value = "review";
    instruction.dispatchEvent(new Event("input", {bubbles:true}));
  } catch (error) {
    byId("voice-grex-status").textContent = error instanceof Error ? error.message : "Context could not be applied.";
  }
});
renderVoiceGrex();
const entryContext = grexContextFromSearch(window.location.search);
if (entryContext.ambiguous) {
  byId("voice-grex-status").textContent = "Unrecognised or ambiguous external context. Select a Grex before applying.";
} else if (entryContext.selector) {
  byId<HTMLSelectElement>("voice-grex").value = entryContext.selector;
  executionMode.value = "review";
  byId("voice-grex-status").textContent = "Requested entry context: @" + entryContext.selector +
    (entryContext.requestedState ? " (" + entryContext.requestedState + ", requested revision)" : "") +
    ". Review only; object admission and execution are not granted. Use context to apply.";
}
const playback = byId("voice-playback-status");
const stopVoicePlayback = () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); };
byId("voice-read-status").addEventListener("click", () => {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    playback.textContent = "Browser speech playback unavailable."; return;
  }
  const statusText = byId("command-result").textContent?.trim();
  if (!statusText) { playback.textContent = "No submission status to read."; return; }
  stopVoicePlayback();
  const utterance = new SpeechSynthesisUtterance(statusText.slice(0, 1000));
  utterance.lang = navigator.language || "en-AU";
  utterance.onerror = () => { playback.textContent = "Speech playback unavailable or interrupted."; };
  utterance.onend = () => { playback.textContent = "Status playback finished."; };
  try { window.speechSynthesis.speak(utterance); playback.textContent = "Reading submission status aloud."; }
  catch { playback.textContent = "Speech playback unavailable."; }
});
byId("voice-stop-status").addEventListener("click", () => {
  stopVoicePlayback(); playback.textContent = "Playback stopped.";
});
window.addEventListener("pagehide", stopVoicePlayback);
const speechWindow = window as unknown as { SpeechRecognition?: DraftSpeechConstructor; webkitSpeechRecognition?: DraftSpeechConstructor };
const disposeVoiceDraft = bindVoiceDraft(instruction, byId<HTMLButtonElement>("voice-draft"),
  byId<HTMLElement>("voice-draft-status"), speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition,
  window.isSecureContext, navigator.language || "en-AU");
window.addEventListener("pagehide", disposeVoiceDraft, {once: true});
renderRoute();

const buildCommand = (): CommandEnvelope => createCommandEnvelope({
  instruction: instruction.value,
  targetFloor: targetFloor.value as Floor,
  priority: priority.value as Priority,
  executionMode: executionMode.value as ExecutionMode,
  authorityContract: currentAuthorityContract,
});

const setResult = (tone: "good" | "warn" | "bad", text: string): void => {
  resultBox.dataset.tone = tone;
  resultBox.textContent = text;
};

const renderPending = (): void => {
  const commands = readPendingCommands();
  byId("pending-count").textContent = String(commands.length);
  const mount = byId("pending-commands");
  if (!commands.length) {
    mount.innerHTML = `<p class="muted">No locally saved commands.</p>`;
    return;
  }
  mount.innerHTML = commands.map((command) => `<article class="task-card"><div><strong>${escapeHtml(command.title)}</strong><span>${escapeHtml(command.target_floor)} · ${escapeHtml(command.priority)} · ${escapeHtml(command.execution_mode)}</span><small>${escapeHtml(command.command_id)}</small></div><div class="task-actions"><button data-send="${escapeHtml(command.command_id)}">Send</button><button data-download="${escapeHtml(command.command_id)}">Download</button></div></article>`).join("");
  mount.querySelectorAll<HTMLButtonElement>("[data-send]").forEach((button) => button.addEventListener("click", async () => {
    const command = commands.find((item) => item.command_id === button.dataset.send);
    if (!command) return;
    try {
      const receipt = await submitDesktopCommand(command);
      removePendingCommand(command.command_id);
      renderPending();
      setResult("good", `Desktop accepted ${receipt.command_id || command.command_id}. Task ${receipt.task_id ?? "created"}.`);
      await refreshDesktop();
    } catch (error) {
      setResult("bad", error instanceof Error ? error.message : "Desktop command failed.");
    }
  }));
  mount.querySelectorAll<HTMLButtonElement>("[data-download]").forEach((button) => button.addEventListener("click", () => {
    const command = commands.find((item) => item.command_id === button.dataset.download);
    if (command) downloadCommand(command);
  }));
};

const renderProjects = (projects: ProjectRecord[]): void => {
  fileViewGeneration++;
  const mount = byId("desktop-projects");
  byId("project-count").textContent = String(projects.length);
  mount.innerHTML = renderProjectCards(projects);
  bindProjectBrowseButtons(mount, async (projectId, button) => {
    const card = button.closest<HTMLElement>("[data-project-card]");
    const filesMount = card?.querySelector<HTMLElement>(".project-files");
    if (!filesMount) return;
    if (button.getAttribute("aria-expanded") === "true") {
      button.setAttribute("aria-expanded", "false");
      button.textContent = "Files";
      fileViewGeneration++;
      const prior = filesMount.querySelector(".project-file-result");
      if (prior) prior.textContent = "";
      filesMount.hidden = true;
      return;
    }
    button.disabled = true;
    button.textContent = "Loading…";
    filesMount.hidden = false;
    filesMount.innerHTML = `<p class="muted">Reading bounded project metadata…</p>`;
    try {
      const response = await listDesktopProjectFiles(projectId);
      filesMount.innerHTML = renderProjectFiles(response);
      bindProjectFileOpenButtons(filesMount, async (selectedProjectId, relativePath, openButton) => {
        const resultMount = filesMount.querySelector<HTMLElement>(".project-file-result");
        if (!resultMount) return;
        const generation = ++fileViewGeneration;
        const ownerSession = requireOwnerSession();
        if (!ownerSession) {
          resultMount.innerHTML = renderProjectFilesError(
            "File preview held: sign in through the NCNB owner gate first.",
          );
          return;
        }
        openButton.disabled = true;
        resultMount.innerHTML = `<p class="muted">Opening read-only result…</p>`;
        try {
          const selected = response.files.find((item) => item.relative_path === relativePath);
          if (selectedProjectId !== response.project.project_id || !selected?.metadata_revision ||
              !/^[a-f0-9]{64}$/.test(selected.metadata_revision)) {
            throw new Error("File revision unavailable; refresh the list.");
          }
          const opened = await openDesktopProjectFile(selectedProjectId, relativePath, ownerSession, undefined, selected.metadata_revision);
          if (generation !== fileViewGeneration || ownerSession !== ownerSessionToken || !resultMount.isConnected) return;
          if (opened.project.project_id !== selectedProjectId || opened.file.relative_path !== relativePath ||
              opened.file.metadata_revision !== selected.metadata_revision) {
            throw new Error("File identity or metadata revision changed; refresh the list.");
          }
          resultMount.innerHTML = renderProjectFileOpenResult(opened);
        } catch (error) {
          if (generation !== fileViewGeneration || ownerSession !== ownerSessionToken || !resultMount.isConnected) return;
          resultMount.innerHTML = renderProjectFilesError(
            error instanceof Error ? error.message : "Project file result is unavailable.",
          );
        } finally {
          openButton.disabled = false;
        }
      });
      button.setAttribute("aria-expanded", "true");
      button.textContent = "Hide files";
    } catch (error) {
      filesMount.innerHTML = renderProjectFilesError(
        error instanceof Error ? error.message : "Project files are unavailable.",
      );
      button.textContent = "Retry files";
    } finally {
      button.disabled = false;
    }
  });
};

const renderResults = (
  response: LocalResultsResponse,
  ownerConfirmationConfigured: boolean,
): void => {
  clearReceiptView();
  const mount = byId("desktop-results");
  const authState = byId("result-auth-state");
  authState.textContent = ownerConfirmationConfigured ? "Owner gate configured" : "Content gate held";
  mount.innerHTML = renderResultReceipts(response, ownerConfirmationConfigured);
  bindResultReceiptButtons(mount, async (resultId, button) => {
    const detailMount = mount.querySelector<HTMLElement>(".result-receipt-detail");
    if (!detailMount) return;
    const generation = ++receiptViewGeneration;
    if (!ownerConfirmationConfigured) {
      detailMount.innerHTML = renderResultReceiptsError(
        "Receipt content is held because owner confirmation is not configured on the local bridge.",
      );
      return;
    }
    const ownerSession = requireOwnerSession();
    if (!ownerSession) {
      detailMount.innerHTML = renderResultReceiptsError(
        "Receipt inspection held: sign in through the NCNB owner gate first.",
      );
      return;
    }
    button.disabled = true;
    detailMount.innerHTML = `<p class="muted">Opening owner-confirmed read-only receipt…</p>`;
    try {
      const selected = response.results.find((item) => item.result_id === resultId);
      if (!selected || !/^[a-f0-9]{64}$/.test(selected.sha256)) {
        throw new Error("Exact receipt revision unavailable; refresh the list.");
      }
      const opened = await openDesktopResult(resultId, ownerSession, undefined, selected.sha256);
      if (generation !== receiptViewGeneration || ownerSession !== ownerSessionToken || !detailMount.isConnected) return;
      if (opened.identity.result_id !== resultId || opened.identity.sha256 !== selected.sha256) {
        throw new Error("Receipt identity or revision changed; refresh the list.");
      }
      detailMount.innerHTML = renderResultReceiptOpen(opened);
    } catch (error) {
      if (generation !== receiptViewGeneration || ownerSession !== ownerSessionToken || !detailMount.isConnected) return;
      detailMount.innerHTML = renderResultReceiptsError(
        error instanceof Error ? error.message : "Local result receipt is unavailable.",
      );
    } finally {
      button.disabled = false;
    }
  });
};

const renderReviews = (reviews: ReviewRecord[]): void => {
  currentReviews = reviews;
  const mount = byId("desktop-reviews");
  if (!reviews.length) {
    mount.innerHTML = `<p class="muted">No project receipts are awaiting review.</p>`;
    return;
  }
  mount.innerHTML = reviews.slice(0, 30).map((review) => {
    const state = review.state || "pending_review";
    const pending = state === "pending_review";
    const actions = pending ? `<div class="task-actions"><button data-review="${escapeHtml(review.review_id)}" data-decision="approve">Approve</button><button data-review="${escapeHtml(review.review_id)}" data-decision="hold">Hold</button><button data-review="${escapeHtml(review.review_id)}" data-decision="reject">Reject</button></div>` : "";
    return `<article class="task-card" ${pending ? 'data-swipe-review tabindex="0" aria-label="Review receipt. Swipe right to choose approve, left to choose reject; confirm the decision in the next step."' : ""}><div><strong>${escapeHtml(review.title || "Project receipt")}</strong><span>${escapeHtml(state)} · ${escapeHtml(review.event_type || "receipt")}</span><small>${escapeHtml(review.summary || review.review_id)}</small>${pending ? '<small>Swipe right: approve · left: reject with reason. Keyboard: → / ←.</small>' : ""}</div>${actions}</article>`;
  }).join("");
  mount.querySelectorAll<HTMLButtonElement>("[data-review]").forEach((button) => button.addEventListener("click", async () => {
    const reviewId = button.dataset.review || "";
    const decision = button.dataset.decision as ReviewDecision;
    const review = currentReviews.find((item) => item.review_id === reviewId);
    if (!review || !reviewId) return;
    const note = window.prompt(`${decision.toUpperCase()}: ${review.title || reviewId}\n${decision === "reject" ? "Reason required:" : "Optional decision note:"}`, "");
    if (note === null) return;
    if (decision === "reject" && !note.trim()) {
      setResult("bad", "Rejection held: add a reason before deciding this receipt.");
      return;
    }
    const ownerSession = requireOwnerSession();
    if (!ownerSession) {
      setResult("bad", "Review decision held: sign in through the NCNB owner gate first.");
      return;
    }
    try {
      const response = await decideDesktopReview(reviewId, decision, note, ownerSession);
      setResult("good", reviewDecisionOutcomeMessage(reviewId, decision, response));
      await refreshDesktop();
    } catch (error) {
      setResult("bad", error instanceof Error ? error.message : "Review decision failed.");
    }
  }));
  mount.querySelectorAll<HTMLElement>("[data-swipe-review]").forEach((card) => {
    let startX = 0;
    let startY = 0;
    let tracking = false;
    const choose = (decision: "approve" | "reject") => {
      card.querySelector<HTMLButtonElement>(`button[data-decision="${decision}"]`)?.click();
    };
    card.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" || (event.target as HTMLElement).closest("button, a, input, textarea")) return;
      startX = event.clientX;
      startY = event.clientY;
      tracking = true;
    });
    card.addEventListener("pointerup", (event) => {
      if (!tracking) return;
      tracking = false;
      const dx = event.clientX - startX;
      if (Math.abs(dx) >= 80 && Math.abs(dx) > Math.abs(event.clientY - startY) * 1.5) {
        choose(dx > 0 ? "approve" : "reject");
      }
    });
    card.addEventListener("pointercancel", () => { tracking = false; });
    card.addEventListener("keydown", (event) => {
      if (event.target !== card || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      event.preventDefault();
      choose(event.key === "ArrowRight" ? "approve" : "reject");
    });
  });
};

const renderCanonicalGraphs = (graphs: RepresentationGraph[]): void => {
  currentRepresentationGraphs = graphs;
  const mount = byId("representation-graphs");
  mount.innerHTML = renderRepresentationGraphs(graphs);
  mount.querySelectorAll<HTMLButtonElement>("[data-representation-review]").forEach((button) => {
    button.addEventListener("click", async () => {
      const reviewId = button.dataset.representationReview || "";
      const decision = button.dataset.decision as RepresentationDecision;
      const scope = (button.dataset.scope || "identity") as "identity" | "edges";
      const edgeIds = scope === "edges"
        ? (button.dataset.edgeIds || "").split("|").filter(Boolean).slice(0, 100)
        : [];
      const graph = currentRepresentationGraphs.find(
        (item) => item.review?.review_id === reviewId,
      );
      if (!reviewId || !graph) return;
      const note = window.prompt(
        `${decision.replace(/_/g, " ").toUpperCase()}: ${graph.object.display_name}\n` +
        `${scope === "identity"
          ? "Identity is reviewed before edges."
          : `${edgeIds.length} bounded edges selected.`}\n` +
        "Optional decision note:",
        "",
      ) ?? "";
      const ownerSession = requireOwnerSession();
      if (!ownerSession) {
        setResult("bad", "Representation decision held: sign in through the NCNB owner gate first.");
        return;
      }
      try {
        await decideRepresentationReview(
          reviewId,
          decision,
          scope,
          edgeIds,
          note,
          ownerSession,
        );
        setResult(
          "good",
          `${reviewId} recorded ${decision}; local staging remains noncanonical until Drive readback.`,
        );
        await refreshDesktop();
      } catch (error) {
        setResult(
          "bad",
          error instanceof Error ? error.message : "Representation review decision failed.",
        );
      }
    });
  });
};

byId<HTMLFormElement>("command-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  currentCommand = null;
  try {
    currentCommand = buildCommand();
    setResult("warn", `Sending ${currentCommand.command_id} to Desktop…`);
    const receipt = await submitDesktopCommand(currentCommand);
    removePendingCommand(currentCommand.command_id);
    renderPending();
    setResult("good", `Accepted by Desktop. Task ${receipt.task_id ?? "created"}; ${receipt.state || "queued for governed processing"}.`);
    await refreshDesktop();
  } catch (error) {
    const rejected = error instanceof DesktopRequestError;
    if (currentCommand && !rejected) storePendingCommand(currentCommand);
    renderPending();
    const detail = error instanceof Error ? error.message : "Desktop unavailable";
    setResult(
      "bad",
      rejected
        ? `${detail} Desktop rejected the command; it was not mislabeled as an offline save.`
        : `${detail}${currentCommand ? " The command envelope was saved locally." : ""}`,
    );
  }
});

byId("save-command").addEventListener("click", () => {
  try {
    currentCommand = buildCommand();
    storePendingCommand(currentCommand);
    renderPending();
    setResult("good", `${currentCommand.command_id} saved locally.`);
  } catch (error) {
    setResult("bad", error instanceof Error ? error.message : "Command could not be saved.");
  }
});

byId("copy-command").addEventListener("click", async () => {
  try {
    currentCommand = buildCommand();
    await navigator.clipboard.writeText(JSON.stringify(currentCommand, null, 2));
    setResult("good", `${currentCommand.command_id} copied as JSON.`);
  } catch (error) {
    setResult("bad", error instanceof Error ? error.message : "Command could not be copied.");
  }
});

const refreshDesktop = async (): Promise<void> => {
  const pill = byId("desktop-pill");
  const desktopState = byId("desktop-state");
  const merovingianState = byId("merovingian-state");
  const remoteAccessState = byId("remote-access-state");
  const remoteAccessDetail = byId("remote-access-detail");
  const pillText = byId("desktop-pill-text");
  const tasksMount = byId("desktop-tasks");
  pill.dataset.state = "checking";
  pillText.textContent = "checking local runtime";
  desktopState.textContent = "Checking";
  merovingianState.textContent = "Checking";
  remoteAccessState.textContent = "Checking";
  remoteAccessDetail.textContent = "private relay gate";
  try {
    const status = await readDesktopStatus();
    currentAuthorityContract = status.authority_contract || null;
    ownerUsername = status.auth?.username || ownerUsername;
    byId<HTMLInputElement>("owner-username").value = ownerUsername;
    if (!ownerSessionToken) {
      byId("owner-auth-state").textContent = status.auth?.configured
        ? status.auth.must_change ? "First change required" : "Sign-in required"
        : "Credential setup held";
      if (!status.auth?.configured) {
        ownerAuthMessage("bad", "The dedicated owner credential is not configured on Desktop.");
      } else if (status.auth.must_change) {
        ownerAuthMessage("warn", "Sign in with the bootstrap password, then complete the required change.");
      }
    }
    renderRoute();
    pill.dataset.state = status.ok ? "online" : "degraded";
    pillText.textContent = status.ok ? "local runtime connected" : "runtime connected; health needs review";
    desktopState.textContent = "Online";
    merovingianState.textContent = status.merovingian?.status === "pass" ? "Healthy" : "Degraded";
    const remoteAccess = remoteAccessPresentation(status.remote_access);
    remoteAccessState.textContent = remoteAccess.label;
    remoteAccessDetail.textContent = remoteAccess.detail;
    const cascade = status.test_cascade;
    byId("cascade-mode").textContent = cascade?.mode === "corpus_bound"
      ? "Corpus-bound planning"
      : "Cascade unavailable";
    byId("cascade-activation").textContent = cascade?.activation_state === "active"
      ? "Active"
      : cascade?.activation_state === "held"
        ? "Held"
        : "Prepared · activation gated";
    byId("cascade-boundary").textContent = cascade?.dependency_gate
      ? `Results unknown until execution · downstream gate: ${cascade.dependency_gate}.`
      : "Corpus inputs and dependency receipts remain required before governed execution.";

    const nodeExchange = status.node_exchange;
    const nodePresentation = nodeExchangePresentation(nodeExchange);
    byId("node-exchange-node").textContent = nodeExchange?.node_id
      ? `Node ${nodeExchange.node_id}`
      : "Node identity unavailable";
    byId("node-exchange-transfer").textContent = nodePresentation.transfer;
    byId("node-exchange-compute").textContent = nodePresentation.compute;
    byId("node-exchange-boundary").textContent = nodePresentation.boundary;
    byId("node-exchange-peer").textContent = nodeExchange?.compute?.peer_compute_verified
      ? "Peer compute verified"
      : nodeExchange?.activation?.host_root_registry_ready
        ? "Local root registry ready"
        : "Root registry pending";
    if (nodeExchange?.node_id) {
      byId<HTMLInputElement>("node-transfer-source-node").value = nodeExchange.node_id;
      byId<HTMLInputElement>("node-compute-target").value = nodeExchange.node_id;
    }

    const capabilityMount = byId("cgx-capability-surface");
    if (ownerSessionToken) {
      const session = ownerSessionToken;
      try {
        const surface = await readCgxDynamicSurface(session);
        if (session === ownerSessionToken) {
          const roles = surface.roles.map((role) => `<span class="badge">${escapeHtml(role.floor)}</span>`).join(" ");
          const routes = surface.routes.map((route) =>
            `<span class="badge" title="${escapeHtml(route.gate)}">${escapeHtml(route.id)} · ${escapeHtml(route.state)}</span>`
          ).join(" ");
          capabilityMount.innerHTML = `<p class="eyebrow">Backend-derived CGX capabilities</p><h2>${surface.route_count} scoped routes · review-only</h2><p class="muted">Revision ${escapeHtml(surface.source_view_sha256.slice(0, 12))} · no execution or mint authorization inferred.</p><div class="flow">${roles}</div><details><summary>Registered capability catalogue</summary><div class="flow" style="flex-wrap:wrap">${routes}</div></details>`;
          mountCgxNativeCheckpointUi(capabilityMount, surface, session, () => session === ownerSessionToken);
          try {
            const family = await readCgxFamilyTopology(session);
            if (session === ownerSessionToken && capabilityMount.isConnected) {
              const familyPanel = document.createElement("details");
              const selectorRows = family.selectors.map((entry) =>
                '<li><strong>' + escapeHtml(entry.selector) + '</strong> · ' +
                entry.available_routes + ' available / ' + entry.gated_routes +
                ' gated · native admission pending</li>'
              ).join("");
              const contentRows = family.content_groups.map((item) =>
                '<li><strong>' + escapeHtml(item.display_name) + '</strong> · ' +
                item.bytes + ' bytes · ' + escapeHtml(item.sha256.slice(0, 12)) +
                (item.reference_names.length > 1
                  ? ' · same-byte names: ' + item.reference_names.map(escapeHtml).join(' ≡ ')
                  : '') +
                ' · observation only, not native object admission</li>'
              ).join("");
              const retainedEmpty = family.retained_empty_carrier_names.length;
              familyPanel.innerHTML =
                '<summary>CGX family · ' + family.selector_count + ' registered selectors</summary>' +
                '<p class="muted">' + family.installed_carrier_count +
                ' observed .cgx filenames consolidated into ' + family.content_groups.length +
                ' content groups (' + family.collapsed_alias_card_count +
                ' duplicate display card(s) suppressed). Identical bytes do not prove semantic identity or native mint.</p>' +
                '<ul>' + selectorRows + '</ul>' +
                '<details><summary>One content card per unique hash</summary><ul>' +
                contentRows + '</ul></details>' +
                '<p class="muted">Storage namespace ' +
                (family.storage_root_is_alias ? 'resolves through an existing alias/junction' : 'is a direct root') +
                '. Zero-byte carrier holds: ' + retainedEmpty +
                '. Deleted: ' + (family.deletion_performed ? 'yes' : 'no') +
                '. No carrier aliases are deletion-authorised by this presentation.</p>';
              capabilityMount.appendChild(familyPanel);
            }
          } catch {
            if (session === ownerSessionToken && capabilityMount.isConnected) {
              const note = document.createElement("p");
              note.className = "muted";
              note.textContent = "Family topology pending deployment or source admission.";
              capabilityMount.appendChild(note);
            }
          }
        }
      } catch {
        capabilityMount.textContent = "CGX capability projection unavailable; registry or owner session held.";
      }
    } else {
      capabilityMount.textContent = "Sign in as owner to hydrate the read-only CGX capability projection.";
    }

    try {
      const tasks = await listDesktopTasks();
      tasksMount.innerHTML = tasks.length ? tasks.map((task) => `<article class="task-card"><div><strong>${escapeHtml(String(task.title || "Untitled task"))}</strong><span>${escapeHtml(String(task.status || "unknown"))} · ${escapeHtml(String(task.priority || "normal"))}</span><small>Task ${escapeHtml(String(task.id || ""))}</small></div></article>`).join("") : `<p class="muted">Desktop queue is clear.</p>`;
    } catch {
      tasksMount.innerHTML = `<p class="muted">Desktop is online, but task listing is unavailable.</p>`;
    }

    try {
      const projectResponse = await listDesktopProjects();
      renderProjects(projectResponse.projects);
    } catch {
      renderProjects([]);
    }

    try {
      renderReviews(await listDesktopReviews());
    } catch {
      renderReviews([]);
    }

    try {
      renderResults(await listDesktopResults(), status.auth?.configured === true);
    } catch (error) {
      byId("result-auth-state").textContent = status.auth?.configured === true
        ? "Owner gate configured"
        : "Content gate held";
      byId("desktop-results").innerHTML = renderResultReceiptsError(
        error instanceof Error ? error.message : "Local result metadata is unavailable.",
      );
    }

    try {
      renderCanonicalGraphs(await listRepresentationGraphs());
    } catch (error) {
      currentRepresentationGraphs = [];
      const reason = status.representation_edge?.enabled === false
        ? "Canonical representation objects are intentionally disabled by the current launch gate."
        : error instanceof Error ? error.message : "Representation objects are unavailable.";
      byId("representation-graphs").innerHTML = `<article class="panel"><p class="eyebrow">Objects unavailable</p><h2>Feature-gated, not empty</h2><p class="muted">${escapeHtml(reason)}</p></article>`;
    }
  } catch {
    currentAuthorityContract = null;
    renderRoute();
    pill.dataset.state = "offline";
    pillText.textContent = "start LightSpeed Desktop and the local bridge";
    desktopState.textContent = "Offline";
    merovingianState.textContent = "Offline";
    remoteAccessState.textContent = "Unavailable";
    remoteAccessDetail.textContent = "Desktop bridge is offline.";
    byId("cascade-mode").textContent = "Desktop offline";
    byId("cascade-activation").textContent = "Unavailable";
    byId("cascade-boundary").textContent = "Start the local Desktop bridge to read the corpus-cascade contract.";
    byId("node-exchange-node").textContent = "Node exchange unavailable";
    byId("node-exchange-peer").textContent = "Peer state unknown";
    byId("node-exchange-transfer").textContent = "Desktop bridge is offline.";
    byId("node-exchange-compute").textContent = "Desktop bridge is offline.";
    byId("node-exchange-boundary").textContent = "Start the local Desktop bridge before planning transfer or compute.";
    byId("cgx-capability-surface").textContent = "Desktop offline; CGX capability projection unavailable.";
    byId("project-count").textContent = "0";
    tasksMount.innerHTML = `<p class="muted">Desktop is offline. Commands can still be saved, copied or downloaded.</p>`;
    byId("desktop-projects").innerHTML = `<p class="muted">Project registry unavailable while Desktop is offline.</p>`;
    byId("desktop-reviews").innerHTML = `<p class="muted">Review queue unavailable while Desktop is offline.</p>`;
    byId("owner-auth-state").textContent = "Desktop offline";
    ownerAuthMessage("bad", "Start the local Desktop bridge before signing in.");
    byId("result-auth-state").textContent = "Desktop offline";
    byId("desktop-results").innerHTML = `<p class="muted">Fixed local result metadata is unavailable while Desktop is offline.</p>`;
    renderCanonicalGraphs([]);
  }
};

byId("refresh-desktop").addEventListener("click", () => void refreshDesktop());
renderPending();
void refreshDesktop();

const presence = createDesktopPresenceProbe(() => readDesktopStatus(), state => {
  const target = byId("desktop-presence");
  target.dataset.state = state.state;
  target.textContent = state.detail;
});
let presenceSuspended = false;
const pollPresence = () => {
  if (!presenceSuspended && !document.hidden && navigator.onLine) void presence.poll();
};
const updatePresence = () => {
  if (presenceSuspended || document.hidden || !navigator.onLine) presence.invalidate();
  else pollPresence();
};
window.addEventListener("online", updatePresence);
window.addEventListener("offline", updatePresence);
document.addEventListener("visibilitychange", updatePresence);
window.addEventListener("pagehide", () => { presenceSuspended = true; presence.invalidate(); });
window.addEventListener("pageshow", () => { presenceSuspended = false; updatePresence(); });
window.setInterval(pollPresence, 30_000);
updatePresence();

const objectReviewMount = byId("object-review-catalogue");
const objectReviewUrl = new URL("./data/cgx_object_review_catalogue.json", document.baseURI).toString();
const componentAtlasUrl = new URL("./data/component_geometry_atlas_public_review.json", document.baseURI).toString();
void loadObjectReview(
  async () => {
    const response = await fetch(objectReviewUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Object review catalogue returned HTTP ${response.status}`);
    return (await response.json()) as ObjectReviewCatalogue;
  },
  async () => {
    const response = await fetch(componentAtlasUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Component atlas review projection returned HTTP ${response.status}`);
    return (await response.json()) as ComponentAtlas;
  },
).then(({ html, atlas }) => {
  objectReviewMount.innerHTML = html;
  bindObjectReview(objectReviewMount, atlas);
}).catch((error) => {
  const message = error instanceof Error ? error.message : "CGX object review catalogue unavailable.";
  objectReviewMount.innerHTML = `<article class="panel"><p class="eyebrow">CGX object review</p><h2>Catalogue unavailable</h2><p class="muted">${escapeHtml(message)}</p></article>`;
});

const cgxReviewMount = byId("cgx-review-lens");
const cgxReviewUrl = new URL("./data/cgx_internal_review_projection.json", document.baseURI).toString();
void loadCgxReviewProjection(async () => {
  const response = await fetch(cgxReviewUrl, { cache: "no-store" });
  if (!response.ok) throw new Error(`CGX review projection returned HTTP ${response.status}`);
  return (await response.json()) as CgxReviewProjection;
}).then(({ html }) => {
  cgxReviewMount.innerHTML = html;
  bindCgxReviewProjection(cgxReviewMount);
}).catch((error) => {
  const message = error instanceof Error ? error.message : "CGX review projection unavailable.";
  cgxReviewMount.innerHTML = `<article class="panel"><p class="eyebrow">.cgx review lens</p><h2>Projection unavailable</h2><p class="muted">${escapeHtml(message)}</p></article>`;
});

const type1CatalogueMount = byId("type1-catalogue-projection");
const type1CatalogueUrl = new URL("./data/type1_catalogue_projection.json", document.baseURI).toString();
void loadType1CatalogueProjection(async () => {
  const response = await fetch(type1CatalogueUrl, { cache: "no-store" });
  if (!response.ok) throw new Error(`Type-I catalogue projection returned HTTP ${response.status}`);
  return (await response.json()) as Type1CatalogueProjection;
}).then((html) => { type1CatalogueMount.innerHTML = html; }).catch((error) => {
  const message = error instanceof Error ? error.message : "Type-I catalogue projection unavailable.";
  type1CatalogueMount.innerHTML = `<article class="panel"><p class="eyebrow">Type-I PrintSpace</p><h2>Projection unavailable</h2><p class="muted">${escapeHtml(message)}</p></article>`;
});

const exchangeMount = byId("neo-exchange");
const projectionUrl = new URL("./data/neo_exchange.json", document.baseURI).toString();
void loadNeoExchange(async () => {
  const response = await fetch(projectionUrl, { cache: "no-store" });
  if (!response.ok) throw new Error(`Neo exchange returned HTTP ${response.status}`);
  return response.json();
}).then((exchange) => { exchangeMount.innerHTML = renderExchangePanel(exchange); });

const tir173Inspector = byId<HTMLDetailsElement>("tir173-object-inspector");
const tir173Mount = byId("tir173-object-mount");
tir173Inspector.addEventListener("toggle", () => {
  if (!tir173Inspector.open || tir173Mount.dataset.state === "loading" || tir173Mount.dataset.state === "ready") return;
  tir173Mount.dataset.state = "loading";
  tir173Mount.textContent = "Loading contextual review lens…";
  void import("./tir173PublicPreview").then(({ mountTir173PublicPreview }) =>
    mountTir173PublicPreview(tir173Mount)
  ).then(() => {
    tir173Mount.dataset.state = "ready";
  }).catch(() => {
    tir173Mount.dataset.state = "failed";
    tir173Mount.textContent = "Review lens unavailable. Close and reopen to retry.";
  });
});

const activateView = (view: string): void => {
  const target = Array.from(document.querySelectorAll<HTMLButtonElement>(".tab")).find(
    button => button.dataset.view === view
  )?.dataset.view || "command";
  if (target === "filespace") {
    const frame = document.querySelector<HTMLIFrameElement>("#filespace-reader")!;
    if (!frame.srcdoc) {
      void import("./filespaceReader").then(({ readerDocument, localCarrierExpectation }) => {
        if (!frame.srcdoc) frame.srcdoc = readerDocument(localCarrierExpectation(window.location.search, window.location.hostname));
      }).catch(() => {
        document.querySelector("#filespace-load")!.textContent = "The FileSpace reader could not load. Reopen this view to retry.";
      });
    }
  }
  document.querySelectorAll(".tab").forEach((item) => item.classList.remove("active"));
  document.querySelectorAll(".view").forEach((item) => item.classList.remove("active"));
  document.querySelector<HTMLButtonElement>(`.tab[data-view="${target}"]`)?.classList.add("active");
  byId(`view-${target}`).classList.add("active");
};

document.querySelectorAll<HTMLButtonElement>(".tab").forEach((button) => button.addEventListener("click", () => {
  const view = button.dataset.view || "command";
  activateView(view);
  const nextHash = view === "command" ? "" : `#${view}`;
  if (window.location.hash !== nextHash) window.history.replaceState(null, "", nextHash || window.location.pathname + window.location.search);
}));

window.addEventListener("hashchange", () => activateView(window.location.hash.replace(/^#/, "") || "command"));
activateView(window.location.hash.replace(/^#/, "") || "command");
