import type {ShapeDictionary,ShapeCapsule} from './tir173_core.mjs';
export function projectSynchronized(d:ShapeDictionary,c:ShapeCapsule,graph?:null):{human:Record<string,unknown>;machine:Record<string,unknown>;negative_space:Record<string,unknown>;transport:{bytes:number;hex_prefix:string;exact_roundtrip:boolean}};
export type IntegerOperator='SUM'|'MIN'|'MAX';
export interface IntegerQuantity {value:number;unit:string;frame:string;source_ref:string;}
export interface IntegerGraph {inputs:(IntegerQuantity&{id:string})[];nodes:{id:string;operator:IntegerOperator;args:string[]}[];outputs:string[];}
export interface IntegerGraphReview {schema:'cgx.tir173.integer-graph-review/0.1';object_ref:string;local_path:number[];dictionary_source_sha256:string;unit:string;frame:string;outputs:{id:string;value:string;source_refs:string[]}[];authority:'REVIEW_ONLY';native_admitted:false;execution_performed:false;}
export function reviewIntegerComposition(d:ShapeDictionary,c:ShapeCapsule,request:{operator:IntegerOperator;inputs:IntegerQuantity[]}):{value:string;unit:string;frame:string;source_refs:string[];authority:'REVIEW_ONLY';native_admitted:false;execution_performed:false;[key:string]:unknown};
export function reviewIntegerGraph(d:ShapeDictionary,c:ShapeCapsule,g:IntegerGraph):IntegerGraphReview;
export function packIntegerGraphReview(d:ShapeDictionary,c:ShapeCapsule,g:IntegerGraph):Uint8Array;
export function unpackIntegerGraphReview(d:ShapeDictionary,c:ShapeCapsule,b:Uint8Array):{program:IntegerGraph;result:IntegerGraphReview;exact_roundtrip:true;native_admitted:false;execution_performed:false};