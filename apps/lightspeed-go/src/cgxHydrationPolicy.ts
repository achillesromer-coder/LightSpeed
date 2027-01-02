/** GUIOS hydration policy editor. This is a local, review-only configuration surface.
 * It does NOT invoke remote providers, write native authority, or restart workers. */
export type HydrationMode = "pinned" | "owner-on-use" | "member-on-use" | "manual";
export type HydrationCadence = {
  /** Zero disables that individual cadence; times in seconds. */
  tickerSeconds: number;
  /** Expected worker liveness reporting interval; never fabricates a heartbeat. */
  heartbeatSeconds: number;
  /** Read-only contextual refresh interval; not a worker launch. */
  hydrationSeconds: number;
  /** Zero means no idle dehydration. */
  idleSeconds: number;
};
export type HydrationPolicy = {
  capability: string;
  included: boolean;
  mode: HydrationMode;
  cadence?: HydrationCadence;
};
export const DEFAULT_CADENCE: HydrationCadence = {
  tickerSeconds: 0, heartbeatSeconds: 0, hydrationSeconds: 0, idleSeconds: 0,
};
const rate = (value: unknown, minimum: number): number => {
  const n = Number(value);
  return Number.isFinite(n) && Number.isInteger(n) && n >= minimum && n <= 2592000 ? n : 0;
};
export function normalizeCadence(value: unknown): HydrationCadence {
  const c = value && typeof value === "object" ? value as Partial<HydrationCadence> : {};
  return {
    tickerSeconds: rate(c.tickerSeconds, 60),
    heartbeatSeconds: rate(c.heartbeatSeconds, 5),
    hydrationSeconds: rate(c.hydrationSeconds, 60),
    idleSeconds: rate(c.idleSeconds, 60),
  };
}
export type CadenceSignal = "ticker" | "heartbeat" | "hydrate";
export type CadenceDecision =
  | "excluded" | "disabled" | "not-due" | "on-demand-only"
  | "denied" | "read-only-due" | "liveness-check-due";
/** Pure planning only. Native scheduler must independently enforce ACL, leases, budgets and DBR. */
export function assessCadence(
  policy: HydrationPolicy,
  signal: CadenceSignal,
  elapsedSeconds: number,
  context: HydrationContext,
): CadenceDecision {
  if (!policy.included) return "excluded";
  const c = normalizeCadence(policy.cadence);
  const interval = signal === "ticker" ? c.tickerSeconds
    : signal === "heartbeat" ? c.heartbeatSeconds : c.hydrationSeconds;
  if (!interval) return "disabled";
  if (policy.mode !== "pinned") return "on-demand-only";
  if (!context.authenticated || !context.authorized || !context.activeLease ||
      context.actor === "anonymous") return "denied";
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < interval) return "not-due";
  // A heartbeat cadence requests a liveness observation; it cannot assert an agent is alive.
  if (signal === "heartbeat") return "liveness-check-due";
  if (context.effect !== "read") return "denied";
  return "read-only-due";
}
export type HydrationProfile = {
  schema: "cgx.hydration.profile.v1";
  policies: HydrationPolicy[];
};
export type HydrationContext = {
  authenticated: boolean;
  authorized: boolean;
  activeLease: boolean;
  actor: "owner" | "member" | "anonymous";
  effect: "read" | "write" | "worker" | "credential" | "physical";
};
export type HydrationDecision =
  | "ignore" | "manual-review" | "deny" | "read-only" | "approval-required";
