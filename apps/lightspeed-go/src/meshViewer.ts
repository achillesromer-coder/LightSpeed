export type MeshReviewGeometry = {
  schema: string;
  id: string;
  source: string;
  source_sha256: string;
  state: string;
  units: string;
  bounds: { min: number[]; max: number[]; extents: number[] };
  vertices: number[][];
  faces: number[][];
};

type MeshViewerOptions = {
  url: string;
  label: string;
  source: string;
  sourceHash?: string;
  physicalState: string;
  initialMode?: "complete" | "pull" | "slice";
};

const esc = (value: string): string => value
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const cross = (a:number[], b:number[]):number[] => [
  a[1]*b[2]-a[2]*b[1],
  a[2]*b[0]-a[0]*b[2],
  a[0]*b[1]-a[1]*b[0],
];
const sub = (a:number[], b:number[]):number[] => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const length = (a:number[]):number => Math.hypot(a[0],a[1],a[2]) || 1;
const unit = (a:number[]):number[] => { const n=length(a); return [a[0]/n,a[1]/n,a[2]/n]; };
const dot = (a:number[],b:number[]):number => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const clamp=(v:number,lo=0,hi=1):number=>Math.max(lo,Math.min(hi,v));

const rotate=(p:number[],elev:number,azim:number):number[]=>{
  const e=elev*Math.PI/180,a=azim*Math.PI/180;
  const x=p[0]*Math.cos(a)-p[1]*Math.sin(a);
  const y=p[0]*Math.sin(a)+p[1]*Math.cos(a);
  const z=p[2];
  return [x,y*Math.cos(e)-z*Math.sin(e),y*Math.sin(e)+z*Math.cos(e)];
};

const mix=(a:number[],b:number[],t:number):number[] => a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const cssRgb=(v:number[]):string => `rgb(${v[0]},${v[1]},${v[2]})`;

/** Reversible display-only zoning of source triangles; never physical part identity. */
export const meshFaceProjection = (
  mesh:MeshReviewGeometry,
  triangle:number[],
  sliceDepth:number,
):{normalizedZ:number;sector:number;visible:boolean}=>{
  const low=mesh.bounds.min[2],span=Math.max(mesh.bounds.max[2]-low,1e-9);
  const normalizedZ=clamp(((mesh.vertices[triangle[0]][2]+mesh.vertices[triangle[1]][2]+mesh.vertices[triangle[2]][2])/3-low)/span);
  return {normalizedZ,sector:Math.min(3,Math.floor(normalizedZ*4)),visible:normalizedZ<=clamp(sliceDepth)};
};

