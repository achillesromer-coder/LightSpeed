/**
 * CGX source-qualified semantic handshake projection.
 * An evidence-aware, deterministic fallback alongside Neo's existing handoff.
 * It NEVER authenticates a model, reads private FileSpace, or queues execution.
 */
import { FLOORS, type Floor } from "./desktopBridge";

export type SemanticDomain = "operations"|"source"|"engineering"|"ecology"|"material"|"interface"|"data"|"security";
export type EvidenceClass = "ORIGINAL"|"REGISTERED_REFERENCE"|"MODEL_SUGGESTION"|"UNVERIFIED";
export type SemanticSource = {
  id:string; title:string; family:string; domain:SemanticDomain[];
  url:string; keywords:string[]; evidence:EvidenceClass; access:"public"|"authenticated";
};
export type ModelCapability = "language"|"embedding"|"code"|"vision"|"reasoning";
export type ModelStatus = {
  id:string;provider:"ollama"|"approved-gateway"; capabilities:ModelCapability[];
  healthy:boolean; checkedAt:string; local:boolean;
  latencyMs?:number; contextTokens?:number; policyApproved:boolean;
};
export type SemanticWeights = {
  domain:number; lexical:number; evidence:number; freshness:number; access:number;
};
export type ModelWeights = {
  capability:number; health:number; locality:number; context:number; latency:number;
};
export const DEFAULT_SEMANTIC_WEIGHTS:SemanticWeights = {
  domain:.26,lexical:.30,evidence:.24,freshness:.10,access:.10,
};
export const DEFAULT_MODEL_WEIGHTS:ModelWeights = {
  capability:.35,health:.30,locality:.15,context:.12,latency:.08,
};
const clamp=(n:number)=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;
const clean=(text:string)=>text.toLowerCase().normalize("NFKC").replace(/[^a-z0-9\s@.-]/g," ").trim();
const words=(text:string):Set<string>=>new Set(clean(text).split(/\s+/).filter(w=>w.length>2));
const overlaps=(a:Set<string>,b:Set<string>)=>a.size?Array.from(a).filter(w=>b.has(w)).length/a.size:0;
const DOMAIN_MATCH:Record<SemanticDomain,readonly string[]> = {
  operations:["run","operate","workflow","agent","approval","job","launch","status","receipt","execute"],
  source:["source","provenance","research","reference","citation","git","drive","file","original"],
  engineering:["design","cad","geometry","mesh","plate","mechanical","model","simulate","dimension"],
  ecology:["eco","habitat","species","corridor","biodiversity","environment","conservation"],
  material:["material","thermal","emff","solar","hull","layer","composite","sensor"],
  interface:["guios","interface","window","profile","render","glass","bento","ui","website"],
  data:["data","dataspace","filespace","load","query","record","sheet","catalogue","crosswalk"],
  security:["acl","rights","identity","lease","sign","permission","security","handshake","peer","authorize"],
};
export const SEMANTIC_SOURCE_CATALOGUE:readonly SemanticSource[] = [
  {id:"lightspeed",title:"LightSpeed canonical implementation",family:"LightSpeed",domain:["operations","interface","security"],
    url:"https://github.com/achillesromer-coder/LightSpeed",keywords:["worker","neo","runtime","GUIOS","authority","receipts"],evidence:"REGISTERED_REFERENCE",access:"public"},
  {id:"dataspace",title:"DataSpace source workspace W1–W6",family:"DataSpace",domain:["data","source","engineering"],
    url:"https://github.com/achillesromer-coder/Data",keywords:["data","w1","w2","w3","w4","w5","w6","original","assets"],evidence:"REGISTERED_REFERENCE",access:"public"},
  {id:"unispace",title:"UniSpace product architecture",family:"UniSpace",domain:["interface","data","operations"],
    url:"https://github.com/NCNBOUWER/UniSpace",keywords:["object","workspace","filespace","dataspace","network"],evidence:"REGISTERED_REFERENCE",access:"public"},
  {id:"romer",title:"Römer public portfolio",family:"Römer",domain:["engineering","material","operations"],
    url:"https://romer.industries",keywords:["luke","intersol","mission","emff","site"],evidence:"UNVERIFIED",access:"public"},
  {id:"handshake",title:"Existing CGX handshake skill",family:"Cognigrex",domain:["security","operations","data"],
    url:"https://github.com/achillesromer-coder/LightSpeed/blob/main/plugins/source/core-skills/cgx-handshake/SKILL.md",
    keywords:["identity","node","lease","receipt","hash","Neo","Achilles"],evidence:"REGISTERED_REFERENCE",access:"public"},
] as const;
const weight=(items:Record<string,number>,key:string)=>clamp(items[key]||0);
export const normalizedWeights=<T extends Record<string,number>>(w:T):T=>{
  const sum=Object.values(w).reduce((a,b)=>a+clamp(b),0);
  const next=Object.fromEntries(Object.entries(w).map(([k,v])=>[k,sum>0?clamp(v)/sum:0]));
  return next as T;
};
export type SemanticMatch = { source:SemanticSource;score:number;signals:Record<keyof SemanticWeights,number> };
export type SemanticHandshake = {
  schema:"cgx.guios.semantic-handoff.v1";status:"REVIEW_ONLY";
  route:Floor;confidence:number;ambiguous:boolean;domains:SemanticDomain[];
  semanticFamily:{family:string;owner:string;authority:string}|null;
  sourceMatches:SemanticMatch[];modelSelection:ModelStatus|null;
  modelStatus:"AVAILABLE_REVIEW_ONLY"|"NOT_PROBED_OR_APPROVED";
  required:["EXACT_SOURCE_HASH","ACL_AND_RIGHTS","CURRENT_LEASE","RECEIVER_READBACK","INDEPENDENT_DBR"];
  executionAuthorized:false;canonicalWrite:false;nativeAdmitted:false;
  instruction:string;issues:string[];
};
/**
 * Source-qualified semantic owner/family labels. These are navigational pointers, not
 * mint grants, source object IDs or a second ontology.
 * Corroborated against the living filespace architecture and original selectors.
 */