export const HYDRATION_CAPABILITIES = [
  "NCR minimal heartbeat", "CGX object facets", "FileSpace", "DataSpace", "LOAD",
  "Intelligences", "Automations", "Agent and worker tools",
  "Remote Desktop Commander", "Website and API endpoints",
  "SocialSpace collaboration",
] as const;
const STORAGE_KEY = "cgx.guios.hydration.profile.v1";
const MODES: HydrationMode[] = ["pinned", "owner-on-use", "member-on-use", "manual"];
export const DEFAULT_HYDRATION_PROFILE: HydrationProfile = {
  schema: "cgx.hydration.profile.v1",
  policies: HYDRATION_CAPABILITIES.map(capability => ({
    capability, included: false, mode: "manual" as HydrationMode,
    cadence: { ...DEFAULT_CADENCE },
  })),
};
/** Reject unknown capability IDs and fail closed on unknown modes. */
export function normalizeHydrationProfile(
  value: unknown, trustedCapabilities: readonly string[] = HYDRATION_CAPABILITIES,
): HydrationProfile {
  const candidate = value && typeof value === "object" ? value as Partial<HydrationProfile> : {};
  const rows = Array.isArray(candidate.policies) ? candidate.policies : [];
  // Additional facets must originate from an authenticated owning runtime catalogue.
  const catalogue = [...new Set(trustedCapabilities)]
    .filter(name => typeof name === "string" && name.trim().length > 0 && name.length <= 120).slice(0, 256);
  return {
    schema: "cgx.hydration.profile.v1",
    policies: catalogue.map(capability => {
      const incoming = rows.find(row => row && row.capability === capability);
      return {
        capability,
        included: incoming?.included === true,
        mode: incoming && MODES.includes(incoming.mode as HydrationMode) ? incoming.mode : "manual",
        cadence: normalizeCadence(incoming?.cadence),
      };
    }),
  };
}
/** Candidate only: must be independently enforced again by the actual owning runtime. */
export function evaluateHydrationPolicy(
  policy: HydrationPolicy, context: HydrationContext,
): HydrationDecision {
  if (!policy.included) return "ignore";
  if (policy.mode === "manual") return "manual-review";
  if (!context.authenticated || !context.authorized || !context.activeLease) return "deny";
  if (context.actor === "anonymous") return "deny";
  if (policy.mode === "owner-on-use" && context.actor !== "owner") return "deny";
  if (context.effect !== "read") return "approval-required";
  return "read-only";
}
/**
 * One shared sparse-hydration planning pass. Each facet retains independent
 * observation clocks; output is an ordered plan, NEVER a dispatched command.
 * The native owner scheduler must apply independent fresh ACL, leases, budgets,
 * backoff, source hashes, and DBR receipts before performing any operation.
 */
export type SparseCadenceEvent = {
  capability: string;
  signal: CadenceSignal;
  decision: "read-only-due" | "liveness-check-due";
};
export type SparseCadenceElapsed = Partial<
  Record<string, Partial<Record<CadenceSignal, number>>>
>;
export function planSparseCadence(
  profile: HydrationProfile,
  elapsedByCapability: SparseCadenceElapsed,
  contextByCapability: Partial<Record<string, HydrationContext>>,
  maximumEvents = 8,
  trustedCapabilities: readonly string[] = HYDRATION_CAPABILITIES,
): SparseCadenceEvent[] {
  const result: SparseCadenceEvent[] = [];
  // One shared plan; no separate per-capability background timers or queues.
  for (const policy of normalizeHydrationProfile(profile, trustedCapabilities).policies) {
    const context = contextByCapability[policy.capability];
    if (!context) continue; // No assumed auth from a UI selection.
    for (const signal of ["heartbeat", "hydrate", "ticker"] as const) {
      const elapsed = elapsedByCapability[policy.capability]?.[signal];
      if (typeof elapsed !== "number") continue; // No synthetic freshness.
      const decision = assessCadence(policy, signal, elapsed, context);
      if (decision === "read-only-due" || decision === "liveness-check-due")
        result.push({ capability: policy.capability, signal, decision });
    }
  }
  const limit = Number.isInteger(maximumEvents) && maximumEvents > 0
    ? Math.min(maximumEvents, 64) : 0;
  return result.slice(0, limit);
}
/**
 * First-family, object-owned activation eligibility. This is an ordered
 * review PLAN, not a dispatcher, admission, lease issuer, persistent timer,
 * or shared worker. The owning Grex must verify every fact again at invocation.
 * A local readback is distinct from grant-controlled autonomous operation.
 */
