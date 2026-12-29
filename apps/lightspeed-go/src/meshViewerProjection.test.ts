import { describe, expect, it } from "vitest";
import { meshFaceProjection, type MeshReviewGeometry } from "./meshViewer";

const mesh: MeshReviewGeometry = {
  schema:"cgx.mesh.review.v1", id:"source-triangle-fixture",
  source:"fixture", source_sha256:"0".repeat(64), state:"SOURCE_REVIEW",
  units:"model_units",
  bounds:{min:[0,0,0],max:[1,1,4],extents:[1,1,4]},
  vertices:[
    [0,0,0],[1,0,0],[0,1,0],
    [0,0,2],[1,0,2],[0,1,2],
    [0,0,4],[1,0,4],[0,1,4],
  ],
  faces:[[0,1,2],[3,4,5],[6,7,8]],
};

describe("CGX GUIOS source-mesh projections",()=>{
  it("preserves low-band source geometry in a shallow slice",()=>{
    expect(meshFaceProjection(mesh,[0,1,2],.2)).toEqual({normalizedZ:0,sector:0,visible:true});
    expect(meshFaceProjection(mesh,[3,4,5],.2)).toEqual({normalizedZ:.5,sector:2,visible:false});
  });
  it("includes the selected boundary and excludes upper geometry",()=>{
    expect(meshFaceProjection(mesh,[3,4,5],.5).visible).toBe(true);
    expect(meshFaceProjection(mesh,[6,7,8],.5)).toEqual({normalizedZ:1,sector:3,visible:false});
  });
  it("clamps out of-range slice depths",()=>{
    expect(meshFaceProjection(mesh,[6,7,8],2).visible).toBe(true);
    expect(meshFaceProjection(mesh,[3,4,5],-2).visible).toBe(false);
  });
  it("does not assign CGX identities or material properties to geometric bands",()=>{
    const projection=meshFaceProjection(mesh,[6,7,8],.5);
    expect(Object.keys(projection).sort()).toEqual(["normalizedZ","sector","visible"]);
  });
});
