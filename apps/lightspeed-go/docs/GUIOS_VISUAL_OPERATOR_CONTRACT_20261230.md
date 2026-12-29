# GUIOS source-reference decomposition → native implementation
Status: **Source branch / local browser build**, not production OS deployment or owner-chain mint. 2026-12-30.

The supplied 3 reference screenshots are visual/interaction requirements, **not image assets for the operator**. No screenshot is displayed as an OS background or substituted for live component state.

| Evidence from references | Implemented canonical feature | Existing authority |
|---|---|---|
| Dark iridescent aurora lighting | CSS gradient/light field generated independently of screenshots, user-toggleable | `guiosProfile.css` |
| Layered translucent glass bento | Variable optical opacity/blur, material profiles (aurora/smoke/crystal/amber), interactive resize | `guiosProfile.ts` + existing `.panel` |
| Top breadcrumb and family context | Existing UniSpace/LightSpeed global header, current view and attached object record | `osShell.ts`, `main.ts`, `objectReview.ts` |
| Vertical icon rail | Single view dispatch into *existing* six view buttons; does not create routes/handlers | `guiosProfile.ts` |
| Bottom Achilles composer bar | *Original live command form DOM* is moved into a persistent disclosure dock; never duplicated | `main.ts` existing submission handlers |
| Source-mesh centre, Complete / Pull / Slice | Existing mesh triangles rendered in the *existing viewer*. Pull is reversible four-band Z projection; Slice filters faces by centroid. Original source mesh/hash retained. | `meshViewer.ts` |
| Material and render inspector | Source material available only when explicitly supplied or exact atlas ID matches; otherwise unknown. Shaded/wireframe/x-ray modifies actual canvas drawing, not scientific material claims. | `objectReview.ts` |
| Side component/workbook inspector | Selected source context with Source / Evidence / Material / DataSpace; full atlas and plates folded behind details | `objectReview.ts` |
| Windows within OS | Existing panels can float/dock, drag, resize; positions survive browser reload; optional 0/12/24/48 px snapping | `guiosProfile.ts` |
| Settings/profile lock | Existing OS topbar **Profile** opens variable editor; profile import/export and browser persistence | `osShell.ts` + `guiosProfile.ts` |
| Family/asset composition and provenance | Original object catalogue and independent model/physical state remain visible; no invented mints | existing CGX source and `objectReview.ts` |

## Source-to-interface implementation contract
1. Select an existing named object, not a newly forged identity.
2. Keep source bytes, hash, materials and physical evidence class separate from the optical theme.
3. Keep FileSpace, DataSpace, LOAD, agents, approvals and receipts under existing authority and invoke their current handlers.
4. UI preferences belong to the browser until a signed owner profile transition is completed; no public webpage or CSS can write native CGX state.
5. Include a source-based material when a known exact key provides one. Do not infer composition from the screenshot's metallic rendering.
6. Changing visual lens must never change source geometry, release state, permissions or calibration.

## Tests and remaining gates
- `npm run check`; `npm run build`; `npm test` and GUIOS regression cases.
- Headless local screenshot inspection confirms programmatically rendered shell, glass panels, rail, inspector and command dock, but **not** all interactive keyboard/drag paths.
- Before merge and public/operator rollout, perform human visual parity review across three supplied reference classes, mobile keyboard/pointer regression, consented host deployment, existing #158 private-assets and #161 peer-exchange acceptance.
- No new native queue, identity, node or writer. No external promotion, public deployment or physical engineering proof claimed.
