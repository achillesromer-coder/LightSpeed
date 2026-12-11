import assert from "node:assert/strict";
import test from "node:test";
import { encodeOrdinal, slotName } from "./tir173_core.mjs";
import { describeCutoverBinding, projectTypedSymbol, GEOMETRY_ROLE_COUNT } from "./tir173_typed_projection.mjs";

test("all 173 role references resolve through the existing codec and preserve the display offset", () => {
  const seen = new Set();
  for (let n = 1; n <= GEOMETRY_ROLE_COUNT; n++) {
    const role = slotName(n);
    const p = projectTypedSymbol({kind:"geometry-role",value:role});
    assert.equal(p.geometry_wire,encodeOrdinal(n));
    assert.equal(Number.parseInt(p.atlas_display_word,3),n);
    assert.equal(Number.parseInt(p.geometry_wire,3),n-1);
    assert.equal(p.executable,false);
    assert.deepEqual(projectTypedSymbol({kind:"geometry-wire",value:p.geometry_wire}),p);
    seen.add(p.geometry_wire);
  }
  assert.equal(seen.size,173);
});
test("the geometry namespace rejects excess words and display is not implicitly reinterpreted", () => {
  for(let n=173;n<243;n++) assert.throws(()=>projectTypedSymbol({kind:"geometry-wire",value:n.toString(3).padStart(5,"0")}));
  assert.equal(projectTypedSymbol({kind:"geometry-wire",value:"00001"}).role,"T173:002");
  assert.throws(()=>projectTypedSymbol({kind:"atlas-display",value:"00001"}));
  assert.throws(()=>projectTypedSymbol({kind:"geometry-role",value:"T173:174"}));
  assert.throws(()=>projectTypedSymbol({kind:"geometry-role",value:1}));
});
test("zero, absent, unknown and the marker are separate protected representations", () => {
  const symbols=[{kind:"digit",value:"0"},{kind:"symbol-state",value:"absent"},{kind:"symbol-state",value:"unknown"},{kind:"noncanonical-marker",value:"T174"}];
  assert.deepEqual(symbols.map(x=>projectTypedSymbol(x).glyph),["0","○","?","⧫"]);
  assert.equal(projectTypedSymbol(symbols[3]).geometry_wire,null);
  assert.equal(projectTypedSymbol(symbols[3]).atlas_display_word,"20110");
  assert.throws(()=>projectTypedSymbol({kind:"digit",value:"⓪"}));
  assert.throws(()=>projectTypedSymbol({kind:"symbol-state",value:"toString"}));
  assert.throws(()=>projectTypedSymbol({kind:"symbol-state",value:["absent"]}));
  assert.throws(()=>projectTypedSymbol({kind:"operation",value:"ACK"}));
  assert.throws(()=>projectTypedSymbol({...symbols[0],executable:true}));
});
const example={object_ref:"cgx:demo:piece",revision:"rev-1",source_occurrence_ref:"demo:fixture/one",
  source_sha256:"0".repeat(64),dbr_ref:"dbr:fixture:1",symbol:{kind:"geometry-role",value:"T173:001"}};
test("plan pins common object and revision to separate DataSpace and FileSpace views", () => {
  const a=describeCutoverBinding(example), b=describeCutoverBinding({...example,source_occurrence_ref:"demo:fixture/two"});
  assert.equal(a.dataspace.object_ref,a.filespace.object_ref);
  assert.equal(a.dataspace.revision,a.filespace.revision);
  assert.equal(a.dataspace.dbr_ref_claim,a.filespace.dbr_ref_claim);
  assert.equal(a.guios.geometry_wire,"00000");
  assert.equal(a.filespace.source_occurrence_ref,"demo:fixture/one");
  assert.deepEqual(a.dataspace,b.dataspace);
  assert.notEqual(a.filespace.source_occurrence_ref,b.filespace.source_occurrence_ref);
  assert.equal(a.authority,"REVIEW_ONLY");
  assert.equal(a.canonical_write,false);
  assert.equal(a.files_moved,false);
  assert.equal(a.mint_performed,false);
  assert.ok(Object.isFrozen(a.dataspace));
});
test("opaque or missing facts and caller-supplied authority are not accepted", () => {
  assert.throws(()=>describeCutoverBinding({...example,source_sha256:"unclear"}));
  assert.throws(()=>describeCutoverBinding({...example,source_occurrence_ref:""}));
  assert.throws(()=>describeCutoverBinding({...example,canonical_write:true}));
  assert.equal(describeCutoverBinding({...example,dbr_ref:null}).dataspace.dbr_ref_claim,null);
});
