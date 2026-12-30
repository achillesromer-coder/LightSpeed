import {
  prepareSemanticHandshake,toPublicReviewEnvelope,rankModels,SEMANTIC_SOURCE_CATALOGUE,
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
  const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const explanation=document.createElement("p");explanation.className="muted";
  explanation.textContent="Evidence-weighted context and route suggestions. Local model candidate selection requires a fresh approved host inventory; no model response is fabricated. Your existing command/approval controls remain authoritative.";
  const table=document.createElement("div");table.className="cgx-semantic-results";
  controls.append(analyse,apply,exportButton);
  frame.append(explanation,controls,status,table);panel.append(frame);host.append(panel);
  let plan:SemanticHandshake|null=null;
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
  }
  function resolve(){plan=prepareSemanticHandshake(instruction.value,models,SEMANTIC_SOURCE_CATALOGUE);render();}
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
  // host models are only admitted with an explicit validated event, never via URL/query params.
  panel.addEventListener("cgx:semantic:model-inventory",(event:Event)=>{
    const detail=(event as CustomEvent<{models?:ModelStatus[];hostVerified?:boolean}>).detail;
    if(!detail?.hostVerified||!Array.isArray(detail.models))return;
    models=rankModels(detail.models,["language"]).map(r=>r.model).slice(0,8);
    if(plan)resolve();
  });
}