const renderMesh = (
  canvas: HTMLCanvasElement,
  mesh: MeshReviewGeometry,
  state: { elev:number; azim:number; zoom:number; mode:"complete"|"pull"|"slice"; slice:number; gap:number; lens:"solid"|"wireframe"|"xray" },
): void => {
  const ctx=canvas.getContext("2d");
  if(!ctx) return;
  const dpr=Math.min(window.devicePixelRatio || 1,2);
  const cssW=Math.max(canvas.clientWidth,320), cssH=Math.max(canvas.clientHeight,320);
  const pxW=Math.round(cssW*dpr),pxH=Math.round(cssH*dpr);
  if(canvas.width!==pxW || canvas.height!==pxH){canvas.width=pxW;canvas.height=pxH;}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const w=cssW,h=cssH;
  ctx.clearRect(0,0,w,h);

  const grad=ctx.createRadialGradient(w*.58,h*.42,20,w*.55,h*.45,Math.max(w,h)*.75);
  grad.addColorStop(0,"#173033");grad.addColorStop(.55,"#0c191b");grad.addColorStop(1,"#050a0b");
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle="rgba(41,64,67,.25)";ctx.lineWidth=1;
  const grid=48;
  for(let x=0;x<w;x+=grid){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
  for(let y=0;y<h;y+=grid){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}

  const rv=mesh.vertices.map((p)=>rotate(p,state.elev,state.azim));
  let minx=Infinity,maxx=-Infinity,miny=Infinity,maxy=-Infinity,minz=Infinity,maxz=-Infinity;
  for(const p of rv){minx=Math.min(minx,p[0]);maxx=Math.max(maxx,p[0]);miny=Math.min(miny,p[1]);maxy=Math.max(maxy,p[1]);minz=Math.min(minz,p[2]);maxz=Math.max(maxz,p[2]);}
  const dx=Math.max(maxx-minx,1e-9),dy=Math.max(maxy-miny,1e-9),dz=Math.max(maxz-minz,1e-9);
  const scale=Math.min((w*.78)/dx,(h*.72)/dy)*state.zoom;
  const cx=w*.53,cy=h*.53,cam=Math.max(dx,dy,dz)*7.5;
  const pts=rv.map((p)=>{
    const z=p[2]-(minz+maxz)/2;
    const persp=cam/(cam-z);
    return [cx+(p[0]-(minx+maxx)/2)*scale*persp,cy-(p[1]-(miny+maxy)/2)*scale*persp,p[2]];
  });

  const key=unit([-0.45,-0.35,0.82]),fill=unit([0.6,-0.2,0.5]),rim=unit([0.25,0.8,0.5]);
  const faces=mesh.faces.map((t)=>{
    const A=rv[t[0]],B=rv[t[1]],C=rv[t[2]];
    const n=unit(cross(sub(B,A),sub(C,A)));
    const z=(A[2]+B[2]+C[2])/3;
    let intensity=.16+.58*Math.abs(dot(n,key))+.16*Math.abs(dot(n,fill))+.1*Math.abs(dot(n,rim));
    const projection=meshFaceProjection(mesh,t,state.slice);
    return {t,z,intensity:clamp(intensity,.12,1),...projection};
  }).filter((face)=>state.mode!=="slice" || face.visible).sort((a,b)=>a.z-b.z);

  ctx.save();
  ctx.shadowColor="rgba(0,0,0,.4)";ctx.shadowBlur=24;
  ctx.fillStyle="rgba(0,0,0,.3)";
  ctx.beginPath();ctx.ellipse(cx,h*.82,Math.min(w*.27,380)*state.zoom,Math.max(20,h*.035)*state.zoom,0,0,Math.PI*2);ctx.fill();
  ctx.restore();

  const dark=[17,38,41],light=[92,222,214],gold=[200,164,88];
  const step=Math.max(1,Math.ceil(faces.length/9000));
  for(let i=0;i<faces.length;i+=step){
    const {t,intensity,sector}=faces[i],A=pts[t[0]],B=pts[t[1]],C=pts[t[2]];
    // Pull is a reversible *visual* four-band geometry projection, not native component segmentation.
    const displacement=state.mode==="pull" ? (sector-1.5)*state.gap*h*.18 : 0;
    let color=mix(dark,light,intensity);
    if(intensity>.82) color=mix(color,gold,.12);
    ctx.beginPath();ctx.moveTo(A[0],A[1]+displacement);ctx.lineTo(B[0],B[1]+displacement);ctx.lineTo(C[0],C[1]+displacement);ctx.closePath();
    if(state.lens==="solid") {ctx.fillStyle=cssRgb(color);ctx.fill();}
    if(state.lens==="xray"){ctx.fillStyle="rgba(120,188,240,.085)";ctx.fill();}
    ctx.strokeStyle=state.lens==="wireframe"?"rgba(169,220,255,.78)":state.lens==="xray"?"rgba(172,162,245,.34)":"rgba(120,227,221,.15)";
    ctx.lineWidth=state.lens==="wireframe"?.9:.55;ctx.stroke();
  }

  ctx.fillStyle="#aab9b8";ctx.font="12px ui-monospace, SFMono-Regular, Consolas, monospace";
  ctx.fillText(`${state.mode.toUpperCase()} · ${state.lens.toUpperCase()} · az ${state.azim.toFixed(0)}° · el ${state.elev.toFixed(0)}° · zoom ${state.zoom.toFixed(2)}×`,16,h-18);
};

const modalMarkup=():string=>`
  <div class="mesh-viewer-dialog" role="dialog" aria-modal="true" aria-label="Interactive source mesh review">
    <div class="mesh-viewer-head">
      <div><p class="eyebrow">source-hashed interactive geometry</p><h3 data-mesh-title>Object</h3></div>
      <button type="button" class="mesh-viewer-close" aria-label="Close interactive mesh">×</button>
    </div>
    <div class="mesh-viewer-projections" role="group" aria-label="Geometry projections" style="display:flex;gap:.5rem;flex-wrap:wrap;padding:.5rem 1rem;align-items:center">
      <button type="button" data-mesh-mode="complete" aria-pressed="true">⬡ Complete</button>
      <button type="button" data-mesh-mode="pull" aria-pressed="false">▱ Pull</button>
      <button type="button" data-mesh-mode="slice" aria-pressed="false">◫ Slice</button>
      <label>Slice depth <input data-mesh-slice type="range" min="0" max="100" value="50" disabled></label>
      <label>Pull gap <input data-mesh-gap type="range" min="0" max="100" value="55" disabled></label>
    </div>
    <div role="group" aria-label="Mesh render lens" style="display:flex;gap:.5rem;padding:.3rem 1rem;flex-wrap:wrap">
      <button type="button" data-mesh-lens="solid" aria-pressed="true">Shaded</button>
      <button type="button" data-mesh-lens="wireframe" aria-pressed="false">Wireframe</button>
      <button type="button" data-mesh-lens="xray" aria-pressed="false">X-ray</button>
      <small>Rendering lens, not verified material composition</small>
    </div>
    <div class="mesh-viewer-canvas-wrap"><canvas class="mesh-viewer-canvas"></canvas></div>
    <div class="mesh-viewer-foot">
      <div><strong data-mesh-state>REVIEW ONLY</strong><small data-mesh-source></small><small data-mesh-hash></small></div>
      <div class="mesh-viewer-help">Drag to orbit · wheel to zoom · double-click to reset · Pull separates four Z bands; Slice culls triangles by centroid (review only, not CAD sectioning).</div>
    </div>
  </div>`;

let modal:HTMLElement | null=null;
let abort:AbortController | null=null;

const ensureModal=():HTMLElement=>{
  if(modal) return modal;
  modal=document.createElement("div");
  modal.className="mesh-viewer-modal";
  modal.hidden=true;
  modal.innerHTML=modalMarkup();
  document.body.append(modal);
  const close=():void=>{ if(!modal) return; modal.hidden=true; abort?.abort(); abort=null; document.body.classList.remove("mesh-viewer-open"); };
  modal.querySelector(".mesh-viewer-close")?.addEventListener("click",close);
  modal.addEventListener("click",(event)=>{if(event.target===modal) close();});
  window.addEventListener("keydown",(event)=>{if(event.key==="Escape" && modal && !modal.hidden) close();});
  return modal;
};

export const openMeshViewer=async(options:MeshViewerOptions):Promise<void>=>{
  const host=ensureModal();
  abort?.abort();const controller=new AbortController();abort=controller;
  host.hidden=false;document.body.classList.add("mesh-viewer-open");
  const title=host.querySelector<HTMLElement>("[data-mesh-title]");
  const stateEl=host.querySelector<HTMLElement>("[data-mesh-state]");
  const source=host.querySelector<HTMLElement>("[data-mesh-source]");
  const hash=host.querySelector<HTMLElement>("[data-mesh-hash]");
  const canvas=host.querySelector<HTMLCanvasElement>(".mesh-viewer-canvas");
  if(!canvas) return;
  if(title) title.textContent=options.label;
  if(stateEl) stateEl.textContent=options.physicalState;
  if(source) source.textContent=options.source;
  if(hash) hash.textContent=options.sourceHash ? `source SHA-256 ${options.sourceHash}` : "source hash in mesh payload";
  const ctx=canvas.getContext("2d");if(ctx){ctx.fillStyle="#071011";ctx.fillRect(0,0,canvas.width,canvas.height);}

  let mesh:MeshReviewGeometry;
  try{
    const response=await fetch(options.url,{cache:"no-store",signal:controller.signal});
    if(!response.ok) throw new Error(`mesh payload HTTP ${response.status}`);
    mesh=await response.json() as MeshReviewGeometry;
  }catch(error){
    if((error as Error).name==="AbortError") return;
    if(ctx){ctx.fillStyle="#e27e7e";ctx.font="16px sans-serif";ctx.fillText("Interactive mesh unavailable.",20,36);}
    return;
  }

  const state:{ elev:number;azim:number;zoom:number;mode:"complete"|"pull"|"slice";slice:number;gap:number;lens:"solid"|"wireframe"|"xray" }={elev:22,azim:-38,zoom:1,mode:options.initialMode || "complete",slice:.5,gap:.55,lens:"solid"};
  let dragging=false,lastX=0,lastY=0,frame=0;
  const draw=():void=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>renderMesh(canvas,mesh,state));};
  const buttons=[...host.querySelectorAll<HTMLButtonElement>("[data-mesh-mode]")];
  const lenses=[...host.querySelectorAll<HTMLButtonElement>("[data-mesh-lens]")];
  const sliceInput=host.querySelector<HTMLInputElement>("[data-mesh-slice]");
  const gapInput=host.querySelector<HTMLInputElement>("[data-mesh-gap]");
  const syncModes=():void=>{
    buttons.forEach((button)=>button.setAttribute("aria-pressed",String(button.dataset.meshMode===state.mode)));
    lenses.forEach((button)=>button.setAttribute("aria-pressed",String(button.dataset.meshLens===state.lens)));
    if(sliceInput) sliceInput.disabled=state.mode!=="slice";
    if(gapInput) gapInput.disabled=state.mode!=="pull";
    draw();
  };
  buttons.forEach((button)=>button.addEventListener("click",()=>{
    const next=button.dataset.meshMode;
    if(next==="complete" || next==="pull" || next==="slice"){state.mode=next;syncModes();}
  },{signal:controller.signal}));
  lenses.forEach(button=>button.addEventListener("click",()=>{const choice=button.dataset.meshLens;
    if(choice==="solid"||choice==="wireframe"||choice==="xray"){state.lens=choice;syncModes();}
  },{signal:controller.signal}));
  sliceInput?.addEventListener("input",()=>{state.slice=Number(sliceInput.value)/100;draw();},{signal:controller.signal});
  gapInput?.addEventListener("input",()=>{state.gap=Number(gapInput.value)/100;draw();},{signal:controller.signal});
  syncModes();
  const reset=():void=>{state.elev=22;state.azim=-38;state.zoom=1;state.mode="complete";state.slice=.5;state.gap=.55;state.lens="solid";if(sliceInput)sliceInput.value="50";if(gapInput)gapInput.value="55";syncModes();};
  const onDown=(event:PointerEvent):void=>{dragging=true;lastX=event.clientX;lastY=event.clientY;canvas.setPointerCapture(event.pointerId);};
  const onMove=(event:PointerEvent):void=>{
    if(!dragging) return;
    const dx=event.clientX-lastX,dy=event.clientY-lastY;lastX=event.clientX;lastY=event.clientY;
    state.azim+=dx*.35;state.elev=Math.max(-85,Math.min(85,state.elev+dy*.28));draw();
  };
  const onUp=():void=>{dragging=false;};
  const onWheel=(event:WheelEvent):void=>{event.preventDefault();state.zoom=Math.max(.35,Math.min(4,state.zoom*Math.exp(-event.deltaY*.001)));draw();};
  canvas.onpointerdown=onDown;canvas.onpointermove=onMove;canvas.onpointerup=onUp;canvas.onpointercancel=onUp;canvas.onwheel=onWheel;canvas.ondblclick=reset;
  new ResizeObserver(draw).observe(canvas);
  draw();
};

export const meshViewerButtonMarkup=(options:MeshViewerOptions):string=>`
  <button type="button" class="button-secondary mesh-viewer-trigger"
    data-mesh-url="${esc(options.url)}"
    data-mesh-label="${esc(options.label)}"
    data-mesh-source="${esc(options.source)}"
    data-mesh-hash="${esc(options.sourceHash || "")}"
    data-mesh-state="${esc(options.physicalState)}">Interactive 3D</button>`;

export const bindMeshViewerTriggers=(root:HTMLElement):void=>{
  root.querySelectorAll<HTMLButtonElement>(".mesh-viewer-trigger").forEach((button)=>{
    button.addEventListener("click",()=>void openMeshViewer({
      url:button.dataset.meshUrl || "",
      label:button.dataset.meshLabel || "Object",
      source:button.dataset.meshSource || "",
      sourceHash:button.dataset.meshHash || "",
      physicalState:button.dataset.meshState || "REVIEW ONLY",
    }));
  });
};
