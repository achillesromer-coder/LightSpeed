import {
  prepareSemanticHandshake,toPublicReviewEnvelope,SEMANTIC_SOURCE_CATALOGUE,
  type ModelStatus,type SemanticHandshake,
} from "./cgxSemanticHandshake";
import { FLOORS } from "./desktopBridge";

/** A bounded inspector attached to the existing Neo/Achilles command form.
 * No duplicate command form or autonomous agent. */
export function mountCgxSemanticWorkbench(host:HTMLElement, instruction:HTMLTextAreaElement):void {
  const panel=document.createElement("details");
  panel.id="cgx-semantic-workbench";
  panel.className="cgx-semantic-workbench";
  const summary=document.createElement("summary");
  summary.textContent="◇ Semantic handshake · evidence & model review";
  panel.append(summary);
  const frame=document.createElement("section");frame.className="cgx-semantic-inspector";
  const controls=document.createElement("div");controls.className="cgx-semantic-actions";
  const analyse=document.createElement("button");analyse.type="button";analyse.textContent="Resolve current draft";
  const exportButton=document.createElement("button");exportButton.type="button";exportButton.textContent="Export review envelope";
  const apply=document.createElement("button");apply.type="button";apply.textContent="Apply suggested floor to existing form";
  const importButton=document.createElement("button");importButton.type="button";importButton.textContent="Import local model review";
  const reviewFile=document.createElement("input");reviewFile.type="file";reviewFile.accept=".json,application/json";reviewFile.hidden=true;
  const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const explanation=document.createElement("p");explanation.className="muted";
  explanation.textContent="Evidence-weighted context and route suggestions. Local model candidate selection requires a fresh approved host inventory; no model response is fabricated. Your existing command/approval controls remain authoritative.";
  const table=document.createElement("div");table.className="cgx-semantic-results";
  controls.append(analyse,apply,exportButton,importButton,reviewFile);
  frame.append(explanation,controls,status,table);panel.append(frame);host.append(panel);
  let plan:SemanticHandshake|null=null;
  let imported:{model:string;route:string;summary:string;sourceIds:string[];cgxReceipts:string[]}|null=null;
  // Deliberately empty: a static browser must not query Ollama loopback directly.
  // Existing authenticated supervisor may supply results via explicit authorized integration.
  let models:ModelStatus[]=[];
  function render(){
    if(!plan)return;
    status.textContent=`Suggested floor: ${plan.route} · ambiguity: ${plan.ambiguous?"REVIEW REQUIRED":"LOWER"} ·
      ${plan.modelStatus==="AVAILABLE_REVIEW_ONLY"?"Fresh approved model candidate":"No verified model available"}`;
    table.replaceChildren();
    const small=(str:string)=>{const p=document.createElement("p");p.textContent=str;table.append(p);};
    small("Semantic domains: "+(plan.domains.join(", ")||"Unresolved"));
    small("CGX semantic family: "+(plan.semanticFamily?plan.semanticFamily.family+" · owner "+plan.semanticFamily.owner+" · "+plan.semanticFamily.authority:"No family resolved"));
    small("Source references (ranking, not verification of current file bytes):");
    const list=document.createElement("ol");
    for(const match of plan.sourceMatches){
      const li=document.createElement("li");
      const anchor=document.createElement("a");anchor.href=match.source.url;
      anchor.rel="noopener noreferrer";anchor.target="_blank";anchor.textContent=match.source.title;
      li.append(anchor,document.createTextNode(` · ${match.source.evidence} · weighted ${match.score.toFixed(3)}`));
      list.append(li);
    }
    table.append(list);
    small("Required before native handoff: "+plan.required.join(" → "));
    small("Review blockers: "+plan.issues.join(" · "));
    if(imported){
      small("Local LLM suggestion (UNSIGNED / not admitted): "+imported.route+" via "+imported.model);
      small("LLM summary: "+imported.summary);
      small("LLM cited source IDs: "+imported.sourceIds.join(", "));
      if(imported.cgxReceipts.length)small("Local CGX archive metadata (unsigned): "+imported.cgxReceipts.join(" | "));
      if(imported.route!==plan.route)small("ROUTE CONFLICT: retain deterministic owner review; no auto-selection.");
    }
  }
  function resolve(){plan=prepareSemanticHandshake(instruction.value,models,SEMANTIC_SOURCE_CATALOGUE);imported=null;render();}
  analyse.addEventListener("click",resolve);
  apply.addEventListener("click",()=>{
    if(!plan||plan.ambiguous){status.textContent="Resolve an unambiguous draft first; current floor unchanged.";return;}
    const target=document.querySelector<HTMLSelectElement>("#target-floor");
    if(!target||!FLOORS.includes(plan.route)){status.textContent="Existing floor control unavailable.";return;}
    target.value=plan.route;target.dispatchEvent(new Event("change",{bubbles:true}));
    status.textContent="Suggested floor applied to existing form. Nothing was queued or authorized.";
  });
  exportButton.addEventListener("click",()=>{
    if(!plan)resolve();if(!plan)return;
    const value=toPublicReviewEnvelope(plan);
    const blob=new Blob([JSON.stringify(value,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="cgx-semantic-handoff-review.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  importButton.addEventListener("click",()=>reviewFile.click());
  reviewFile.addEventListener("change",async()=>{
    imported=null;
    const file=reviewFile.files?.[0];reviewFile.value="";
    if(!file)return;
    if(file.size>65536){status.textContent="Review exceeds bounded import size.";return;}
    try{
      const review=JSON.parse(await file.text()) as Record<string,unknown>;
      const query=instruction.value.trim().slice(0,4000);
      if(!query||!globalThis.crypto?.subtle)throw Error("Secure context and nonempty draft required");
      const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(query));
      const digest=Array.from(new Uint8Array(raw),b=>b.toString(16).padStart(2,"0")).join("");
      if(review.schema!=="cgx.guios.local-semantic-review.v1"||review.status!=="REVIEW_ONLY"||
        review.query_sha256!==digest||review.execution_authorized!==false||
        review.native_admitted!==false||review.canonical_write!==false||
        review.signed_dbr!==false||review.queued_job!==false){
        throw Error("Schema, query identity or authority boundary mismatch");
      }
      if(typeof review.model!=="string"||typeof review.proposed_floor!=="string"||
        !FLOORS.includes(review.proposed_floor as typeof FLOORS[number]))throw Error("Unknown model or floor");
      if(!Array.isArray(review.source_refs)||review.source_refs.length>5)throw Error("Invalid source references");
      const allowed=new Set(SEMANTIC_SOURCE_CATALOGUE.map(s=>s.id));
      const ids=review.source_refs.map((v:unknown)=>{
        if(!v||typeof v!=="object")throw Error("Source reference invalid");
        const ref=v as Record<string,unknown>;
        if(typeof ref.id!=="string"||!allowed.has(ref.id)||ref.hash_verified!==false)throw Error("Source authority mismatch");
        return ref.id;
      });
      if(review.cgx_source_receipts!==undefined && (!Array.isArray(review.cgx_source_receipts)||
        review.cgx_source_receipts.length>16))throw Error("Archive receipt bounds invalid");
      const cgxReceipts=(Array.isArray(review.cgx_source_receipts)?review.cgx_source_receipts:[]).map((raw:unknown)=>{
        if(!raw||typeof raw!=="object")throw Error("Archive receipt invalid");
        const row=raw as Record<string,unknown>;
        if(typeof row.object_id!=="string"||!row.object_id.startsWith("cgx:")||
          !/^[a-f0-9]{64}$/.test(String(row.archive_sha256||"")) ||
          row.source_state!=="RAW_ARCHIVE_READ_ONLY")throw Error("Invalid CGX source metadata");
        return row.object_id.slice(0,100)+" · "+String(row.state_id||"").slice(0,35)+" · "+String(row.archive_sha256).slice(0,12);
      });
      imported={model:review.model.slice(0,100),
        route:review.proposed_floor,summary:String(review.summary||"").slice(0,300),sourceIds:ids,cgxReceipts};
      if(!plan)plan=prepareSemanticHandshake(query);
      render();
    }catch(error){status.textContent="Imported model output held: "+(error instanceof Error?error.message:"Invalid file");}
  });
  // Do not accept model inventories over browser CustomEvents: they are spoofable.
  // An authenticated, signed host adapter must be implemented before model status is shown.
}
