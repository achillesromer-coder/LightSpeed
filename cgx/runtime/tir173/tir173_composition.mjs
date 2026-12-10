import {validateDictionary,normaliseRole,makeCapsule,projectLenses,encodeBinaryTransport,decodeBinaryTransport,TIRError} from './tir173_core.mjs';
const must=(c,code)=>{if(!c)throw new TIRError(code);};
/** The same semantic node is projected at different scales; unknown detail is not imputed. */
export function buildSparseGraph(dictionary,{objects=[],edges=[]}={}) {
  validateDictionary(dictionary);must(Array.isArray(objects)&&objects.length<=173&&Array.isArray(edges)&&edges.length<=2048,'GRAPH_BOUNDS');
  const nodes=new Map(), paths=new Set();
  for(const c of objects){projectLenses(dictionary,c);must(!nodes.has(c.object_ref),'DUPLICATE_OBJECT_ID');
   const p=c.local_path.join('/');must(!paths.has(p),'DUPLICATE_LOCAL_ADDRESS');paths.add(p);nodes.set(c.object_ref,c);}
  const rels=[];
  for(const e of edges){must(e&&['part_of','adjacent_to','interacts_with','derived_from','references','mirrors','supports','contradicts'].includes(e.predicate),'RELATION_NOT_REGISTERED');must(nodes.has(e.from)&&nodes.has(e.to),'DANGLING_GRAPH_EDGE');must(e.from!==e.to,'SELF_EDGE_NOT_AUTHORIZED');rels.push({...e});}
  // Containment must be acyclic; cross-relations may be recursive.
  const contain=rels.filter(e=>e.predicate==='part_of');
  const next=new Map();for(const e of contain) {const arr=next.get(e.from)||[];arr.push(e.to);next.set(e.from,arr);}
  const visit=(id,stack=new Set(),done=new Set())=>{if(stack.has(id))throw new TIRError('CONTAINMENT_CYCLE');if(done.has(id))return;stack.add(id);for(const child of next.get(id)||[])visit(child,stack,done);stack.delete(id);done.add(id);};
  const done=new Set();for(const id of nodes.keys())visit(id,new Set(),done);
  return {schema:'cgx.tir173.graph/0.2',nodes:[...nodes.values()],edges:rels,
   projection:'REVIEW_ONLY',source_dictionary_sha256:dictionary.source_sha256,automatic_execution:false};
}
export function dualScale(graph,objectRef,{coarse='summary',fine='evidence'}={}) {
 const n=graph.nodes.find(o=>o.object_ref===objectRef);must(n,'OBJECT_NOT_IN_GRAPH');
 const coarseVal=n.scale_lenses.coarse,fineVal=n.scale_lenses.fine;
 return {object_ref:objectRef,coarse:{lens:coarse,status:coarseVal?.status||'NO_DATA',value:coarseVal?.value??null},
 fine:{lens:fine,status:fineVal?.status||'NO_DATA',value:fineVal?.status==='HYDRATED'?fineVal.value:null},
 gap:{missing_detail:fineVal?.status!=='HYDRATED',inference_requires_source:true},
 identity_preserved:true};
}
/** Adapts existing Neo review AST. Does not reinterpret trinary UI strings as geometric identities. */
export function bridgeNeoPlan(dictionary,plan){
 validateDictionary(dictionary);must(plan?.schema==='cgx.geometry.ast/0.1'&&plan.effects_performed===false&&plan.authority_transfer===false&&plan.status==='DRY_RUN_REVIEW_ONLY','NEO_PLAN_AUTHORITY');
 const shape=plan.slot??plan.left;must(typeof shape==='string','NEO_PLAN_NO_ROLE');const slot=normaliseRole(shape);
 const node=makeCapsule(dictionary,{path:[slot],shape:slot,label:dictionary.roles[slot-1].name,object_ref:`review:neo:${slot}`,source_ref:'review:source',frame:'local',unit:'m',magnitude:1,
   state:{basis:'review:orientation',trit:0,validity:'UNRESOLVED'},fine:{level:1,status:'UNRESOLVED'},coarse:{level:0,status:'REFERENCE_ONLY'}});
 return {schema:'cgx.tir173.bridge/0.2',legacy_schema:plan.schema,legacy_kind:plan.kind,capsule:node,
  source_dictionary_sha256:dictionary.source_sha256,promotion_allowed:false,source_hydrated:false};
}
export function compileShapeRecipe(dictionary,command) {
 validateDictionary(dictionary);must(typeof command==='string'&&command.length<200,'RECIPE_BOUNDS');
 const s=command.trim();let m=/^shape\s+(T173:\d{3})(?:\s+at\s+([1-8]))?$/i.exec(s);
 if(m){let i=normaliseRole(m[1]);return {schema:'cgx.tir173.recipe/0.2',operator:'select',shape_role:i,depth:Number(m[2]||1),state:'PLAN_ONLY',native_execution:false};}
 m=/^compose\s+(T173:\d{3})\s+(part_of|adjacent_to|interacts_with|mirrors|references)\s+(T173:\d{3})(?:\s+at\s+([1-8]))?$/i.exec(s);
 if(m){let left=normaliseRole(m[1]),right=normaliseRole(m[3]);return {schema:'cgx.tir173.recipe/0.2',operator:'compose',left_shape_role:left,right_shape_role:right,typed_relation:m[2],same_role_instances:left===right,depth:Number(m[4]||1),state:'PLAN_ONLY',native_execution:false,source_data_required:true};}
 throw new TIRError('NO_TYPED_RECIPE_MATCH');
}
export function projectSynchronized(dictionary,capsule,graph=null){const r=projectLenses(dictionary,capsule);if(graph)r.human.relation_count=graph.edges.length;const bytes=encodeBinaryTransport(capsule);
 const restored=decodeBinaryTransport(bytes);must(JSON.stringify(restored)===JSON.stringify(capsule),'ROUNDTRIP_FAILED');
 return {...r,transport:{bytes:bytes.length,hex_prefix:Array.from(bytes.slice(0,48),b=>b.toString(16).padStart(2,'0')).join(''),exact_roundtrip:true}};
}
// Sparse internal locus metadata. No source access or geometric containment proof.
export function resolveInternalLoci(dictionary,capsule,loci=[]){
 projectLenses(dictionary,capsule);
 must(Array.isArray(loci)&&loci.length<=173,'LOCUS_BOUNDS');
 const seen=new Set();
 const entries=loci.map(l=>{
  must(l&&Number.isInteger(l.slot)&&l.slot>=1&&l.slot<=173&&!seen.has(l.slot),'LOCUS_SLOT');
  seen.add(l.slot);
  must(Number.isInteger(l.dimension)&&l.dimension>=0&&l.dimension<=32,'LOCUS_DIMENSION');
  must(['UNALLOCATED','UNRESOLVED','RESERVED','REFERENCE_ONLY'].includes(l.state),'LOCUS_STATE');
  must(l.semantic_slots===undefined||Array.isArray(l.semantic_slots)&&l.semantic_slots.length<=173&&l.semantic_slots.every(s=>Number.isInteger(s)&&s>=1&&s<=173),'SEMANTIC_SLOT');
  return {slot:l.slot,dimension:l.dimension,state:l.state,semantic_slots:[...new Set(l.semantic_slots||[])].sort((a,b)=>a-b)};
 });
 return {schema:'cgx.tir173.internal-loci-review/0.1',object_ref:capsule.object_ref,shape_role:capsule.shape_role,local_path:[...capsule.local_path],domain_sentinel:174,null_slot:0,loci:entries.sort((a,b)=>a.slot-b.slot),containment_verified:false,source_hydrated:false,native_admitted:false,execution_performed:false};
}

