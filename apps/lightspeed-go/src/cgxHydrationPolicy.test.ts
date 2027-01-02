import { describe, expect, it } from "vitest";
import {
  DEFAULT_HYDRATION_PROFILE,
  assessCadence,
  planSparseCadence,
  planGrexActivationGroup,
  eligibleForIdleDehydration,
  normalizeCadence,
  evaluateHydrationPolicy,
  normalizeHydrationProfile,
  type HydrationContext,
  type HydrationPolicy,
} from "./cgxHydrationPolicy";

const allowed: HydrationContext = {
  authenticated: true, authorized: true, activeLease: true,
  actor: "owner", effect: "read",
};
const included: HydrationPolicy = { capability: "LOAD", included: true, mode: "owner-on-use" };

describe("CGX hydration configuration", () => {
  it("starts with no implicit capability grants", () => {
    expect(DEFAULT_HYDRATION_PROFILE.policies.every(p => !p.included && p.mode === "manual")).toBe(true);
  });
  it("ignores unknown capabilities and fails closed on unknown modes", () => {
    const profile = normalizeHydrationProfile({
      policies: [
        { capability: "LOAD", included: true, mode: "unrestricted" },
        { capability: "ADMIN", included: true, mode: "pinned" },
      ],
    });
    expect(profile.policies.find(p => p.capability === "LOAD")).toMatchObject({
      included: true, mode: "manual",
    });
    expect(profile.policies.some(p => p.capability === "ADMIN")).toBe(false);
  });
  it("keeps absent or excluded capabilities inert", () => {
    expect(evaluateHydrationPolicy({ ...included, included: false }, allowed)).toBe("ignore");
    expect(evaluateHydrationPolicy({ ...included, mode: "manual" }, allowed)).toBe("manual-review");
  });
  it("never infers authentication or authority from a selected dropdown", () => {
    expect(evaluateHydrationPolicy(included, { ...allowed, activeLease: false })).toBe("deny");
    expect(evaluateHydrationPolicy(included, { ...allowed, authenticated: false })).toBe("deny");
    expect(evaluateHydrationPolicy(included, { ...allowed, authorized: false })).toBe("deny");
    expect(evaluateHydrationPolicy(included, { ...allowed, actor: "member" })).toBe("deny");
  });
  it("allows only eligible read-only hydration for members with explicit scope", () => {
    const member = { ...allowed, actor: "member" as const };
    expect(evaluateHydrationPolicy({ ...included, mode: "member-on-use" }, member)).toBe("read-only");
    expect(evaluateHydrationPolicy({ ...included, mode: "member-on-use" }, { ...member, effect: "worker" })).toBe("approval-required");
    expect(evaluateHydrationPolicy({ ...included, mode: "pinned" }, { ...member, effect: "credential" })).toBe("approval-required");
    expect(evaluateHydrationPolicy({ ...included, mode: "pinned" }, { ...member, effect: "physical" })).toBe("approval-required");
  });
});

describe("independent sparse hydration cadences", () => {
  const read = { ...allowed, actor: "owner" as const };
  const scheduled: HydrationPolicy = {
    capability: "LOAD", included: true, mode: "pinned",
    cadence: { tickerSeconds: 60, heartbeatSeconds: 10, hydrationSeconds: 300, idleSeconds: 0 },
  };
  it("defaults all four per-facet clocks to off", () => {
    expect(normalizeCadence(null)).toEqual({
      tickerSeconds: 0, heartbeatSeconds: 0, hydrationSeconds: 0, idleSeconds: 0,
    });
  });
  it("keeps tick, heartbeat and hydration rates independent", () => {
    expect(assessCadence(scheduled, "ticker", 61, read)).toBe("read-only-due");
    expect(assessCadence(scheduled, "heartbeat", 11, read)).toBe("liveness-check-due");
    expect(assessCadence(scheduled, "hydrate", 61, read)).toBe("not-due");
    expect(assessCadence(scheduled, "hydrate", 301, read)).toBe("read-only-due");
  });
  it("fails closed for excluded, unapproved, on-demand and invalid rates", () => {
    expect(assessCadence({ ...scheduled, included: false }, "ticker", 1000, read)).toBe("excluded");
    expect(assessCadence({ ...scheduled, mode: "member-on-use" }, "ticker", 1000, read)).toBe("on-demand-only");
    expect(assessCadence(scheduled, "ticker", 1000, { ...read, activeLease: false })).toBe("denied");
    expect(assessCadence(scheduled, "ticker", 1000, { ...read, effect: "worker" })).toBe("denied");
    expect(assessCadence({ ...scheduled, cadence: normalizeCadence({ tickerSeconds: 3, hydrationSeconds: -4 }) },
      "ticker", 1000, read)).toBe("disabled");
  });
  it("does not fabricate worker liveness from a heartbeat being due", () => {
    expect(assessCadence(scheduled, "heartbeat", 11, { ...read, effect: "worker" })).toBe("liveness-check-due");
    expect(normalizeCadence({ tickerSeconds: 60, heartbeatSeconds: 5, hydrationSeconds: 65, idleSeconds: 100 }).idleSeconds).toBe(100);
  });
});