export type GrexActivationKind = "local-readback" | "native-work";
export type GrexActivationCandidate = {
  objectId: string;
  capability: string;
  kind: GrexActivationKind;
  identityVerified: boolean;
  workerDigestVerified: boolean;
  sourcePinned: boolean;
  ownerStop: boolean;
  /** Existing object-specific signed native execution grant, not chat assent. */
  nativeGrantVerified: boolean;
  /** Existing native lease for the exact action, not a GUIOS preference. */
  nativeLeaseCurrent: boolean;
  /** Existing object-specific readback contract admits this exact source. */
  localReadbackPermitted: boolean;
};
export type GrexActivationPlan = {
  readonly state: "REVIEW_PLAN_ONLY";
  readonly slots: readonly { readonly objectId: string; readonly capability: string;
    readonly kind: GrexActivationKind }[];
  readonly held: readonly { readonly objectId: string; readonly reason: string }[];
  readonly sharedQueueCreated: false;
  readonly existingObjectsMutated: false;
  readonly nativeDispatched: false;
  readonly publicReleased: false;
};
const GREX_ID = /^cgx:(?:local|root|phase-a|domain):[A-Za-z0-9._-]{1,96}$/;
/** Process no more than four distinct object-owned candidates in one bounded wave. */
export function planGrexActivationGroup(
  candidates: readonly GrexActivationCandidate[],
  maximumConcurrent = 2,
): GrexActivationPlan {
  const slots: { objectId: string; capability: string; kind: GrexActivationKind }[] = [];
  const held: { objectId: string; reason: string }[] = [];
  const seen = new Set<string>();
  const limit = Number.isInteger(maximumConcurrent) && maximumConcurrent >= 1
    ? Math.min(maximumConcurrent, 4) : 0;
  for (const candidate of candidates.slice(0, 32)) {
    const id = candidate.objectId;
    let reason = "";
    if (!GREX_ID.test(id) || typeof candidate.capability !== "string"
      || candidate.capability.length === 0 || candidate.capability.length > 120) {
      reason = "UNQUALIFIED_ID_OR_CAPABILITY";
    } else if (seen.has(id)) reason = "DUPLICATE_OBJECT_IN_WAVE";
    else if (candidate.ownerStop) reason = "OWNER_STOP";
    else if (!candidate.identityVerified || !candidate.workerDigestVerified) reason = "IDENTITY_OR_WORKER_UNVERIFIED";
    else if (!candidate.sourcePinned) reason = "SOURCE_NOT_PINNED";
    else if (candidate.kind === "local-readback" && !candidate.localReadbackPermitted)
      reason = "LOCAL_READBACK_NOT_PERMITTED";
    else if (candidate.kind === "native-work" &&
      (!candidate.nativeGrantVerified || !candidate.nativeLeaseCurrent))
      reason = "NATIVE_GRANT_OR_LEASE_MISSING";
    else if (candidate.kind !== "local-readback" && candidate.kind !== "native-work")
      reason = "UNKNOWN_EXECUTION_KIND";
    else if (slots.length >= limit) reason = "NEXT_BOUNDED_WAVE";
    if (GREX_ID.test(id)) seen.add(id);
    if (reason) held.push({ objectId: id, reason });
    else slots.push({ objectId: id, capability: candidate.capability, kind: candidate.kind });
  }
  return { state: "REVIEW_PLAN_ONLY", slots, held,
    sharedQueueCreated: false, existingObjectsMutated: false,
    nativeDispatched: false, publicReleased: false };
}