// Validate axis-aligned review cells in a common coordinate frame, not archetype meshes.
export function validateInternalCells(dictionary,capsule,{bounds,cells=[]}={}){
 projectLenses(dictionary,capsule);
 const valid=b=>Array.isArray(b)&&b.length===3&&b.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]<p[1]);
 must(valid(bounds),'CELL_BOUNDS');
 let count=0;
 function walk(parent,children,path,depth){
  must(Array.isArray(children)&&children.length<=173&&depth<=8,'CELL_DEPTH_OR_COUNT');
  const seen=new Set(),out=[];
  for(const c of children){
   must(++count<=4096,'CELL_BUDGET');
   must(c&&Number.isInteger(c.slot)&&c.slot>=1&&c.slot<=173&&!seen.has(c.slot),'CELL_SLOT');
   seen.add(c.slot);
   must(valid(c.bounds)&&c.bounds.every((p,i)=>p[0]>=parent[i][0]&&p[1]<=parent[i][1]),'CELL_OUTSIDE_PARENT');
   must(!out.some(o=>o.bounds.every((p,i)=>Math.max(p[0],c.bounds[i][0])<Math.min(p[1],c.bounds[i][1]))),'CELL_OVERLAP');
   const address=[...path,c.slot];must(address.length<=8,'CELL_ADDRESS_DEPTH');
   out.push({slot:c.slot,address,bounds:structuredClone(c.bounds),children:c.children===undefined?[]:walk(c.bounds,c.children,address,depth+1)});
  }
  return out.sort((a,b)=>a.slot-b.slot);
 }
 const tree=walk(bounds,cells,capsule.local_path,1);
 return {schema:'cgx.tir173.internal-cells-review/0.1',object_ref:capsule.object_ref,shape_role:capsule.shape_role,frame:capsule.frame,unit:capsule.unit,bounds:structuredClone(bounds),cells:tree,cell_count:count,domain_sentinel:174,box_containment_verified:true,archetype_containment_verified:false,source_hydrated:false,native_admitted:false,execution_performed:false};
}

 // Derive exact box incidence and contact in the capsule's common frame.
