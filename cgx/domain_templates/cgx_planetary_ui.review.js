/* Reusable UniSpace planetary inspector: same facet controls shared by Earth and Eco.
   All non-Earth imagery is explicitly procedural, not observed weather or terrain. */
(function(){'use strict';
const F=window.CGXPlanetaryFacet;
const $=id=>document.getElementById(id),get=id=>$(id);if(!F||!$('cgxPlanetBody'))return;
const bsel=$('cgxPlanetBody'), lsel=$('cgxPlanetLayer'),cv=$('cgxPlanetPreview'),stage=$('cgxPlanetStage'),stageCv=$('cgxPlanetStageCanvas');
const status=$('cgxPlanetStatus'),catalogue=$('cgxPlanetCatalog'),coord=$('cgxPlanetCoords'),inpt=$('cgxPlanetSource'),sourceout=$('cgxPlanetSourceStatus');
const DEG=Math.PI/180;let bodyId='earth',lon=16,lat=-10,pan=null,overlayInput=null;
const write=(el,value)=>{el.textContent=String(value)};
try{const saved=localStorage.getItem('cgx.planetary.selected_body');if(F.bodyIds.includes(saved))bodyId=saved;}catch{}
bsel.value=bodyId;
function renderOn(target){
  const ctx=target.getContext('2d',{willReadFrequently:true});
  const W=target.width,H=target.height,midX=W/2,midY=H/2+6,R=Math.min(H*0.37,W*0.29),img=ctx.createImageData(W,H);
  const a=img.data,solar=[-.53,-.40,.76],b=F.body(bodyId);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const p=4*(y*W+x),nx=(x-midX)/R,ny=(midY-y)/R,rr=nx*nx+ny*ny;
    if(rr>1){const v=Math.max(1,Math.round(7+4*(1-y/H)));a[p]=v;a[p+1]=v+4;a[p+2]=v+10;a[p+3]=255;continue;}
    const nz=Math.sqrt(Math.max(0,1-rr)),px=nx,py=ny,pz=nz;
    // Camera-space to body-local approximate orientation; no ephemeris/true frame rotation.
    const theta=lon*DEG,phi=lat*DEG;
    const x1=px*Math.cos(theta)+pz*Math.sin(theta),z1=-px*Math.sin(theta)+pz*Math.cos(theta);
    const y1=py*Math.cos(phi)-z1*Math.sin(phi),z2=py*Math.sin(phi)+z1*Math.cos(phi);
    const L=Math.asin(Math.max(-1,Math.min(1,y1)))/DEG,O=Math.atan2(x1,z2)/DEG;
    const rgb=F.samplePalette(bodyId,L,O);
    const shade=Math.max(.06,Math.min(1, .14+.85*Math.max(0,nx*solar[0]+ny*solar[1]+nz*solar[2])));
    const rim=Math.pow(Math.max(0,1-nz),3),halo=bodyId==='earth'?[7,18,33]:bodyId==='mars'?[25,9,5]:[25,19,13];
    for(let c=0;c<3;c++)a[p+c]=Math.min(255,Math.max(0,Math.round(rgb[c]*shade+halo[c]*rim)));
    a[p+3]=255;
  }
  ctx.putImageData(img,0,0);
  if(bodyId==='saturn'){
    ctx.save();ctx.translate(midX,midY);ctx.rotate(-.24);ctx.strokeStyle='rgba(219,186,127,.46)';ctx.lineWidth=15;
    ctx.beginPath();ctx.ellipse(0,0,R*1.54,R*.36,0,0,2*Math.PI);ctx.stroke();
    ctx.strokeStyle='rgba(233,202,148,.76)';ctx.lineWidth=4;
    ctx.beginPath();ctx.ellipse(0,0,R*1.68,R*.39,0,.03,Math.PI-.03);ctx.stroke();ctx.restore();
  }
  ctx.strokeStyle='rgba(170,213,209,.25)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(midX,midY,R+.5,0,2*Math.PI);ctx.stroke();
  ctx.fillStyle='#e9f1eb';ctx.font='bold 16px system-ui';ctx.fillText(b.label.toUpperCase(),18,25);
  ctx.fillStyle='#a3b7be';ctx.font='11px system-ui';ctx.fillText('PROCEDURAL PREVIEW · NOT OBSERVATIONAL DATA',18,H-18);
  if(overlayInput){
    const p=F.composeMapOverlays(overlayInput,{latitude_deg:lat,longitude_deg:lon});
    ctx.save();ctx.strokeStyle='#ffe09a';ctx.fillStyle='#ffe09a';ctx.lineWidth=1.5;ctx.setLineDash([4,3]);
    for(const layer of p.layers){
      for(const [a,b] of layer.segments){ctx.beginPath();ctx.moveTo(midX+a.x*R,midY-a.y*R);ctx.lineTo(midX+b.x*R,midY-b.y*R);ctx.stroke();}
      for(const a of layer.points){ctx.beginPath();ctx.arc(midX+a.x*R,midY-a.y*R,3,0,2*Math.PI);ctx.fill();}
    }
    ctx.setLineDash([]);ctx.font='10px system-ui';ctx.fillText('USER-SUPPLIED ANGULAR OVERLAY · UNVERIFIED',18,42);ctx.restore();
  }
  // No Earth texture is reused for another body. Original Earth source raster remains in the main globe only.
}
function stageVisibility(){if(!stage)return;const active=$('earthMenuSelect').value==='Planetary facets'&&!$('earthDrawer').hidden;stage.hidden=!(bodyId!=='earth'&&active);
  const blocked=!stage.hidden;document.body.dataset.cgxBodyPreview=blocked?'1':'0';
  if(blocked&&$('play')&&/pause/i.test($('play').textContent))$('play').click();
  for(const id of ['play','back','step','frame','viewMode','timeSlider','earthPlus','earthMinus','earthNorth','earthMapMode']){
    const e=$(id);if(!e)continue;
    if(blocked&&!e.disabled){e.disabled=true;e.dataset.cgxPlanetDisabled='1';}
    if(!blocked&&e.dataset.cgxPlanetDisabled==='1'){e.disabled=false;delete e.dataset.cgxPlanetDisabled;}
  }
}
function renderGlobe(){renderOn(cv);stageVisibility();if(stage&&!stage.hidden&&stageCv)renderOn(stageCv);if($('cgxPlanetStageTitle'))$('cgxPlanetStageTitle').textContent=F.body(bodyId).label.toUpperCase();}
function render(){
 const b=F.body(bodyId),l=F.capability(bodyId,lsel.value),w=F.bodyWorkset(bodyId);
 renderGlobe();
 write(status,l.state+' — '+l.reason);status.dataset.state=l.state;
 write(coord,b.label+' · NAIF '+b.naif_id+' · '+b.frame+' · '+b.kind+' · reference axes '+b.axes_km.map(x=>x.toLocaleString()).join(' / ')+' km · camera '+lat.toFixed(0)+'° / '+lon.toFixed(0)+'°');
 catalogue.replaceChildren();for(const c of w.layers){let row=document.createElement('div');row.className='cgxPlanetCapability';let title=document.createElement('strong');title.textContent=c.layer;let state=document.createElement('span');state.textContent=c.state;row.append(title,state);catalogue.append(row)}
}
bsel.addEventListener('change',()=>{overlayInput=null;write(sourceout,'Overlay cleared on body change');sourceout.dataset.state='HOLD';bodyId=bsel.value;if(!F.bodyIds.includes(bodyId))return;try{localStorage.setItem('cgx.planetary.selected_body',bodyId)}catch{};render()});
lsel.addEventListener('change',render);
cv.addEventListener('pointerdown',e=>{pan={x:e.clientX,y:e.clientY,lon,lat};try{cv.setPointerCapture(e.pointerId)}catch{}});
cv.addEventListener('pointermove',e=>{if(!pan)return;lon=F.wrapLongitude(pan.lon+(e.clientX-pan.x)*.46);lat=Math.min(85,Math.max(-85,pan.lat-(e.clientY-pan.y)*.43));renderGlobe();write(coord,F.body(bodyId).label+' · '+F.body(bodyId).frame+' · camera '+lat.toFixed(0)+'° / '+lon.toFixed(0)+'°')});
cv.addEventListener('pointerup',()=>{pan=null;render()});cv.addEventListener('pointercancel',()=>{pan=null});
$('cgxPlanetReset').addEventListener('click',()=>{lon=16;lat=-10;render()});
inpt.addEventListener('input',()=>{if(overlayInput){overlayInput=null;write(sourceout,'Overlay cleared; recheck edited source');sourceout.dataset.state='HOLD';renderGlobe();}});
$('cgxPlanetCheck').addEventListener('click',()=>{
  overlayInput=null;
  try{
    if(inpt.value.length>131072)throw Error('OVERLAY_BUDGET');
    const val=JSON.parse(inpt.value);
    if(val?.body_id!==bodyId)throw Error('OVERLAY_BODY_OR_FRAME_MISMATCH');
    if(val.schema==='cgx/planetary-overlay-workset/1'){
      const p=F.composeMapOverlays(val,{latitude_deg:lat,longitude_deg:lon});
      overlayInput=val;
      write(sourceout,JSON.stringify({schema:p.schema,body_id:p.body_id,view_epoch_utc:p.view_epoch_utc,review_only:true,layers:p.layers.map(l=>({id:l.id,kind:l.kind,time_state:l.time_state,actual_field_loaded:l.actual_field_loaded,source_rights_approved:l.source_rights_approved}))},null,2));
    }else write(sourceout,JSON.stringify(F.validateFieldEnvelope(val),null,2));
    sourceout.dataset.state='REFERENCED_ONLY';
  }catch(e){overlayInput=null;write(sourceout,'HOLD / REJECTED: '+e.message);sourceout.dataset.state='HOLD'}
  renderGlobe();
});
$('cgxPlanetExport').addEventListener('click',()=>{
  const payload={facet:F.inspectFacet(),plan:F.bodyWorkset(bodyId),camera:{latitude_deg:lat,longitude_deg:lon},export_kind:'LOCAL_REVIEW_WORKSET',timestamp_kind:'UNSET_NO_SOURCE_EPOCH',
    native_registered:false,weather_loaded:false,overlay_review_present:overlayInput!==null,overlay_source_exported:false};
  let a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)+'\n'],{type:'application/json'}));a.href=url;a.download='CGX.planetary.workset.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),250);
});
document.addEventListener('click',()=>queueMicrotask(stageVisibility));
document.addEventListener('change',()=>queueMicrotask(stageVisibility));
render();
window.CGXPlanetaryUI=Object.freeze({selected:()=>bodyId,selectedLayer:()=>lsel.value,report:()=>F.bodyWorkset(bodyId),previewCanvas:()=>cv,refresh:render});
})();
