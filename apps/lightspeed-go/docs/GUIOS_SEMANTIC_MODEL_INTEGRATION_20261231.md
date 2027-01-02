# GUIOS semantic + weighted model handshake integration (2026-12-31)

## Status

Branch implementation **only**. Not signed into the native CGX object, not a new runtime and not a live Squarespace or authenticated peer endpoint.

This extension implements two deliberately separate layers:

1. **Deterministic, source-qualified semantic plan in GUIOS** — `cgxSemanticHandshake.ts` and `cgxSemanticWorkbench.ts`. Existing Neo command form gains a folded source-weighted handoff inspector with proposed floor, family owner, evidence/source pointers, ambiguity, local-only review JSON, and explicit authority holds. It NEVER submits for the user. An **Import local model review** control accepts a local JSON review only if its query SHA-256 matches the current draft, all public source IDs are in the published allowlist, and every execution/DBR field is explicitly false. The imported result is labeled UNSIGNED, and route conflicts remain visible rather than silently overwriting the existing floor.
2. **Optional local LLM classifier, not a second worker** — `scripts/cgx_guios_semantic_ollama.py` can query the **already running** localhost Ollama instance for an installed, explicitly approved model. It classifies a bounded prompt to one existing floor, with source IDs from the provided allowlist. Model JSON is parsed strictly and cannot add source locators, native permissions, signed receipts or jobs. It is a manually invoked review-only capability and has no public API. The output includes a SHA-256 digest of the exact reviewed query, allowing the existing GUIOS semantic inspector to import and display the unsigned local suggestion only for the matching draft.

## Source-fidelity basis

Original source family and role boundaries were cross-checked against the existing:
- `plugins/source/core-skills/cgx-handshake/SKILL.md` (selective hydration, lease/receiver exact readback, independent receipts);
- `plugins/source/selector_shortcalls.json` and `apps/lightspeed-go/src/voiceDraft.ts` (selector means context, **not** authority);
- `apps/lightspeed-go/src/desktopBridge.ts` (existing signed owner authority envelope and Neo/LS GO handlers);
- `apps/lightspeed-go/src/sourceRegistry.ts` (Git, canonical workbook, ACR3, LS GO and public Römer references);
- `cgx/domain_templates/achilles_owner_operator_profile.json` (R0 original, R1 reversible parsing, R2 typed semantics, R3 controlled projection; authority and provenance gates).
- original Römer living-filespace strategy (owner Drive, 2026-09-21): Cognigrex is the parent; Neo owns Römer-Grex, Athene owns Eco-Grex, Achilles owns EMASSC/parent governance, LightSpeed is neutral compute; SAI is a child of Australian Sovereign Capacity.
- original LOAD R0 export manifest (owner Drive, 2026-11-01): private source bodies/ACLs are **not** copied into Git. Its metadata-only manifest is **not** evidence that the chat shard bodies were hydrated.

Nothing above establishes that currently installed models or local native worker leases are online today. Those require live independent readback, not an earlier repository or memory record.

## Explicit weight semantics

GUIOS source relevance uses a normalized heuristic weighting:
- keyword lexical match .30;
- requested domain overlap .26;
- source evidence class .24;
- source timestamp/freshness .10 (0 unless actually provided/verified);
- public readability .10.

Candidate model weighting uses:
- required capability coverage .35;
- current healthy and policy-approved inventory .30;
- local placement .15;
- declared context capacity .12;
- observed latency .08.

These are **routing heuristics**, not statistical probabilities, trained model parameters, or source trust-certification. They are not an equivalent of the owner's DTS audit score and do not exceed verified evidence.

To be eligible, a model needs a **fresh (under five minutes), healthy, policy-approved inventory record** and required capabilities. Without one, GUIOS says `NOT_PROBED_OR_APPROVED`; an unsigned browser event is explicitly disallowed. The localhost CLI chooses only among names actually returned by Ollama's `/api/tags` and approved with `--approved-model`. An optional exact preferred model affects selection; there is no fabricated model-quality rating.

## Minimum-sufficient handshake

`R0 original + ACL → R1 reversible parse → R2 exact lineage and semantic proposal → owner/floor review → current lease/capability → transfer missing bytes by hash → exact independent receiver byte/size readback → compute on permitted node → independent DBR → R3 GUIOS view`.

A model only proposes the route, relevant source IDs and summary. It never supplies the exact bytes, grants, or verification of a node.

No duplicate authoring of DataSpace, FileSpace, LOAD or a local LLM service. The web app remains one existing form/one underlying workbench with a folded semantic facet.

## Local invocation (owner/reviewer only)

```powershell
python scripts/cgx_guios_semantic_ollama.py --inventory
python scripts/cgx_guios_semantic_ollama.py --review "Inspect the W3 source and handoff to Neo" --approved-model "<one-name-from-inventory>" --model "<same-name>"
```

To inspect actual local carrier identity and hashes **without any model service**, run `python scripts/cgx_guios_semantic_ollama.py --local-cgx-index --context-cgx "<existing-carrier.cgx>"`; the output is a read-only node-source index, not a native handshake.\n\nOptional metadata-only local CGX context: append `--context-cgx "<path-to-approved-existing-object.cgx>"` once per explicitly selected original carrier. The adapter computes the complete archive SHA-256, reads `cgx/manifest.json` identity/state/count, and **does not** read or send member bodies, private paths or embedded secrets to the model. This does not mint or reconcile the original CGX object.\n\nDo **not** publicly expose port 11434 or the private browser/host endpoints. The CLI does not run at import or by a scheduler.

## Verification gates

- `npm.cmd run check`, `npm.cmd test -- src/cgxSemanticHandshake.test.ts`, `npm.cmd run build` on the exact current branch.
- `python -m unittest scripts/test_cgx_guios_semantic_ollama.py` after checkout; an installed live model is not needed for the mocked tests.
- A separate approved local CLI run, only if the actual Ollama endpoint responds with current model inventory.
- Signed host adapter to carry **verified model inventory** into the GUIOS (currently not connected; do not forge DOM events).
- Independent current owner/Neo lease and DBR before execution admission.
- No publication of Drive originals or unreviewed private model answers, screenshot artwork or source chat bodies.

## Open boundaries

BouwerBase Remote Desktop Commander stopped answering during the 2026-12-31 local model probe. No fresh installed-model list or host native execution receipt was obtained in this update. GitHub branch commit and connector source readback are separate evidence from local execution.
