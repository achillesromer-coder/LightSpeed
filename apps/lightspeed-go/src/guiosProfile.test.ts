import {describe,it,expect} from "vitest";
import {DEFAULT_GUIOS_PROFILE,normalizeGuiosProfile} from "./guiosProfile";

describe("CGX GUIOS material and layout profile",()=>{
  it("defaults to the source-image-derived aurora glass operator profile",()=>{
    expect(normalizeGuiosProfile(null)).toEqual(DEFAULT_GUIOS_PROFILE);
    expect(DEFAULT_GUIOS_PROFILE).toMatchObject({material:"aurora",background:true,compact:true,snap:12});
  });
  it("clamps ranges and never imports arbitrary material or snap identifiers",()=>{
    expect(normalizeGuiosProfile({...DEFAULT_GUIOS_PROFILE,material:"script",glassOpacity:4,glassBlur:-3,snap:17}))
      .toMatchObject({material:"aurora",glassOpacity:.95,glassBlur:0,snap:12});
    expect(normalizeGuiosProfile({...DEFAULT_GUIOS_PROFILE,material:"smoke",snap:48}).material).toBe("smoke");
  });
  it("never carries permission grants or endpoint tokens in the profile schema",()=>{
    const parsed=normalizeGuiosProfile({...DEFAULT_GUIOS_PROFILE,apiKey:"forbidden",permissions:["admin"]});
    expect(Object.keys(parsed).sort()).toEqual([
      "background","compact","glassBlur","glassOpacity","material","schema","snap"
    ]);
  });
});
