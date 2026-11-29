var e=[`geometry`,`object`,`interaction`,`field`,`state`,`source_ref`,`view`,`operation`],t=[`SUPPORTED`,`REFUTED`,`UNRESOLVED`,`CONFLICT`,`NO_DATA`,`WITHHELD`,`NOT_AUTHORISED`,`INVALID`,`NOT_CACHED`],n=new Set([-1,0,1]),r=class extends Error{constructor(e){super(e),this.code=e}},i=(e,t)=>{if(!e)throw new r(t)},a=(e,t)=>Object.prototype.hasOwnProperty.call(e,t);function o(e){return i(Number.isInteger(e)&&e>=1&&e<=173,`ROLE_OUT_OF_RANGE_174_IS_SENTINEL`),e}function s(e){return`T173:${String(o(e)).padStart(3,`0`)}`}function c(e){if(typeof e==`string`){let t=/^T173:(\d{3})$/.exec(e);return i(t,`BAD_ROLE_FORMAT`),o(Number(t[1]))}return o(e)}function l(e){i(e?.schema===`cgx.t173.shape_dictionary/0.2`&&Array.isArray(e.roles)&&e.roles.length===173,`DICTIONARY_CONTRACT`),i(typeof e.source_sha256==`string`&&/^[a-f0-9]{64}$/.test(e.source_sha256),`SOURCE_HASH_REQUIRED`);for(let t=0;t<173;t++){let n=e.roles[t];i(n&&n.slot===t+1&&n.role===s(t+1)&&typeof n.name==`string`&&n.name.length>0,`ROLE_SEQUENCE`),i(typeof n.mesh_ref==`string`&&n.mesh_ref.length>0,`GEOMETRY_REF_REQUIRED`),i(typeof n.evidence==`string`&&n.evidence.length>0,`GEOMETRY_EVIDENCE_REQUIRED`)}return i(!a(e,`sentinel`)||e.sentinel===null,`SENTINEL_MUST_BE_NULL`),i(e.roles.every(e=>e.slot!==174),`SENTINEL_MINT_DENIED`),{roles:173,unique_mesh_refs:new Set(e.roles.map(e=>e.mesh_ref)).size,source:e.source_sha256,status:`SOURCE_REVIEW_ONLY`}}function u(e){let t=o(e)-1,n=``;for(let e=0;e<5;e++)n=String(t%3)+n,t=Math.floor(t/3);return n}function d(e){return i(Array.isArray(e)&&e.length>0&&e.length<=8,`PATH_DEPTH`),e.map(u).join(`/`)}function f(e){i(Array.isArray(e)&&e.length===173,`STATE_VECTOR_173_REQUIRED`);let t=0n,r=1n;for(let a of e)i(n.has(a),`BAD_TRIT`),t+=BigInt(a+1)*r,r*=3n;let a=new Uint8Array(35);for(let e=0;e<35;e++)a[e]=Number(t&255n),t>>=8n;return i(t===0n,`STATE_OVERFLOW`),a}function p(e){return Array.from(e,e=>e.toString(16).padStart(2,`0`)).join(``)}function m(e){let t=new TextEncoder().encode(JSON.stringify(e));i(t.length<=1048576,`TRANSPORT_LIMIT`);let n=new Uint8Array(t.length+8);return n.set([84,73,82,49,55,51,0,2]),n.set(t,8),n}function h(e){i(e instanceof Uint8Array&&e.length>=8&&e.length<=1048584,`TRANSPORT_BOUND`),i([84,73,82,49,55,51,0,2].every((t,n)=>t===e[n]),`BINARY_MAGIC`);let t;try{t=JSON.parse(new TextDecoder(`utf-8`,{fatal:!0}).decode(e.slice(8)))}catch{throw new r(`BINARY_JSON_INVALID`)}return t}function g(e){return typeof e==`string`&&e.length<=150&&/^[A-Za-z0-9][A-Za-z0-9:./_#-]*$/.test(e)}function _(r,{path:a=[1],shape:u=1,label:f=``,object_ref:p=`local:review`,frame:m=`local`,unit:h=`m`,magnitude:_=1,coarse:v=null,fine:y=null,relations:b=[],state:x={basis:`local:orientation`,trit:0,validity:`UNRESOLVED`},source_ref:S=`local:review`,kind:C=`object`}={}){l(r);let w=c(u);i(e.includes(C),`NODE_KIND`),i(Array.isArray(a)&&a.length>=1&&a.length<=8,`PATH_DEPTH`),a.forEach(o),i(g(p)&&g(S)&&g(x?.basis),`IDENTITY_SOURCE_REQUIRED`),i(typeof f==`string`&&f.length<=140,`LABEL_LIMIT`),i(typeof m==`string`&&/^[A-Za-z][\w./-]{0,50}$/.test(m),`FRAME_REQUIRED`),i(typeof h==`string`&&/^[A-Za-z][\w/-]{0,20}$/.test(h),`UNITS_REQUIRED`),i(typeof _==`number`&&Number.isFinite(_)&&_>0,`SCALE_POSITIVE`),i(n.has(x.trit)&&t.includes(x.validity),`STATE_AND_VALIDITY`);let T=e=>e===null?null:(i(e&&Number.isInteger(e.level)&&e.level>=0&&e.level<=8&&[`HYDRATED`,`REFERENCE_ONLY`,`UNRESOLVED`,`NOT_AUTHORISED`].includes(e.status),`SCALE_LENS`),i(e.status!==`HYDRATED`||g(e.source_ref),`HYDRATED_REQUIRES_SOURCE`),{level:e.level,status:e.status,source_ref:e.source_ref||null,value:e.value??null});i(Array.isArray(b)&&b.length<=173,`RELATIONS_BOUND`);for(let e of b)i(g(e.predicate)&&g(e.target)&&t.includes(e.evidence),`RELATION_TYPE_EVIDENCE`);return{schema:`cgx.tir173/0.2`,authority:`REVIEW_ONLY`,object_ref:p,local_path:a,ordinal_address:d(a),kind:C,shape_role:s(w),geometry_ref:r.roles[w-1].mesh_ref,geometry_evidence:r.roles[w-1].evidence,source_ref:S,frame:m,unit:h,magnitude:_,label:f,scale_lenses:{coarse:T(v),fine:T(y)},relations:structuredClone(b),state:{basis:x.basis,trit:x.trit,validity:x.validity},dictionary_source_sha256:r.source_sha256,native_admitted:!1,execution_performed:!1}}function v(e,t){l(e),i(t?.schema===`cgx.tir173/0.2`&&t.authority===`REVIEW_ONLY`&&t.native_admitted===!1&&t.execution_performed===!1,`CAPSULE_AUTHORITY`);let n=_(e,{path:t.local_path,shape:t.shape_role,label:t.label,object_ref:t.object_ref,frame:t.frame,unit:t.unit,magnitude:t.magnitude,coarse:t.scale_lenses?.coarse,fine:t.scale_lenses?.fine,relations:t.relations,state:t.state,source_ref:t.source_ref,kind:t.kind});return i(Object.keys(n).every(e=>a(t,e)&&t[e]!==void 0),`CAPSULE_FIELD_MISSING`),i(t.scale_lenses&&a(t.scale_lenses,`coarse`)&&a(t.scale_lenses,`fine`)&&t.scale_lenses.coarse!==void 0&&t.scale_lenses.fine!==void 0,`CAPSULE_SCALE_LENS_MISSING`),i(t.ordinal_address===n.ordinal_address&&t.geometry_ref===n.geometry_ref&&t.geometry_evidence===n.geometry_evidence&&t.dictionary_source_sha256===n.dictionary_source_sha256,`CAPSULE_DICTIONARY_HASH_MISMATCH`),!0}function y(e,t){v(e,t);let n=e.roles[c(t.shape_role)-1];return{human:{object:t.label||t.object_ref,shape:n.name,geometry_role:t.shape_role,category:n.family,scale:`${t.magnitude} ${t.unit}`,frame:t.frame,available_detail:t.scale_lenses.fine?.status||`NO_DATA`,coarse:t.scale_lenses.coarse?.status||`NO_DATA`,source_status:n.evidence,voice_status:t.state.validity,meaning:t.state.trit===1?`positive along declared basis`:t.state.trit===-1?`negative along declared basis`:`neutral along declared basis`,relations:t.relations},machine:{schema:t.schema,object_ref:t.object_ref,shape:t.shape_role,path:t.ordinal_address,mesh_ref:t.geometry_ref,states:[t.state.trit],source:t.source_ref,dictionary:t.dictionary_source_sha256},negative_space:{missing_fine:t.scale_lenses.fine===null||t.scale_lenses.fine.status!==`HYDRATED`,not_a_physical_truth:!0}}}function b(e){i(Array.isArray(e)&&e.length===3,`THREE_VOICES_REQUIRED`);let r={};for(let o of e)i([`intuitive`,`deliberative`,`assurance`].includes(o.voice)&&!a(r,o.voice),`VOICE_ID`),i(n.has(o.trit)&&t.includes(o.validity)&&g(o.source_ref),`VOICE_EVIDENCE`),r[o.voice]={...o};i(Object.keys(r).length===3,`THREE_VOICES_REQUIRED`);let o=Object.values(r),s=o.map(e=>e.trit),c=new Set(s),l=o.some(e=>e.validity!==`SUPPORTED`);return{schema:`cgx.ternary.reconcile/0.1`,voices:r,conflict:c.size>1,combined_state:!l&&c.size===1?s[0]:null,epistemic:l?`UNRESOLVED`:c.size>1?`CONFLICT`:`SUPPORTED`,automatic_promotion:!1}}var x=Object.freeze([`intuitive`,`deliberative`,`assurance`]);function S(e){i(e&&typeof e==`object`&&!Array.isArray(e)&&Object.keys(e).length===3&&x.every(t=>a(e,t)),`EXACTLY_THREE_NAMED_LINES`);let t=new Uint8Array(105);return x.forEach((n,r)=>t.set(f(e[n]),35*r)),t}var C=(e,t)=>{if(!e)throw new r(t)};function w(e,t,n=null){let r=y(e,t);n&&(r.human.relation_count=n.edges.length);let i=m(t),a=h(i);return C(JSON.stringify(a)===JSON.stringify(t),`ROUNDTRIP_FAILED`),{...r,transport:{bytes:i.length,hex_prefix:Array.from(i.slice(0,48),e=>e.toString(16).padStart(2,`0`)).join(``),exact_roundtrip:!0}}}var T=`cgx.guios.tir173.context/0.1`,E=Object.freeze([`digital`,`physical`,`simulated`,`hybrid`]),D=Object.freeze([`in`,`on`,`through`,`across`,`around`,`between`]),O=Object.freeze([`top_down`,`bottom_up`,`intersection`,`side`,`void`]),k=(e,t)=>{if(!e)throw new r(t)},A=e=>typeof e==`string`&&e.length<=150&&/^[A-Za-z0-9][A-Za-z0-9:./_#-]*$/.test(e);function j(e,t,n={}){l(e),v(e,t);let{environment:r=`digital`,spatial:i=`in`,perspective:a=`intersection`,scale_ratio:o=1,environment_ref:s=`review:environment`,source_ref:c=`review:context`,evidence:u=`UNRESOLVED`}=n;k(E.includes(r),`ENVIRONMENT_NOT_REGISTERED`),k(D.includes(i),`SPATIAL_RELATION_NOT_REGISTERED`),k(O.includes(a),`PERSPECTIVE_NOT_REGISTERED`),k(typeof o==`number`&&Number.isFinite(o)&&o>0&&o<=0xe8d4a51000,`SCALE_RATIO_INVALID`),k(A(s)&&A(c),`CONTEXT_SOURCE_REQUIRED`),k([`UNRESOLVED`,`NO_DATA`,`NOT_AUTHORISED`,`NOT_CACHED`,`WITHHELD`].includes(u),`EVIDENCE_REQUIRES_INDEPENDENT_PROOF`);let d={schema:T,authority:`REVIEW_ONLY`,object_ref:t.object_ref,shape_role:t.shape_role,geometry_ref:t.geometry_ref,dictionary_source_sha256:e.source_sha256,environment:{kind:r,reference:s,source_ref:c,evidence:u},interaction:{spatial:i,relation_established:!1,evidence:u},perspective:a,scale:{source_magnitude:t.magnitude,ratio:o,observed_magnitude:t.magnitude*o,unit:t.unit,frame:t.frame},negative_space:{unresolved_fine:t.scale_lenses.fine?.status!==`HYDRATED`,environment_constraints_unknown:u!==`SUPPORTED`,empty_space_is_context:!0},hydration:{resolver:`LOAD.cgx`,status:`PLAN_ONLY_NOT_HYDRATED`,requires_existing_acl_lease_rights:!0},execution_performed:!1,native_admitted:!1,automatic_promotion:!1};return k(Number.isFinite(d.scale.observed_magnitude)&&d.scale.observed_magnitude>0,`SCALED_MAGNITUDE_OVERFLOW`),{context:d,human:{object:t.label||t.object_ref,shape:t.shape_role,description:`View `+a.replace(`_`,` `)+` of `+r+` context: `+i+`; relation remains unverified.`,view_scale:d.scale.observed_magnitude+` `+t.unit,environment_reference:s,evidence:u,negative_space:d.negative_space,authority:`review only`},machine:{schema:T,context:d,identity_unchanged:!0,source_dictionary_sha256:e.source_sha256}}}var M=`UNISPACE-CGX-LOAD-LENS-PLAN/0.1`,N=/^[a-f0-9]{40}$/i,P=/^[A-Za-z][A-Za-z0-9_.-]*\.cgx$/,F=[`H0`,`H1`,`H2`,`H3`,`H4`],ee=Object.freeze({H0:`identity_placeholder`,H1:`typed_edges_placeholder`,H2:`provenance_and_rights_placeholder`,H3:`qualified_capabilities_placeholder`}),I=e=>Object.freeze({schema:M,state:`HOLD`,hold_code:e,alias:`LOAD.cgx`,native_admitted:!1,hydrated:!1,execution_performed:!1,private_data_included:!1,public_publish_authorized:!1,canonical_mutation:!1}),L=(e,t)=>Object.prototype.hasOwnProperty.call(e,t),te=[`token`,`authorization`,`cookie`,`source_bytes`,`source_locator`,`private_path`,`public_path`,`asset_path`,`view_url`,`upload_url`,`lease`,`dbr_root`],R=e=>e&&typeof e==`object`&&!Array.isArray(e);function ne(e){if(!R(e))return I(`INVALID_REQUEST`);if([e,e.client_permissions,e.source_status,e.context_plan].some(e=>R(e)&&te.some(t=>L(e,t))))return I(`INLINE_SECRET_OR_PRIVATE_ROUTE`);let t=e.load_contract;if(!R(t)||t.schema!==`LOAD-ALEXANDRIA-ACTIVATION/0.1`||t.status!==`SOURCE_REVIEW_NOT_ADMITTED`||t.alias!==`LOAD.cgx`||t.parent_filespace!==`Cognigrex.cgx`||t.canonical_object_id!==null||t.accepted_parent_object_id!==null||t.canonical_mutation!==!1||t.network_fetch!==`DENY_UNTIL_HOST_AUTHORIZED`)return I(`LOAD_ALIAS_NOT_SOURCE_REVIEW`);let n=e.context_plan,r=e.requested_object_id,i=e.destination_filespace;if(typeof r!=`string`||!r||r.length>128||r.startsWith(`cgx:domain:`)||r===`cgx:root:cognigrex`||typeof i!=`string`||!P.test(i)||!R(n)||n.schema!==`UNISPACE-CGX-HOST-CONTEXT-GATE/0.1`||n.state!==`PLAN_ONLY_NOT_HYDRATED`||n.object_id!==r||n.filespace!==i||!N.test(n.source_lineage_git_blob_sha||``)||!N.test(n.source_registry_git_blob_sha||``)||n.native_admitted!==!1||n.canonical_mutation!==!1||n.execution_performed!==!1||n.private_hydration_authorized!==!1||n.public_publish_authorized!==!1||n.host_context_readback_authenticated!==!1||n.source_registry_independently_verified!==!1)return I(`EXACT_OBJECT_CHILD_CONTEXT_UNVERIFIED`);let a=e.client_permissions;if(!R(a)||a.mode!==`review_only`||a.revoked!==!1||!Array.isArray(a.allowed_object_ids)||a.allowed_object_ids.length!==1||a.allowed_object_ids[0]!==r||!Array.isArray(a.allowed_filespaces)||a.allowed_filespaces.length!==1||a.allowed_filespaces[0]!==i)return I(`CLIENT_SCOPE_DENIED`);let o=e.source_status;if(!R(o)||o.collision!==`no_conflict_reported`)return I(`IDENTITY_COLLISION_OR_UNKNOWN`);if(o.rights!==`cleared_for_review`)return I(`SOURCE_RIGHTS_HOLD`);if(![`creative`,`scientific`,`mixed`,`unknown`].includes(o.evidence_class))return I(`PROOF_CLASS_UNQUALIFIED`);let s=e.requested_hydration;if(!F.includes(s))return I(`UNKNOWN_HYDRATION_LEVEL`);if(s===`H4`)return I(`H4_REQUIRES_INDEPENDENT_HOST_LEASE_AND_DBR`);if(e.requested_layer!==`R0`)return I(`R1_R3_REQUIRE_NATIVE_RECEIPTS`);if(typeof e.offline!=`boolean`)return I(`OFFLINE_MODE_REQUIRED`);if(s===`H3`&&o.evidence_class===`unknown`)return I(`CAPABILITY_PROOF_CLASS_UNKNOWN`);let c=e.offline?`H0`:s,l=e.offline?0:Math.min(Number.isSafeInteger(e.max_bytes)&&e.max_bytes>0?e.max_bytes:65536,1048576);return Object.freeze({schema:M,state:`PLAN_ONLY_NOT_HYDRATED`,alias:`LOAD.cgx`,parent_filespace:`Cognigrex.cgx`,object_id:r,filespace:i,requested_hydration:s,planned_hydration:c,offline_degraded:e.offline&&s!==`H0`,display_sections:Object.freeze(F.slice(0,F.indexOf(c)+1).filter(e=>e!==`H4`).map(e=>ee[e])),evidence_class:o.evidence_class,r_layer:`R0_REVIEW_PLAN`,max_transfer_bytes:l,client_scope_independently_authenticated:!1,source_rights_independently_verified:!1,collision_independently_resolved:!1,host_context_readback_authenticated:!1,source_provenance_included:!1,private_data_included:!1,hydrated:!1,native_admitted:!1,execution_performed:!1,public_publish_authorized:!1,canonical_mutation:!1,geometry_selector:`optional_non_authoritative_dodecahedral_view`,output_surfaces:Object.freeze([`browser`,`phone`,`desktop`]),accessibility:Object.freeze([`semantic_labels`,`keyboard_navigation`,`reduced_motion`,`high_contrast`]),next_gate:`EXISTING_AUTHENTICATED_CGX_RESOLVER_RIGHTS_COLLISION_DBR_AND_PRIVATE_ACL_TESTS`,claim_boundary:`Caller permission and rights flags are not host authentication or independent proof; no LOAD carrier or source was read.`})}var re={schema:`LOAD-ALEXANDRIA-ACTIVATION/0.1`,status:`SOURCE_REVIEW_NOT_ADMITTED`,parent_filespace:`Cognigrex.cgx`,alias:`LOAD.cgx`,canonical_object_id:null,accepted_parent_object_id:null,required_native_checks:[`accepted-parent-identity`,`existing-LOAD-alias-or-object-id-lookup`,`verified-source-and-owner-ACL`,`collision-resolution`,`RootAuthority`,`signed-lease`,`atomic-DBR-readback`],child_mount_mode_proposed:`EMBED`,hydration:{h0:`identity`,h1:`typed references`,h2:`source provenance`,h3:`qualified capability descriptors`,h4:`authenticated independent permission required`},reader:`load_reader.py`,network_fetch:`DENY_UNTIL_HOST_AUTHORIZED`,local_carrier_artifact:`owner-private-review-only`,canonical_mutation:!1,domain_designation:{file_space_domain_name:`LOAD.cgx`,existing_library:`Library of Alexandria`,role:`DESIGNATION_OF_EXISTING_ALEXANDRIA_FILESPACE_DOMAIN`,parent_authority:`Cognigrex.cgx`,source_corpus_policy:`REUSE_ORIGINAL_CUSTODIAL_SOURCES_AND_HASH_REFERENCES`,private_export_policy:`MANIFEST_AND_PERMISSIONED_REFERENCE_ONLY__NEVER_PUBLIC_BODY_MIRROR`,shorthand_policy:`REFERENTIAL_RESOLUTION_WITH_SELECTIVE_AUTHORISED_HYDRATION`,geometric_key_policy:`TYPED_ADDRESS_AND_VIEW_SELECTOR__NOT_CONTENT_SUBSTITUTE`,existing_object_id_policy:`LOOKUP_AND_REUSE__DO_NOT_MINT_UNTIL_NATIVE_AUTHORITY_VERIFIED`,current_scope:`REVIEW_ONLY__NO_NEW_ROOT_OR_RUNTIME`}},z=`cgx.tir173.component-interaction-plan/0.1`,B=`CGX-COMPONENT-INTERACTION-MAP/0.1`,V=class extends Error{constructor(e){super(e),this.code=e}},H=(e,t)=>{if(!e)throw new V(t)},U=(e,t)=>Object.prototype.hasOwnProperty.call(e,t),W=e=>typeof e==`string`&&e.length>0&&e.length<=300&&!/[\u0000-\u001f]/.test(e),G=e=>typeof e==`string`&&e.length>0&&e.length<=160&&/^[A-Za-z0-9][A-Za-z0-9:./_#-]*$/.test(e),ie=e=>typeof e==`string`&&/^[a-f0-9]{64}$/.test(e),K=e=>e.split(`;`).map(e=>e.trim()).filter(Boolean),ae=Object.freeze([`physical`,`hybrid`,`simulated`,`digital`]);function q(e){H(e&&e.schema===`CGX-COMPONENT-INTERACTION-MAP/0.1`&&Array.isArray(e.records),`NOT_EXISTING_CGX_INTERACTION_ATLAS`),H(e.records.length>0&&e.records.length<=4096&&e.record_count===e.records.length,`ATLAS_RECORD_COUNT_MISMATCH`),H(e.authority&&W(e.authority.drive_sheet)&&W(e.authority.rule),`ORIGINAL_ATLAS_AUTHORITY_MISSING`);let t=new Set;for(let n of e.records){H(n&&/^CIM-\d{3}$/.test(n.ID)&&!t.has(n.ID),`INVALID_OR_DUPLICATE_INTERACTION_ID`),t.add(n.ID);for(let e of[`Source Family`,`Target Family`,`Interaction Type`,`Mechanism`,`Baseline Model`,`Evidence State`,`Validation Test`])H(W(n[e]),`ATLAS_SOURCE_FIELD_MISSING`)}return{schema:B,records:t.size,authority:`EXISTING_CGX_COMPONENT_MAP`,native_admitted:!1}}function oe(e,{source_family:t=null,target_family:n=null,limit:r=75}={}){q(e),H(Number.isInteger(r)&&r>0&&r<=4096,`INVALID_RESULT_LIMIT`);for(let e of[t,n])H(e===null||W(e),`INVALID_FAMILY_SELECTOR`);return e.records.filter(e=>(t===null||e[`Source Family`]===t)&&(n===null||e[`Target Family`]===n)).slice(0,r).map(e=>({id:e.ID,source_family:e[`Source Family`],target_family:e[`Target Family`],interaction:e[`Interaction Type`],source_evidence:e[`Evidence State`]}))}function se(e,t,n,{rule_id:r,source_sha256:i,source_facet_ref:a=null,target_facet_ref:o=null,measured:s={}}={}){q(e),H(typeof r==`string`&&/^CIM-\d{3}$/.test(r),`INTERACTION_ID_REQUIRED`),H(ie(i),`ATLAS_BYTE_DIGEST_REQUIRED`),H(t&&t.schema===`cgx.tir173/0.2`&&t.authority===`REVIEW_ONLY`&&t.native_admitted===!1&&t.execution_performed===!1,`REVIEW_CAPSULE_REQUIRED`),H(n&&n.schema===`cgx.guios.tir173.context/0.1`&&n.authority===`REVIEW_ONLY`&&n.native_admitted===!1&&n.execution_performed===!1&&n.interaction?.relation_established===!1,`UNPRIVILEGED_CONTEXT_REQUIRED`),H(n.object_ref===t.object_ref&&n.geometry_ref===t.geometry_ref&&n.shape_role===t.shape_role&&n.dictionary_source_sha256===t.dictionary_source_sha256,`LENS_CAPSULE_IDENTITY_MISMATCH`),H(ae.includes(n.environment?.kind),`ENVIRONMENT_TYPE_NOT_ALLOWED`);let c=e.records.find(e=>e.ID===r);H(c!==void 0,`SOURCE_INTERACTION_ID_NOT_FOUND`),H(a===null&&o===null||G(a)&&G(o),`BOTH_COMPONENT_BINDINGS_REQUIRED`),H(s&&typeof s==`object`&&!Array.isArray(s)&&Object.keys(s).length<=60,`BAD_MEASUREMENT_MAP`);for(let[e,t]of Object.entries(s))H(W(e)&&t&&typeof t==`object`&&!Array.isArray(t)&&Object.keys(t).every(e=>[`value`,`unit`,`source_ref`].includes(e)),`BAD_MEASUREMENT_ENTRY`),H(typeof t.value==`number`&&Number.isFinite(t.value)&&W(t.unit)&&G(t.source_ref),`MEASUREMENT_VALUE_UNIT_PROVENANCE_REQUIRED`);let l={geometry:K(c[`Geometry Variables`]||``),state:K(c[`State Variables`]||``)},u=[...l.geometry,...l.state].filter(e=>!U(s,e)),d=[...a===null?[`COMPONENT_BINDINGS_NOT_SUPPLIED`]:[`COMPONENT_BINDINGS_SELF_DECLARED_NOT_VERIFIED`],...u.length?[`REQUIRED_VARIABLES_NOT_COMPLETELY_SUPPLIED`]:[],`ATLAS_BYTE_HASH_REQUIRES_INDEPENDENT_READBACK`,`SOURCE_RIGHTS_AND_LEASE_REQUIRE_HOST_VERIFICATION`,`PHYSICAL_MODEL_NOT_RUN_OR_VALIDATED_FOR_THIS_OBJECT`],f={object_ref:t.object_ref,shape_role:t.shape_role,geometry_ref:t.geometry_ref,spatial_relation:n.interaction.spatial,environment_kind:n.environment.kind,frame:n.scale.frame,unit:n.scale.unit,observed_magnitude:n.scale.observed_magnitude};return{schema:z,status:`SOURCE_RULE_CANDIDATE_ONLY`,native_admitted:!1,rights_verified:!1,geometry_verified:!1,physical_interaction_established:!1,simulation_performed:!1,execution_performed:!1,mint_performed:!1,source:{atlas_schema:B,atlas_sha256_claim:i,atlas_row:c.ID,authority_reference:e.authority.drive_sheet,source_evidence_state:c[`Evidence State`],source_family:c[`Source Family`],target_family:c[`Target Family`],source_facet_ref:a,target_facet_ref:o},geometry:f,required_variables:l,missing_variables:u,measurements_self_declared:Object.keys(s).sort(),interaction:{name:c[`Interaction Type`],mechanism_as_described_by_source:c.Mechanism,baseline_model:c[`Baseline Model`],higher_order_trigger:c[`Higher-Order Trigger`]||null,source_design_rule:c[`Design Rule`]||null,source_validation_test:c[`Validation Test`],mitigation:c[`Mitigation / Control`]||null},holds:d,human:{title:`${c.ID}: ${c[`Interaction Type`]}`,summary:`The existing CGX atlas describes ${c[`Source Family`]} → ${c[`Target Family`]}. ${c.Mechanism}.`,interpretation:`${n.interaction.spatial} is a spatial description; it does not establish that this physical interaction occurs in the selected object.`,next_test:c[`Validation Test`],boundary:`Candidate rule only. No source hydration, physical execution or native admission.`},machine:{typed_role:t.shape_role,object_ref:t.object_ref,source_dictionary_sha256:t.dictionary_source_sha256,atlas_rule_id:c.ID,atlas_sha256_claim:i,relation_established:!1,authority:`REVIEW_ONLY`}}}var J=`{\r
  "schema": "CGX-COMPONENT-INTERACTION-MAP/0.1",\r
  "date": "2026-10-08",\r
  "status": "CURRENT-TECH-BASELINE / GAP-CLOSURE-0.2",\r
  "authority": {\r
    "drive_workbook": "Type 1 Romer Cognigrex",\r
    "drive_spreadsheet_id": "1refNFmebTcmPVojCuZsyILJEWaKz-sVzYLfZtqMl8k8",\r
    "drive_sheet": "30_CGX_Component_Interaction_Map_v0_1",\r
    "drive_range": "A1:R61",\r
    "rule": "Drive owns engineering/evidence content. Git mirrors exact row values for typed implementation, validation and review; physical claims remain at their recorded evidence ceiling."\r
  },\r
  "record_count": 75,\r
  "headers": [\r
    "ID",\r
    "Source Family",\r
    "Target Family",\r
    "Interaction Type",\r
    "Mechanism",\r
    "Geometry Variables",\r
    "State Variables",\r
    "Potential Useful Coupling",\r
    "Primary Conflict / Parasitic",\r
    "Baseline Model",\r
    "Higher-Order Trigger",\r
    "4D Slice / View",\r
    "Design Rule",\r
    "Validation Test",\r
    "Mitigation / Control",\r
    "Evidence State",\r
    "CGX Links",\r
    "Notes"\r
  ],\r
  "records": [\r
    {\r
      "ID": "CIM-001",\r
      "Source Family": "Interconnect",\r
      "Target Family": "Interconnect",\r
      "Interaction Type": "electric/magnetic coupling",\r
      "Mechanism": "mutual capacitance/inductance + shared return",\r
      "Geometry Variables": "spacing;parallel length;layer separation;ground geometry",\r
      "State Variables": "V;I;E;H;f",\r
      "Potential Useful Coupling": "intentional differential/coupled line",\r
      "Primary Conflict / Parasitic": "crosstalk;ground bounce;EMI",\r
      "Baseline Model": "multi-conductor transmission line / Maxwell",\r
      "Higher-Order Trigger": "pair model residual or dense 3+ routes",\r
      "4D Slice / View": "MRI4D-021/024/047/053",\r
      "Design Rule": "route return path with signal; preserve impedance/separation",\r
      "Validation Test": "TDR/VNA/crosstalk injection",\r
      "Mitigation / Control": "ground planes;spacing;shielding;orthogonal layers",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-009; MRI4D-053",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-002",\r
      "Source Family": "Interconnect",\r
      "Target Family": "Ground/Shield",\r
      "Interaction Type": "return-path coupling",\r
      "Mechanism": "surface current chooses lowest impedance path",\r
      "Geometry Variables": "plane continuity;slots;vias;bond points",\r
      "State Variables": "I;J;E;H;f",\r
      "Potential Useful Coupling": "controlled reference/shielding",\r
      "Primary Conflict / Parasitic": "slot resonance;ground loop;common impedance",\r
      "Baseline Model": "Maxwell + circuit",\r
      "Higher-Order Trigger": "multiple return domains or apertures",\r
      "4D Slice / View": "MRI4D-022/024/047",\r
      "Design Rule": "do not route critical signals across reference discontinuity",\r
      "Validation Test": "VNA/TDR/current probe",\r
      "Mitigation / Control": "stitching;single-point/multipoint bond by frequency design",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-I; RGS-010/011",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-003",\r
      "Source Family": "Capacitive",\r
      "Target Family": "Interconnect",\r
      "Interaction Type": "electric parasitic",\r
      "Mechanism": "fringing capacitance to nearby conductors",\r
      "Geometry Variables": "plate/trace overlap;gap;dielectric",\r
      "State Variables": "V;E;f",\r
      "Potential Useful Coupling": "intentional coupling/filtering/sensing",\r
      "Primary Conflict / Parasitic": "unexpected pole/feedback/EMI",\r
      "Baseline Model": "electrostatic/full-wave extraction",\r
      "Higher-Order Trigger": "high impedance nodes or dense stacks",\r
      "4D Slice / View": "MRI4D-021/047/053",\r
      "Design Rule": "extract C matrix for dense geometry",\r
      "Validation Test": "impedance/VNA/TDR",\r
      "Mitigation / Control": "guard/shield/spacing/orientation",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-025; MRI4D-053",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-004",\r
      "Source Family": "Magnetic",\r
      "Target Family": "Interconnect",\r
      "Interaction Type": "magnetic parasitic",\r
      "Mechanism": "changing flux induces voltage in loops",\r
      "Geometry Variables": "loop area;distance;orientation;core/shield",\r
      "State Variables": "I;B;H;f",\r
      "Potential Useful Coupling": "transformer/current sensing",\r
      "Primary Conflict / Parasitic": "pickup;noise;false sensing",\r
      "Baseline Model": "Faraday/mutual inductance",\r
      "Higher-Order Trigger": "multiple strong coils/large loops",\r
      "4D Slice / View": "MRI4D-024/047/049",\r
      "Design Rule": "minimize unintended loop area; define return path",\r
      "Validation Test": "field probe/injection/VNA",\r
      "Mitigation / Control": "twist/route/orthogonalize/shield",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-009; RGS-036",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-005",\r
      "Source Family": "Capacitive",\r
      "Target Family": "Magnetic",\r
      "Interaction Type": "resonant coupling",\r
      "Mechanism": "L and C form resonant modes",\r
      "Geometry Variables": "relative layout;parasitics;coupling",\r
      "State Variables": "V;I;E;B;f",\r
      "Potential Useful Coupling": "filters;oscillators;matching;harvesters",\r
      "Primary Conflict / Parasitic": "unwanted oscillation/ringing/EMI",\r
      "Baseline Model": "RLC + full-wave",\r
      "Higher-Order Trigger": "Q/high gain or multiple resonances",\r
      "4D Slice / View": "MRI4D-047/048/049",\r
      "Design Rule": "make every resonance intentional or damped",\r
      "Validation Test": "VNA/step response",\r
      "Mitigation / Control": "damping;detuning;layout;shield",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-016/046",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-006",\r
      "Source Family": "Resonator/RF",\r
      "Target Family": "Resonator/RF",\r
      "Interaction Type": "mode coupling",\r
      "Mechanism": "near-field/radiative/acoustic/magnetic mode interaction",\r
      "Geometry Variables": "spacing;orientation;coupling gap;phase",\r
      "State Variables": "E;H;phase;Q;f",\r
      "Potential Useful Coupling": "filters;coupled resonators;beamforming",\r
      "Primary Conflict / Parasitic": "mode splitting;beating;instability",\r
      "Baseline Model": "coupled-mode/full-wave",\r
      "Higher-Order Trigger": "3+ resonators or nonlinear load",\r
      "4D Slice / View": "MRI4D-047/048/049",\r
      "Design Rule": "measure coupled modes, not isolated-only performance",\r
      "Validation Test": "VNA/modal test",\r
      "Mitigation / Control": "spacing;damping;shield;intentional coupling matrix",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-016/046",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-007",\r
      "Source Family": "RF antenna",\r
      "Target Family": "Structural shell",\r
      "Interaction Type": "boundary coupling",\r
      "Mechanism": "body dielectric/conductor changes current/field distribution",\r
      "Geometry Variables": "curvature;offset;ground size;material ɛ/μ",\r
      "State Variables": "E;H;surface current;f",\r
      "Potential Useful Coupling": "use shell as ground/radiator/aperture",\r
      "Primary Conflict / Parasitic": "detuning;loss;shadowing",\r
      "Baseline Model": "full-wave EM",\r
      "Higher-Order Trigger": "large conductive/multilayer body",\r
      "4D Slice / View": "MRI4D-021/024/052",\r
      "Design Rule": "validate antenna on final body/material state",\r
      "Validation Test": "VNA/anechoic/body-state tests",\r
      "Mitigation / Control": "clearance;ground design;matching;material zones",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-015",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-008",\r
      "Source Family": "RF antenna",\r
      "Target Family": "Human/occupancy",\r
      "Interaction Type": "field loading/exposure",\r
      "Mechanism": "lossy dielectric body perturbs antenna and absorbs field",\r
      "Geometry Variables": "distance;orientation;shield/ground",\r
      "State Variables": "E;H;f",\r
      "Potential Useful Coupling": "proximity/touch sensing if defined",\r
      "Primary Conflict / Parasitic": "detuning;efficiency loss;exposure",\r
      "Baseline Model": "full-wave + measurable exposure metric",\r
      "Higher-Order Trigger": "occupied/wearable geometry",\r
      "4D Slice / View": "MRI4D-058",\r
      "Design Rule": "only use measurable EM exposure/performance targets",\r
      "Validation Test": "VNA + calibrated field/SAR method as applicable",\r
      "Mitigation / Control": "placement;shielding;power control",\r
      "Evidence State": "EVIDENCE-GATED",\r
      "CGX Links": "RGS-040",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-009",\r
      "Source Family": "Energy harvester",\r
      "Target Family": "RF environment",\r
      "Interaction Type": "available-power coupling",\r
      "Mechanism": "collector intercepts measured incident RF spectrum",\r
      "Geometry Variables": "aperture;polarization;matching;orientation",\r
      "State Variables": "incident PSD;Pdc;η;t;f",\r
      "Potential Useful Coupling": "ambient/directed energy capture",\r
      "Primary Conflict / Parasitic": "claimed power above available flux",\r
      "Baseline Model": "antenna effective aperture + nonlinear rectifier",\r
      "Higher-Order Trigger": "multiband/nonstationary spectrum",\r
      "4D Slice / View": "MRI4D-047/058",\r
      "Design Rule": "energy conservation and site spectrum are hard gates",\r
      "Validation Test": "spectrum analyzer + RF/DC power logging",\r
      "Mitigation / Control": "adaptive matching;duty cycle;storage",\r
      "Evidence State": "SITE-MEASURED",\r
      "CGX Links": "RGS-047; CGA-E",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-010",\r
      "Source Family": "Power converter",\r
      "Target Family": "RF/Analog sensor",\r
      "Interaction Type": "conducted/radiated noise",\r
      "Mechanism": "switch-node dv/dt and di/dt couple through fields/returns",\r
      "Geometry Variables": "loop area;edge rate;distance;ground",\r
      "State Variables": "V;I;E;H;f",\r
      "Potential Useful Coupling": "synchronized excitation only if intended",\r
      "Primary Conflict / Parasitic": "sensor noise;RF desense;aliasing",\r
      "Baseline Model": "circuit + field extraction",\r
      "Higher-Order Trigger": "high-gain sensor or RF coexistence",\r
      "4D Slice / View": "MRI4D-047/053",\r
      "Design Rule": "separate noisy power loops from sensitive nodes",\r
      "Validation Test": "spectrum/injection/noise floor",\r
      "Mitigation / Control": "filtering;shielding;layout;timing",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-027; RGS-036",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-011",\r
      "Source Family": "Power semiconductor",\r
      "Target Family": "Thermal",\r
      "Interaction Type": "Joule/switching heat",\r
      "Mechanism": "conduction/switch loss produces localized heat",\r
      "Geometry Variables": "die/package;thermal pad;spreader;airflow",\r
      "State Variables": "P_loss;Tj;Tfield;t",\r
      "Potential Useful Coupling": "temperature sensing/protection",\r
      "Primary Conflict / Parasitic": "thermal runaway/lifetime loss",\r
      "Baseline Model": "electrothermal compact/FE",\r
      "Higher-Order Trigger": "strong temperature dependence",\r
      "4D Slice / View": "MRI4D-026/027",\r
      "Design Rule": "close electrical and thermal models iteratively",\r
      "Validation Test": "power sweep + thermography/Tj proxy",\r
      "Mitigation / Control": "spreaders;cooling;derating;control",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "MRI4D-026; RGS-021",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-012",\r
      "Source Family": "LED/laser",\r
      "Target Family": "Thermal",\r
      "Interaction Type": "electro-optical thermal coupling",\r
      "Mechanism": "junction temperature shifts efficiency/spectrum/lifetime",\r
      "Geometry Variables": "die;thermal path;optic;package",\r
      "State Variables": "I;V;Tj;optical output;t",\r
      "Potential Useful Coupling": "temperature-based wavelength control if defined",\r
      "Primary Conflict / Parasitic": "droop;wavelength drift;damage",\r
      "Baseline Model": "semiconductor + thermal + optical",\r
      "Higher-Order Trigger": "high power density",\r
      "4D Slice / View": "MRI4D-026/034",\r
      "Design Rule": "junction thermal path is part of optical design",\r
      "Validation Test": "I-V-L + spectrum vs temperature",\r
      "Mitigation / Control": "heat spreader;drive derating",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-024; CGA-D",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-013",\r
      "Source Family": "Battery/storage",\r
      "Target Family": "Thermal",\r
      "Interaction Type": "electrochemical heat",\r
      "Mechanism": "ohmic/reaction/entropy heat changes cell state",\r
      "Geometry Variables": "cell placement;surface area;spacing;cooling",\r
      "State Variables": "SOC;I;T;pressure/swelling;t",\r
      "Potential Useful Coupling": "preconditioning/thermal management",\r
      "Primary Conflict / Parasitic": "runaway propagation;capacity loss",\r
      "Baseline Model": "electrochem + thermal",\r
      "Higher-Order Trigger": "abuse/high C-rate/multi-cell propagation",\r
      "4D Slice / View": "MRI4D-014/026/027",\r
      "Design Rule": "cell-to-cell propagation and vent paths modeled separately",\r
      "Validation Test": "cycling + calorimetry + abuse per cell class",\r
      "Mitigation / Control": "spacing;barriers;cooling;BMS",\r
      "Evidence State": "SAFETY-GATED",\r
      "CGX Links": "UTP-010; CGA-E",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-014",\r
      "Source Family": "Battery/storage",\r
      "Target Family": "Structural shell",\r
      "Interaction Type": "mechanical/electrochemical coupling",\r
      "Mechanism": "compression/swelling/impact affect separator/interfaces",\r
      "Geometry Variables": "cell support;clearance;compression;crash load path",\r
      "State Variables": "stress;strain;SOC;T;t",\r
      "Potential Useful Coupling": "controlled compression for some cells",\r
      "Primary Conflict / Parasitic": "puncture;internal short;delam",\r
      "Baseline Model": "mechanical + cell-specific electrochem",\r
      "Higher-Order Trigger": "large deformation/impact/aging",\r
      "4D Slice / View": "MRI4D-028/029/036",\r
      "Design Rule": "storage region never carries structural load by assumption",\r
      "Validation Test": "compression/impact/cycle inspection",\r
      "Mitigation / Control": "isolated cradle;barrier;serviceable module",\r
      "Evidence State": "SAFETY-GATED",\r
      "CGX Links": "CGX-STACK-ENERGY-001",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-015",\r
      "Source Family": "Structural shell",\r
      "Target Family": "Interconnect",\r
      "Interaction Type": "strain coupling",\r
      "Mechanism": "body deformation strains buried conductors/joints",\r
      "Geometry Variables": "neutral axis;trace orientation;via/joint location",\r
      "State Variables": "strain;R;continuity;t",\r
      "Potential Useful Coupling": "printed strain sensing",\r
      "Primary Conflict / Parasitic": "trace/joint fatigue/open",\r
      "Baseline Model": "mechanics + conductor fatigue",\r
      "Higher-Order Trigger": "cyclic bending/thermal mismatch",\r
      "4D Slice / View": "MRI4D-029/045",\r
      "Design Rule": "route fragile conductors near neutral axis or strain-relieved",\r
      "Validation Test": "bend/thermal-cycle continuity",\r
      "Mitigation / Control": "serpentine strain relief;flex islands",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "MRI4D-029; CGA-I",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-016",\r
      "Source Family": "Structural shell",\r
      "Target Family": "Optical",\r
      "Interaction Type": "geometry/strain optics",\r
      "Mechanism": "surface deflection changes alignment/path/wavefront",\r
      "Geometry Variables": "mount datum;curvature;CTE;stiffness",\r
      "State Variables": "displacement;T;optical phase",\r
      "Potential Useful Coupling": "mechanical tuning if defined",\r
      "Primary Conflict / Parasitic": "misalignment/aberration",\r
      "Baseline Model": "mechanical + ray/wave optics",\r
      "Higher-Order Trigger": "precision optical system",\r
      "4D Slice / View": "MRI4D-030/034",\r
      "Design Rule": "optical datum tied to structural/metrology datum",\r
      "Validation Test": "thermal/mechanical optical alignment test",\r
      "Mitigation / Control": "kinematic mounts;athermal geometry",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-O; RGS-028",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-017",\r
      "Source Family": "Structural shell",\r
      "Target Family": "Resonator",\r
      "Interaction Type": "mechanical stress/frequency coupling",\r
      "Mechanism": "stress/temp changes dimensions/material properties",\r
      "Geometry Variables": "mount;strain;CTE;orientation",\r
      "State Variables": "stress;T;f0;Q;t",\r
      "Potential Useful Coupling": "strain/force sensing",\r
      "Primary Conflict / Parasitic": "frequency drift/microphonics",\r
      "Baseline Model": "modal/piezo/EM model",\r
      "Higher-Order Trigger": "high-Q resonator",\r
      "4D Slice / View": "MRI4D-028/048",\r
      "Design Rule": "mounting condition is part of resonator twin",\r
      "Validation Test": "frequency vs load/temp/shock",\r
      "Mitigation / Control": "isolation;compensation;mount design",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-016/046",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-018",\r
      "Source Family": "Sensor",\r
      "Target Family": "Actuator",\r
      "Interaction Type": "feedback coupling",\r
      "Mechanism": "actuator changes state measured by sensor",\r
      "Geometry Variables": "relative location;orientation;delay",\r
      "State Variables": "command;output;state;t;f",\r
      "Potential Useful Coupling": "closed-loop control",\r
      "Primary Conflict / Parasitic": "self-excitation;bias;observability loss",\r
      "Baseline Model": "plant + sensor + controller",\r
      "Higher-Order Trigger": "loop phase/gain residual",\r
      "4D Slice / View": "MRI4D-046/049",\r
      "Design Rule": "real-time safety/control stays deterministic/local",\r
      "Validation Test": "step/sine/fault-injection",\r
      "Mitigation / Control": "bandwidth separation;filter;independent safety",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-035; CGA-S/A",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-019",\r
      "Source Family": "Sensor",\r
      "Target Family": "Heater",\r
      "Interaction Type": "thermal excitation",\r
      "Mechanism": "heater deliberately perturbs temperature/flow/gas response",\r
      "Geometry Variables": "spacing;thermal isolation;channel",\r
      "State Variables": "P;T;sensor output;t",\r
      "Potential Useful Coupling": "flow/gas/thermal sensing",\r
      "Primary Conflict / Parasitic": "self-heating bias/crosstalk",\r
      "Baseline Model": "heat transfer + sensor model",\r
      "Higher-Order Trigger": "multiple heaters/sensors share body",\r
      "4D Slice / View": "MRI4D-026/052",\r
      "Design Rule": "calibration includes heater state and ambient",\r
      "Validation Test": "known-power calibration",\r
      "Mitigation / Control": "guard zones;timing;thermal model",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-S/F",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-020",\r
      "Source Family": "Sensor",\r
      "Target Family": "Sensor",\r
      "Interaction Type": "common-mode/correlation",\r
      "Mechanism": "shared environment/ground/field creates correlated errors",\r
      "Geometry Variables": "separation;orientation;shared supply/ground",\r
      "State Variables": "noise;bias;T;field;t",\r
      "Potential Useful Coupling": "sensor fusion/redundancy",\r
      "Primary Conflict / Parasitic": "false redundancy/common bias",\r
      "Baseline Model": "covariance/field model",\r
      "Higher-Order Trigger": "redundant sensors agree too perfectly",\r
      "4D Slice / View": "MRI4D-037/055",\r
      "Design Rule": "redundancy requires independent failure paths",\r
      "Validation Test": "common-mode fault injection",\r
      "Mitigation / Control": "diverse modality;separate routing/power",\r
      "Evidence State": "DEFINED",\r
      "CGX Links": "MRI4D-055; RGS-039",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-021",\r
      "Source Family": "Magnetic actuator",\r
      "Target Family": "Magnetic sensor",\r
      "Interaction Type": "intentional/unwanted field",\r
      "Mechanism": "actuator field sensed by Hall/MR/magnetometer",\r
      "Geometry Variables": "distance;orientation;shield;timing",\r
      "State Variables": "B;I;sensor output;t;f",\r
      "Potential Useful Coupling": "commutation/position/current inference",\r
      "Primary Conflict / Parasitic": "saturation/bias/crosstalk",\r
      "Baseline Model": "Maxwell + sensor transfer",\r
      "Higher-Order Trigger": "multiple magnetic sources",\r
      "4D Slice / View": "MRI4D-024/052",\r
      "Design Rule": "calibrate with actuator state; separate if sensing external field",\r
      "Validation Test": "field sweep/system test",\r
      "Mitigation / Control": "shield;geometry;blanking/model subtraction",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-036",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-022",\r
      "Source Family": "Motor/actuator",\r
      "Target Family": "Structural shell",\r
      "Interaction Type": "vibration/force transfer",\r
      "Mechanism": "reaction torque and modal excitation travel through mounts",\r
      "Geometry Variables": "mount stiffness;mass;location;mode shapes",\r
      "State Variables": "force;accel;stress;t;f",\r
      "Potential Useful Coupling": "haptic/controlled vibration",\r
      "Primary Conflict / Parasitic": "fatigue;noise;sensor corruption",\r
      "Baseline Model": "mechanical modal model",\r
      "Higher-Order Trigger": "mode coincidence or multiple actuators",\r
      "4D Slice / View": "MRI4D-030/035/048",\r
      "Design Rule": "mount design includes system modes",\r
      "Validation Test": "modal/vibration/load test",\r
      "Mitigation / Control": "isolation;stiffening;detuning;damping",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-A/M",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-023",\r
      "Source Family": "Motor/actuator",\r
      "Target Family": "Power electronics",\r
      "Interaction Type": "electromechanical switching",\r
      "Mechanism": "drive waveform and back-EMF couple with inverter/current loops",\r
      "Geometry Variables": "winding;bus loop;lead inductance;PWM",\r
      "State Variables": "I;V;torque;speed;T;f",\r
      "Potential Useful Coupling": "regenerative energy and precise control",\r
      "Primary Conflict / Parasitic": "overvoltage;EMI;heating",\r
      "Baseline Model": "motor dq/circuit + EM",\r
      "Higher-Order Trigger": "fast edges/long leads",\r
      "4D Slice / View": "MRI4D-047/053",\r
      "Design Rule": "model drive, motor and bus as one switching system",\r
      "Validation Test": "scope/current/VNA/torque",\r
      "Mitigation / Control": "snubbers;layout;filter;control",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-A/Q",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-024",\r
      "Source Family": "Fluidic",\r
      "Target Family": "Structural shell",\r
      "Interaction Type": "pressure load",\r
      "Mechanism": "internal/external pressure loads walls and seals",\r
      "Geometry Variables": "wall;channel;radius;supports;ports",\r
      "State Variables": "p;stress;strain;t",\r
      "Potential Useful Coupling": "pressure sensing/actuation",\r
      "Primary Conflict / Parasitic": "burst;creep;deformation changes flow",\r
      "Baseline Model": "fluid-structure interaction or bounded one-way",\r
      "Higher-Order Trigger": "large deformation/compliant wall",\r
      "4D Slice / View": "MRI4D-031/028",\r
      "Design Rule": "pressure boundary and structural load share geometry authority",\r
      "Validation Test": "pressure/burst/leak + deformation",\r
      "Mitigation / Control": "wall/rib/support/material choice",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-006/012",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-025",\r
      "Source Family": "Fluidic",\r
      "Target Family": "Electrical",\r
      "Interaction Type": "leak/ionic conduction",\r
      "Mechanism": "fluid presence changes insulation/conductivity/corrosion",\r
      "Geometry Variables": "channel separation;barrier;drain;penetrations",\r
      "State Variables": "p;species;V;leakage;t",\r
      "Potential Useful Coupling": "electrochemical sensing if intended",\r
      "Primary Conflict / Parasitic": "short;tracking;corrosion",\r
      "Baseline Model": "species + electrostatic/conduction",\r
      "Higher-Order Trigger": "conductive/reactive fluids",\r
      "4D Slice / View": "MRI4D-033/021/054",\r
      "Design Rule": "wet and high-voltage zones require hard separation",\r
      "Validation Test": "leak/hipot/contamination test",\r
      "Mitigation / Control": "barriers;drainage;coatings;isolation",\r
      "Evidence State": "SAFETY-GATED",\r
      "CGX Links": "MRI4D-054; CGA-F/I",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-026",\r
      "Source Family": "Fluidic",\r
      "Target Family": "Thermal",\r
      "Interaction Type": "convection/cooling",\r
      "Mechanism": "moving fluid transports heat",\r
      "Geometry Variables": "channel topology;surface area;flow distribution",\r
      "State Variables": "Q;u;p;T;t",\r
      "Potential Useful Coupling": "active cooling/thermal sensing",\r
      "Primary Conflict / Parasitic": "hot spots;boiling/cavitation;maldistribution",\r
      "Baseline Model": "conjugate heat transfer",\r
      "Higher-Order Trigger": "phase change or strongly temp-dependent properties",\r
      "4D Slice / View": "MRI4D-026/031/032",\r
      "Design Rule": "optimize thermal and pressure metrics together",\r
      "Validation Test": "flow + thermography/calorimetry",\r
      "Mitigation / Control": "manifold balance;controls;filters",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-022",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-027",\r
      "Source Family": "Fluidic",\r
      "Target Family": "Chemical sensor",\r
      "Interaction Type": "mass transport",\r
      "Mechanism": "diffusion/convection sets analyte delivery to sensor",\r
      "Geometry Variables": "channel;boundary layer;electrode location",\r
      "State Variables": "u;c_i;sensor output;t",\r
      "Potential Useful Coupling": "fast/controlled sensing",\r
      "Primary Conflict / Parasitic": "lag;depletion;cross contamination",\r
      "Baseline Model": "advection-diffusion-reaction",\r
      "Higher-Order Trigger": "reaction consumes analyte or multiple species",\r
      "4D Slice / View": "MRI4D-032/033",\r
      "Design Rule": "sensor calibration includes transport geometry",\r
      "Validation Test": "step concentration/flow test",\r
      "Mitigation / Control": "mixing;flush;geometry;surface treatment",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-008; CGA-S",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-028",\r
      "Source Family": "Optical emitter",\r
      "Target Family": "Optical detector",\r
      "Interaction Type": "intentional optical channel",\r
      "Mechanism": "radiance propagates through optics/medium",\r
      "Geometry Variables": "aperture;path;reflectors;filter;alignment",\r
      "State Variables": "Iλ;phase;T;t",\r
      "Potential Useful Coupling": "communication/sensing/encoder/ToF",\r
      "Primary Conflict / Parasitic": "crosstalk;ambient light;stray reflection",\r
      "Baseline Model": "ray/wave/radiative transfer",\r
      "Higher-Order Trigger": "multipath/coherent interference",\r
      "4D Slice / View": "MRI4D-034",\r
      "Design Rule": "model stray paths, not only nominal ray",\r
      "Validation Test": "spectral/photometric/alignment test",\r
      "Mitigation / Control": "baffles;filters;coding;geometry",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-015; CGA-O/D/S",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-029",\r
      "Source Family": "Optical",\r
      "Target Family": "Thermal",\r
      "Interaction Type": "thermo-optic coupling",\r
      "Mechanism": "temperature changes index/geometry/emission",\r
      "Geometry Variables": "thermal gradient;mount;material",\r
      "State Variables": "T;n;λ;alignment;t",\r
      "Potential Useful Coupling": "temperature tuning/compensation",\r
      "Primary Conflict / Parasitic": "focus/wavelength drift",\r
      "Baseline Model": "thermo-optic + mechanical",\r
      "Higher-Order Trigger": "high power/high precision",\r
      "4D Slice / View": "MRI4D-026/034",\r
      "Design Rule": "include T field in optical model when sensitivity matters",\r
      "Validation Test": "spectrum/wavefront vs T",\r
      "Mitigation / Control": "athermal design;control;heat spread",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-028/030",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-030",\r
      "Source Family": "Acoustic",\r
      "Target Family": "Structural shell",\r
      "Interaction Type": "vibroacoustic coupling",\r
      "Mechanism": "shell modes radiate/receive sound",\r
      "Geometry Variables": "panel geometry;mounts;cavities;damping",\r
      "State Variables": "stress;u;p_ac;t;f",\r
      "Potential Useful Coupling": "speaker enclosure/sensing",\r
      "Primary Conflict / Parasitic": "noise;microphonics;fatigue",\r
      "Baseline Model": "structural-acoustic coupled model",\r
      "Higher-Order Trigger": "mode coincidence/high Q",\r
      "4D Slice / View": "MRI4D-030/035/048",\r
      "Design Rule": "use measured boundary damping where possible",\r
      "Validation Test": "modal + SPL/vibrometry",\r
      "Mitigation / Control": "damping;stiffening;detuning;isolation",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-018",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-031",\r
      "Source Family": "Acoustic transducer",\r
      "Target Family": "Fluidic",\r
      "Interaction Type": "acoustic-fluid coupling",\r
      "Mechanism": "ultrasound propagates through gas/liquid/channel",\r
      "Geometry Variables": "transducer angle;path;impedance layers;channel",\r
      "State Variables": "p_ac;u;T;bubbles;t;f",\r
      "Potential Useful Coupling": "range/flow/level/cleaning",\r
      "Primary Conflict / Parasitic": "attenuation;bubbles;standing waves",\r
      "Baseline Model": "acoustic wave + fluid boundary",\r
      "Higher-Order Trigger": "nonlinear/high intensity/bubbly flow",\r
      "4D Slice / View": "MRI4D-035/032",\r
      "Design Rule": "medium state belongs in transducer calibration",\r
      "Validation Test": "hydrophone/echo/flow test",\r
      "Mitigation / Control": "matching layers;geometry;frequency selection",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-S/F",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-032",\r
      "Source Family": "Piezoelectric",\r
      "Target Family": "Structural",\r
      "Interaction Type": "electromechanical coupling",\r
      "Mechanism": "strain creates charge / field creates strain",\r
      "Geometry Variables": "orientation;bond;neutral axis;mode shape",\r
      "State Variables": "E;charge;stress;strain;t;f",\r
      "Potential Useful Coupling": "sensing/actuation/harvesting",\r
      "Primary Conflict / Parasitic": "stress concentration;depoling;bond fatigue",\r
      "Baseline Model": "piezo constitutive + mechanics",\r
      "Higher-Order Trigger": "large strain/nonlinear/hysteretic behavior",\r
      "4D Slice / View": "MRI4D-012/028/029/048",\r
      "Design Rule": "poling/orientation and bond are explicit state",\r
      "Validation Test": "impedance + mechanical calibration",\r
      "Mitigation / Control": "preload;isolation;material/geometry",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-019",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-033",\r
      "Source Family": "Thermoelectric",\r
      "Target Family": "Thermal",\r
      "Interaction Type": "Seebeck/Peltier coupling",\r
      "Mechanism": "temperature gradient and current transport heat/electric energy",\r
      "Geometry Variables": "leg geometry;contacts;hot/cold spreaders",\r
      "State Variables": "T;I;V;q;t",\r
      "Potential Useful Coupling": "harvesting/heat pumping",\r
      "Primary Conflict / Parasitic": "contact loss;Joule heat;thermal short",\r
      "Baseline Model": "thermoelectric coupled equations",\r
      "Higher-Order Trigger": "large gradients/material nonlinearities",\r
      "4D Slice / View": "MRI4D-026/027",\r
      "Design Rule": "include contact R and thermal interfaces",\r
      "Validation Test": "power/heat balance vs ΔT",\r
      "Mitigation / Control": "contact/spreader optimization",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-E/F",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-034",\r
      "Source Family": "Electrochemical",\r
      "Target Family": "Structural",\r
      "Interaction Type": "swelling/pressure coupling",\r
      "Mechanism": "reaction state changes volume and stress",\r
      "Geometry Variables": "electrode thickness;porosity;compression;case",\r
      "State Variables": "SOC;c_i;stress;T;t",\r
      "Potential Useful Coupling": "state sensing via strain/pressure",\r
      "Primary Conflict / Parasitic": "crack/delam/short",\r
      "Baseline Model": "electrochem + mechanics",\r
      "Higher-Order Trigger": "damage changes transport",\r
      "4D Slice / View": "MRI4D-014/028/036",\r
      "Design Rule": "mechanical state is part of cell twin",\r
      "Validation Test": "cycle + strain/pressure/EIS",\r
      "Mitigation / Control": "compression management;service cell",\r
      "Evidence State": "ADVANCED",\r
      "CGX Links": "UTP-010",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-035",\r
      "Source Family": "Electrochemical",\r
      "Target Family": "Electrical interconnect",\r
      "Interaction Type": "collector/contact resistance",\r
      "Mechanism": "tabs/collectors distribute current into active regions",\r
      "Geometry Variables": "collector geometry;tab count;bond;bus",\r
      "State Variables": "I;J;T;SOC;t",\r
      "Potential Useful Coupling": "current distribution sensing",\r
      "Primary Conflict / Parasitic": "hotspots;uneven aging",\r
      "Baseline Model": "porous electrode + conductor network",\r
      "Higher-Order Trigger": "high C-rate/large cell",\r
      "4D Slice / View": "MRI4D-022/014/026",\r
      "Design Rule": "collector path included in cell model",\r
      "Validation Test": "EIS/thermal/current distribution",\r
      "Mitigation / Control": "multi-tab/short paths/thermal management",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-031",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-036",\r
      "Source Family": "Semiconductor",\r
      "Target Family": "Interconnect/package",\r
      "Interaction Type": "parasitic coupling",\r
      "Mechanism": "package/trace L,C,R alters switching/RF behavior",\r
      "Geometry Variables": "lead length;loop area;pad/via;ground",\r
      "State Variables": "V;I;E;H;T;f",\r
      "Potential Useful Coupling": "matching/current sharing",\r
      "Primary Conflict / Parasitic": "overshoot;ringing;instability;EMI",\r
      "Baseline Model": "compact device + package/full-wave",\r
      "Higher-Order Trigger": "fast edge/RF/power module",\r
      "4D Slice / View": "MRI4D-047/053",\r
      "Design Rule": "package is not ideal node in high-speed/power analysis",\r
      "Validation Test": "scope/TDR/VNA/thermal",\r
      "Mitigation / Control": "Kelvin routes;low-loop layout;snubber",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-Q/IC; RGS-010",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-037",\r
      "Source Family": "Semiconductor",\r
      "Target Family": "Mechanical",\r
      "Interaction Type": "package stress",\r
      "Mechanism": "CTE/load bends die/package/interconnect",\r
      "Geometry Variables": "die/package;underfill;mount;board",\r
      "State Variables": "stress;strain;T;electrical state",\r
      "Potential Useful Coupling": "stress sensing only if defined",\r
      "Primary Conflict / Parasitic": "crack;bond failure;parameter shift",\r
      "Baseline Model": "thermomechanical FE",\r
      "Higher-Order Trigger": "thermal cycling/large body flex",\r
      "4D Slice / View": "MRI4D-028/029/045",\r
      "Design Rule": "avoid fragile package in high-strain zones",\r
      "Validation Test": "thermal/mechanical cycle + electrical",\r
      "Mitigation / Control": "flex isolation;underfill/mount design",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "MRI4D-011",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-038",\r
      "Source Family": "Semiconductor",\r
      "Target Family": "Optical",\r
      "Interaction Type": "photoelectric/electro-optical",\r
      "Mechanism": "photons generate carriers or carrier recombination emits photons",\r
      "Geometry Variables": "aperture;active area;optical stack;current path",\r
      "State Variables": "n;p;Iλ;T;V;I;t",\r
      "Potential Useful Coupling": "LED/laser/photodiode/PV",\r
      "Primary Conflict / Parasitic": "heating;saturation;stray light",\r
      "Baseline Model": "UTP-013 + UTP-015",\r
      "Higher-Order Trigger": "high injection/coherence/multipath",\r
      "4D Slice / View": "MRI4D-015/034",\r
      "Design Rule": "use device-specific authoritative model",\r
      "Validation Test": "I-V-L/EQE/responsivity/spectrum",\r
      "Mitigation / Control": "thermal/optical filtering/drive limits",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "UTP-024",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-039",\r
      "Source Family": "Protection",\r
      "Target Family": "Interconnect",\r
      "Interaction Type": "surge current path",\r
      "Mechanism": "protection only works if path inductance/ground is controlled",\r
      "Geometry Variables": "clamp location;lead length;ground return;clearance",\r
      "State Variables": "V;I;E;T;t",\r
      "Potential Useful Coupling": "safe fault diversion",\r
      "Primary Conflict / Parasitic": "inductive overshoot;arcing;heat",\r
      "Baseline Model": "transient circuit + field",\r
      "Higher-Order Trigger": "high di/dt/high energy",\r
      "4D Slice / View": "MRI4D-053/046",\r
      "Design Rule": "place protection physically at entry/target path",\r
      "Validation Test": "surge/ESD waveform at protected node",\r
      "Mitigation / Control": "short/wide paths;bonding;spacing",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-P/I",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-040",\r
      "Source Family": "Protection",\r
      "Target Family": "Structural shell",\r
      "Interaction Type": "fault containment",\r
      "Mechanism": "enclosure/spacing contains heat, arc, fragments or vent products",\r
      "Geometry Variables": "barrier;vent path;material;clearance",\r
      "State Variables": "T;p;species;arc;stress;t",\r
      "Potential Useful Coupling": "safe containment",\r
      "Primary Conflict / Parasitic": "propagation/fire/pressure",\r
      "Baseline Model": "thermal/fluid/mechanical + certified tests",\r
      "Higher-Order Trigger": "high-consequence fault",\r
      "4D Slice / View": "MRI4D-026/031/033/054",\r
      "Design Rule": "certified protection assemblies not replaced by geometry inference",\r
      "Validation Test": "fault/abuse/containment tests",\r
      "Mitigation / Control": "barriers;vents;isolation;service",\r
      "Evidence State": "SAFETY-GATED",\r
      "CGX Links": "ASM-PERMISSION-001",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-041",\r
      "Source Family": "Mechanical",\r
      "Target Family": "Mechanical",\r
      "Interaction Type": "contact/friction/backlash",\r
      "Mechanism": "interfaces transfer load/motion with friction/clearance",\r
      "Geometry Variables": "contact area;clearance;surface;preload",\r
      "State Variables": "force;displacement;wear;t",\r
      "Potential Useful Coupling": "bearings/gears/compliance",\r
      "Primary Conflict / Parasitic": "wear;jamming;noise;lost motion",\r
      "Baseline Model": "contact/Hertz/friction/dynamics",\r
      "Higher-Order Trigger": "stick-slip or multiple contacts",\r
      "4D Slice / View": "MRI4D-028/030/036",\r
      "Design Rule": "surface/clearance are state variables",\r
      "Validation Test": "load/cycle/wear/metrology",\r
      "Mitigation / Control": "lubrication;preload;finish;replaceable insert",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-M",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-042",\r
      "Source Family": "Mechanical",\r
      "Target Family": "Interconnect",\r
      "Interaction Type": "motion/flex fatigue",\r
      "Mechanism": "moving joints/cables cyclically strain conductors",\r
      "Geometry Variables": "bend radius;neutral axis;strain relief",\r
      "State Variables": "strain;R;cycles;t",\r
      "Potential Useful Coupling": "flex sensors/cable routing",\r
      "Primary Conflict / Parasitic": "open circuit/short",\r
      "Baseline Model": "fatigue + electrical continuity",\r
      "Higher-Order Trigger": "large motion/repeated cycle",\r
      "4D Slice / View": "MRI4D-029/036",\r
      "Design Rule": "dynamic route has explicit bend/twist envelope",\r
      "Validation Test": "motion-cycle continuity",\r
      "Mitigation / Control": "flex cable;strain relief;slack/service loop",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-I/M",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-043",\r
      "Source Family": "RF/EM",\r
      "Target Family": "Fluidic/chemical",\r
      "Interaction Type": "material-property perturbation",\r
      "Mechanism": "fluid/chemical changes ɛ,σ,μ or geometry in sensing region",\r
      "Geometry Variables": "channel/electrode/antenna spacing;sample volume",\r
      "State Variables": "E/H;f;c_i;T;t",\r
      "Potential Useful Coupling": "dielectric/conductivity/RF sensing",\r
      "Primary Conflict / Parasitic": "detuning;corrosion;loss",\r
      "Baseline Model": "Maxwell + material mixture/species model",\r
      "Higher-Order Trigger": "strong concentration/temperature dependence",\r
      "4D Slice / View": "MRI4D-007/033/047",\r
      "Design Rule": "calibrate against actual medium and temperature",\r
      "Validation Test": "known-standard fluids + VNA/impedance",\r
      "Mitigation / Control": "coating;reference channel;temperature compensation",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "CGA-S/F/RF",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-044",\r
      "Source Family": "Eco/recovered material",\r
      "Target Family": "Electrical function",\r
      "Interaction Type": "contamination/property variability",\r
      "Mechanism": "recovered feed changes conductivity/dielectric/mechanical behavior",\r
      "Geometry Variables": "particle/phase distribution;interfaces;geometry",\r
      "State Variables": "σ;ɛ;T;stress;species;t",\r
      "Potential Useful Coupling": "local circular feed if qualified",\r
      "Primary Conflict / Parasitic": "drift;corrosion;toxicity;failure",\r
      "Baseline Model": "material coupon + domain kernel",\r
      "Higher-Order Trigger": "heterogeneous/uncontrolled feed",\r
      "4D Slice / View": "MRI4D-004/006/007/010/033",\r
      "Design Rule": "material passport and application coupon precede use",\r
      "Validation Test": "assay + electrical/mechanical/environment coupon",\r
      "Mitigation / Control": "sort/decontaminate/formulate/reject",\r
      "Evidence State": "QUALIFICATION REQUIRED",\r
      "CGX Links": "ECO-*; UTP-PF-FEED-001",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-045",\r
      "Source Family": "Eco/recovered material",\r
      "Target Family": "Thermal/structural shell",\r
      "Interaction Type": "lifecycle coupling",\r
      "Mechanism": "recycled filler/polymer/mineral alters strength/thermal/weather behavior",\r
      "Geometry Variables": "filler fraction;particle size;porosity;layer",\r
      "State Variables": "k;E;CTE;T;damage;t",\r
      "Potential Useful Coupling": "local low-criticality structures/functions",\r
      "Primary Conflict / Parasitic": "creep;UV/water;microplastic/leachate",\r
      "Baseline Model": "materials + thermal/mechanics",\r
      "Higher-Order Trigger": "mixed/aged feed",\r
      "4D Slice / View": "MRI4D-009/010/036",\r
      "Design Rule": "ecological benefit cannot waive performance/contamination test",\r
      "Validation Test": "coupon + weather/leach/abrasion as applicable",\r
      "Mitigation / Control": "restricted application;barrier/recycle plan",\r
      "Evidence State": "QUALIFICATION REQUIRED",\r
      "CGX Links": "ECO-POLY/MINERAL",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-046",\r
      "Source Family": "Printer process",\r
      "Target Family": "Embedded component",\r
      "Interaction Type": "thermal/process exposure",\r
      "Mechanism": "later print/cure/fusion can damage prior component",\r
      "Geometry Variables": "component location;shield;sequence;distance",\r
      "State Variables": "T;species;stress;component state;t_build",\r
      "Potential Useful Coupling": "in-situ encapsulation",\r
      "Primary Conflict / Parasitic": "latent damage;loss of calibration",\r
      "Baseline Model": "process thermal/chemical/mechanical model",\r
      "Higher-Order Trigger": "high-heat near vulnerable insert",\r
      "4D Slice / View": "MRI4D-056",\r
      "Design Rule": "future thermal/chemical budget follows every embedded component",\r
      "Validation Test": "instrumented build + post-function test",\r
      "Mitigation / Control": "build order;local shields;late insert",\r
      "Evidence State": "IMPLEMENTATION CRITICAL",\r
      "CGX Links": "FHS-035; MRI4D-056",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-047",\r
      "Source Family": "Printer process",\r
      "Target Family": "Geometry",\r
      "Interaction Type": "resolution/tolerance coupling",\r
      "Mechanism": "tool capability limits actual field geometry",\r
      "Geometry Variables": "feature size;layer;roughness;registration;shrink",\r
      "State Variables": "geometry error;material state;t_build",\r
      "Potential Useful Coupling": "design-for-additive optimization",\r
      "Primary Conflict / Parasitic": "simulated ideal cannot be built",\r
      "Baseline Model": "process capability + geometry metrology",\r
      "Higher-Order Trigger": "feature near calibrated limit",\r
      "4D Slice / View": "MRI4D-057",\r
      "Design Rule": "Raphael search bounded by measured process capability",\r
      "Validation Test": "calibration coupon + metrology",\r
      "Mitigation / Control": "morphology filter;oversize;finish;insert",\r
      "Evidence State": "IMPLEMENTATION CRITICAL",\r
      "CGX Links": "RGS-041",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-048",\r
      "Source Family": "Micro stack",\r
      "Target Family": "Macro structure",\r
      "Interaction Type": "homogenization/upscaling",\r
      "Mechanism": "fine functional region contributes effective bulk behavior",\r
      "Geometry Variables": "cell size;orientation;volume fraction;interfaces",\r
      "State Variables": "local fields + macro BC;t/f",\r
      "Potential Useful Coupling": "multifunctional material/structure",\r
      "Primary Conflict / Parasitic": "hidden hot spot/local failure",\r
      "Baseline Model": "submodel/homogenization with residual",\r
      "Higher-Order Trigger": "local field exceeds macro-predicted margin",\r
      "4D Slice / View": "MRI4D-050/051",\r
      "Design Rule": "macro effective property never replaces local failure check",\r
      "Validation Test": "coupon/submodel vs macro test",\r
      "Mitigation / Control": "adaptive submodel + sensors",\r
      "Evidence State": "DEFINED",\r
      "CGX Links": "RGS-034",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-049",\r
      "Source Family": "Macro structure",\r
      "Target Family": "Micro stack",\r
      "Interaction Type": "boundary backfeed",\r
      "Mechanism": "global loads/environment drive fine local states",\r
      "Geometry Variables": "global strain/T/field/pressure;local orientation",\r
      "State Variables": "BC history;local fields;t",\r
      "Potential Useful Coupling": "integrated optimization",\r
      "Primary Conflict / Parasitic": "wrong uniform boundary misses local peak",\r
      "Baseline Model": "submodel boundary mapping",\r
      "Higher-Order Trigger": "strong gradients/contact/local source",\r
      "4D Slice / View": "MRI4D-051",\r
      "Design Rule": "feed measured/validated boundary history to micro model",\r
      "Validation Test": "instrument macro + micro coupon",\r
      "Mitigation / Control": "refined submodel/interface measurement",\r
      "Evidence State": "DEFINED",\r
      "CGX Links": "MRI4D-051",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-050",\r
      "Source Family": "Redundant function",\r
      "Target Family": "Redundant function",\r
      "Interaction Type": "common-cause coupling",\r
      "Mechanism": "duplicate elements share field/heat/power/material/process",\r
      "Geometry Variables": "separation;shared services;orientation",\r
      "State Variables": "fault;T;field;supply;t",\r
      "Potential Useful Coupling": "N+1 / graceful degradation",\r
      "Primary Conflict / Parasitic": "same event defeats both channels",\r
      "Baseline Model": "fault tree + field/twin",\r
      "Higher-Order Trigger": "shared path/zone/process",\r
      "4D Slice / View": "MRI4D-055",\r
      "Design Rule": "redundancy must be physically and logically independent enough for stated fault",\r
      "Validation Test": "fault injection + environmental/common-mode test",\r
      "Mitigation / Control": "separate routes/power/sensing/diverse modality",\r
      "Evidence State": "DEFINED",\r
      "CGX Links": "RGS-035",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-051",\r
      "Source Family": "CGX identity",\r
      "Target Family": "Physical component",\r
      "Interaction Type": "state/provenance binding",\r
      "Mechanism": "digital identity maps exact geometry/material/revision/test state",\r
      "Geometry Variables": "object ID;geometry hash;material lots;ports",\r
      "State Variables": "revision;calibration;health;t",\r
      "Potential Useful Coupling": "automatic routing/repair/assembly",\r
      "Primary Conflict / Parasitic": "wrong twin drives wrong build/control",\r
      "Baseline Model": "identity/hash/receipt",\r
      "Higher-Order Trigger": "mismatch or stale calibration",\r
      "4D Slice / View": "MRI4D-001/002/037",\r
      "Design Rule": "no action from unresolved identity/config mismatch",\r
      "Validation Test": "hash/readback/device self-test",\r
      "Mitigation / Control": "fail closed to safe/local mode",\r
      "Evidence State": "IMPLEMENTED CONTRACT",\r
      "CGX Links": "CGX-PHYSOBJ-001",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-052",\r
      "Source Family": "Raphael candidate",\r
      "Target Family": "Conventional baseline",\r
      "Interaction Type": "comparison coupling",\r
      "Mechanism": "candidate geometry must share objective/material/environment and be evaluated by standard physics",\r
      "Geometry Variables": "candidate variable set;baseline transform",\r
      "State Variables": "raw metrics;uncertainty",\r
      "Potential Useful Coupling": "discover better geometry if evidence supports",\r
      "Primary Conflict / Parasitic": "novelty bias/overfit",\r
      "Baseline Model": "UTP-005 + domain kernel",\r
      "Higher-Order Trigger": "candidate wins only in unvalidated proxy",\r
      "4D Slice / View": "RGS + MRI4D",\r
      "Design Rule": "baseline always retained in Pareto set until disproven",\r
      "Validation Test": "simulation + same coupon/device test",\r
      "Mitigation / Control": "residual/UQ/test gate",\r
      "Evidence State": "IMPLEMENTED PRINCIPLE",\r
      "CGX Links": "RGS-000/044",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-053",\r
      "Source Family": "Ambient energy",\r
      "Target Family": "Storage/load",\r
      "Interaction Type": "energy balance",\r
      "Mechanism": "harvested power must match duty cycle/storage/converter losses",\r
      "Geometry Variables": "collector;converter;storage;load schedule",\r
      "State Variables": "Pin;Pout;SOC;η;t;f",\r
      "Potential Useful Coupling": "autonomous low-power operation",\r
      "Primary Conflict / Parasitic": "energy deficit/free-energy implication",\r
      "Baseline Model": "measured flux + circuit/thermal/storage balance",\r
      "Higher-Order Trigger": "predicted long-term balance lacks site data",\r
      "4D Slice / View": "MRI4D-046/047/058",\r
      "Design Rule": "integrate measured energy over time; include standby/conversion/storage loss",\r
      "Validation Test": "longitudinal power logging",\r
      "Mitigation / Control": "duty cycle;buffer;alternate source",\r
      "Evidence State": "SITE-MEASURED",\r
      "CGX Links": "RGS-047; CGA-E",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-054",\r
      "Source Family": "Functional coating",\r
      "Target Family": "Infrastructure substrate",\r
      "Interaction Type": "interface/weather coupling",\r
      "Mechanism": "coating electrical/optical/sensor layers experience substrate strain/water/UV/abrasion",\r
      "Geometry Variables": "layer thickness;cracks;drainage;surface prep",\r
      "State Variables": "R;optical;sensor output;strain;moisture;t",\r
      "Potential Useful Coupling": "distributed sensing/heating/reflectance",\r
      "Primary Conflict / Parasitic": "delam;short;slip;drift;contamination",\r
      "Baseline Model": "interface mechanics + EM/thermal/environment",\r
      "Higher-Order Trigger": "field weathering dominates coupon",\r
      "4D Slice / View": "MRI4D-045/036/058",\r
      "Design Rule": "functional performance and civil safety/weathering tested together",\r
      "Validation Test": "adhesion/weather/abrasion/wet electrical/slip as applicable",\r
      "Mitigation / Control": "barrier;segmentation;repairable zones",\r
      "Evidence State": "R&D / SITE-GATED",\r
      "CGX Links": "RGS-038",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-055",\r
      "Source Family": "Optical/RF sensor",\r
      "Target Family": "User/environment",\r
      "Interaction Type": "boundary perturbation",\r
      "Mechanism": "nearby bodies/weather alter fields/optics",\r
      "Geometry Variables": "distance;angle;cover;ground;aperture",\r
      "State Variables": "E/H/Iλ;noise;T;t",\r
      "Potential Useful Coupling": "proximity/interaction sensing",\r
      "Primary Conflict / Parasitic": "false trigger;privacy/exposure issues",\r
      "Baseline Model": "field/optical + signal model",\r
      "Higher-Order Trigger": "occupancy/weather state not represented",\r
      "4D Slice / View": "MRI4D-058",\r
      "Design Rule": "only infer variables validated by calibration; avoid health/biological inference",\r
      "Validation Test": "scenario calibration and false-positive test",\r
      "Mitigation / Control": "guard/reference channels/algorithm bounds",\r
      "Evidence State": "EVIDENCE-GATED",\r
      "CGX Links": "RGS-040",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-056",\r
      "Source Family": "All functional layers",\r
      "Target Family": "All functional layers",\r
      "Interaction Type": "manufacturing cross-contamination",\r
      "Mechanism": "material/process from one function contaminates adjacent function",\r
      "Geometry Variables": "sequence;tool reuse;distance;barriers;cleaning",\r
      "State Variables": "species;surface;R;adhesion;t_build",\r
      "Potential Useful Coupling": "none except intentional doping/formulation",\r
      "Primary Conflict / Parasitic": "loss of insulation/adhesion/optics/chemistry",\r
      "Baseline Model": "process transport + assay",\r
      "Higher-Order Trigger": "shared head/material with unexplained drift",\r
      "4D Slice / View": "MRI4D-033/056",\r
      "Design Rule": "material provenance and cleaning/segregation state carried in build graph",\r
      "Validation Test": "blank/coupon/assay + function test",\r
      "Mitigation / Control": "tool separation;purge;barrier;reject",\r
      "Evidence State": "IMPLEMENTATION CRITICAL",\r
      "CGX Links": "FHS; UTP-PF-FEED-001",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-057",\r
      "Source Family": "All components",\r
      "Target Family": "All components",\r
      "Interaction Type": "thermal-expansion mismatch",\r
      "Mechanism": "different CTE/stiffness create cyclic interface stress",\r
      "Geometry Variables": "layer thickness;interface;temperature gradient;constraint",\r
      "State Variables": "T;stress;strain;cycles;t",\r
      "Potential Useful Coupling": "preload or bimetal function if designed",\r
      "Primary Conflict / Parasitic": "crack;delam;warp;parameter drift",\r
      "Baseline Model": "thermomechanical FE/reduced",\r
      "Higher-Order Trigger": "large ΔT/large CTE mismatch",\r
      "4D Slice / View": "MRI4D-011/028/029",\r
      "Design Rule": "CTE and cure history are explicit for bonded stacks",\r
      "Validation Test": "thermal-cycle + section/NDE + function",\r
      "Mitigation / Control": "compliance;graded interface;material selection",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-037",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-058",\r
      "Source Family": "All components",\r
      "Target Family": "All components",\r
      "Interaction Type": "electrical isolation vs thermal path",\r
      "Mechanism": "insulators reduce electrical risk but can impede heat removal",\r
      "Geometry Variables": "dielectric thickness;thermal conductivity;area",\r
      "State Variables": "E;T;q;V;t",\r
      "Potential Useful Coupling": "electrically isolated thermal spread",\r
      "Primary Conflict / Parasitic": "overheat or breakdown",\r
      "Baseline Model": "electrostatic + thermal",\r
      "Higher-Order Trigger": "high power/high voltage",\r
      "4D Slice / View": "MRI4D-021/026/045",\r
      "Design Rule": "optimize breakdown and Rth as separate hard metrics",\r
      "Validation Test": "hipot + thermal impedance",\r
      "Mitigation / Control": "ceramic/high-k thermal dielectric;larger area",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-021/044",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-059",\r
      "Source Family": "All components",\r
      "Target Family": "All components",\r
      "Interaction Type": "serviceability vs integration",\r
      "Mechanism": "buried integration reduces joints but can block inspection/repair",\r
      "Geometry Variables": "access channels;modularity;connector/island placement",\r
      "State Variables": "health;fault;repair state;t",\r
      "Potential Useful Coupling": "lower mass/volume/contacts",\r
      "Primary Conflict / Parasitic": "single failure strands whole body",\r
      "Baseline Model": "reliability/service graph + fields",\r
      "Higher-Order Trigger": "active/high-value parts buried",\r
      "4D Slice / View": "MRI4D-036/054",\r
      "Design Rule": "seed/active/high-value components default to serviceable islands until evidence supports burial",\r
      "Validation Test": "maintenance mock-up + fault replacement",\r
      "Mitigation / Control": "modular pockets;test points;replaceable modules",\r
      "Evidence State": "DEFINED",\r
      "CGX Links": "RGS-043",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-060",\r
      "Source Family": "Complete assembly",\r
      "Target Family": "Complete assembly",\r
      "Interaction Type": "system closure",\r
      "Mechanism": "all pairwise/higher-order fields overlap in one geometry/time state",\r
      "Geometry Variables": "all component transforms/interfaces/nesting/build order",\r
      "State Variables": "all MRI4D fields;uncertainty;t/f",\r
      "Potential Useful Coupling": "new integrated functions discovered from verified overlaps",\r
      "Primary Conflict / Parasitic": "hidden interaction or authority uplift",\r
      "Baseline Model": "UTP-002/003 + all domain kernels",\r
      "Higher-Order Trigger": "system residual not explained by validated pair models",\r
      "4D Slice / View": "MRI4D-052/053 + all slices",\r
      "Design Rule": "do not claim 'complete' until unclosed IDs/fields/interactions are explicit",\r
      "Validation Test": "subsystem→system V&V + DBR",\r
      "Mitigation / Control": "retain unknowns;promote higher-order only on residual",\r
      "Evidence State": "IMPLEMENTATION ROADMAP",\r
      "CGX Links": "RGS-048",\r
      "Notes": "This is the convergence edge between the atlas and novel/frontier applications."\r
    },\r
    {\r
      "ID": "CIM-061",\r
      "Source Family": "RF front-end",\r
      "Target Family": "RF front-end",\r
      "Interaction Type": "cascade loading / self-interference",\r
      "Mechanism": "adjacent gain/filter/mixer/PA blocks load one another through ports, grounds, fields and supply",\r
      "Geometry Variables": "block spacing; line Z/length; cavity/ground partitions; supply routes",\r
      "State Variables": "S-parameters; noise; spectra; phase; V/I; T",\r
      "Potential Useful Coupling": "intentional matched cascade and shared filter/antenna functions",\r
      "Primary Conflict / Parasitic": "oscillation; desense; LO leakage; intermodulation; PA-to-LNA coupling",\r
      "Baseline Model": "multiport RF network + nonlinear/supply coupling",\r
      "Higher-Order Trigger": "unexplained spurs/noise after pairwise cascade",\r
      "4D Slice / View": "MRI4D-047/052/053/062/066",\r
      "Design Rule": "close RF cascade and stability before geometric integration benefit claims",\r
      "Validation Test": "VNA+spectrum+OTA/bench sensitivity/linearity",\r
      "Mitigation / Control": "shield partitions; filtering; return control; sequencing; physical separation",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-049",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-062",\r
      "Source Family": "Power stage",\r
      "Target Family": "DC-link / bus / capacitor",\r
      "Interaction Type": "commutation-loop parasitic",\r
      "Mechanism": "switching current circulates through finite inductance/resistance/capacitance",\r
      "Geometry Variables": "switch-capacitor distance; bus overlap; return path; via field",\r
      "State Variables": "di/dt; dv/dt; V/I; E/H; T; state",\r
      "Potential Useful Coupling": "laminated bus can reduce parasitic and volume",\r
      "Primary Conflict / Parasitic": "overshoot; ringing; EMI; device stress",\r
      "Baseline Model": "circuit parasitic extraction + EM field",\r
      "Higher-Order Trigger": "residual ringing/EMI after extracted pair model",\r
      "4D Slice / View": "MRI4D-022/053/062/066",\r
      "Design Rule": "model source-switch-capacitor-return as one closed 3D loop",\r
      "Validation Test": "double-pulse + near-field/EMI + voltage overshoot",\r
      "Mitigation / Control": "laminated/short/wide loops; local decoupling; damping/snubber",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-050",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-063",\r
      "Source Family": "Battery/storage",\r
      "Target Family": "Charger/BMS/power stage",\r
      "Interaction Type": "electrothermal control coupling",\r
      "Mechanism": "charge/discharge current and balancing change cell temperature/voltage/state estimates",\r
      "Geometry Variables": "sense placement; bus R; cell spacing; thermal path; pack topology",\r
      "State Variables": "V/I; SOC/SOH proxy; T; cell imbalance; t",\r
      "Potential Useful Coupling": "thermal/sense geometry can improve estimation and balancing",\r
      "Primary Conflict / Parasitic": "sense error; local heating; unequal current; thermal runaway propagation",\r
      "Baseline Model": "equivalent-circuit + electrothermal pack model",\r
      "Higher-Order Trigger": "cell divergence not explained by calibrated model",\r
      "4D Slice / View": "MRI4D-026/063/064/068",\r
      "Design Rule": "Kelvin/sense and thermal paths must be separate from high-current drops",\r
      "Validation Test": "charge/discharge cycling + thermal + calibrated voltage/current",\r
      "Mitigation / Control": "bus/sense separation; thermal barriers/spreaders; protection",\r
      "Evidence State": "ESTABLISHED / SAFETY-GATED",\r
      "CGX Links": "RGS-059; CGA-PWR-012",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-064",\r
      "Source Family": "Connector/transition",\r
      "Target Family": "Transmission line / interconnect",\r
      "Interaction Type": "impedance/contact discontinuity",\r
      "Mechanism": "geometry/material transition adds parasitic L/C/R and reflection",\r
      "Geometry Variables": "pad/via/taper; pin; ground return; dielectric; contact overlap",\r
      "State Variables": "S-parameters; contact R; E/H; T; force",\r
      "Potential Useful Coupling": "optimized transition can preserve controlled impedance and serviceability",\r
      "Primary Conflict / Parasitic": "reflection; crosstalk; heating; PIM; contact wear",\r
      "Baseline Model": "3D EM + contact network",\r
      "Higher-Order Trigger": "unexpected frequency/force dependent residual",\r
      "4D Slice / View": "MRI4D-045/053/061",\r
      "Design Rule": "every detachable interface gets explicit transition model and test port",\r
      "Validation Test": "VNA/TDR + contact resistance/mating cycles",\r
      "Mitigation / Control": "taper/ground vias; controlled contact force; shielding",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-053",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-065",\r
      "Source Family": "Optoelectronic emitter/detector",\r
      "Target Family": "Thermal package",\r
      "Interaction Type": "thermo-optic/electrical drift",\r
      "Mechanism": "junction heating changes wavelength, output, responsivity and alignment",\r
      "Geometry Variables": "die placement; spreader; optical path; package CTE",\r
      "State Variables": "T; optical spectrum/power; V/I; stress; alignment",\r
      "Potential Useful Coupling": "temperature sensing/control can stabilize optical output",\r
      "Primary Conflict / Parasitic": "wavelength drift; efficiency loss; misalignment; accelerated aging",\r
      "Baseline Model": "electrothermal + optical transfer",\r
      "Higher-Order Trigger": "spectral/alignment residual after temperature compensation",\r
      "4D Slice / View": "MRI4D-013/026/034/068",\r
      "Design Rule": "close electrical-thermal-optical loop at operating power",\r
      "Validation Test": "power sweep + spectrum/power + thermography/alignment",\r
      "Mitigation / Control": "spreader; thermal control; low-CTE datum; derating",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-057/059",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-066",\r
      "Source Family": "Sensor",\r
      "Target Family": "Package / structural shell",\r
      "Interaction Type": "package-stress cross-sensitivity",\r
      "Mechanism": "mount strain, preload, CTE or vibration shifts sensor output",\r
      "Geometry Variables": "mount points; adhesive; cavity; membrane; CTE; orientation",\r
      "State Variables": "stress/strain; T; output; acceleration; pressure",\r
      "Potential Useful Coupling": "structural strain can be intentional measurand when calibrated",\r
      "Primary Conflict / Parasitic": "offset/drift/hysteresis from package rather than target",\r
      "Baseline Model": "structural + sensor transfer function",\r
      "Higher-Order Trigger": "output residual correlates with package state",\r
      "4D Slice / View": "MRI4D-028/029/061/068",\r
      "Design Rule": "separate intended measurand path from package stress paths",\r
      "Validation Test": "multi-axis/load/temp calibration + mounting A/B test",\r
      "Mitigation / Control": "compliant mount; symmetry; isolation; calibration field",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-052",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-067",\r
      "Source Family": "Mechanical transmission",\r
      "Target Family": "Mechanical transmission",\r
      "Interaction Type": "tribology / backlash / wear chain",\r
      "Mechanism": "contact compliance, friction and clearance accumulate through transmission stages",\r
      "Geometry Variables": "gear/screw/bearing positions; preload; lubrication; surface finish",\r
      "State Variables": "torque; angle; contact pressure; friction; wear; T; cycles",\r
      "Potential Useful Coupling": "preload/compliance can shape feel/damping",\r
      "Primary Conflict / Parasitic": "backlash; heat; wear; stick-slip; efficiency loss",\r
      "Baseline Model": "contact/tribology chain + kinematic model",\r
      "Higher-Order Trigger": "cycle-dependent residual or nonlinear hysteresis",\r
      "4D Slice / View": "MRI4D-065/068",\r
      "Design Rule": "no zero-backlash/life claim without tolerance, lubrication and cycle evidence",\r
      "Validation Test": "torque/position/cycle/wear/NVH",\r
      "Mitigation / Control": "preload; lubrication; hardening/finish; replaceable wear parts",\r
      "Evidence State": "ESTABLISHED / TEST-GATED",\r
      "CGX Links": "RGS-055",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-068",\r
      "Source Family": "Seal / pressure boundary",\r
      "Target Family": "Fluid/chemical domain",\r
      "Interaction Type": "leak / permeation / compatibility",\r
      "Mechanism": "pressure drives flow/permeation through gaps/material while chemistry changes seal properties",\r
      "Geometry Variables": "groove/clearance; wall; path; surface; material pair",\r
      "State Variables": "pressure; leak rate; species; T; contact pressure; aging",\r
      "Potential Useful Coupling": "controlled permeation/venting can be functional",\r
      "Primary Conflict / Parasitic": "leak; swelling; embrittlement; extrusion; contamination",\r
      "Baseline Model": "fluid leakage + contact + diffusion/material model",\r
      "Higher-Order Trigger": "leak rises with chemistry/time beyond geometry model",\r
      "4D Slice / View": "MRI4D-031/033/061/068",\r
      "Design Rule": "seal material and geometry qualify together for exact fluid/environment",\r
      "Validation Test": "leak/proof/soak/cycle/chemical compatibility",\r
      "Mitigation / Control": "double seal; backup; compatible material; drain/vent; inspection",\r
      "Evidence State": "ESTABLISHED / CHEMISTRY-GATED",\r
      "CGX Links": "RGS-056",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-069",\r
      "Source Family": "Flow sensor",\r
      "Target Family": "Fluidic network",\r
      "Interaction Type": "sensor-induced flow disturbance",\r
      "Mechanism": "sensor body/electrodes/optics perturb velocity, pressure, bubbles and boundary layer",\r
      "Geometry Variables": "probe intrusion; channel shape; upstream/downstream length; surface",\r
      "State Variables": "velocity; pressure; turbulence; concentration; sensor output",\r
      "Potential Useful Coupling": "sensor geometry can act as flow conditioner if validated",\r
      "Primary Conflict / Parasitic": "bias; pressure loss; bubble trapping; fouling",\r
      "Baseline Model": "CFD + sensor transfer/calibration",\r
      "Higher-Order Trigger": "calibration residual changes with installation geometry",\r
      "4D Slice / View": "MRI4D-031/032/033",\r
      "Design Rule": "calibrate sensor in its final local channel geometry",\r
      "Validation Test": "flow-rig mapping across Re/orientation/bubbles",\r
      "Mitigation / Control": "flush sensing; conditioning lengths; bubble escape; geometry-specific calibration",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-023/039",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-070",\r
      "Source Family": "Electrochemical sensor/process",\r
      "Target Family": "Contaminant / recovered material",\r
      "Interaction Type": "surface chemistry / poisoning",\r
      "Mechanism": "trace species or surface residues alter electrode/membrane/catalyst response",\r
      "Geometry Variables": "surface area; porosity; coating; flow boundary; source-feed provenance",\r
      "State Variables": "concentration; current/potential; impedance; adsorption; T; t",\r
      "Potential Useful Coupling": "selective functionalization can increase target sensitivity",\r
      "Primary Conflict / Parasitic": "poisoning; drift; false response; irreversible fouling",\r
      "Baseline Model": "mass transport + adsorption/electrochem",\r
      "Higher-Order Trigger": "response drift not explained by target analyte/temp",\r
      "4D Slice / View": "MRI4D-014/033/068/069",\r
      "Design Rule": "Eco-Grex/recovered feed cannot enter sensing/catalysis without chemistry/contamination qualification",\r
      "Validation Test": "blank/spike/interference/aging/material-passport testing",\r
      "Mitigation / Control": "barrier/cleaning; qualified coating; replaceable electrode; rejection",\r
      "Evidence State": "EVIDENCE-GATED",\r
      "CGX Links": "RGS-031/037",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-071",\r
      "Source Family": "EMC shield / structural shell",\r
      "Target Family": "RF antenna / transponder",\r
      "Interaction Type": "shield-aperture / radiator boundary coupling",\r
      "Mechanism": "conductive shell blocks, redirects or becomes part of antenna current path",\r
      "Geometry Variables": "apertures; seams; shell curvature; antenna distance; grounding",\r
      "State Variables": "surface current; E/H; S-parameters; T; state",\r
      "Potential Useful Coupling": "shell may serve as ground/radiator/aperture if designed",\r
      "Primary Conflict / Parasitic": "detuning; nulls; trapped modes; EMI leakage",\r
      "Baseline Model": "full-wave EM with seams/apertures",\r
      "Higher-Order Trigger": "unexpected body-state/mode coupling",\r
      "4D Slice / View": "MRI4D-021/024/052/066",\r
      "Design Rule": "evaluate antenna on final body, seams and user/environment loading",\r
      "Validation Test": "VNA+OTA/near-field with final shell states",\r
      "Mitigation / Control": "intentional aperture/ground; matching; isolation; seam bonding",\r
      "Evidence State": "ESTABLISHED",\r
      "CGX Links": "RGS-015/049",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-072",\r
      "Source Family": "Optical/acoustic/thermal surface",\r
      "Target Family": "Human/environment boundary",\r
      "Interaction Type": "perceptual/exposure coupling",\r
      "Mechanism": "emitted light/sound/heat interact with occupied/environmental boundary conditions",\r
      "Geometry Variables": "source position; surface temp; directionality; SPL; spectrum; distance",\r
      "State Variables": "radiance/SPL/T; occupancy; exposure time",\r
      "Potential Useful Coupling": "comfort/signaling/feedback functions within measurable limits",\r
      "Primary Conflict / Parasitic": "glare; hearing risk; heat/contact burn; nuisance",\r
      "Baseline Model": "measured physical exposure + applicable standards",\r
      "Higher-Order Trigger": "claimed biological benefit beyond measured physical variable",\r
      "4D Slice / View": "MRI4D-034/035/058",\r
      "Design Rule": "optimize only measurable performance/comfort/exposure variables; no unvalidated biological resonance claims",\r
      "Validation Test": "calibrated lux/radiance/SPL/surface-temp/occupancy tests",\r
      "Mitigation / Control": "limits; shielding/baffles; power control; distance; duty cycle",\r
      "Evidence State": "EVIDENCE-GATED",\r
      "CGX Links": "RGS-040/058",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-073",\r
      "Source Family": "Dense integration",\r
      "Target Family": "Repair/service island",\r
      "Interaction Type": "serviceability / density trade",\r
      "Mechanism": "burying functions shortens routes but reduces inspection/replacement access",\r
      "Geometry Variables": "access paths; module size; connectors; cavity; overmold depth",\r
      "State Variables": "fault state; MTTR; route lengths; thermal/EM parasitics",\r
      "Potential Useful Coupling": "replaceable functional islands can retain dense routed shell",\r
      "Primary Conflict / Parasitic": "single buried failure strands larger body",\r
      "Baseline Model": "reliability/service graph + physical routing",\r
      "Higher-Order Trigger": "MTTR/fault isolation exceeds requirement",\r
      "4D Slice / View": "MRI4D-054/055/069",\r
      "Design Rule": "active/high-value/calibration-sensitive seeds default to replaceable islands until burial proven",\r
      "Validation Test": "fault injection + timed replacement + requalification",\r
      "Mitigation / Control": "service cavities; test points; standardized ports; local isolation",\r
      "Evidence State": "DEFINED",\r
      "CGX Links": "RGS-043/060",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-074",\r
      "Source Family": "Manufacturing process",\r
      "Target Family": "Seed component / prior layer",\r
      "Interaction Type": "directional process exposure",\r
      "Mechanism": "later cure/sinter/solvent/laser/pressure step can damage inserted or earlier material",\r
      "Geometry Variables": "build order; distance; shield; tool path; atmosphere; thermal mass",\r
      "State Variables": "process T/dose/chemistry; component state; time",\r
      "Potential Useful Coupling": "staged processing can protect sensitive functions and enable denser embedding",\r
      "Primary Conflict / Parasitic": "latent damage; drift; contamination; delam; warpage",\r
      "Baseline Model": "process-history + component/material exposure envelope",\r
      "Higher-Order Trigger": "failure appears only after later process or aging",\r
      "4D Slice / View": "MRI4D-056/067",\r
      "Design Rule": "X→Y compatibility is directional and must include all later exposures",\r
      "Validation Test": "witness coupon + in-process readback + post-process functional/aging test",\r
      "Mitigation / Control": "reorder; local shield/sink; lower-temp route; insert later; encapsulate",\r
      "Evidence State": "IMPLEMENTATION CONTRACT",\r
      "CGX Links": "RGS-060",\r
      "Notes": ""\r
    },\r
    {\r
      "ID": "CIM-075",\r
      "Source Family": "Control/feedback",\r
      "Target Family": "Physical plant / communications",\r
      "Interaction Type": "latency / dynamics coupling",\r
      "Mechanism": "sensor, network, compute and actuator delays interact with plant modes and protection timing",\r
      "Geometry Variables": "node placement; link path; delegated compute; sensor/actuator spacing",\r
      "State Variables": "latency; jitter; plant state; mode frequency; control state",\r
      "Potential Useful Coupling": "distributed CGX compute can coordinate thin endpoints when latency budget is closed",\r
      "Primary Conflict / Parasitic": "instability; stale command; unsafe delayed protection",\r
      "Baseline Model": "control-loop/state-space + measured latency distribution",\r
      "Higher-Order Trigger": "residual oscillation/fault timing not explained by nominal model",\r
      "4D Slice / View": "MRI4D-030/047/064",\r
      "Design Rule": "delegated compute is allowed only where worst-case latency/jitter preserves safe local fallback",\r
      "Validation Test": "hardware-in-loop/step/fault/latency injection",\r
      "Mitigation / Control": "local C0 safe state; bounded leases; edge control; deterministic critical loops",\r
      "Evidence State": "ESTABLISHED / IMPLEMENTATION-GATED",\r
      "CGX Links": "RGS-052",\r
      "Notes": ""\r
    }\r
  ]\r
}\r
`,Y=`{\r
  "schema": "cgx.neo.t173.reference-review/0.1",\r
  "status": "PUBLIC_SAFE_SOURCE_DERIVED_DRY_RUN_ONLY",\r
  "date": "2026-11-26",\r
  "owner": "Neo within Cognigrex parent; no new authority",\r
  "source_class": "PRIVATE_RESEARCH_REVIEW_NOT_REPRODUCED_IN_PUBLIC_GIT",\r
  "source_filename": "Owner-private Raphael T173 HTML research source; exact bytes held outside Git",\r
  "source_dataset_sha256": null,\r
  "source_root_pointer": "Owner-private Library; authorize source hydration through existing FileSpace",\r
  "role_count": 173,\r
  "mesh_payload_count": 157,\r
  "role_excess_over_payload": 16,\r
  "nine_documented_conventional_aliases": [\r
    "T173:058",\r
    "T173:146",\r
    "T173:147",\r
    "T173:148",\r
    "T173:149",\r
    "T173:150",\r
    "T173:151",\r
    "T173:156",\r
    "T173:157"\r
  ],\r
  "seven_proposed_distinctness_workitems": [\r
    "T173:131",\r
    "T173:132",\r
    "T173:133",\r
    "T173:134",\r
    "T173:135",\r
    "T173:136",\r
    "T173:137"\r
  ],\r
  "nonconvex_reference_review_count": 26,\r
  "sentinel": "T173:174 RESERVED_NULL_NOT_OBJECT",\r
  "authority": {\r
    "geometry_proof": false,\r
    "model_trained": false,\r
    "native_mint": false,\r
    "signed_dbr": false,\r
    "automatic_exec": false,\r
    "public_release": false\r
  },\r
  "lexicon_version": "cgx.geometry_ternary_language/0.1",\r
  "slots": [\r
    {\r
      "slot": "T173:001",\r
      "geometry_role": "RAP-SLOT-001",\r
      "mesh_ref": "1",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:002",\r
      "geometry_role": "RAP-SLOT-002",\r
      "mesh_ref": "2",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:003",\r
      "geometry_role": "RAP-SLOT-003",\r
      "mesh_ref": "3",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:004",\r
      "geometry_role": "RAP-SLOT-004",\r
      "mesh_ref": "4",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:005",\r
      "geometry_role": "RAP-SLOT-005",\r
      "mesh_ref": "5",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:006",\r
      "geometry_role": "RAP-SLOT-006",\r
      "mesh_ref": "6",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:007",\r
      "geometry_role": "RAP-SLOT-007",\r
      "mesh_ref": "7",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:008",\r
      "geometry_role": "RAP-SLOT-008",\r
      "mesh_ref": "8",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:009",\r
      "geometry_role": "RAP-SLOT-009",\r
      "mesh_ref": "9",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:010",\r
      "geometry_role": "RAP-SLOT-010",\r
      "mesh_ref": "10",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:011",\r
      "geometry_role": "RAP-SLOT-011",\r
      "mesh_ref": "11",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:012",\r
      "geometry_role": "RAP-SLOT-012",\r
      "mesh_ref": "12",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:013",\r
      "geometry_role": "RAP-SLOT-013",\r
      "mesh_ref": "13",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:014",\r
      "geometry_role": "RAP-SLOT-014",\r
      "mesh_ref": "58",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:015",\r
      "geometry_role": "RAP-SLOT-015",\r
      "mesh_ref": "15",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:016",\r
      "geometry_role": "RAP-SLOT-016",\r
      "mesh_ref": "16",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:017",\r
      "geometry_role": "RAP-SLOT-017",\r
      "mesh_ref": "17",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:018",\r
      "geometry_role": "RAP-SLOT-018",\r
      "mesh_ref": "18",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:019",\r
      "geometry_role": "RAP-SLOT-019",\r
      "mesh_ref": "19",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:020",\r
      "geometry_role": "RAP-SLOT-020",\r
      "mesh_ref": "20",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:021",\r
      "geometry_role": "RAP-SLOT-021",\r
      "mesh_ref": "21",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:022",\r
      "geometry_role": "RAP-SLOT-022",\r
      "mesh_ref": "22",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:023",\r
      "geometry_role": "RAP-SLOT-023",\r
      "mesh_ref": "23",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:024",\r
      "geometry_role": "RAP-SLOT-024",\r
      "mesh_ref": "24",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:025",\r
      "geometry_role": "RAP-SLOT-025",\r
      "mesh_ref": "25",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:026",\r
      "geometry_role": "RAP-SLOT-026",\r
      "mesh_ref": "26",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:027",\r
      "geometry_role": "RAP-SLOT-027",\r
      "mesh_ref": "27",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:028",\r
      "geometry_role": "RAP-SLOT-028",\r
      "mesh_ref": "28",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:029",\r
      "geometry_role": "RAP-SLOT-029",\r
      "mesh_ref": "29",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:030",\r
      "geometry_role": "RAP-SLOT-030",\r
      "mesh_ref": "30",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:031",\r
      "geometry_role": "RAP-SLOT-031",\r
      "mesh_ref": "31",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:032",\r
      "geometry_role": "RAP-SLOT-032",\r
      "mesh_ref": "32",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:033",\r
      "geometry_role": "RAP-SLOT-033",\r
      "mesh_ref": "33",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:034",\r
      "geometry_role": "RAP-SLOT-034",\r
      "mesh_ref": "34",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:035",\r
      "geometry_role": "RAP-SLOT-035",\r
      "mesh_ref": "35",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:036",\r
      "geometry_role": "RAP-SLOT-036",\r
      "mesh_ref": "36",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:037",\r
      "geometry_role": "RAP-SLOT-037",\r
      "mesh_ref": "37",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:038",\r
      "geometry_role": "RAP-SLOT-038",\r
      "mesh_ref": "38",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:039",\r
      "geometry_role": "RAP-SLOT-039",\r
      "mesh_ref": "39",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:040",\r
      "geometry_role": "RAP-SLOT-040",\r
      "mesh_ref": "40",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:041",\r
      "geometry_role": "RAP-SLOT-041",\r
      "mesh_ref": "41",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:042",\r
      "geometry_role": "RAP-SLOT-042",\r
      "mesh_ref": "42",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:043",\r
      "geometry_role": "RAP-SLOT-043",\r
      "mesh_ref": "43",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:044",\r
      "geometry_role": "RAP-SLOT-044",\r
      "mesh_ref": "44",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:045",\r
      "geometry_role": "RAP-SLOT-045",\r
      "mesh_ref": "45",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:046",\r
      "geometry_role": "RAP-SLOT-046",\r
      "mesh_ref": "46",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:047",\r
      "geometry_role": "RAP-SLOT-047",\r
      "mesh_ref": "47",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:048",\r
      "geometry_role": "RAP-SLOT-048",\r
      "mesh_ref": "48",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:049",\r
      "geometry_role": "RAP-SLOT-049",\r
      "mesh_ref": "49",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:050",\r
      "geometry_role": "RAP-SLOT-050",\r
      "mesh_ref": "50",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:051",\r
      "geometry_role": "RAP-SLOT-051",\r
      "mesh_ref": "51",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:052",\r
      "geometry_role": "RAP-SLOT-052",\r
      "mesh_ref": "52",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:053",\r
      "geometry_role": "RAP-SLOT-053",\r
      "mesh_ref": "53",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:054",\r
      "geometry_role": "RAP-SLOT-054",\r
      "mesh_ref": "54",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:055",\r
      "geometry_role": "RAP-SLOT-055",\r
      "mesh_ref": "55",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:056",\r
      "geometry_role": "RAP-SLOT-056",\r
      "mesh_ref": "56",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:057",\r
      "geometry_role": "RAP-SLOT-057",\r
      "mesh_ref": "57",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:058",\r
      "geometry_role": "RAP-SLOT-058",\r
      "mesh_ref": "58",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:059",\r
      "geometry_role": "RAP-SLOT-059",\r
      "mesh_ref": "59",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:060",\r
      "geometry_role": "RAP-SLOT-060",\r
      "mesh_ref": "60",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:061",\r
      "geometry_role": "RAP-SLOT-061",\r
      "mesh_ref": "61",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:062",\r
      "geometry_role": "RAP-SLOT-062",\r
      "mesh_ref": "62",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:063",\r
      "geometry_role": "RAP-SLOT-063",\r
      "mesh_ref": "63",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:064",\r
      "geometry_role": "RAP-SLOT-064",\r
      "mesh_ref": "64",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:065",\r
      "geometry_role": "RAP-SLOT-065",\r
      "mesh_ref": "65",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:066",\r
      "geometry_role": "RAP-SLOT-066",\r
      "mesh_ref": "66",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:067",\r
      "geometry_role": "RAP-SLOT-067",\r
      "mesh_ref": "67",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:068",\r
      "geometry_role": "RAP-SLOT-068",\r
      "mesh_ref": "68",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:069",\r
      "geometry_role": "RAP-SLOT-069",\r
      "mesh_ref": "69",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:070",\r
      "geometry_role": "RAP-SLOT-070",\r
      "mesh_ref": "70",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:071",\r
      "geometry_role": "RAP-SLOT-071",\r
      "mesh_ref": "71",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:072",\r
      "geometry_role": "RAP-SLOT-072",\r
      "mesh_ref": "72",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:073",\r
      "geometry_role": "RAP-SLOT-073",\r
      "mesh_ref": "73",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:074",\r
      "geometry_role": "RAP-SLOT-074",\r
      "mesh_ref": "74",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:075",\r
      "geometry_role": "RAP-SLOT-075",\r
      "mesh_ref": "75",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:076",\r
      "geometry_role": "RAP-SLOT-076",\r
      "mesh_ref": "76",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:077",\r
      "geometry_role": "RAP-SLOT-077",\r
      "mesh_ref": "77",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:078",\r
      "geometry_role": "RAP-SLOT-078",\r
      "mesh_ref": "78",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:079",\r
      "geometry_role": "RAP-SLOT-079",\r
      "mesh_ref": "79",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:080",\r
      "geometry_role": "RAP-SLOT-080",\r
      "mesh_ref": "80",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:081",\r
      "geometry_role": "RAP-SLOT-081",\r
      "mesh_ref": "81",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:082",\r
      "geometry_role": "RAP-SLOT-082",\r
      "mesh_ref": "82",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:083",\r
      "geometry_role": "RAP-SLOT-083",\r
      "mesh_ref": "83",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:084",\r
      "geometry_role": "RAP-SLOT-084",\r
      "mesh_ref": "84",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:085",\r
      "geometry_role": "RAP-SLOT-085",\r
      "mesh_ref": "85",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:086",\r
      "geometry_role": "RAP-SLOT-086",\r
      "mesh_ref": "86",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:087",\r
      "geometry_role": "RAP-SLOT-087",\r
      "mesh_ref": "87",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:088",\r
      "geometry_role": "RAP-SLOT-088",\r
      "mesh_ref": "88",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:089",\r
      "geometry_role": "RAP-SLOT-089",\r
      "mesh_ref": "89",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:090",\r
      "geometry_role": "RAP-SLOT-090",\r
      "mesh_ref": "90",\r
      "class": "NUMERIC_REFERENCE_CORRECTION_REQUIRES_REVIEW",\r
      "qualifier": "REFERENCE_CORRECTION_HOLD",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:091",\r
      "geometry_role": "RAP-SLOT-091",\r
      "mesh_ref": "91",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:092",\r
      "geometry_role": "RAP-SLOT-092",\r
      "mesh_ref": "92",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:093",\r
      "geometry_role": "RAP-SLOT-093",\r
      "mesh_ref": "93",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:094",\r
      "geometry_role": "RAP-SLOT-094",\r
      "mesh_ref": "94",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:095",\r
      "geometry_role": "RAP-SLOT-095",\r
      "mesh_ref": "95",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:096",\r
      "geometry_role": "RAP-SLOT-096",\r
      "mesh_ref": "96",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:097",\r
      "geometry_role": "RAP-SLOT-097",\r
      "mesh_ref": "97",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:098",\r
      "geometry_role": "RAP-SLOT-098",\r
      "mesh_ref": "98",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:099",\r
      "geometry_role": "RAP-SLOT-099",\r
      "mesh_ref": "99",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:100",\r
      "geometry_role": "RAP-SLOT-100",\r
      "mesh_ref": "100",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:101",\r
      "geometry_role": "RAP-SLOT-101",\r
      "mesh_ref": "101",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:102",\r
      "geometry_role": "RAP-SLOT-102",\r
      "mesh_ref": "102",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:103",\r
      "geometry_role": "RAP-SLOT-103",\r
      "mesh_ref": "103",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:104",\r
      "geometry_role": "RAP-SLOT-104",\r
      "mesh_ref": "104",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:105",\r
      "geometry_role": "RAP-SLOT-105",\r
      "mesh_ref": "105",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:106",\r
      "geometry_role": "RAP-SLOT-106",\r
      "mesh_ref": "106",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:107",      "geometry_role": "RAP-SLOT-107",\r
      "mesh_ref": "107",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:108",\r
      "geometry_role": "RAP-SLOT-108",\r
      "mesh_ref": "108",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:109",\r
      "geometry_role": "RAP-SLOT-109",\r
      "mesh_ref": "109",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:110",\r
      "geometry_role": "RAP-SLOT-110",\r
      "mesh_ref": "110",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:111",\r
      "geometry_role": "RAP-SLOT-111",\r
      "mesh_ref": "111",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:112",\r
      "geometry_role": "RAP-SLOT-112",\r
      "mesh_ref": "112",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:113",\r
      "geometry_role": "RAP-SLOT-113",\r
      "mesh_ref": "113",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:114",\r
      "geometry_role": "RAP-SLOT-114",\r
      "mesh_ref": "114",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:115",\r
      "geometry_role": "RAP-SLOT-115",\r
      "mesh_ref": "115",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:116",\r
      "geometry_role": "RAP-SLOT-116",\r
      "mesh_ref": "116",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:117",\r
      "geometry_role": "RAP-SLOT-117",\r
      "mesh_ref": "117",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:118",\r
      "geometry_role": "RAP-SLOT-118",\r
      "mesh_ref": "118",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:119",\r
      "geometry_role": "RAP-SLOT-119",\r
      "mesh_ref": "119",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:120",\r
      "geometry_role": "RAP-SLOT-120",\r
      "mesh_ref": "120",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:121",\r
      "geometry_role": "RAP-SLOT-121",\r
      "mesh_ref": "121",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:122",\r
      "geometry_role": "RAP-SLOT-122",\r
      "mesh_ref": "122",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:123",\r
      "geometry_role": "RAP-SLOT-123",\r
      "mesh_ref": "123",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:124",\r
      "geometry_role": "RAP-SLOT-124",\r
      "mesh_ref": "124",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:125",\r
      "geometry_role": "RAP-SLOT-125",\r
      "mesh_ref": "125",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:126",\r
      "geometry_role": "RAP-SLOT-126",\r
      "mesh_ref": "126",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:127",\r
      "geometry_role": "RAP-SLOT-127",\r
      "mesh_ref": "127",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:128",\r
      "geometry_role": "RAP-SLOT-128",\r
      "mesh_ref": "128",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:129",\r
      "geometry_role": "RAP-SLOT-129",\r
      "mesh_ref": "129",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:130",\r
      "geometry_role": "RAP-SLOT-130",\r
      "mesh_ref": "130",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:131",\r
      "geometry_role": "RAP-SLOT-131",\r
      "mesh_ref": "144",\r
      "class": "FUNCTIONAL_OVERLAY_NOT_DISTINCT_SOLID",\r
      "qualifier": "FUNCTIONAL_OVERLAY_UNPROVEN_SOLID",\r
      "face_semantics": "overlay_labels_not_polygon_faces",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:132",\r
      "geometry_role": "RAP-SLOT-132",\r
      "mesh_ref": "144",\r
      "class": "FUNCTIONAL_OVERLAY_NOT_DISTINCT_SOLID",\r
      "qualifier": "FUNCTIONAL_OVERLAY_UNPROVEN_SOLID",\r
      "face_semantics": "overlay_labels_not_polygon_faces",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:133",\r
      "geometry_role": "RAP-SLOT-133",\r
      "mesh_ref": "145",\r
      "class": "FUNCTIONAL_OVERLAY_NOT_DISTINCT_SOLID",\r
      "qualifier": "FUNCTIONAL_OVERLAY_UNPROVEN_SOLID",\r
      "face_semantics": "overlay_labels_not_polygon_faces",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:134",\r
      "geometry_role": "RAP-SLOT-134",\r
      "mesh_ref": "145",\r
      "class": "FUNCTIONAL_OVERLAY_NOT_DISTINCT_SOLID",\r
      "qualifier": "FUNCTIONAL_OVERLAY_UNPROVEN_SOLID",\r
      "face_semantics": "overlay_labels_not_polygon_faces",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:135",\r
      "geometry_role": "RAP-SLOT-135",\r
      "mesh_ref": "116",\r
      "class": "FUNCTIONAL_OVERLAY_NOT_DISTINCT_SOLID",\r
      "qualifier": "FUNCTIONAL_OVERLAY_UNPROVEN_SOLID",\r
      "face_semantics": "overlay_labels_not_polygon_faces",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:136",\r
      "geometry_role": "RAP-SLOT-136",\r
      "mesh_ref": "117",\r
      "class": "FUNCTIONAL_OVERLAY_NOT_DISTINCT_SOLID",\r
      "qualifier": "FUNCTIONAL_OVERLAY_UNPROVEN_SOLID",\r
      "face_semantics": "overlay_labels_not_polygon_faces",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:137",\r
      "geometry_role": "RAP-SLOT-137",\r
      "mesh_ref": "93",\r
      "class": "PROVISIONAL_ALIAS_NOT_DISTINCT_SOLID",\r
      "qualifier": "PROVISIONAL_GEOMETRY_HOLD",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:138",\r
      "geometry_role": "RAP-SLOT-138",\r
      "mesh_ref": "138",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:139",\r
      "geometry_role": "RAP-SLOT-139",\r
      "mesh_ref": "139",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:140",\r
      "geometry_role": "RAP-SLOT-140",\r
      "mesh_ref": "140",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:141",\r
      "geometry_role": "RAP-SLOT-141",\r
      "mesh_ref": "141",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:142",\r
      "geometry_role": "RAP-SLOT-142",\r
      "mesh_ref": "142",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:143",\r
      "geometry_role": "RAP-SLOT-143",\r
      "mesh_ref": "143",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:144",\r
      "geometry_role": "RAP-SLOT-144",\r
      "mesh_ref": "144",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:145",\r
      "geometry_role": "RAP-SLOT-145",\r
      "mesh_ref": "145",\r
      "class": "NUMERIC_REFERENCE_WITH_BASIC_LOCAL_TOPOLOGY",\r
      "qualifier": "BASIC_STRUCTURE_CHECK_ONLY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:146",\r
      "geometry_role": "RAP-SLOT-146",\r
      "mesh_ref": "8",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:147",\r
      "geometry_role": "RAP-SLOT-147",\r
      "mesh_ref": "9",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:148",\r
      "geometry_role": "RAP-SLOT-148",\r
      "mesh_ref": "10",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:149",\r
      "geometry_role": "RAP-SLOT-149",\r
      "mesh_ref": "11",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:150",\r
      "geometry_role": "RAP-SLOT-150",\r
      "mesh_ref": "12",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:151",\r
      "geometry_role": "RAP-SLOT-151",\r
      "mesh_ref": "13",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:152",\r
      "geometry_role": "RAP-SLOT-152",\r
      "mesh_ref": "152",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:153",\r
      "geometry_role": "RAP-SLOT-153",\r
      "mesh_ref": "153",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:154",\r
      "geometry_role": "RAP-SLOT-154",\r
      "mesh_ref": "154",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:155",\r
      "geometry_role": "RAP-SLOT-155",\r
      "mesh_ref": "155",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:156",\r
      "geometry_role": "RAP-SLOT-156",\r
      "mesh_ref": "114",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:157",\r
      "geometry_role": "RAP-SLOT-157",\r
      "mesh_ref": "116",\r
      "class": "DOCUMENTED_CONVENTIONAL_ALIAS",\r
      "qualifier": "ALIASED_GEOMETRY",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:158",\r
      "geometry_role": "RAP-SLOT-158",\r
      "mesh_ref": "158",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:159",\r
      "geometry_role": "RAP-SLOT-159",\r
      "mesh_ref": "159",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:160",\r
      "geometry_role": "RAP-SLOT-160",\r
      "mesh_ref": "160",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:161",\r
      "geometry_role": "RAP-SLOT-161",\r
      "mesh_ref": "161",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:162",\r
      "geometry_role": "RAP-SLOT-162",\r
      "mesh_ref": "162",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:163",\r
      "geometry_role": "RAP-SLOT-163",\r
      "mesh_ref": "163",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:164",\r
      "geometry_role": "RAP-SLOT-164",\r
      "mesh_ref": "164",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:165",\r
      "geometry_role": "RAP-SLOT-165",\r
      "mesh_ref": "165",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:166",\r
      "geometry_role": "RAP-SLOT-166",\r
      "mesh_ref": "166",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:167",\r
      "geometry_role": "RAP-SLOT-167",\r
      "mesh_ref": "167",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:168",\r
      "geometry_role": "RAP-SLOT-168",\r
      "mesh_ref": "168",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:169",\r
      "geometry_role": "RAP-SLOT-169",\r
      "mesh_ref": "169",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:170",\r
      "geometry_role": "RAP-SLOT-170",\r
      "mesh_ref": "170",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:171",\r
      "geometry_role": "RAP-SLOT-171",\r
      "mesh_ref": "171",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:172",\r
      "geometry_role": "RAP-SLOT-172",\r
      "mesh_ref": "172",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    },\r
    {\r
      "slot": "T173:173",\r
      "geometry_role": "RAP-SLOT-173",\r
      "mesh_ref": "173",\r
      "class": "NUMERIC_REFERENCE_REQUIRES_INDEPENDENT_ASSURANCE",\r
      "qualifier": "NUMERIC_GENERATED_PENDING_INDEPENDENT_CHECK",\r
      "face_semantics": "mesh_polygons_referential",\r
      "native_admitted": false\r
    }\r
  ]\r
}`,X=JSON.parse(J),Z=JSON.parse(Y),Q=(e,t)=>{let n=e.querySelector(`#${t}`);if(!n)throw Error(`TIR/173 mounting element ${t} missing`);return n};async function $(e){let t=new TextEncoder().encode(e);if(!crypto.subtle)throw Error(`Source digest unavailable in this browser context`);let n=await crypto.subtle.digest(`SHA-256`,t);return Array.from(new Uint8Array(n),e=>e.toString(16).padStart(2,`0`)).join(``)}var ce=async()=>{if(Z.schema!==`cgx.neo.t173.reference-review/0.1`||Z.slots.length!==173)throw Error(`Public geometry source mismatch`);let e=await $(Y),t={schema:`cgx.t173.shape_dictionary/0.2`,roles:Z.slots.map((e,t)=>({slot:t+1,role:`T173:${String(t+1).padStart(3,`0`)}`,name:`Raphael research role ${String(t+1).padStart(3,`0`)}`,family:e.class,mesh_ref:String(e.mesh_ref),evidence:e.qualifier,lexical_tokens:[e.class.toLowerCase()]})),source_sha256:e,sentinel:null};return l(t),t};function le(e,t,n){return{requested_hydration:t,planner_result:ne({load_contract:re,requested_object_id:e,requested_hydration:t,requested_layer:`R0`,offline:n}),source_hydrated:!1,native_admitted:!1,execution_performed:!1}}async function ue(e){let t=await ce(),n=await $(J),r=1;e.innerHTML=`<article class="panel"><p class="eyebrow">Cognigrex / Raphael shape language</p><h2>TIR/173 — contextual geometry component</h2>
 <p class="muted">Public metadata-only review. The existing Raphael catalogue has 173 named research roles and 157 numeric payload references. Private coordinates and source meanings are never loaded on this public surface.</p>
 <div class="form-grid"><label class="field"><span>Geometry role</span><select id="tir-role"></select></label>
 <label class="field"><span>Second shape</span><select id="tir-second"></select></label>
 <label class="field"><span>Assurance line</span><select id="tir-state"><option value="-1">−1</option><option value="0" selected>0</option><option value="1">+1</option></select></label></div>
 <div class="form-grid"><label class="field"><span>Intuitive line</span><select id="tir-intuitive"><option value="-1">−1</option><option value="0" selected>0</option><option value="1">+1</option></select></label>
 <label class="field"><span>Deliberative line</span><select id="tir-deliberative"><option value="-1">−1</option><option value="0" selected>0</option><option value="1">+1</option></select></label>
 <label class="field"><span>LOAD planning depth</span><select id="tir-hydration"><option value="H0">H0 · reference</option><option value="H1">H1 · metadata</option><option value="H2">H2 · selected content</option><option value="H3">H3 · requested detail</option></select></label></div>
 <div class="form-grid">
   <label class="field"><span>Environment</span><select id="tir-environment"><option value="digital">Digital</option><option value="physical">Physical</option><option value="simulated">Simulated</option><option value="hybrid">Hybrid</option></select></label>
   <label class="field"><span>Spatial operation</span><select id="tir-spatial"><option value="in">In</option><option value="on">On</option><option value="through">Through</option><option value="across">Across</option><option value="around">Around</option><option value="between">Between</option></select></label>
   <label class="field"><span>Observer</span><select id="tir-perspective"><option value="intersection">Intersection</option><option value="top_down">Top-down</option><option value="bottom_up">Bottom-up</option><option value="side">Side</option><option value="void">Negative space</option></select></label>
 </div>
 <div class="form-grid"><label class="field"><span>View scale (ratio)</span><select id="tir-scale"><option value="0.001">0.001× micro</option><option value="1" selected>1× native</option><option value="1000">1000× macro</option></select></label></div>
 <div class="form-grid"><label class="field"><span>Existing CGX interaction rule · review only</span><select id="tir-interaction-rule"></select></label></div>
 <div class="route-preview" id="tir-interaction-review" aria-live="polite"></div>
 <p class="muted">The shape remains identical across lenses. The three state lines can disagree without being collapsed to neutral. LOAD and LOAD.Lite share the existing resolver. This public role lens requests review planning; without authenticated object context the existing planner holds it.</p>
 <div class="route-preview" id="tir-context" aria-live="polite"></div>
 <div class="route-preview" id="tir-display"></div><div class="actions"><button type="button" id="tir-export">Export synchronized review context</button></div>
 <pre id="tir-machine" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto;border:1px solid #33435c;border-radius:8px;padding:12px"></pre>
 <p class="boundary">No public source access, minting, model execution, signed DBR, or canonical mutation is performed.</p></article>`;let i=Q(e,`tir-role`),a=Q(e,`tir-second`),o=Q(e,`tir-state`),s=Q(e,`tir-environment`),c=Q(e,`tir-spatial`),l=Q(e,`tir-perspective`),u=Q(e,`tir-scale`),d=Q(e,`tir-intuitive`),m=Q(e,`tir-deliberative`),h=Q(e,`tir-hydration`),g=Q(e,`tir-interaction-rule`);for(let e of oe(X,{limit:75})){let t=document.createElement(`option`);t.value=e.id,t.textContent=`${e.id} • ${e.source_family} → ${e.target_family} (${e.interaction})`,g.append(t)}let v=t.roles.map((e,t)=>`<option value="${t+1}">${e.role} • ${e.name}</option>`).join(``);i.innerHTML=v,a.innerHTML=v,a.value=`2`;let y=null,x=()=>{try{r=Number(i.value);let v=Number(a.value),x=Number(o.value),C=b([{voice:`intuitive`,trit:Number(d.value),validity:`UNRESOLVED`,source_ref:`review:neo:public`},{voice:`deliberative`,trit:Number(m.value),validity:`UNRESOLVED`,source_ref:`review:neo:public`},{voice:`assurance`,trit:x,validity:`UNRESOLVED`,source_ref:`review:neo:public`}]),T=_(t,{shape:r,path:[1,r],label:t.roles[r-1].name,object_ref:`review:public:shape:${r}`,source_ref:`review:neo:public`,coarse:{level:0,status:`REFERENCE_ONLY`,source_ref:`review:neo:public`,value:`shape role`},fine:{level:3,status:`UNRESOLVED`},state:{basis:`review:entered-symbolic`,trit:x,validity:`UNRESOLVED`},relations:[{predicate:`interacts_with`,target:`review:public:secondary-shape:${v}`,evidence:`UNRESOLVED`}]}),E=w(t,T),D=j(t,T,{environment:s.value,spatial:c.value,perspective:l.value,scale_ratio:Number(u.value),environment_ref:`review:declared-environment`,source_ref:`review:neo:public`}),O=e=>{let t=Array(173).fill(0);return t[r-1]=e,t},k=O(x),A=S({intuitive:O(Number(d.value)),deliberative:O(Number(m.value)),assurance:k}),M=h.value,N=le(T.object_ref,M,!navigator.onLine),P=se(X,T,D.context,{rule_id:g.value,source_sha256:n});y={capsule:T,lens:D,triad:C,load_review_plan:N,physical_interaction_review:P},Q(e,`tir-display`).textContent=`Selected ${T.shape_role} | reference mesh ${String(T.geometry_ref)} | binary state ${p(f(k)).slice(0,18)}… | three lanes ${A.length}B | ${C.conflict?`VOICE CONFLICT`:`voices compatible`} | ${C.epistemic} | LOAD ${M} ${N.planner_result.state} (${N.planner_result.hold_code??`review only`})`,Q(e,`tir-interaction-review`).textContent=`${P.human.title} | ${P.human.summary} | ${P.human.interpretation} | Requires: ${P.required_variables.geometry.concat(P.required_variables.state).join(`, `)||`defined source parameters`} | Test: ${P.human.next_test} | ${P.human.boundary}`,Q(e,`tir-context`).textContent=`${D.human.description} Apparent scale ${D.human.view_scale}. Identity unchanged; relation not established. Void/fine detail remain explicit.`,Q(e,`tir-machine`).textContent=JSON.stringify({capsule:T,environment_lens:D.context,human:D.human,machine:E.machine,triad:C,load_review_plan:N,physical_interaction_review:P,negative_space:E.negative_space,binary_transport:E.transport},null,2)}catch(t){y=null,Q(e,`tir-display`).textContent=t instanceof Error?t.message:`Invalid TIR input`,Q(e,`tir-interaction-review`).textContent=`Interaction plan unavailable`,Q(e,`tir-context`).textContent=`Context unavailable`,Q(e,`tir-machine`).textContent=``}};for(let e of[i,a,o,s,c,l,u,d,m,h,g])e.addEventListener(`change`,x);Q(e,`tir-export`).addEventListener(`click`,()=>{if(!y)return;let e=new Blob([JSON.stringify(y,null,2)],{type:`application/json`}),t=URL.createObjectURL(e),n=document.createElement(`a`);n.href=t,n.download=`tir173-guios-review-context.json`,n.click(),URL.revokeObjectURL(t)}),x()}export{ue as mountTir173PublicPreview};