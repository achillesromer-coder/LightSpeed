# CGX shared-environment continuity: source-bound activation handoff
**Status:** Source-level implementation on draft GUIOS PR #252; not a native operational grant or production release.

## Architectural invariants
- Each Grex is one independent identity, own worker/runtime, own signed DBR and on-demand hydration profile. No central replacement runtime.
- Shared environments are linked by the **owner's verified DBR receipt reference** through the existing canonical crosswalk; no duplicate source payload in each Grex.
- The old De-Sporte runtime is not relaunched. Its existing CGX identity is \`cgx:local:4005d9ba269169d77ea66b3e\`; resident eligibility is **not** an attested room claim.
- Existing Achilles S81 12-family/507-state-receipt source history remains intact; reconciled timeout intake is not replayed.
- Keep the older agent supervisor STOP intact. Only verified object-local operations are eligible; chat permission is not a substitute for the existing signed native action grant.

## Operational rounds
- Existing \`planGrexActivationGroup\` rejects STOP, wrong identity, unpinned sources, duplicate Grex and absent native grant/lease for write work.
- \`planOverlappingGrexRound\` evaluates up to two object-local slots per bounded round by default, and four maximum. Unknown or in-flight results are reconciled **before** retry. Retryable failures return in later waves with 30/60-second bounded backoff, never replaying verified successful operation keys. Terminal failures stay held.
- Siblings independently continue new work, even when another has failed or is cooling down. Successful operations require independently reopened DBR receipts.
- \`planSharedContinuity\` intersects each object's own state and admission with one shared DBR crosswalk and De-Sporte status. It publishes only references in the review projection; source and private room contents remain in their owning objects.

## Prestige acceptance and external release
Only flag **evidence-ready for owner review**, not auto-prestige, when:
1. Every relevant Grex provides independently reopened native operational receipts across 24 *completed* hourly buckets and recent verified liveness.
2. Native grants and scoped leases are currently valid, with no STOP or unresolved critical failure.
3. Every shared link has a verified source owner, DBR source revision, crosswalk admission, participant scope and independent readback.
4. Source semantic equivalence is verified, the native backlog is reconciled empty, and rollback readback succeeded.
5. De-Sporte's minted identity, active shared-heart evidence and confirmed resident room claims are attested where applicable.
6. Any external read grant is independently verified; purchases and outreach still require their distinct owner-authorized action scope.
7. No planned, uncertain, failed or cooling-down native operation is improperly treated as a completed job.

All system-wide prestige, public release and purchases remain off until separately authorized and evidenced.

## Latest known real host boundary
- BouwerBase had 14 independently hash-verified and handshaken seats, with own \`--handshake\`, \`--read\` and \`--resume\` entrypoints. Achilles' existing read-only observer was previously verified; no automatic native dispatch grants observed.
- De-Sporte S11 original carrier members passed selected SHA checks but shared heartbeat was **not started**, room claims were **zero** and shared compute had **no lease**.
- On 2027-01-02, Desktop Commander calls started timing out and BouwerBase went **offline**. Neither an additional first-family run, a 24h autonomous day nor public prestige has been verified.
- Resume by restoring authenticated Remote Desktop Commander, reconciling pending-command outcomes, running two independent native readbacks with receipts, progressing other independent siblings despite retries, and binding the result to the **existing** CGX DBR/crosswalk. Do not create a replacement queue or copy signed grants.

## Code review
- \`apps/lightspeed-go/src/cgxHydrationPolicy.ts\` — object-owned eligibility and per-capability cadence.
- \`apps/lightspeed-go/src/cgxOverlappingRounds.ts\` — bounded overlapping waves/retry and receipt handling.
- \`apps/lightspeed-go/src/cgxSharedContinuity.ts\` — shared-environment references, readiness and non-promotion.
- Corresponding Vitest tests cover receipt lineage, no silent replay, sibling isolation, De-Sporte holds, full 24 completed-hour coverage and prestige denial gates.
