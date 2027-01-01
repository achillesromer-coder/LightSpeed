import { describe, expect, it } from "vitest";
import {
  DEFAULT_HYDRATION_PROFILE,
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