export function projectInternalIncidence(dictionary,capsule,domain){
 const r=validateInternalCells(dictionary,capsule,domain);
 const project=(bounds,address)=>{
  const vertices=Array.from({length:8},(_,i)=>bounds.map((p,j)=>p[(i>>j)&1]));
  const edges=[];for(let i=0;i<8;i++)for(let j=0;j<3;j++)if(!(i&(1<<j)))edges.push([i,i|(1<<j)]);
  const faces=Array.from({length:6},(_,i)=>{const axis=i>>1,side=i&1;const vs=vertices.map((_,k)=>k).filter(k=>((k>>axis)&1)===side);return {axis,side,vertices:vs,edges:edges.map((_,k)=>k).filter(k=>edges[k].every(v=>vs.includes(v)))};});
  return {address,vertices,edges,faces};
 };
 const regions=[],contacts=[];
 function walk(bounds,address,children){
  regions.push(project(bounds,address));
  for(let i=0;i<children.length;i++){
   const a=children[i];for(let j=i+1;j<children.length;j++){
    const b=children[j],intersection=a.bounds.map((p,k)=>[Math.max(p[0],b.bounds[k][0]),Math.min(p[1],b.bounds[k][1])]);
    if(intersection.every(p=>p[0]<=p[1]))contacts.push({a:a.address,b:b.address,dimension:intersection.filter(p=>p[0]<p[1]).length,bounds:intersection});
   }
   walk(a.bounds,a.address,a.children);
  }
 }
 walk(r.bounds,capsule.local_path,r.cells);
 return {...r,regions,contacts,incidence_profile:'AXIS_ALIGNED_BOX',archetype_incidence_verified:false};
}

