import { describe, expect, it } from "vitest";
import {
  DE_SPORTE_CONTEXT_SCHEMA,
  DE_SPORTE_IDENTITY,
  contextRequestText,
  planDeSporteContext,
} from "./cgxDeSporteContext";
const ACHILLES = "cgx:local:ee6cc2cc9e5801157a2474eb";
const SOURCE = "a".repeat(64);
describe("De Sporte object-local and shared context", () => {
  it("keeps ordinary owning Grex tasks independent", () => {
    const plan = planDeSporteContext({ owningGrex: ACHILLES, destination: "owning-grex", exposure: "private" });
    expect(plan.schema).toBe(DE_SPORTE_CONTEXT_SCHEMA);
    expect(plan.targetObject).toBe(ACHILLES);
    expect(plan.roomReference).toBeNull();
    expect(plan.sharedReceiptReference).toBeNull();
    expect(plan.nativeDispatch).toBe(false);
    expect(plan.canonicalWrite).toBe(false);
  });
  it("links De Sporte room to existing minted identity without a new world or duplicate receipt", () => {
    const plan = planDeSporteContext({
      owningGrex: ACHILLES, destination: "de-sporte", exposure: "private", sourceReceiptSha256: SOURCE,
    });
    expect(plan.targetObject).toBe(DE_SPORTE_IDENTITY);
    expect(plan.roomReference).toBe("desporte/residential/ee6cc2cc9e5801157a2474eb");
    expect(plan.sharedReceiptReference).toBe("source-dbr-sha256:" + SOURCE);
    expect(plan.roomClaimVerified).toBe(false);
    expect(plan.signedNativeGrant).toBe(false);
    expect(plan.historicalRuntimeStarted).toBe(false);
  });
  it("external trials are always separately gated", () => {
    const plan = planDeSporteContext({
      owningGrex: ACHILLES, destination: "de-sporte", exposure: "external-read-review",
    });
    expect(plan.externalReadReleased).toBe(false);
    expect(plan.requires.some(x => x.includes("external read grant"))).toBe(true);
    expect(contextRequestText(plan)).toMatch(/pending separate verified approval/);
  });
  it("rejects unregistered identity syntax, invalid digest and unknown modes", () => {
    expect(() => planDeSporteContext({
      owningGrex: "some-local-path", destination: "de-sporte", exposure: "private",
    })).toThrow("OWNING_GREX_IDENTITY_REQUIRED");
    expect(() => planDeSporteContext({
      owningGrex: ACHILLES, destination: "de-sporte", exposure: "private", sourceReceiptSha256: "not-a-digest",
    })).toThrow("SOURCE_RECEIPT_INVALID");
    expect(() => planDeSporteContext({
      owningGrex: ACHILLES, destination: "legacy-desporte" as never, exposure: "private",
    })).toThrow("DESTINATION_NOT_SUPPORTED");
  });
});
