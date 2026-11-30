'use strict';
const expected = '1138da5af4e1c66eb60120dd050e2037fc8d7799a9ccebb01ad48089b234785f';
const ui = id => document.getElementById(id);
const text = new TextDecoder();
let session, quadrant = '', folder = '', visible = [], generation = 0;
async function sha(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}
// S91 is verified before interpreting offsets. Account for its CGX prefix when
// reading a ZIP whose directory addresses may be relative to the ZIP payload.
function directory(bytes) {
  const view = new DataView(bytes), entries = new Map();
  const u16 = p => view.getUint16(p, true), u32 = p => view.getUint32(p, true);
  let e = bytes.byteLength - 22;
  while (e >= Math.max(0, bytes.byteLength - 65557) && u32(e) !== 0x06054b50) e--;
  if (e < 0 || u32(e) !== 0x06054b50) throw Error('Missing carrier directory.');
  let p = e - u32(e + 12);
  const prefix = p - u32(e + 16);
  for (let i = 0; i < u16(e + 10); i++) {
    if (u32(p) !== 0x02014b50) throw Error('Invalid carrier directory.');
    const length = u16(p + 28), local = prefix + u32(p + 42);
    if (u32(local) !== 0x04034b50) throw Error('Invalid member offset.');
    const name = text.decode(new Uint8Array(bytes, p + 46, length));
    const offset = local + 30 + u16(local + 26) + u16(local + 28);
    entries.set(name, {offset, compressed: u32(p + 20), size: u32(p + 24), method: u16(p + 10)});
    p += 46 + length + u16(p + 30) + u16(p + 32);
  }
  return entries;
}
async function readMember(state, path) {
  const m = state.entries.get(path);
  if (!m || m.size > 1024 * 1024) throw Error('Member exceeds the reader limit or is missing.');
  const chunk = state.file.slice(m.offset, m.offset + m.compressed);
  let data;
  if (m.method === 0) data = await chunk.arrayBuffer();
  else if (m.method === 8) data = await new Response(chunk.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  else throw Error('Unsupported compression method.');
  if (data.byteLength !== m.size) throw Error('Member length mismatch.');
  return data;
}
async function checked(state, row) {
  const bytes = await readMember(state, row.path);
  if (bytes.byteLength !== row.size_bytes || await sha(bytes) !== row.sha256) throw Error('File integrity check failed.');
  return new Uint8Array(bytes);
}
function describe() {
  const row = visible[ui('members').selectedIndex];
  ui('coordinate').textContent = row ? row.semantic_path.join(' / ') + ' · Cell ' + row.cell + ' · ' + row.size_bytes + ' bytes' : '';
  ui('preview').disabled = ui('export').disabled = !row;
  ui('excerpt').textContent = ui('action').textContent = '';
}
let geometryRevision = 0;
async function selectGeometry(state, slot) {
  const revision = ++geometryRevision;
  const row = state.geometry.roles.find(r => r.slot === slot);
  const ctx = ui('mesh-view').getContext('2d');
  ctx.clearRect(0,0,480,280);
  ui('role').value = String(slot);
  ui('trits').value = slot.toString(3).padStart(5,'0');
  ui('show-role').disabled = ui('show-mesh').disabled = true;
  if (!row) {
    ui('geometry-note').textContent = '00000 · Empty · source position 174 · nonmintable';
    return;
  }
  try {
    const record=state.rows.find(r=>r.path===row.mesh);
    const mesh=JSON.parse(text.decode(await checked(state,record)));
    if (revision!==geometryRevision || state!==session) return;
    const points=mesh.v.map(([x,y,z])=>[0.866*x+0.5*z,0.25*x+0.866*y-0.433*z]);
    const extent=points.reduce((v,[x,y])=>Math.max(v,Math.abs(x),Math.abs(y)),0);
    if(!Number.isFinite(extent)||extent<=0)throw Error('Invalid mesh extent.');
    ctx.strokeStyle='#14695d';ctx.lineWidth=1;
    for(const face of mesh.f){
      ctx.beginPath();
      face.forEach((index,i)=>{const [x,y]=points[index];const px=240+x*125/extent,py=140-y*125/extent;
        if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
      ctx.closePath();ctx.stroke();
    }
    ui('geometry-note').textContent=row.id+' · '+row.name+' · '+points.length+' vertices · '+mesh.f.length+' faces · private review';
    for(const [button,path] of [['show-role',row.role],['show-mesh',row.mesh]]){
      ui(button).disabled=false;
      ui(button).onclick=()=>{ui('quadrants').firstElementChild.click();ui('query').value=path;filter();ui('members').focus();};
    }
    const roleRecord = state.rows.find(entry => entry.path === row.role);
    if (!roleRecord) return;
    const role = JSON.parse(text.decode(await checked(state, roleRecord)));
    if (revision !== geometryRevision || state !== session || !role.historicalCounts) return;
    const counts = new Map();
    for (const face of mesh.f) counts.set(face.length, (counts.get(face.length) || 0) + 1);
    const inventory = [...counts].sort(([a], [b]) => a - b)
      .map(([sides, count]) => count + ' with ' + sides + ' sides').join(', ');
    const details = ['Mesh faces: ' + inventory];
    if (typeof role.d === 'string' && role.d) details.push('Historical label: ' + role.d);
    if (typeof role.inv === 'string' && role.inv) details.push('Historical inventory: ' + role.inv);
    ui('geometry-note').textContent += '. ' + details.join('. ');

  }catch(error){if(revision===geometryRevision && state===session)ui('geometry-note').textContent=error.message;}
}
async function prepareGeometry(state){
  const index=state.rows.find(r=>r.path==='raphael/index.json');
  if(!index)return;
  const profile=JSON.parse(text.decode(await checked(state,index)));
  if(state!==session)return;
  if(profile.profile!=='unispace-private-ternary-review-v1')throw Error('Unrecognized geometric shorthand.');
  state.geometry=profile;
  ui('role').replaceChildren(new Option('Empty','0'),...profile.roles.map(r=>new Option(r.id+' · '+r.name,String(r.slot))));
  ui('geometry').hidden=false;
  ui('role').onchange=()=>selectGeometry(state,Number(ui('role').value));
  ui('resolve-address').onclick=()=>{
    const value=ui('trits').value,slot=parseInt(value,3);
    if(!/^[012]{5}$/.test(value)||slot>173){
      ++geometryRevision;
      ui('mesh-view').getContext('2d').clearRect(0,0,480,280);ui('role').selectedIndex=-1;
      ui('show-role').disabled=ui('show-mesh').disabled=true;
      ui('geometry-note').textContent='Unassigned address. Choose 00000 through 20102.';
      return;
    }
    selectGeometry(state,slot);
  };
  await selectGeometry(state,0);
}
function folderPaths(rows) {
  const dirs = new Set(['']);
  for (const row of rows) {
    const parts = row.path.split('/');
    for (let i=1;i<parts.length;i++) dirs.add(parts.slice(0,i).join('/'));
  }
  return [...dirs].sort();
}
function refreshFolders() {
  const dirs = folderPaths(session.rows.filter(r => !quadrant || r.quadrant === quadrant));
  if (!dirs.includes(folder)) folder = '';
  ui('folder').replaceChildren(...dirs.map(d => new Option(d || 'All folders',d)));
  ui('folder').value = folder;
  ui('folder-path').textContent = folder ? 'Folder: /' + folder : 'Carrier root — all folders';
  ui('folder-up').disabled = !folder;
}
function filter() {
  if (!session) return;
  const q = ui('query').value.toLowerCase();
  visible = session.rows.filter(r => (!quadrant || r.quadrant === quadrant) && (!folder || r.path.startsWith(folder + '/')) && r.path.toLowerCase().includes(q));
  ui('members').replaceChildren(...visible.map(r => new Option(r.path,r.path)));
  if (visible.length) ui('members').selectedIndex = 0;
  const total = visible.reduce((n,r) => n + r.size_bytes, 0);
  ui('series').disabled = !visible.length || visible.length > 64 || total > 524288;
  ui('matches').textContent = visible.length + ' files · ' + total + ' bytes' + (visible.length && ui('series').disabled ? ' · Narrow the filter to export this series.' : '');
  describe();
}
async function openCarrier(file) {
  const ticket = ++generation;
  session = undefined; ui('workspace').hidden = true; ui('geometry').hidden=true; ++geometryRevision;
  ui('handshake').textContent = 'Waiting for a carrier.';
  if (!file) return;
  try {
    if (!globalThis.crypto?.subtle || !globalThis.DecompressionStream) throw Error('This browser lacks the required local reader features.');
    const library = document.querySelector('main').dataset;
    const allowed = [{size:3609020, hash:expected, name:'S91 product'}];
    if(library.librarySha)allowed.push({size:Number(library.librarySize),hash:library.librarySha,name:'review library'});
    if (/^[a-f0-9]{64}$/.test(library.localCarrierSha || '') && Number.isSafeInteger(Number(library.localCarrierSize)) &&
        Number(library.localCarrierSize)>0 && Number(library.localCarrierSize)<=16*1024*1024)
      allowed.push({size:Number(library.localCarrierSize),hash:library.localCarrierSha,name:'local expected carrier (byte identity only)'});
    if (!allowed.some(a=>a.size===file.size)) throw Error('Size differs from the carriers supported by this edition.');
    ui('handshake').textContent = 'Verifying carrier…';
    const raw = await file.arrayBuffer();
    const identity=await sha(raw);
    const match=allowed.find(a=>a.size===file.size && a.hash===identity);
    if (!match) throw Error('Carrier checksum mismatch.');
    const state = {file, entries: directory(raw)};
    const json = async p => JSON.parse(text.decode(await readMember(state,p)));
    const [boot, manifest, topology] = await Promise.all(['cgx/bootstrap.json','cgx/manifest.json','cgx/topology_index.json'].map(json));
    const coords = new Map(topology.nodes.map(n => [n.path,n]));
    state.rows = manifest.files.map(r => {
      const n = coords.get(r.path);
      if (!n || n.sha256 !== r.sha256 || n.bytes !== r.size_bytes) throw Error('Topology and manifest disagree.');
      return {...r, quadrant:n.quadrant, semantic_path:n.semantic_path, cell:n.cell};
    });
    if (ticket !== generation) return;
    session = state; session.boot = boot; session.digest=identity; quadrant = ''; folder = ''; ui('query').value = '';
    ui('identity').textContent = boot.state_id + ' · ' + boot.object_id;
    ui('quadrants').replaceChildren(...['',...new Set(state.rows.map(r=>r.quadrant).sort())].map(k => {
      const b = document.createElement('button'); b.type='button'; b.textContent=k || 'All quadrants';
      b.setAttribute('aria-pressed',String(!k)); b.onclick=()=>{quadrant=k;folder='';for(const x of b.parentNode.children)x.setAttribute('aria-pressed',String(x===b));refreshFolders();filter();};return b;
    }));
    refreshFolders(); filter(); await prepareGeometry(state); if(ticket!==generation)return; ui('workspace').hidden=false;
    ui('handshake').textContent='Verified '+match.name+' · '+state.rows.length+' tracked files indexed. Select a file to read its contents.';
  } catch(e) { if(ticket===generation)ui('handshake').textContent=e.message; }
}
ui('carrier').onchange = () => openCarrier(ui('carrier').files[0]);
const drop = ui('carrier-drop');
for (const event of ['dragenter','dragover']) drop.addEventListener(event, e => {e.preventDefault(); drop.classList.add('drag-active');});
drop.addEventListener('dragleave', () => drop.classList.remove('drag-active'));
drop.addEventListener('drop', e => {
  e.preventDefault();drop.classList.remove('drag-active');
  const files=e.dataTransfer?.files;
  if (!files || files.length!==1 || !files[0].name.toLowerCase().endsWith('.cgx')) {
    ++generation;++geometryRevision;session=undefined;ui('workspace').hidden=true;ui('geometry').hidden=true;ui('handshake').textContent='Select exactly one .cgx carrier.';return;
  }
  ui('carrier').value='';openCarrier(files[0]);
});
ui('folder').onchange=()=>{if(!session)return;folder=ui('folder').value;refreshFolders();filter();};
ui('folder-up').onclick=()=>{if(!session)return;folder=folder.split('/').slice(0,-1).join('/');refreshFolders();filter();};
ui('query').oninput=filter; ui('members').onchange=describe;
function save(blob,name) {
  const url=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function previewBytes(data) {
  const sample = data.subarray(0, 8192);
  try {
    const decoded = new TextDecoder('utf-8', {fatal: true}).decode(sample, {stream: sample.length < data.length});
    if (!/[\x00-\x08\x0b\x0e-\x1f\x7f]/.test(decoded)) {
      return {body: decoded, label: 'Verified text preview · first 8 KiB maximum.'};
    }
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  const bytes = data.subarray(0, 256);
  const lines = [];
  for (let offset = 0; offset < bytes.length; offset += 16) {
    const hex = Array.from(bytes.subarray(offset, offset + 16), b => b.toString(16).padStart(2, '0'));
    lines.push(offset.toString(16).padStart(4, '0') + '  ' + hex.join(' '));
  }
  return {body: lines.join('\n'), label: 'Verified byte preview · first 256 bytes maximum.'};
}
for(const op of ['preview','export','series']) ui(op).onclick=async()=>{
  const state=session, rows=op==='series'?[...visible]:[visible[ui('members').selectedIndex]];
  try {
    if(!state || !rows.length || rows.some(r=>!r))return;
    if(op==='series' && (rows.length>64 || rows.reduce((n,r)=>n+r.size_bytes,0)>524288))throw Error('Series exceeds the export limit.');
    const files=[];
    for(const row of rows){
      const data=await checked(state,row);
      if(state!==session)return;
      if(op==='preview'){
        if (visible[ui('members').selectedIndex] !== row) return;
        const preview = previewBytes(data);
        ui('excerpt').textContent = preview.body;
        ui('action').textContent = preview.label;
      }
      else if(op==='export')save(new Blob([data],{type:'application/octet-stream'}),row.path.split('/').pop());
      else{
        let binary='';for(const byte of data)binary+=String.fromCharCode(byte);
        files.push({...row,bytes_base64:btoa(binary)});
      }
    }
    if(op==='series')save(new Blob([JSON.stringify({format:'unispace-filespace-series-v1',carrier_sha256:state.digest,
      object_id:state.boot.object_id,state_id:state.boot.state_id,content_root:state.boot.content_root,files})],{type:'application/json'}),'UniSpace-series.json');
    if(op!=='preview')ui('action').textContent='Verified export prepared.';
  }catch(e){if(state===session)ui('action').textContent=e.message;}
};