// Reversible axis permutation, signed scaling and translation in a common unit.
// General rotations are not box-preserving and are intentionally excluded.
export function transformInternalBounds(bounds,{axes=[0,1,2],scale=[1,1,1],offset=[0,0,0]}={}){
 must(Array.isArray(bounds)&&bounds.length===3&&bounds.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]<p[1]),'CELL_BOUNDS');
 must(Array.isArray(axes)&&axes.length===3&&new Set(axes).size===3&&axes.every(i=>Number.isInteger(i)&&i>=0&&i<3),'FRAME_AXES');
 must(Array.isArray(scale)&&scale.length===3&&scale.every(s=>Number.isFinite(s)&&s!==0&&Number.isFinite(1/s)),'FRAME_SCALE');
 must(Array.isArray(offset)&&offset.length===3&&offset.every(Number.isFinite),'FRAME_OFFSET');
 const apply=(input,t)=>t.axes.map((a,i)=>input[a].map(x=>x*t.scale[i]+t.offset[i]).sort((x,y)=>x-y));
 const forward={axes,scale,offset};
 const mapped=apply(bounds,forward);
 must(mapped.every(p=>p.every(Number.isFinite)&&p[0]<p[1]),'FRAME_NUMERIC_LOSS');
 const inverseAxes=[0,1,2].map(i=>axes.indexOf(i));
 const inverse={axes:inverseAxes,scale:inverseAxes.map(i=>1/scale[i]),offset:inverseAxes.map(i=>-offset[i]/scale[i])};
 must(inverse.offset.every(Number.isFinite),'FRAME_INVERSE_OVERFLOW');
 // Check the actual binary64 operations used in both directions, not a tolerance.
 // This proves endpoint readback for these bounds, not exact interior geometry.
 const same=(left,right)=>left.every((p,i)=>p.every((x,j)=>x===right[i][j]));
 const recovered=apply(mapped,inverse);
 must(same(recovered,bounds)&&same(apply(recovered,forward),mapped),'FRAME_ROUND_TRIP_LOSS');
 return {bounds:mapped,inverse,profile:'AXIS_PERMUTATION_SCALE_TRANSLATION',archetype_containment_verified:false};
}

// Exact integer half-space predicate for a declared convex domain.
// Planes define the domain; no claim that they match an authenticated mesh.
export function reviewConvexContainment(dictionary,capsule,{planes,vertices}={}){
 projectLenses(dictionary,capsule);
 const integer=x=>Number.isSafeInteger(x)&&Math.abs(x)<=1000000000;
 must(Array.isArray(planes)&&planes.length>=4&&planes.length<=256,'PLANE_COUNT');
 must(Array.isArray(vertices)&&vertices.length>=1&&vertices.length<=4096,'VERTEX_COUNT');
 must(planes.every(p=>Array.isArray(p)&&p.length===4&&p.every(integer)&&p.slice(0,3).some(x=>x!==0)),'PLANE_INVALID');
 must(vertices.every(v=>Array.isArray(v)&&v.length===3&&v.every(integer)),'VERTEX_INVALID');
 const pp=planes.map(p=>p.map(BigInt));
 const outside=[],boundary=[];
 vertices.forEach((v,i)=>{
  const q=v.map(BigInt);
  pp.forEach((p,j)=>{
   const residual=p[0]*q[0]+p[1]*q[1]+p[2]*q[2]-p[3];
   if(residual>0n)outside.push([i,j]);else if(residual===0n)boundary.push([i,j]);
  });
 });
 return {schema:'cgx.tir173.convex-containment-review/0.1',object_ref:capsule.object_ref,shape_role:capsule.shape_role,frame:capsule.frame,unit:capsule.unit,contained:outside.length===0,outside,boundary,arithmetic:'EXACT_INTEGER',domain:'DECLARED_HALF_SPACES',archetype_containment_verified:false,source_hydrated:false,native_admitted:false,execution_performed:false};
}

