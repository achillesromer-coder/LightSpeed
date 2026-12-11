import { ROLE_COUNT, SENTINEL, decodeOrdinal, encodeOrdinal, normaliseRole, slotName } from "./tir173_core.mjs";

/** Explicit namespaces for a review projection. Never execute a display word. */
const WORD = /^[012]{5}$/;
const SHA = /^[a-f0-9]{64}$/;
const exactRef = x => typeof x === "string" && x.length <= 200 && /^[A-Za-z0-9][A-Za-z0-9:_./#-]*$/.test(x);
const requireFields = (input, keys) => {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype ||
      Object.keys(input).length !== keys.length || !keys.every(k => Object.hasOwn(input, k))) {
    throw new TypeError("Explicit typed fields required");
  }
};
const stateGlyph = Object.freeze({ absent:"○", unknown:"?", present:"●" });
const displayWord = ordinal => ordinal.toString(3).padStart(5,"0");

export function projectTypedSymbol(input) {
  requireFields(input, ["kind","value"]);
  const {kind,value} = input;
  const common = {kind, authority:"REVIEW_ONLY", executable:false};
  switch (kind) {
    case "digit":
      if (typeof value !== "string" || !/^[0-9]$/.test(value)) throw new RangeError("One decimal digit required");
      return Object.freeze({...common, value:Number(value), glyph:value, atlas_display_word:displayWord(Number(value))});
    case "symbol-state":
      if (typeof value !== "string" || !Object.hasOwn(stateGlyph, value)) throw new RangeError("Unknown named symbol state");
      return Object.freeze({...common, value, glyph:stateGlyph[value]});
    case "geometry-role": {
      if (typeof value !== "string") throw new TypeError("Use a T173:NNN role reference");
      const n = normaliseRole(value);
      return Object.freeze({...common, role:slotName(n), atlas_display_word:displayWord(n), geometry_wire:encodeOrdinal(n)});
    }
    case "geometry-wire":
      if (typeof value !== "string" || !WORD.test(value)) throw new RangeError("Exactly five wire trits required");
      return projectTypedSymbol({kind:"geometry-role",value:slotName(decodeOrdinal(value))});
    case "noncanonical-marker":
      if (value !== "T174") throw new RangeError("T174 marker required");
      return Object.freeze({...common, value, glyph:"⧫", atlas_display_word:displayWord(SENTINEL), geometry_wire:null});
    default:
      throw new RangeError("An Atlas display word, operation label, or bare glyph cannot select a native handler");
  }
}

/** Plan which view owns which record. This is deliberately not a move or validation oracle. */
export function describeCutoverBinding(input) {
  requireFields(input, ["object_ref","revision","source_occurrence_ref","source_sha256","dbr_ref","symbol"]);
  const {object_ref,revision,source_occurrence_ref,source_sha256,dbr_ref,symbol} = input;
  if (![object_ref,revision,source_occurrence_ref].every(exactRef) || typeof source_sha256 !== "string" ||
      !SHA.test(source_sha256) || (dbr_ref !== null && !exactRef(dbr_ref))) {
    throw new TypeError("An exact source occurrence, object revision and digest are required");
  }
  const projection = projectTypedSymbol(symbol);
  return Object.freeze({
    schema:"cgx.tir173.cutover-binding-review/0.1",
    status:"PROPOSED_ONLY",
    dataspace:Object.freeze({object_ref,revision,dbr_ref_claim:dbr_ref,source_sha256_claim:source_sha256}),
    filespace:Object.freeze({source_occurrence_ref,object_ref,revision,dbr_ref_claim:dbr_ref}),
    guios:projection,
    authority:"REVIEW_ONLY",
    canonical_write:false, files_moved:false, mint_performed:false,
  });
}

export const GEOMETRY_ROLE_COUNT = ROLE_COUNT;