describe("bounded shared sparse schedule planning", () => {
  it("co-plans independent rhythms without duplicating a worker or granting access", () => {
    const a: HydrationPolicy = {
      capability: "LOAD", included: true, mode: "pinned",
      cadence: { tickerSeconds: 60, heartbeatSeconds: 5, hydrationSeconds: 300, idleSeconds: 0 },
    };
    const b: HydrationPolicy = {
      capability: "FileSpace", included: true, mode: "pinned",
      cadence: { tickerSeconds: 120, heartbeatSeconds: 0, hydrationSeconds: 0, idleSeconds: 0 },
    };
    const profile = { schema: "cgx.hydration.profile.v1" as const, policies: [a, b] };
    const elapsed = { LOAD: { ticker: 65, heartbeat: 7, hydrate: 60 }, FileSpace: { ticker: 130 } };
    const contexts = { LOAD: allowed, FileSpace: allowed };
    expect(planSparseCadence(profile, elapsed, contexts, 8)).toEqual([
      { capability: "FileSpace", signal: "ticker", decision: "read-only-due" },
      { capability: "LOAD", signal: "heartbeat", decision: "liveness-check-due" },
      { capability: "LOAD", signal: "ticker", decision: "read-only-due" },
    ]);
    expect(planSparseCadence(profile, elapsed, contexts, 1)).toHaveLength(1);
    expect(planSparseCadence(profile, elapsed, { LOAD: allowed }, 8).every(e => e.capability === "LOAD")).toBe(true);
  });
  it("requires an explicit idle threshold and does not dehydrate pinned facets", () => {
    const p: HydrationPolicy = { capability: "LOAD", included: true, mode: "owner-on-use",
      cadence: { tickerSeconds: 0, heartbeatSeconds: 0, hydrationSeconds: 0, idleSeconds: 900 } };
    expect(eligibleForIdleDehydration(p, 899)).toBe(false);
    expect(eligibleForIdleDehydration(p, 900)).toBe(true);
    expect(eligibleForIdleDehydration({ ...p, mode: "pinned" }, 9999)).toBe(false);
    expect(eligibleForIdleDehydration({ ...p, included: false }, 9999)).toBe(false);
  });
});

describe("catalogue-scoped extensibility", () => {
  it("supports independent discovered facets only when named by trusted catalogue", () => {
    const input = {policies:[{capability:"Lab Sensor A",included:true,mode:"pinned",cadence:{
      tickerSeconds:60,heartbeatSeconds:10,hydrationSeconds:120,idleSeconds:0,
    }}]};
    expect(normalizeHydrationProfile(input).policies.some(p => p.capability === "Lab Sensor A")).toBe(false);
    const trusted = normalizeHydrationProfile(input, ["Lab Sensor A", "NCR minimal heartbeat"]);
    expect(trusted.policies[0]).toMatchObject({capability:"Lab Sensor A",included:true,mode:"pinned"});
    expect(trusted.policies[1]).toMatchObject({capability:"NCR minimal heartbeat",included:false,mode:"manual"});
  });
});

describe("object-local first family activation batching", () => {
  const achilles = "cgx:local:ee6cc2cc9e5801157a2474eb";
  const load = "cgx:local:3c71f4133c53fecbbb1d7ac7";
  const neo = "cgx:local:0504cc362b1ede9fcecc468e";
  const architect = "cgx:local:6a7f559120f2ed3007a4f977";
  const read = (objectId: string) => ({
    objectId, capability: "seat.native.readback", kind: "local-readback" as const,
    identityVerified: true, workerDigestVerified: true, sourcePinned: true,
    ownerStop: false, nativeGrantVerified: false, nativeLeaseCurrent: false,
    localReadbackPermitted: true,
  });
  it("permits a bounded first wave of independent local readbacks without grants", () => {
    const plan = planGrexActivationGroup([read(achilles), read(load), read(neo), read(architect)], 2);
    expect(plan.slots.map(x => x.objectId)).toEqual([achilles, load]);
    expect(plan.held.map(x => x.reason)).toEqual(["NEXT_BOUNDED_WAVE","NEXT_BOUNDED_WAVE"]);
    expect(plan.sharedQueueCreated).toBe(false);
    expect(plan.existingObjectsMutated).toBe(false);
    expect(plan.nativeDispatched).toBe(false);
  });
  it("isolates a STOP without blocking the next eligible object", () => {
    const plan = planGrexActivationGroup([read(achilles), { ...read(load), ownerStop: true }, read(neo)],2);
    expect(plan.slots.map(x => x.objectId)).toEqual([achilles, neo]);
    expect(plan.held).toEqual([{objectId:load,reason:"OWNER_STOP"}]);
  });
  it("never upgrades chat assent or readback into a native work grant", () => {
    const native = { ...read(achilles), kind: "native-work" as const };
    const held = planGrexActivationGroup([native]);
    expect(held.slots).toHaveLength(0);
    expect(held.held[0].reason).toBe("NATIVE_GRANT_OR_LEASE_MISSING");
    expect(planGrexActivationGroup([{...native,nativeGrantVerified:true,nativeLeaseCurrent:true}]).nativeDispatched).toBe(false);
  });
  it("deduplicates object identity and rejects unpinned inputs", () => {
    const plan = planGrexActivationGroup([read(achilles),read(achilles),{...read(neo),sourcePinned:false},read(architect)],3);
    expect(plan.slots.map(x=>x.objectId)).toEqual([achilles,architect]);
    expect(plan.held.map(x=>x.reason)).toEqual(["DUPLICATE_OBJECT_IN_WAVE","SOURCE_NOT_PINNED"]);
  });
  it("cannot schedule outside bounded limits", () => {
    const all = [read(achilles),read(load),read(neo),read(architect)];
    expect(planGrexActivationGroup(all,0).slots).toHaveLength(0);
    expect(planGrexActivationGroup(all,20).slots).toHaveLength(4);
    expect(planGrexActivationGroup(all,NaN).slots).toHaveLength(0);
  });
});