// Validate the existing Raphael dataset's role-to-mesh topology without executing HTML.
export function reviewRaphaelTopology(dataset){
 must(dataset?.entries?.length===173&&dataset.sentinel174?.empty===true&&dataset.sentinel174?.mintable===false&&dataset.sentinel174?.geometry===null,'RAPHAEL_DOMAIN');
 must(dataset.meshes&&Object.keys(dataset.meshes).length===157,'RAPHAEL_MESH_COUNT');
 const reports=Object.entries(dataset.meshes).map(([ref,m])=>{
  must(Array.isArray(m.v)&&m.v.length>=4&&m.v.length<=4096&&m.v.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)),'MESH_VERTICES');
  must(Array.isArray(m.f)&&m.f.length>=4&&m.f.length<=8192,'MESH_FACES');
  const edges=new Map(),used=new Set();
  for(const f of m.f){
   must(Array.isArray(f)&&f.length>=3&&new Set(f).size===f.length&&f.every(i=>Number.isInteger(i)&&i>=0&&i<m.v.length),'MESH_FACE_INDEX');
   f.forEach((a,i)=>{used.add(a);const b=f[(i+1)%f.length],key=[Math.min(a,b),Math.max(a,b)].join(':');const e=edges.get(key)||[0,0];e[0]++;e[1]+=a<b?1:-1;edges.set(key,e);});
  }
  return {ref,V:m.v.length,E:edges.size,F:m.f.length,euler:m.v.length-edges.size+m.f.length,all_vertices_used:used.size===m.v.length,edge_incidence_two:[...edges.values()].every(e=>e[0]===2),opposite_edge_orientation:[...edges.values()].every(e=>e[1]===0),declared_counts_match:m.counts?.V===m.v.length&&m.counts?.E===edges.size&&m.counts?.F===m.f.length};
 });
 const refs=new Set(reports.map(r=>r.ref));
 const roles=dataset.entries.map((e,i)=>{must(e.s===i+1&&refs.has(String(e.m)),'RAPHAEL_ROLE_BINDING');return {slot:e.s,mesh_ref:String(e.m)};});
 return {schema:'cgx.tir173.raphael-topology-review/0.1',roles,reports,source_authenticated:false,archetype_containment_verified:false,native_admitted:false};
}

// Solve face-winding parity constraints without mutating the source mesh.
export function reconcileFaceOrientation(mesh){
 must(Array.isArray(mesh?.v)&&Array.isArray(mesh.f)&&mesh.f.length>0&&mesh.f.length<=8192,'ORIENTATION_MESH');
 const edges=new Map(),adj=mesh.f.map(()=>[]);
 mesh.f.forEach((f,i)=>{
  must(Array.isArray(f)&&f.length>=3&&new Set(f).size===f.length&&f.every(v=>Number.isInteger(v)&&v>=0&&v<mesh.v.length),'MESH_FACE_INDEX');
  f.forEach((a,j)=>{const b=f[(j+1)%f.length],k=[Math.min(a,b),Math.max(a,b)].join(':');const e=edges.get(k)||[];e.push([i,a<b]);edges.set(k,e);});
 });
 must([...edges.values()].every(e=>e.length===2),'ORIENTATION_EDGE_INCIDENCE');
 for(const [a,b] of edges.values()){const parity=Number(a[1]===b[1]);adj[a[0]].push([b[0],parity]);adj[b[0]].push([a[0],parity]);}
 const bits=Array(mesh.f.length).fill(-1);let components=0;
 for(let i=0;i<bits.length;i++){if(bits[i]!==-1)continue;components++;bits[i]=0;const q=[i];
  for(let j=0;j<q.length;j++)for(const [k,p] of adj[q[j]]){const b=bits[q[j]]^p;if(bits[k]===-1){bits[k]=b;q.push(k);}else if(bits[k]!==b)return {status:'CONTRADICTORY',flips:[],faces:null,source_mutated:false};}
 }
 return {status:'CONSISTENT',components,flips:bits.flatMap((b,i)=>b?[i]:[]),faces:mesh.f.map((f,i)=>bits[i]?[...f].reverse():[...f]),source_mutated:false,outward_orientation_verified:false};
}

// Numerical supporting-plane screen; not a self-intersection or physical proof.
export function screenRaphaelConvexity(mesh,tolerance=1e-7){
 must(Number.isFinite(tolerance)&&tolerance>0&&tolerance<=1e-5,'GEOMETRY_TOLERANCE');
 must(Array.isArray(mesh?.v)&&mesh.v.length>=4&&mesh.v.length<=4096&&mesh.v.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)),'MESH_VERTICES');
 const r=reconcileFaceOrientation(mesh);
 if(r.status!=='CONSISTENT')return {status:'ORIENTATION_HOLD'};
 const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const nonplanar=[],degenerate=[],nonsupporting=[];
 r.faces.forEach((f,i)=>{
  const a=mesh.v[f[0]];let n=[0,0,0];
  for(let j=1;j<f.length-1;j++){const c=cross(sub(mesh.v[f[j]],a),sub(mesh.v[f[j+1]],a));if(Math.hypot(...c)>Math.hypot(...n))n=c;}
  const norm=Math.hypot(...n);if(!Number.isFinite(norm)||norm<=tolerance){degenerate.push(i);return;}
  n=n.map(x=>x/norm);const distances=mesh.v.map(v=>dot(n,sub(v,a)));
  if(!distances.every(Number.isFinite)){degenerate.push(i);return;}
  if(f.some(j=>Math.abs(distances[j])>tolerance))nonplanar.push(i);
  if(Math.min(...distances)<-tolerance&&Math.max(...distances)>tolerance)nonsupporting.push(i);
 });
 return {status:nonplanar.length||degenerate.length||nonsupporting.length?'GEOMETRY_HOLD':'SUPPORTING_PLANE_SCREEN_PASS',nonplanar,degenerate,nonsupporting,tolerance,self_intersection_verified:false,manifold_verified:false,source_authenticated:false};
}

