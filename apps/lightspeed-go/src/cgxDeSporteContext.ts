/**
 * De Sporte is an existing identity-bearing CGX world, not the historical
 * standalone De Sporte runtime. Its shared world/heart and residential
 * dedication facets remain authoritative inside De-Sporte.cgx.
 *
 * GUIOS prepares a typed request only. It does not issue a room claim, create
 * a second receipt store, transfer authority, start a worker or import the
 * historical Python game loop.
 */
export const DE_SPORTE_IDENTITY = "cgx:local:4005d9ba269169d77ea66b3e" as const;
export const DE_SPORTE_CONTEXT_SCHEMA = "cgx.guios.desporte-context/1" as const;
export type PersistenceDestination = "owning-grex" | "de-sporte";
export type PersistenceExposure = "private" | "external-read-review";
export interface DeSporteContextInput {
  readonly owningGrex: string;
  readonly destination: PersistenceDestination;
  readonly exposure: PersistenceExposure;
  readonly sourceReceiptSha256?: string | null;
}
export interface DeSporteContextPlan {
  readonly schema: typeof DE_SPORTE_CONTEXT_SCHEMA;
  readonly state: "REVIEW_ONLY";
  readonly destination: PersistenceDestination;
  readonly owningGrex: string;
  readonly targetObject: string;
  readonly roomReference: string | null;
  readonly sourceReceiptSha256: string | null;
  /** An edge is a reference to one owner-held receipt, not a replicated event. */
  readonly sharedReceiptReference: string | null;
  readonly exposure: PersistenceExposure;
  readonly roomClaimVerified: false;
  readonly signedNativeGrant: false;
  readonly nativeDispatch: false;
  readonly canonicalWrite: false;
  readonly historicalRuntimeStarted: false;
  readonly externalReadReleased: false;
  readonly requires: readonly string[];
}
const ID = /^cgx:(?:local|root|phase-a|domain):[a-zA-Z0-9._-]{1,96}$/;
const SHA = /^[a-f0-9]{64}$/;
const safe = (x:unknown):x is string => typeof x === "string" && ID.test(x);
export function planDeSporteContext(input: DeSporteContextInput): DeSporteContextPlan {
  if (!safe(input.owningGrex)) throw new Error("OWNING_GREX_IDENTITY_REQUIRED");
  if (input.destination !== "owning-grex" && input.destination !== "de-sporte")
    throw new Error("DESTINATION_NOT_SUPPORTED");
  if (input.exposure !== "private" && input.exposure !== "external-read-review")
    throw new Error("EXPOSURE_NOT_SUPPORTED");
  const digest = input.sourceReceiptSha256 == null ? null : input.sourceReceiptSha256;
  if (digest !== null && !SHA.test(digest)) throw new Error("SOURCE_RECEIPT_INVALID");
  const shared = input.destination === "de-sporte";
  const requirements = [
    "resolve current signed source object revision and scope",
    "check authenticated owning Grex and current lease",
    "keep object-local tasks and De Sporte room claims distinct",
    "obtain native DBR receipt and independent readback before persistence",
  ];
  if (shared) requirements.push(
    "verify resident eligibility, actual room claim, and De Sporte shared-heart edge",
    "store shared interaction once under the owning receipt; refer from other Grexes",
  );
  if (input.exposure === "external-read-review") requirements.push(
    "verify public-safe content, scope, consent, and a separate external read grant",
  );
  return Object.freeze({
    schema: DE_SPORTE_CONTEXT_SCHEMA,
    state: "REVIEW_ONLY",
    destination: input.destination,
    owningGrex: input.owningGrex,
    targetObject: shared ? DE_SPORTE_IDENTITY : input.owningGrex,
    roomReference: shared ? "desporte/residential/" + input.owningGrex.split(":").slice(-1)[0] : null,
    sourceReceiptSha256: digest,
    sharedReceiptReference: shared && digest ? "source-dbr-sha256:" + digest : null,
    exposure: input.exposure,
    roomClaimVerified: false,
    signedNativeGrant: false,
    nativeDispatch: false,
    canonicalWrite: false,
    historicalRuntimeStarted: false,
    externalReadReleased: false,
    requires: Object.freeze(requirements),
  });
}
/** This is human-readable review wording only, not a native command envelope. */
export function contextRequestText(plan: DeSporteContextPlan): string {
  const location = plan.destination === "de-sporte"
    ? "the existing De Sporte CGX object's resident room" : "the owning Grex's own task context";
  return [
    "CGX contextual persistence REVIEW REQUEST (do not assume a grant):",
    "Use " + location + " for " + plan.owningGrex + ".",
    "Target CGX identity: " + plan.targetObject + ".",
    "Exposure: " + (plan.exposure === "private" ? "owner-private" : "external read trial, pending separate verified approval") + ".",
    "Keep the source evidence and DBR in one owning place, with cross-Grex references rather than duplicated state.",
    "Do not execute, publish, mint, claim a room, or restart the legacy De Sporte runtime without native authorization.",
  ].join("\n");
}
export function mountCgxDeSporteContext(host: HTMLElement): void {
  const form = host.querySelector<HTMLFormElement>("#command-form");
  const instruction = form?.querySelector<HTMLTextAreaElement>("#instruction");
  if (!form || !instruction || form.querySelector("[data-desporte-context]")) return;
  const block = document.createElement("fieldset");
  block.className = "cgx-desporte-context";
  block.dataset.desporteContext = "review-only";
  block.innerHTML = [
    '<legend>Grex persistence context</legend>',
    '<p class="muted">Choose where work belongs. This selects a contextual request, not an execution lease, room claim, or separate runtime.</p>',
    '<label>Owning Grex ID <input type="text" maxlength="112" data-context-grex placeholder="cgx:local:…"></label>',
    '<label>Persistence location <select data-context-destination>',
    '<option value="owning-grex">This Grex · its own tasks</option>',
    '<option value="de-sporte">De Sporte CGX · resident room / shared reference</option>',
    '</select></label>',
    '<label>Visibility <select data-context-exposure>',
    '<option value="private">Private / authorized participants</option>',
    '<option value="external-read-review">External read trial · separate permission gate</option>',
    '</select></label>',
    '<div class="actions"><button type="button" data-context-apply>Insert context request</button></div>',
    '<p class="muted" role="status" aria-live="polite" data-context-status>Existing De Sporte object; source and privileges must be verified by the native owner.</p>',
  ].join("");
  const where = form.querySelector(".cgx-conversation-line");
  if (where) where.insertAdjacentElement("afterend",block);
  else form.insertBefore(block,instruction);
  block.querySelector<HTMLButtonElement>("[data-context-apply]")?.addEventListener("click", () => {
    const destination = block.querySelector<HTMLSelectElement>("[data-context-destination]")!.value as PersistenceDestination;
    const exposure = block.querySelector<HTMLSelectElement>("[data-context-exposure]")!.value as PersistenceExposure;
    const owningGrex = block.querySelector<HTMLInputElement>("[data-context-grex]")!.value.trim();
    const status = block.querySelector<HTMLElement>("[data-context-status]")!;
    try {
      const plan = planDeSporteContext({ owningGrex, destination, exposure });
      const prefix = contextRequestText(plan);
      const initial = instruction.value.trim();
      // Explicit button action only; never transparently dispatch or submit.
      instruction.value = prefix + (initial ? "\n\nTask:\n" + initial : "");
      instruction.dispatchEvent(new Event("input",{bubbles:true}));
      status.textContent = "Review request inserted into the existing draft. Native persistence and external release remain disabled until authorized.";
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Context unavailable.";
    }
  });
}
