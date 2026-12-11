export type TypedDigit = Readonly<{kind:"digit";value:number;glyph:string;atlas_display_word:string;authority:"REVIEW_ONLY";executable:false}>;
export type TypedState = Readonly<{kind:"symbol-state";value:"absent"|"unknown"|"present";glyph:string;authority:"REVIEW_ONLY";executable:false}>;
export type TypedGeometryRole = Readonly<{kind:"geometry-role";role:string;atlas_display_word:string;geometry_wire:string;authority:"REVIEW_ONLY";executable:false}>;
export type TypedMarker = Readonly<{kind:"noncanonical-marker";value:"T174";glyph:"⧫";atlas_display_word:string;geometry_wire:null;authority:"REVIEW_ONLY";executable:false}>;
export type TypedSymbol = TypedDigit|TypedState|TypedGeometryRole|TypedMarker;
export type TypedSymbolInput = Readonly<
  {kind:"digit"|"geometry-role"|"geometry-wire";value:string}|
  {kind:"symbol-state";value:TypedState["value"]}|
  {kind:"noncanonical-marker";value:"T174"}
>;
export function projectTypedSymbol(input:Readonly<{kind:"geometry-role"|"geometry-wire";value:string}>):TypedGeometryRole;
export function projectTypedSymbol(input:TypedSymbolInput):TypedSymbol;
export function describeCutoverBinding(input:{object_ref:string;revision:string;source_occurrence_ref:string;source_sha256:string;dbr_ref:string|null;symbol:TypedSymbolInput}):Readonly<{
  schema:"cgx.tir173.cutover-binding-review/0.1";
  status:"PROPOSED_ONLY";
  dataspace:Readonly<{object_ref:string;revision:string;dbr_ref_claim:string|null;source_sha256_claim:string}>;
  filespace:Readonly<{source_occurrence_ref:string;object_ref:string;revision:string;dbr_ref_claim:string|null}>;
  guios:TypedSymbol;
  authority:"REVIEW_ONLY";canonical_write:false;files_moved:false;mint_performed:false;
}>;
export const GEOMETRY_ROLE_COUNT:173;