// Candidate convex hull half-spaces, not a proof of embedded mesh validity.
export function deriveRaphaelHalfSpaces(mesh,tolerance=1e-7){
 const screen=screenRaphaelConvexity(mesh,tolerance);
 if(screen.status!=='SUPPORTING_PLANE_SCREEN_PASS')return {status:screen.status,planes:[]};
 const r=reconcileFaceOrientation(mesh);
 const links=mesh.v.map(()=>new Map());
 for(const f of r.faces)for(let j=0;j<f.length;j++){
  const v=f[j],a=f[(j+f.length-1)%f.length],b=f[(j+1)%f.length],l=links[v];
  for(const [x,y] of [[a,b],[b,a]]){const n=l.get(x)||[];n.push(y);l.set(x,n);}
 }
 const linkOK=links.every(l=>{if(!l.size||[...l.values()].some(n=>n.length!==2))return false;const q=[[...l.keys()][0]],seen=new Set(q);for(let i=0;i<q.length;i++)for(const n of l.get(q[i]))if(!seen.has(n)){seen.add(n);q.push(n);}return seen.size===l.size;});
 if(!linkOK||r.components!==1)return {status:'TOPOLOGY_HOLD',planes:[]};
 const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const center=[0,1,2].map(i=>mesh.v.reduce((s,v)=>s+v[i],0)/mesh.v.length);
 const planes=[];
 for(const f of r.faces){
  const a=mesh.v[f[0]];let n=[0,0,0];
  for(let j=1;j<f.length-1;j++){const c=cross(sub(mesh.v[f[j]],a),sub(mesh.v[f[j+1]],a));if(Math.hypot(...c)>Math.hypot(...n))n=c;}
  n=n.map(x=>x/Math.hypot(...n));if(dot(n,sub(center,a))>0)n=n.map(x=>-x);
  if(dot(n,sub(center,a))>=-tolerance||mesh.v.some(v=>dot(n,sub(v,a))>tolerance))return {status:'INTERIOR_HOLD',planes:[]};
  planes.push([...n,dot(n,a)]);
 }
 return {status:'HULL_PLANES_REVIEW',planes,tolerance,vertex_links_cyclic:true,source_authenticated:false,self_intersection_verified:false,native_admitted:false};
}

