/** GUIOS hydration policy editor. This is a local, review-only configuration surface.
 * It does NOT invoke remote providers, write native authority, or restart workers. */
export type HydrationMode = "pinned" | "owner-on-use" | "member-on-use" | "manual";
export type HydrationPolicy = {
  capability: string;
  included: boolean;
  mode: HydrationMode;
};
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
  "CGX object facets", "FileSpace", "DataSpace", "LOAD",
  "Agent and worker tools", "Remote Desktop Commander",
  "Website and API endpoints", "SocialSpace collaboration",
] as const;
const STORAGE_KEY = "cgx.guios.hydration.profile.v1";
const MODES: HydrationMode[] = ["pinned", "owner-on-use", "member-on-use", "manual"];
export const DEFAULT_HYDRATION_PROFILE: HydrationProfile = {
  schema: "cgx.hydration.profile.v1",
  policies: HYDRATION_CAPABILITIES.map(capability => ({
    capability, included: false, mode: "manual" as HydrationMode,
  })),
};
/** Reject unknown capability IDs and fail closed on unknown modes. */
export function normalizeHydrationProfile(value: unknown): HydrationProfile {
  const candidate = value && typeof value === "object" ? value as Partial<HydrationProfile> : {};
  const rows = Array.isArray(candidate.policies) ? candidate.policies : [];
  return {
    schema: "cgx.hydration.profile.v1",
    policies: HYDRATION_CAPABILITIES.map(capability => {
      const incoming = rows.find(row => row && row.capability === capability);
      return {
        capability,
        included: incoming?.included === true,
        mode: incoming && MODES.includes(incoming.mode as HydrationMode) ? incoming.mode : "manual",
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
const OPTIONS: Array<[HydrationMode, string]> = [
  ["manual", "Manual / ask when needed"],
  ["pinned", "Always hydrated (eligible read-only facets)"],
  ["owner-on-use", "Rehydrate on authorized owner use"],
  ["member-on-use", "Rehydrate on authorized collaborator use"],
];
const escapeText = (s: string): string => s.replace(/&/g, "&amp;")
  .replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function readDraft(): HydrationProfile {
  try { return normalizeHydrationProfile(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); }
  catch { return normalizeHydrationProfile(null); }
}
export function mountCgxHydrationPolicies(root: HTMLElement): void {
  const system = root.querySelector<HTMLElement>("#view-system");
  if (!system || system.querySelector("[data-cgx-hydration]")) return;
  const profile = readDraft();
  const section = document.createElement("article");
  section.className = "panel cgx-hydration-panel";
  section.dataset.cgxHydration = "draft";
  section.innerHTML = [
    '<div class="panel-head"><div><p class="eyebrow">CGX capability policies</p>',
    '<h2>Sparse hydration and rehydration</h2></div>',
    '<span class="badge">Local draft · no runtime grants</span></div>',
    '<details><summary>Configure capabilities and triggers</summary>',
    '<p class="muted">Choose which facets remain warm, react to your use, or react to a permitted collaborator. All triggers are proposals until checked by the owning runtime against identity, ACL, expiry and lease. No worker or credential is reactivated here.</p>',
    '<div class="cgx-hydration-rows">',
    ...profile.policies.map((policy, index) =>
      '<div class="cgx-hydration-row"><label><input type="checkbox" data-hydration-include="' +
      index + '"' + (policy.included ? ' checked' : '') +
      '> Include ' + escapeText(policy.capability) + '</label>' +
      '<label>Behavior <select data-hydration-mode="' + index + '">' +
      OPTIONS.map(([value, label]) => '<option value="' + value + '"' +
        (policy.mode === value ? ' selected' : '') + '>' + escapeText(label) + '</option>').join("") +
      '</select></label></div>'
    ),
    '</div><div class="actions"><button type="button" data-hydration-save>Save local policy draft</button>',
    '<button type="button" data-hydration-export>Export policy JSON</button></div>',
    '<p role="status" aria-live="polite" data-hydration-result>Not yet applied to a native Grex.</p>',
    '</details>',
  ].join("");
  system.append(section);
  const collect = (): HydrationProfile => ({
    schema: "cgx.hydration.profile.v1",
    policies: HYDRATION_CAPABILITIES.map((capability, index) => ({
      capability,
      included: !!section.querySelector<HTMLInputElement>('[data-hydration-include="' + index + '"]')?.checked,
      mode: section.querySelector<HTMLSelectElement>('[data-hydration-mode="' + index + '"]')?.value as HydrationMode,
    })),
  });
  const status = section.querySelector<HTMLElement>("[data-hydration-result]")!;
  section.querySelector<HTMLButtonElement>("[data-hydration-save]")!.addEventListener("click", () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeHydrationProfile(collect())));
      status.textContent = "Saved as a local review draft. Native hydration and grants are unchanged.";
    } catch { status.textContent = "Local storage unavailable; export the draft instead."; }
  });
  section.querySelector<HTMLButtonElement>("[data-hydration-export]")!.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(normalizeHydrationProfile(collect()), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "cgx-hydration-policy-review.json";
    link.click();
    URL.revokeObjectURL(url);
    status.textContent = "Exported policy review JSON. No permissions or runtime state changed.";
  });
}
