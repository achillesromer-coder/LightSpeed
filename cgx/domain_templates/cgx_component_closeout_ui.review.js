/* One shared side-panel completion channel. Existing map/UI and native authority stay untouched. */
(function(){'use strict';
const F=window.CGXPlanetaryFacet,C=window.CGXCompletionFacet,doc=document,$=id=>doc.getElementById(id);
if(!F||!C||!$('cgxClosurePanel')||!$('cgxClosureSourceData'))return;
let x;try{x=JSON.parse($('cgxClosureSourceData').textContent);C.validateCrosswalk(x);}catch(e){$('cgxClosureDetail').textContent='SOURCE CROSSWALK HOLD: '+e.message;return;}
let bodyId='earth',review=[],selected=x.facet_bindings[0].facet;const bodyEl=$('cgxClosureBody'),filter=$('cgxClosureFilter');
const current=()=>C.inspect(x,bodyId,F,review);
const source=(tag,text)=>{const el=doc.createElement(tag);el.textContent=text;return el};
function update(){let st=current();let ok=st.facets.filter(z=>z.state==='PORTABLE_REVIEW_TESTED').length,held=st.facets.filter(z=>z.state==='HELD').length,na=st.facets.filter(z=>z.state==='NOT_APPLICABLE').length;
 const contractCount=st.facets.filter(z=>z.state==='CONTRACT_REVIEW').length;const cells=[['Facets',st.facets.length],['Portable tested',ok],['Contract review',contractCount],['Held',held],['N/A',na],['Native accepted',0]];const grid=$('cgxClosureMetrics');grid.replaceChildren();for(const [label,val] of cells){let div=source('div','');div.className='cgxClosureMetric';div.append(source('strong',String(val)),source('span',label));grid.append(div)}
 const rows=st.facets.filter(z=>filter.value==='all'||filter.value==='review'&&z.state==='PORTABLE_REVIEW_TESTED'||filter.value==='held'&&['HELD','CONTRACT_REVIEW','UNIMPLEMENTED'].includes(z.state)||filter.value==='inapplicable'&&z.state==='NOT_APPLICABLE');
 const list=$('cgxClosureFacets');list.replaceChildren();for(const f of rows){let b=source('button','');b.type='button';b.setAttribute('aria-pressed',String(selected===f.facet));b.append(source('span',f.facet),source('span',f.state));b.lastChild.className='cxState';b.addEventListener('click',()=>{selected=f.facet;update()});list.append(b)}
 const f=st.facets.find(z=>z.facet===selected)||st.facets[0];const gate=C.preflight(st,f.facet,'native-admit');
 $('cgxClosureDetail').textContent=[`FACET · ${f.facet}`,`OWNER · ${f.semantic_owner}`,`ENGINE · ${f.kind}`,`EXISTING ROUTE · ${f.existing_route}`,`BODY · ${bodyId.toUpperCase()}`,`LOCAL STATE · ${f.state}`,`DEPENDENCY · ${f.reason}`,`NATIVE GATE · ${gate.state}`,`REQUIRED · ${gate.required.join(', ')}`,`REVIEW NOTES · ${f.local_review_evidence}`,`UNRESOLVED CONFLICTS · ${st.issues.length}`,`NATIVE ACCEPTED · NO`].join('\n');
 $('cgxClosureEvidenceState').textContent=`${review.length} unsigned local note(s); ${st.issues.length} conflict/duplicate warning(s). Nothing uploaded or minted.`;
}
bodyEl.addEventListener('change',()=>{if(!F.bodyIds.includes(bodyEl.value))return;bodyId=bodyEl.value;update()});filter.addEventListener('change',update);
$('cgxClosureRun').addEventListener('click',()=>{try{let read=id=>{const v=Number($(id).value);if(!$(id).value.trim()||!Number.isFinite(v))throw Error('NUMBER_REQUIRED');return v};const a={lat:read('cgxClosureLat'),lon:read('cgxClosureLon')},b={lat:read('cgxClosureLat2'),lon:read('cgxClosureLon2')};let operation=$('cgxClosureAction').value;let v=C.executePortable(F,{action:operation,body_id:bodyId,p:a,q:b,latitude_deg:a.lat,longitude_deg:a.lon,height_km:0});$('cgxClosureResult').textContent=JSON.stringify({state:'PORTABLE_APPROXIMATION_ONLY',operation,result:v},null,2)}catch(e){$('cgxClosureResult').textContent='HOLD: '+e.message}});
$('cgxClosureAdd').addEventListener('click',()=>{try{review=C.appendEvidence(review,x,{facet:selected,source_ref:$('cgxClosureSource').value,digest:$('cgxClosureDigest').value,summary:$('cgxClosureNote').value});update();$('cgxClosureSource').value='';$('cgxClosureDigest').value='';$('cgxClosureNote').value='';}catch(e){$('cgxClosureEvidenceState').textContent='REJECTED: '+e.message}});
$('cgxClosureClear').addEventListener('click',()=>{review=[];update()});
$('cgxClosureExport').addEventListener('click',()=>{let snap=C.exportReview(current());let a=doc.createElement('a');let url=URL.createObjectURL(new Blob([JSON.stringify(snap,null,2)+'\n'],{type:'application/json'}));a.href=url;a.download='CGX.component.closeout.review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500)});
try{const previous=localStorage.getItem('cgx.planetary.selected_body');if(F.bodyIds.includes(previous)){bodyId=previous;bodyEl.value=bodyId}}catch{}
window.CGXCompletionUI=Object.freeze({report:current,selectedFacet:()=>selected,body:()=>bodyId,selectBody:id=>{if(!F.bodyIds.includes(id))throw Error('UNKNOWN_BODY');bodyId=id;bodyEl.value=id;update()},clearReview:()=>{review=[];update()}});update();
})();
