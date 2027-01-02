import {describe,it,expect,vi} from "vitest";
import {
  normalizedWeights,rankSources,rankModels,prepareSemanticHandshake,
  toPublicReviewEnvelope,SEMANTIC_SOURCE_CATALOGUE,DEFAULT_SEMANTIC_WEIGHTS,resolveCgxFamily,
  type ModelStatus,
} from "./cgxSemanticHandshake";

describe("source-grounded GUIOS semantic handshake",()=>{
  it("weights sum to 1 and preserve explicit provenance inputs",()=>{
    const v=normalizedWeights(DEFAULT_SEMANTIC_WEIGHTS);
    expect(Object.values(v).reduce((a,b)=>a+b,0)).toBeCloseTo(1,8);
    expect(SEMANTIC_SOURCE_CATALOGUE.some(s=>s.id==="handshake")).toBe(true);
  });
  it("prefers source-family terms without granting execution",()=>{
    const r=prepareSemanticHandshake("Find the W3 DataSpace source record and reference");
    expect(r.route).toBe("Oracle");
    expect(r.sourceMatches.some(s=>s.source.id==="dataspace")).toBe(true);
    expect(r.executionAuthorized).toBe(false);
    expect(r.nativeAdmitted).toBe(false);
    expect(r.canonicalWrite).toBe(false);
    expect(r.modelSelection).toBeNull();
    expect(r.issues).toContain("NO_VERIFIED_MODEL_ENDPOINT");
    expect(r.issues).toContain("EXACT_SOURCE_BYTES_UNVERIFIED");
    expect(r.sourceMatches.every(row=>row.source.evidence!=="ORIGINAL")).toBe(true);
  });
  it("routes private authorization to Achilles, even if more terms point elsewhere",()=>{
    const r=prepareSemanticHandshake("Sign private lease and authorize W3 data peer transfer");
    expect(r.route).toBe("Achilles");
    expect(r.required).toContain("CURRENT_LEASE");
    expect(r.required).toContain("INDEPENDENT_DBR");
  });
  it("does not infer source freshness from mere presence in the registry",()=>{
    const rows=rankSources("LOAD original source");
    expect(rows.every(m=>m.signals.freshness===0)).toBe(true);
  });
  it("requires current healthy policy-approved model inventory",()=>{
    vi.useFakeTimers();vi.setSystemTime(new Date("2026-12-31T01:00:00Z"));
    const verified:ModelStatus={id:"local-approved",provider:"ollama",capabilities:["language","reasoning"],
      healthy:true,policyApproved:true,checkedAt:"2026-12-31T00:59:00Z",local:true,contextTokens:32768};
    expect(rankModels([verified],["language"])[0]?.model.id).toBe("local-approved");
    expect(rankModels([{...verified,policyApproved:false}],["language"])).toEqual([]);
    expect(rankModels([{...verified,checkedAt:"2026-12-30T23:00:00Z"}],["language"])).toEqual([]);
    expect(rankModels([{...verified,healthy:false}],["language"])).toEqual([]);
    vi.useRealTimers();
  });
  it("retains CGX domain ownership rather than creating a second master",()=>{
    expect(resolveCgxFamily("Römer-Grex Luke II operations")?.owner).toBe("Neo");
    expect(resolveCgxFamily("Eco-Grex habitat")?.owner).toBe("Athene");
    expect(resolveCgxFamily("EMASSC solar hull")?.owner).toBe("Achilles");
    expect(resolveCgxFamily("Australian SAI sovereign programme")?.family).toBe("Australian Sovereign Capacity");
  });
  it("emits a bounded local review envelope, not an executable command",()=>{
    const r=prepareSemanticHandshake("Evaluate GUIOS glass material and render");
    const out=toPublicReviewEnvelope(r);
    expect(out.executionAuthorized).toBe(false);
    expect(JSON.stringify(out)).not.toContain("command_id");
    expect(JSON.stringify(out)).not.toContain("apiKey");
    expect(out.source_refs.every(row=>/^https:\/\//.test(row.url))).toBe(true);
  });
  it("handles empty and conflicting intents as review holds",()=>{
    expect(prepareSemanticHandshake("").ambiguous).toBe(true);
    expect(prepareSemanticHandshake("simulator habitat").issues).toContain("NO_VERIFIED_MODEL_ENDPOINT");
  });
});