export const CGX_FAMILY_PROJECTION = [
  {family:"Cognigrex",owner:"Achilles",terms:["cgx","cognigrex","canon","identity","assurance"],roles:["governance","source provenance","DBR"],authority:"PARENT"},
  {family:"UniSpace",owner:"Neo + Trinity",terms:["unispace","guios","bento","window","interface","view"],roles:["projection","operator surface"],authority:"PRODUCT"},
  {family:"FileSpace",owner:"Neo + Oracle",terms:["filespace","original","hash","bytes","folder","file"],roles:["original byte preservation","aliases"],authority:"SOURCE"},
  {family:"DataSpace",owner:"Oracle",terms:["dataspace","record","typed","spreadsheet","sheet","data","w1","w2","w3","w4","w5","w6"],roles:["typed metadata","relationships","provenance"],authority:"DATA"},
  {family:"LOAD",owner:"Neo + Oracle",terms:["load","hydrate","retrieval","context","vector","gpt export"],roles:["selective hydration","bounded source intake"],authority:"REFERENCE"},
  {family:"Römer-Grex",owner:"Neo",terms:["romer","römer","luke","intersol","mark","spaceport"],roles:["engineering","mission","business domain"],authority:"DOMAIN"},
  {family:"Eco-Grex",owner:"Athene",terms:["eco","habitat","species","corridor","biodiversity"],roles:["ecology","conservation"],authority:"DOMAIN"},
  {family:"EMASSC",owner:"Achilles",terms:["emassc","solar","hull","emff","material"],roles:["materials","science","assurance"],authority:"DOMAIN"},
  {family:"LightSpeed",owner:"Neo + Achilles oversight",terms:["lightspeed","ollama","agent","worker","runtime","model","dispatch"],roles:["execution fabric","model routing","receipts"],authority:"RUNTIME"},
  {family:"Australian Sovereign Capacity",owner:"Römer-Grex + Achilles",terms:["australian","sovereign","sai","terrestrial","interplanetary"],roles:["sovereign capability","SAI child"],authority:"PROGRAM"},
] as const;
export const resolveCgxFamily = (instruction:string)=>{
  const q=words(instruction);
  const scored=CGX_FAMILY_PROJECTION.map(f=>({
    family:f.family,owner:f.owner,authority:f.authority,
    matched:f.terms.filter(term=>term.includes(" ")?clean(instruction).includes(term):q.has(term)).length,
  })).sort((a,b)=>b.matched-a.matched||a.family.localeCompare(b.family));
  return scored[0]?.matched?scored[0]:null;
};

