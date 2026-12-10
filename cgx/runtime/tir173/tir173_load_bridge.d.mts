import type {ShapeDictionary,ShapeCapsule,HybridReference} from './tir173_core.mjs';
export declare const LOAD_SEAM_SCHEMA:'cgx.tir173.existing-load-seam/0.1';
export interface ExistingLoadReviewPlan {
 schema:'UNISPACE-CGX-LOAD-LENS-PLAN/0.1';
 state:'PLAN_ONLY_NOT_HYDRATED';alias:'LOAD.cgx';parent_filespace:'Cognigrex.cgx';object_id:string;
 native_admitted:false;hydrated:false;execution_performed:false;public_publish_authorized:false;
 canonical_mutation:false;host_context_readback_authenticated:false;source_rights_independently_verified:false;
 client_scope_independently_authenticated:false;requested_hydration:'H0'|'H1'|'H2'|'H3';planned_hydration:'H0'|'H1'|'H2'|'H3';offline_degraded?:boolean;
}
export declare function planExistingLoadTIR(dictionary:ShapeDictionary,capsule:ShapeCapsule,plan:ExistingLoadReviewPlan):{
 schema:typeof LOAD_SEAM_SCHEMA;identity:string;parent:string;resolver_alias:string;grammar:string;shape_role:string;geometry_ref:string;
 ordinal_address:string;source_dictionary_sha256:string;requested_level:string;planned_level:string;source_layer:string;
 frame:string;unit:string;source_revision:null;source_revision_verified:false;source_equivalence_verified:false;unknown_detail:true;
 source_ref:string;source_hydrated:false;source_bytes_transferred:0;native_admitted:false;execution_performed:false;signed_dbr:false;
 claim_boundary:string;[key:string]:unknown;
};
export interface LoadLocus {kind:'VERTEX'|'EDGE'|'FACE'|'INTERIOR'|'OBJECT';index:number;semantic_slot:number;}
export type LoadLocusPlan=Omit<ReturnType<typeof planExistingLoadTIR>,'schema'>&{schema:'cgx.tir173.load-locus-plan/0.1';local_path:number[];requests:(LoadLocus&{state:'REFERENCE_ONLY';value:null})[];mesh_indices_verified:false;semantic_values_resolved:false;source_hydrated:false;};
export declare function planLoadLoci(dictionary:ShapeDictionary,capsule:ShapeCapsule,plan:ExistingLoadReviewPlan,loci?:LoadLocus[]):LoadLocusPlan;
export declare function planHybridLoadTIR(dictionary:ShapeDictionary,capsule:ShapeCapsule,reference:HybridReference,plan:ExistingLoadReviewPlan,loci?:LoadLocus[]):LoadLocusPlan&{hybrid_reference_verified:true;hydration_profile:'UNISPACE_LOAD_H0_H3';authority:'REVIEW_ONLY'};