/** This only marks eligibility; dehydration still needs the owning runtime's receipt. */
export function eligibleForIdleDehydration(policy: HydrationPolicy, idleSeconds: number): boolean {
  const threshold = normalizeCadence(policy.cadence).idleSeconds;
  return policy.included && policy.mode !== "pinned" &&
    threshold > 0 && Number.isFinite(idleSeconds) && idleSeconds >= threshold;
}
const OPTIONS: Array<[HydrationMode, string]> = [
  ["manual", "Manual / ask when needed"],
  ["pinned", "Always hydrated (eligible read-only facets)"],
  ["owner-on-use", "Rehydrate on authorized owner use"],
  ["member-on-use", "Rehydrate on authorized collaborator use"],
];
const escapeText = (s: string): string => s.replace(/&/g, "&amp;")
  .replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function readDraft(trustedCapabilities: readonly string[]): HydrationProfile {
  try { return normalizeHydrationProfile(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"), trustedCapabilities); }
  catch { return normalizeHydrationProfile(null, trustedCapabilities); }
}
export function mountCgxHydrationPolicies(
  root: HTMLElement, trustedCapabilities: readonly string[] = HYDRATION_CAPABILITIES,
): void {
  const system = root.querySelector<HTMLElement>("#view-system");
  if (!system || system.querySelector("[data-cgx-hydration]")) return;
  const profile = readDraft(trustedCapabilities);
  const section = document.createElement("article");
  section.className = "panel cgx-hydration-panel";
  section.dataset.cgxHydration = "draft";
  section.innerHTML = [
    '<div class="panel-head"><div><p class="eyebrow">CGX capability policies</p>',
    '<h2>Sparse hydration and rehydration</h2></div>',
    '<span class="badge">Local draft · no runtime grants</span></div>',
    '<details><summary>Configure capabilities and triggers</summary>',
    '<p class="muted">Sparse hydration: each capability has independent ticker, liveness and context-refresh intervals. Zero disables an interval. Most capabilities may remain off. This is only a proposed policy, not a scheduler or proof of worker health.</p>',
    '<div class="cgx-hydration-rows">',
    ...profile.policies.map((policy, index) =>
      '<div class="cgx-hydration-row"><label><input type="checkbox" data-hydration-include="' +
      index + '"' + (policy.included ? ' checked' : '') +
      '> Include ' + escapeText(policy.capability) + '</label>' +
      '<label>Behavior <select data-hydration-mode="' + index + '">' +
      OPTIONS.map(([value, label]) => '<option value="' + value + '"' +
        (policy.mode === value ? ' selected' : '') + '>' + escapeText(label) + '</option>').join("") +
      '</select></label>' +
      '<details class="cgx-hydration-cadence"><summary>Independent cadence</summary>' +
      ([
        ["tickerSeconds", "Ticker interval (seconds; 0 = off)"],
        ["heartbeatSeconds", "Expected heartbeat interval (seconds; 0 = off)"],
        ["hydrationSeconds", "Context hydration interval (seconds; 0 = off)"],
        ["idleSeconds", "Dehydrate after idle (seconds; 0 = disabled)"],
      ] as const).map(([key, title]) =>
        '<label>' + title + '<input type="number" min="0" max="2592000" step="1" data-hydration-cadence="' +
        index + ':' + key + '" value="' + (policy.cadence?.[key] ?? 0) +
        '"></label>'
      ).join("") +
      '<small>Always hydrated schedules eligible read-only checks only. On-use modes run only after authorized use. Heartbeat means observation, never automatic worker revival.</small>' +
      '</details></div>'
    ),
    '</div><div class="actions"><button type="button" data-hydration-save>Save local policy draft</button>',
    '<button type="button" data-hydration-export>Export policy JSON</button></div>',
    '<p role="status" aria-live="polite" data-hydration-result>Not yet applied to a native Grex.</p>',
    '</details>',
  ].join("");
  system.append(section);
  const collect = (): HydrationProfile => ({
    schema: "cgx.hydration.profile.v1",
    policies: profile.policies.map((entry, index) => ({
      capability: entry.capability,
      included: !!section.querySelector<HTMLInputElement>('[data-hydration-include="' + index + '"]')?.checked,
      mode: section.querySelector<HTMLSelectElement>('[data-hydration-mode="' + index + '"]')?.value as HydrationMode,
      cadence: normalizeCadence(Object.fromEntries(
        (["tickerSeconds", "heartbeatSeconds", "hydrationSeconds", "idleSeconds"] as const).map(key => [
          key, section.querySelector<HTMLInputElement>('[data-hydration-cadence="' + index + ':' + key + '"]')?.value,
        ]),
      )),
    })),
  });
  const status = section.querySelector<HTMLElement>("[data-hydration-result]")!;
  section.querySelector<HTMLButtonElement>("[data-hydration-save]")!.addEventListener("click", () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeHydrationProfile(collect(), trustedCapabilities)));
      status.textContent = "Saved as a local review draft. Native hydration and grants are unchanged.";
    } catch { status.textContent = "Local storage unavailable; export the draft instead."; }
  });
  section.querySelector<HTMLButtonElement>("[data-hydration-export]")!.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(normalizeHydrationProfile(collect(), trustedCapabilities), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "cgx-hydration-policy-review.json";
    link.click();
    URL.revokeObjectURL(url);
    status.textContent = "Exported policy review JSON. No permissions or runtime state changed.";
  });
}
