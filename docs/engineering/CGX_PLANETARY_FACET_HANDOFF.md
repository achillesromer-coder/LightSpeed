# Shared planetary CGX facet — adoption review

Stable targets: existing `Cognigrex.cgx`, `Earth.cgx`, `Eco.cgx`, `Raphael.cgx`, `Romer.cgx`, `EMASSC.cgx`, `LS.cgx`, `LOAD.cgx`, `UniSpace`. This is a **source-only review facet**, not a second registry, alternative operating system, native mint, field authorization or public deployment. Source materials with owner-only data are not committed.

## Native composition and ownership

- Extend the existing `cgx/domain_templates/toolkit_registry.json`, `plugin_capability_routes.json`, `cognigrex_parent_topology.json`, and `source_envelope_contract.json` under normal native ABI and DBR gates. No implicit changes have been made to these authoritative contracts.
- `cgx_planetary_body_facet.js` reuses existing Earth/GlobeSeries projection and T173/CCC concepts by typed reference; it does **not** supersede pre-existing scientific or solver implementations.
- Generic geometry, longitude, reference ellipsoid and workset planning are reusable across solid planets and gas giants with distinct source/coordinate conventions. Custom body descriptors are scoped references, not registry mutations. Built-in identity shadowing rejected.
- Six functions/contexts: globe, weather, atmosphere, terrain, ecology, trajectory. Domain authority stays with its owner. The weather `validateFieldEnvelope` strictly checks source metadata and returns a **non-admitted reference** even when metadata is internally consistent; scientific data must be independently hydrated and rights-qualified.
- Saturn: a conventional 1-bar pressure-level reference, **no solid surface**, no Earth terrestrial terrain, ecology or ground route. Mars: no inferred life/vegetation or Earth weather assumptions. Frame transforms require actual PCK/ephemeris/epoch/EOP inputs, not this static reference projection.
- Owner-local UIs retain a single UniSpace shell and original Earth/Eco menus. Choosing Mars/Saturn in the *planetary* panel overlays a procedural, explicitly non-observational sphere and disables Earth-only time controls, restoring Earth tools when the user returns. Unrelated original workspace states are unchanged.

## Proof and limits

- `node tests/test_cgx_planetary_body_facet.mjs`: 2,130 structural/numerical/negative tests passed in the owner test environment.
- In owner-local Earth and Eco full HTML, 108 new offline desktop/mobile browser checks passed (zero external requests and JS errors), plus original Earth 94 and Eco 70 regression checks; 159 owner-local MPS/adoption-crosswalk checks. **2,561 checks total** across the five listed groups.
- Browser `file://` launch was blocked by environment administrator policy and is not claimed as tested; Chromium in-memory offline loading passed. No real weather grid, true ephemeris, native resident inference, planetary scientific calibration or actual release was executed.
- Source references: [NASA NAIF PCK](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/pck.html), [LMD Mars Climate Database](https://www-mars.lmd.jussieu.fr/mars/info_web/), [NASA Saturn](https://science.nasa.gov/saturn/facts/). No source kernels/data bodies are embedded from those services.
- See `cgx_planetary_facet.review.json` for 24 domain/capability bindings and their existing owner, review state and remaining verification gate.

**Next acceptance:** source-specific PCK/vertical datum and target-body datasets; exact SHA-256/source byte rights; native CCC/LS source ABI and independently executed specialist kernels; authenticated leases/owner approval/DBR; preserve originals and stable `.cgx` identities.
