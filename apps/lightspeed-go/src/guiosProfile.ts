export type GuiosMaterial = "aurora" | "smoke" | "crystal" | "amber";
export type GuiosProfile = {
  schema:"cgx.guios.profile.v1";
  material:GuiosMaterial;
  glassOpacity:number;
  glassBlur:number;
  background:boolean;
  compact:boolean;
  snap:number;
};
export const DEFAULT_GUIOS_PROFILE:GuiosProfile = {
  schema:"cgx.guios.profile.v1",material:"aurora",glassOpacity:0.67,
  glassBlur:22,background:true,compact:true,snap:12,
};
const KEY="cgx.guios.profile.v1";
const WINDOWS_KEY="cgx.guios.windows.v1";
const clamp=(v:number,lo:number,hi:number)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):lo;
export function normalizeGuiosProfile(data:unknown):GuiosProfile {
  if(!data || typeof data!=="object")return {...DEFAULT_GUIOS_PROFILE};
  const v=data as Partial<GuiosProfile>;
  return {
    schema:"cgx.guios.profile.v1",
    material:["aurora","smoke","crystal","amber"].includes(String(v.material)) ? v.material as GuiosMaterial : "aurora",
    glassOpacity:clamp(Number(v.glassOpacity),.3,.95),
    glassBlur:clamp(Number(v.glassBlur),0,48),
    background:typeof v.background==="boolean"?v.background:true,
    compact:typeof v.compact==="boolean"?v.compact:true,
    snap:[0,12,24,48].includes(Number(v.snap))?Number(v.snap):12,
  };
}
export function mountGuiosProfile(host:HTMLElement):void {
  const root=document.documentElement;
  let state:GuiosProfile=DEFAULT_GUIOS_PROFILE;
  try {state=normalizeGuiosProfile(JSON.parse(localStorage.getItem(KEY)||"null"));}catch {state={...DEFAULT_GUIOS_PROFILE};}
  const panel=document.createElement("details");
  panel.className="cgx-guios-profile";
  panel.innerHTML=`<summary>◈ GUIOS · Appearance & windows</summary>
    <div class="cgx-guios-profile-grid">
      <label>Material <select data-guios="material"><option value="aurora">Aurora glass</option><option value="smoke">Smoke</option><option value="crystal">Crystal</option><option value="amber">Amber</option></select></label>
      <label>Glass opacity <input data-guios="glassOpacity" type="range" min=".3" max=".95" step=".05"></label>
      <label>Blur <input data-guios="glassBlur" type="range" min="0" max="48" step="2"></label>
      <label>Snap grid <select data-guios="snap"><option value="0">Free</option><option value="12">12 px</option><option value="24">24 px</option><option value="48">48 px</option></select></label>
      <label><input data-guios="background" type="checkbox"> Aurora backdrop</label>
      <label><input data-guios="compact" type="checkbox"> Folded navigation</label>
    </div><div class="cgx-guios-profile-actions">
      <button type="button" data-guios-export>Export profile</button>
      <button type="button" data-guios-import>Import profile</button>
      <input type="file" accept="application/json,.json" data-guios-file hidden>
      <button type="button" data-guios-reset>Reset appearance</button>
      <button type="button" data-guios-dock>Dock all windows</button>
    </div>
    <p class="muted">Appearance and window positions remain in this browser. Profile settings do not grant node authority.</p>`;
  const shell=host.querySelector<HTMLElement>(".shell") || host;
  const nav=shell.querySelector<HTMLElement>("nav.tabs");
  if(nav)nav.before(panel);else shell.prepend(panel);
  const viewSelect=document.createElement("select");
  viewSelect.className="cgx-guios-view-select";
  viewSelect.setAttribute("aria-label","Switch operating facet");
  const viewButtons=Array.from(shell.querySelectorAll<HTMLButtonElement>("nav.tabs button[data-view]"));
  viewButtons.forEach(button=>{const option=document.createElement("option");option.value=button.dataset.view || "";
    option.textContent=button.textContent || option.value;viewSelect.append(option);});
  const picker=document.createElement("label");picker.className="cgx-guios-view-picker";
  const pickerLabel=document.createElement("span");pickerLabel.textContent="Operating facet";picker.append(pickerLabel,viewSelect);
  if(nav)nav.before(picker);else shell.prepend(picker);
  viewSelect.addEventListener("change",()=>viewButtons.find(button=>button.dataset.view===viewSelect.value)?.click());
  viewButtons.forEach(button=>button.addEventListener("click",()=>{viewSelect.value=button.dataset.view || "command";}));
  viewSelect.value=viewButtons.find(button=>button.classList.contains("active"))?.dataset.view || "command";
  // Existing handler-bearing nodes are moved, not cloned. Rail and dock merely dispatch existing UI events.
  const rail=document.createElement("nav");rail.className="cgx-guios-rail";
  rail.setAttribute("aria-label","CGX operating facets");
  const icons:Record<string,string>={command:"⌂",activity:"◷",objects:"⬡",filespace:"▱",system:"⚙",sources:"☷"};
  for(const button of viewButtons){
    const launch=document.createElement("button");launch.type="button";
    const view=button.dataset.view || "command";
    launch.textContent=icons[view] || "◇";launch.title=button.textContent || view;
    launch.setAttribute("aria-label","Open "+(button.textContent || view));
    launch.dataset.guiosRail=view;
    launch.addEventListener("click",()=>button.click());rail.append(launch);
  }
  shell.prepend(rail);
  const syncRail=()=>{
    const active=viewButtons.find(button=>button.classList.contains("active"))?.dataset.view || "command";
    viewSelect.value=active;
    rail.querySelectorAll<HTMLButtonElement>("button").forEach(b=>b.setAttribute("aria-current",b.dataset.guiosRail===active?"page":"false"));
  };
  // Tab handlers are installed by the existing main.ts after this call; defer reading the resulting active state.
  viewButtons.forEach(button=>button.addEventListener("click",()=>queueMicrotask(syncRail)));
  syncRail();
  const commandPanel=shell.querySelector<HTMLElement>(".command-panel");
  if(commandPanel){
    const dock=document.createElement("details");dock.className="cgx-guios-composer";
    const summary=document.createElement("summary");
    summary.innerHTML='<span class="cgx-composer-symbol">✧</span><strong>Achilles · Compose / operate</strong><span class="cgx-composer-hint">Open verified command controls</span>';
    dock.append(summary);
    dock.append(commandPanel); // exact original form; event ownership stays with existing main.ts
    shell.append(dock);
    try{dock.open=localStorage.getItem("cgx.guios.composer.open")==="true";}catch{}
    dock.addEventListener("toggle",()=>{try{localStorage.setItem("cgx.guios.composer.open",String(dock.open));}catch{}});
  }

  const control=(name:keyof GuiosProfile)=>panel.querySelector<HTMLInputElement|HTMLSelectElement>(`[data-guios="${name}"]`);
  const apply=()=>{
    root.dataset.guiosMaterial=state.material;
    root.dataset.guiosBackdrop=state.background?"on":"off";
    root.dataset.guiosCompact=state.compact?"on":"off";
    root.style.setProperty("--cgx-glass-opacity",String(state.glassOpacity));
    root.style.setProperty("--cgx-glass-blur",state.glassBlur+"px");
    root.style.setProperty("--cgx-snap",String(state.snap));
    for(const name of ["material","glassOpacity","glassBlur","background","compact","snap"] as const){
      const input=control(name);if(!input)continue;
      if(input instanceof HTMLInputElement && input.type==="checkbox")input.checked=Boolean(state[name]);
      else input.value=String(state[name]);
    }
    try{localStorage.setItem(KEY,JSON.stringify(state));}catch{ /* incognito/denied storage */ }
  };
  for(const name of ["material","glassOpacity","glassBlur","background","compact","snap"] as const){
    control(name)?.addEventListener("input",()=>{
      const input=control(name);if(!input)return;
      const raw=input instanceof HTMLInputElement&&input.type==="checkbox"?input.checked:input.value;
      state=normalizeGuiosProfile({...state,[name]:raw});apply();
    });
  }
  const exportJson=(name:string,contents:unknown)=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(contents,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1200);
  };
  panel.querySelector("[data-guios-export]")?.addEventListener("click",()=>exportJson("cgx-guios-profile.json",state));
  const file=panel.querySelector<HTMLInputElement>("[data-guios-file]");
  panel.querySelector("[data-guios-import]")?.addEventListener("click",()=>file?.click());
  file?.addEventListener("change",async()=>{
    const source=file.files?.[0];if(!source)return;
    if(source.size>65536){file.value="";return;}
    try{state=normalizeGuiosProfile(JSON.parse(await source.text()));apply();}catch{ /* invalid untrusted profile */ }
    file.value="";
  });
  panel.querySelector("[data-guios-reset]")?.addEventListener("click",()=>{state={...DEFAULT_GUIOS_PROFILE};apply();});
  panel.querySelector("[data-guios-dock]")?.addEventListener("click",()=>{
    document.querySelectorAll<HTMLElement>(".cgx-window-floating").forEach(el=>dock(el));
    try{localStorage.removeItem(WINDOWS_KEY);}catch{}
  });
  apply();
  // Use one existing section at a time; opening never clones it or its bindings.
  let windows:Record<string,{x:number;y:number;width:number;height:number}>={};
  try{windows=JSON.parse(localStorage.getItem(WINDOWS_KEY)||"{}");}catch{}
  const persist=()=>{try{localStorage.setItem(WINDOWS_KEY,JSON.stringify(windows));}catch{}};
  const dock=(target:HTMLElement)=>{
    target.classList.remove("cgx-window-floating");
    target.style.removeProperty("left");target.style.removeProperty("top");
    target.style.removeProperty("width");target.style.removeProperty("height");
    const key=target.dataset.guiosWindow;if(key)delete windows[key];
    persist();
    target.querySelector<HTMLButtonElement>("[data-guios-pop]")?.setAttribute("aria-pressed","false");
  };
  const float=(target:HTMLElement)=>{
    const key=target.dataset.guiosWindow;if(!key)return;
    const rect=target.getBoundingClientRect(),saved=windows[key];
    target.classList.add("cgx-window-floating");
    target.style.width=(saved?.width||Math.min(540,Math.max(340,rect.width)))+"px";
    target.style.height=(saved?.height||Math.min(600,Math.max(320,rect.height)))+"px";
    target.style.left=clamp(saved?.x ?? innerWidth-580,4,Math.max(4,innerWidth-140))+"px";
    target.style.top=clamp(saved?.y ?? 120,4,Math.max(4,innerHeight-90))+"px";
    target.querySelector<HTMLButtonElement>("[data-guios-pop]")?.setAttribute("aria-pressed","true");
  };
  const sections=Array.from(shell.querySelectorAll<HTMLElement>(".view .panel"));
  sections.forEach((section,index)=>{
    const head=section.querySelector<HTMLElement>(".panel-head");
    if(!head)return;
    const key="panel-"+index;section.dataset.guiosWindow=key;
    const pop=document.createElement("button");pop.type="button";pop.dataset.guiosPop="";
    pop.className="cgx-guios-window-toggle";pop.textContent="↗ Window";
    pop.setAttribute("aria-label","Float or dock this existing panel");
    pop.setAttribute("aria-pressed","false");
    head.append(pop);
    pop.addEventListener("click",()=>{if(section.classList.contains("cgx-window-floating"))dock(section);else float(section);});
    head.addEventListener("pointerdown",ev=>{
      if(!section.classList.contains("cgx-window-floating") || (ev.target as HTMLElement).closest("button,select,input,a"))return;
      if(ev.button!==0)return;
      const originX=ev.clientX,originY=ev.clientY;
      const first=section.getBoundingClientRect();
      head.setPointerCapture(ev.pointerId);
      const move=(e:PointerEvent)=>{
        const snap=state.snap;const q=(n:number)=>snap?Math.round(n/snap)*snap:n;
        const x=q(clamp(first.left+e.clientX-originX,0,Math.max(0,innerWidth-100)));
        const y=q(clamp(first.top+e.clientY-originY,0,Math.max(0,innerHeight-60)));
        section.style.left=x+"px";section.style.top=y+"px";
      };
      const end=()=>{head.removeEventListener("pointermove",move);head.removeEventListener("pointerup",end);
        const r=section.getBoundingClientRect();windows[key]={x:r.left,y:r.top,width:r.width,height:r.height};persist();};
      head.addEventListener("pointermove",move);head.addEventListener("pointerup",end,{once:true});
    });
    if(windows[key])float(section);
  });
}