const routing:Record<SemanticDomain,Floor>={
  operations:"Neo",source:"Oracle",engineering:"TheConstruct",ecology:"Oracle",
  material:"TheConstruct",interface:"Trinity",data:"Oracle",security:"Achilles",
};
const evidenceScore:Record<EvidenceClass,number>={
  ORIGINAL:1,REGISTERED_REFERENCE:.45,MODEL_SUGGESTION:.20,UNVERIFIED:.05,
};
export function rankSources(query:string,sourceCatalogue:readonly SemanticSource[]=SEMANTIC_SOURCE_CATALOGUE,
 weights:SemanticWeights=DEFAULT_SEMANTIC_WEIGHTS):SemanticMatch[]{
  const w=normalizedWeights(weights),q=words(query);
  const domains=Object.entries(DOMAIN_MATCH).filter(([,terms])=>terms.some(t=>q.has(t))).map(([d])=>d as SemanticDomain);
  return sourceCatalogue.map(source=>{
    const c=words(source.title+" "+source.family+" "+source.keywords.join(" "));
    const signals:SemanticMatch["signals"]={
      lexical:clamp(overlaps(q,c)*2.2), domain:domains.length?clamp(domains.filter(d=>source.domain.includes(d)).length/domains.length):0,
      evidence:evidenceScore[source.evidence],freshness:0, // no timestamp = no recency credit
      access:source.access==="public"?1:0,
    };
    const score=Object.entries(w).reduce((a,[k,v])=>a+v*signals[k as keyof SemanticWeights],0);
    return {source,score:Math.round(score*10000)/10000,signals};
  }).sort((a,b)=>b.score-a.score||a.source.id.localeCompare(b.source.id));
}
export function rankModels(models:readonly ModelStatus[],needed:readonly ModelCapability[],
 weights:ModelWeights=DEFAULT_MODEL_WEIGHTS):{model:ModelStatus;score:number}[]{
  const w=normalizedWeights(weights);
  // A model found in a previous registry or screenshot is not sufficient. Only current,
  // policy-approved probe results may be candidates. No active inference is implied.
  return models.filter(m=>m.healthy&&m.policyApproved&&m.id.length>0&&Number.isFinite(Date.parse(m.checkedAt)))
    .filter(m=>Date.now()-Date.parse(m.checkedAt)<300_000 && Date.now()>=Date.parse(m.checkedAt))
    .map(model=>{
      const capabilities=needed.length?needed.filter(c=>model.capabilities.includes(c)).length/needed.length:1;
      const metrics:ModelWeights={capability:capabilities,health:1,locality:model.local?1:0,
        context:clamp((model.contextTokens||0)/32768),latency:model.latencyMs?clamp(1000/model.latencyMs):0};
      return {model,score:Object.entries(w).reduce((a,[k,v])=>a+v*metrics[k as keyof ModelWeights],0)};
    }).filter(row=>needed.every(c=>row.model.capabilities.includes(c)))
    .sort((a,b)=>b.score-a.score||a.model.id.localeCompare(b.model.id));
}
export function prepareSemanticHandshake(instruction:string,models:readonly ModelStatus[]=[],
  sources:readonly SemanticSource[]=SEMANTIC_SOURCE_CATALOGUE):SemanticHandshake{
  const trimmed=instruction.trim().slice(0,4000),tokens=words(trimmed);
  const scored=Object.entries(DOMAIN_MATCH).map(([name,terms])=>({
    domain:name as SemanticDomain, hits:terms.filter(t=>tokens.has(t)).length,
  })).filter(row=>row.hits>0).sort((a,b)=>b.hits-a.hits||a.domain.localeCompare(b.domain));
  const domains=scored.map(row=>row.domain);
  const isSecurity=domains.includes("security")&&/\b(sign|authorize|permission|peer|lease|private|key|identity|security)\b/i.test(trimmed);
  const route:Floor=isSecurity?"Achilles":domains.length?routing[domains[0]]:"Neo";
  const top=scored[0]?.hits||0,second=scored[1]?.hits||0;
  const confidence=scored.length?clamp(top/(top+second+1)):.0;
  const ambiguous=!trimmed||top===0||top===second||confidence<.43;
  const sourceMatches=rankSources(trimmed,sources).filter(m=>m.score>0).slice(0,5);
  const preferred=rankModels(models,["language"])[0]?.model||null;
  const issues=[
    ...(!trimmed?["NO_QUERY"]:[]),
    ...(ambiguous?["AMBIGUOUS_ROUTE_REQUIRES_REVIEW"]:[]),
    ...(!preferred?["NO_VERIFIED_MODEL_ENDPOINT"]:[]),
    ...(!sourceMatches.some(s=>s.source.evidence==="ORIGINAL")?["EXACT_SOURCE_BYTES_UNVERIFIED"]:[]),
    "MODEL_OUTPUT_IS_NOT_AN_AUTHORITY_GRANT",
  ];
  return {schema:"cgx.guios.semantic-handoff.v1",status:"REVIEW_ONLY",route,
    confidence:Math.round(confidence*10000)/10000,ambiguous,domains,
    semanticFamily:(f=>f?{family:f.family,owner:f.owner,authority:f.authority}:null)(resolveCgxFamily(trimmed)),sourceMatches,
    modelSelection:preferred,modelStatus:preferred?"AVAILABLE_REVIEW_ONLY":"NOT_PROBED_OR_APPROVED",
    required:["EXACT_SOURCE_HASH","ACL_AND_RIGHTS","CURRENT_LEASE","RECEIVER_READBACK","INDEPENDENT_DBR"],
    executionAuthorized:false,canonicalWrite:false,nativeAdmitted:false,
    instruction:trimmed,issues};
}
export function toPublicReviewEnvelope(plan:SemanticHandshake){
  return {
    schema:plan.schema,status:plan.status,requested_route:plan.route,
    model_id:plan.modelSelection?.id||null,confidence:plan.confidence,
    family:plan.semanticFamily,
    source_refs:plan.sourceMatches.map(s=>({id:s.source.id,url:s.source.url,evidence:s.source.evidence,score:s.score})),
    issues:plan.issues,required:plan.required,executionAuthorized:false,
    // Never serialize private auth, model traces or hidden context.
  };
}