// Bounded exact integer composition; no external effects or implicit unit conversion.
export function reviewIntegerComposition(dictionary,capsule,{operator,inputs}={}){
 projectLenses(dictionary,capsule);
 must(['SUM','MIN','MAX'].includes(operator),'COMPUTE_OPERATOR');
 must(Array.isArray(inputs)&&inputs.length>=1&&inputs.length<=173,'COMPUTE_ARITY');
 const values=inputs.map(q=>{
  must(q&&Number.isSafeInteger(q.value)&&q.unit===capsule.unit&&q.frame===capsule.frame&&typeof q.source_ref==='string'&&q.source_ref.length>0&&q.source_ref.length<=512,'COMPUTE_QUANTITY');
  return BigInt(q.value);
 });
 const result=values.reduce((a,b)=>operator==='SUM'?a+b:operator==='MIN'?(a<b?a:b):(a>b?a:b),operator==='SUM'?0n:values[0]);
 return {schema:'cgx.tir173.integer-composition-review/0.1',object_ref:capsule.object_ref,local_path:[...capsule.local_path],shape_role:capsule.shape_role,operator,arity:values.length,value:result.toString(),unit:capsule.unit,frame:capsule.frame,source_refs:inputs.map(q=>q.source_ref),dictionary_source_sha256:dictionary.source_sha256,authority:'REVIEW_ONLY',source_authenticated:false,native_admitted:false,execution_performed:false};
}
// Bounded acyclic multi-output graph over existing exact integer primitives.
export function reviewIntegerGraph(dictionary,capsule,{inputs,nodes,outputs}={}){
 projectLenses(dictionary,capsule);
 must(Array.isArray(inputs)&&inputs.length>=1&&inputs.length<=173&&Array.isArray(nodes)&&nodes.length<=173&&Array.isArray(outputs)&&outputs.length>=1&&outputs.length<=173,'COMPUTE_GRAPH_BOUNDS');
 const table=new Map(),validId=id=>typeof id==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id);
 for(const q of inputs){must(q&&validId(q.id)&&!table.has(q.id),'COMPUTE_GRAPH_ID');reviewIntegerComposition(dictionary,capsule,{operator:'SUM',inputs:[q]});table.set(q.id,{value:BigInt(q.value),sources:[q.source_ref]});}
 for(const n of nodes){must(n&&validId(n.id)&&!table.has(n.id)&&['SUM','MIN','MAX'].includes(n.operator)&&Array.isArray(n.args)&&n.args.length>=1&&n.args.length<=173&&n.args.every(id=>table.has(id)),'COMPUTE_GRAPH_NODE');const args=n.args.map(id=>table.get(id));const value=args.map(q=>q.value).reduce((a,b)=>n.operator==='SUM'?a+b:n.operator==='MIN'?(a<b?a:b):(a>b?a:b));must(value.toString().length<=256,'COMPUTE_GRAPH_PRECISION');table.set(n.id,{value,sources:[...new Set(args.flatMap(q=>q.sources))]});}
 must(new Set(outputs).size===outputs.length&&outputs.every(id=>table.has(id)),'COMPUTE_GRAPH_OUTPUT');
 return {schema:'cgx.tir173.integer-graph-review/0.1',object_ref:capsule.object_ref,local_path:[...capsule.local_path],dictionary_source_sha256:dictionary.source_sha256,unit:capsule.unit,frame:capsule.frame,outputs:outputs.map(id=>({id,value:table.get(id).value.toString(),source_refs:table.get(id).sources})),authority:'REVIEW_ONLY',native_admitted:false,execution_performed:false};
}
// Canonical bounded graph transport. Recompute on readback; never trust supplied results.
export function packIntegerGraphReview(dictionary,capsule,graph){
 const result=reviewIntegerGraph(dictionary,capsule,graph);
 const program={inputs:graph.inputs.map(q=>({id:q.id,value:q.value,unit:q.unit,frame:q.frame,source_ref:q.source_ref})),nodes:graph.nodes.map(n=>({id:n.id,operator:n.operator,args:[...n.args]})),outputs:[...graph.outputs]};
 const packet={schema:'cgx.tir173.integer-program/0.1',identity:capsule.object_ref,path:[...capsule.local_path],shape:capsule.shape_role,dictionary:dictionary.source_sha256,program,result};
 const bytes=encodeBinaryTransport(packet);must(bytes.length<=1048576,'PROGRAM_TRANSPORT_BUDGET');return bytes;
}
export function unpackIntegerGraphReview(dictionary,capsule,bytes){
 must(bytes instanceof Uint8Array&&bytes.length<=1048576,'PROGRAM_TRANSPORT_BUDGET');
 const packet=decodeBinaryTransport(bytes);must(packet?.schema==='cgx.tir173.integer-program/0.1','PROGRAM_SCHEMA');
 const expected=packIntegerGraphReview(dictionary,capsule,packet.program);
 must(expected.length===bytes.length&&expected.every((b,i)=>b===bytes[i]),'PROGRAM_RECONSTRUCTION_MISMATCH');
 return {program:packet.program,result:packet.result,exact_roundtrip:true,native_admitted:false,execution_performed:false};
}