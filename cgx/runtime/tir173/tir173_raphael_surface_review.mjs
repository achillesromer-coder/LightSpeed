import {reconcileFaceOrientation,reviewRaphaelTopology} from './tir173_composition.mjs';

export function reviewClosedSurface(mesh) {
  if(!Array.isArray(mesh?.v)||!mesh.v.length||mesh.v.length>4096||
     !Array.isArray(mesh.f)||!mesh.f.length||mesh.f.length>8192) throw Error('MESH_BOUNDS');
  const links=mesh.v.map(()=>new Map()), edges=new Map();
  function add(graph,x,y){
    if(!graph.has(x))graph.set(x,[]);
    graph.get(x).push(y);
  }
  for(const f of mesh.f) {
    if(!Array.isArray(f)||f.length<3||f.length>mesh.v.length||new Set(f).size!==f.length||
       !f.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.v.length))throw Error('MESH_FACE_INDEX');
    for(let i=0;i<f.length;i++){
      const prev=f[(i+f.length-1)%f.length],a=f[i],b=f[(i+1)%f.length];
      const key=Math.min(a,b)+':'+Math.max(a,b);
      edges.set(key,(edges.get(key)??0)+1);
      add(links[a],prev,b);add(links[a],b,prev);
    }
  }
  const badEdges=[...edges].filter(([,n])=>n!==2).map(([edge,count])=>({edge,count}));
  const badVertices=[];
  for(const [vertex,g] of links.entries()){
    const used=new Set(),q=g.size?[[...g.keys()][0]]:[];
    for(let i=0;i<q.length;i++){const k=q[i];if(used.has(k))continue;used.add(k);for(const n of g.get(k))if(!used.has(n))q.push(n);}
    if(!g.size||used.size!==g.size||[...g.values()].some(xs=>xs.length!==2||new Set(xs).size!==2))
      badVertices.push({vertex,reason:!g.size?'UNUSED':used.size!==g.size?'DISCONNECTED_LINK':'INVALID_LINK_DEGREE'});
  }
  const orientation=badEdges.length?'NOT_EVALUATED':reconcileFaceOrientation(mesh).status;
  return {closedSurface:badEdges.length===0&&badVertices.length===0,badEdges,badVertices,orientation,
    embeddedGeometryVerified:false,physicalValidityVerified:false,nativeAdmission:false};
}
export function reviewRaphaelClosedSurfaces(dataset){
  const topology=reviewRaphaelTopology(dataset);
  const results=topology.reports.map(({ref})=>({ref,...reviewClosedSurface(dataset.meshes[ref])}));
  return {schema:'cgx.tir173.raphael-closed-surface-review/1',roles:topology.roles,results};
}
