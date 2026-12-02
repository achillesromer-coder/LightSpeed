import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),P=require('../cgx/domain_templates/cgx_planetary_body_facet.js');
let checks=0;const ok=(condition,msg)=>{assert.ok(condition,msg);++checks;},eq=(a,b)=>{assert.deepEqual(a,b);++checks;},near=(a,b,tol=1e-7)=>{assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);++checks;},throws=(f,fragment)=>{assert.throws(f,e=>e.message.includes(fragment));++checks;};
eq(P.bodyIds,['earth','mars','saturn']);eq(P.inspectFacet().native_registered,false);eq(Object.keys(P.layer_specs).length,6);
for(const id of P.bodyIds){const b=P.body(id);ok(b.naif_id>0);ok(b.frame.startsWith('IAU_'));ok(Object.isFrozen(b));
  near(P.radiusAt(id,0,0),b.axes_km[0],1e-4);near(P.radiusAt(id,90,0),b.axes_km[2],1e-4);
  for(let lat=-90;lat<=90;lat+=15){for(let lon=-180;lon<=180;lon+=30){const p=P.location(id,lat,lon),v=P.bodyFixedXYZ(id,lat,lon);
      ok(v.frame===b.frame);near(Math.hypot(v.x_km,v.y_km,v.z_km),P.radiusAt(id,lat,lon),1e-6);
      ok(p.longitude_deg>=-180&&p.longitude_deg<180);
  }}
  for(let layer of Object.keys(P.layer_specs)){let k=P.capability(id,layer);eq(k.body_id,id);ok(k.state.length>0);ok(k.owners.length>0);}
}
near(P.greatCircleKm('earth',{lat:0,lon:0},{lat:0,lon:90}).distance_km,Math.PI/2*(2*6378.137+6356.752314245)/3,1e-7);
near(P.greatCircleKm('mars',{lat:0,lon:179},{lat:0,lon:-179}).distance_km,(2*3396.19+3376.2)/3*(2*Math.PI/180),1e-7);
near(P.greatCircleKm('earth',{lat:20,lon:10},{lat:20,lon:10}).distance_km,0);
const E=P.location('earth',0,0),M=P.location('mars',0,0);throws(()=>P.angularSeparation(E,M),'CROSS_BODY_OR_FRAME');
throws(()=>P.greatCircleKm('saturn',{lat:0,lon:0},{lat:1,lon:1}),'NO_SOLID');
throws(()=>P.bodyFixedXYZ('saturn',0,0,10),'GAS_GIANT_HAS_NO_SURFACE_ALTITUDE');
throws(()=>P.body('mercury'),'UNKNOWN_BODY');
throws(()=>P.location('mars',91,0),'INVALID_PLANETOCENTRIC');
throws(()=>P.location('earth',0,Infinity),'NON_FINITE');
throws(()=>P.location('earth',0,36001),'INVALID_PLANETOCENTRIC');
throws(()=>P.bodyFixedXYZ('mars',0,0,-5000),'INVALID_HEIGHT');
near(P.wrapLongitude(181),-179);near(P.wrapLongitude(-181),179);near(P.wrapLongitude(540),-180);
eq(P.capability('saturn','terrain').state,'NOT_APPLICABLE');eq(P.capability('saturn','ecology').state,'NOT_APPLICABLE');
eq(P.capability('mars','ecology').state,'HOLD_NO_EVIDENCE');eq(P.capability('earth','globe').state,'LOCAL_PROJECTION_ONLY');
const desc={id:'titan',naif_id:606,frame:'IAU_TITAN',kind:'solid',axes_km:[2575,2575,2575],source:'https://naif.jpl.nasa.gov/'};
const titan=P.createBodyAdapter(desc);near(titan.bodyFixedXYZ(0,0).x_km,2575);near(titan.greatCircleKm({lat:0,lon:0},{lat:0,lon:90}).distance_km,2575*Math.PI/2);
eq(titan.native_registered,false);eq(titan.requires_source_qualification,true);
throws(()=>P.createBodyAdapter({...desc,id:'earth'}),'BUILTIN_BODY_SHADOW_FORBIDDEN');
throws(()=>P.createBodyAdapter({...desc,frame:'BAD_FRAME'}),'BODY_FRAME_REQUIRED');
throws(()=>P.createBodyAdapter({...desc,axes_km:[2575,2575]}),'BODY_RADII_REQUIRED');
throws(()=>P.createBodyAdapter({...desc,source:'file:///secret'}),'BODY_SOURCE_REQUIRED');
throws(()=>P.createBodyAdapter({...desc,kind:'none'}),'BODY_CLASS_REQUIRED');
const env={body_id:'mars',layer:'weather',frame:'IAU_MARS',coordinate_type:'planetocentric/east-positive',epoch_utc:'2026-11-01T08:00:00Z',source_id:'MCD-test',source_sha256:'a'.repeat(64),license_ref:'example-license-review',variables:[{name:'T',unit:'K'}],vertical_coordinate:'pressure_pa',level_value:600};
eq(P.validateFieldEnvelope(env).state,'REFERENCED_DATA_NOT_ADMITTED');
eq(P.validateFieldEnvelope(env).raw_bytes_verified,false);
throws(()=>P.validateFieldEnvelope({...env,frame:'IAU_EARTH'}),'BODY_FRAME_MISMATCH');
throws(()=>P.validateFieldEnvelope({...env,source_sha256:'bad'}),'EXACT_SOURCE_HASH_REQUIRED');
throws(()=>P.validateFieldEnvelope({...env,variables:[{name:'T',unit:''}]}),'VARIABLE_UNITS_REQUIRED');
throws(()=>P.validateFieldEnvelope({...env,epoch_utc:'2026-11-01'}),'INVALID_EPOCH');
throws(()=>P.validateFieldEnvelope({...env,license_ref:''}),'RIGHTS_REFERENCE_REQUIRED');
throws(()=>P.validateFieldEnvelope({...env,layer:'ecology'}),'INVALID_FIELD_LAYER');
const sat={...env,body_id:'saturn',frame:'IAU_SATURN'};
throws(()=>P.validateFieldEnvelope({...sat,vertical_coordinate:'altitude_km',level_value:100}),'PRESSURE_LEVEL_REQUIRED');
throws(()=>P.validateFieldEnvelope({...sat,level_value:-12}),'INVALID_PRESSURE');
throws(()=>P.validateFieldEnvelope({...sat,terrain_surface:true}),'NO_SATURN_SOLID_TERRAIN');
eq(P.validateFieldEnvelope(sat).body_id,'saturn');
const earth={...env,body_id:'earth',frame:'IAU_EARTH',vertical_coordinate:'altitude_km',level_value:1};
eq(P.validateFieldEnvelope(earth).body_id,'earth');
for(const id of P.bodyIds){for(let lat=-80;lat<=80;lat+=20)for(let lon=-160;lon<=160;lon+=40){const rgb=P.samplePalette(id,lat,lon);eq(rgb.length,3);ok(rgb.every(x=>Number.isInteger(x)&&x>=0&&x<=255));}}
for(let id of P.bodyIds){const x=P.bodyWorkset(id);eq(x.layers.length,6);eq(x.native_registered,false);ok(x.layers.every(l=>l.body_id===id));}
throws(()=>P.bodyWorkset('earth',['invented']),'UNKNOWN_LAYER');
throws(()=>P.bodyWorkset('earth',Array(21).fill('globe')),'INVALID_WORKSET');

/* Successor hardening: immutable source descriptor and fail-closed metadata. */
throws(()=>P.validateFieldEnvelope({...sat,layer:'terrain'}),'NO_SATURN_SOLID_TERRAIN');
throws(()=>P.validateFieldEnvelope({...sat,layer:'terrain',terrain_surface:false}),'NO_SATURN_SOLID_TERRAIN');
for(const epoch_utc of ['2026-02-30T08:00:00Z','2026-11-01T24:00:00Z','2026-11-01T08:00Z','2026-11-01T08:00:00+00:00','2026-11-01T08:00:60Z'])throws(()=>P.validateFieldEnvelope({...env,epoch_utc}),'INVALID_EPOCH');
eq(P.validateFieldEnvelope({...env,epoch_utc:'2024-02-29T08:00:00.1Z'}).state,'REFERENCED_DATA_NOT_ADMITTED');
for(const variables of [[null],[{name:' ',unit:'K'}],[{name:'T',unit:' '}],Array(1)])throws(()=>P.validateFieldEnvelope({...env,variables}),'VARIABLE_UNITS_REQUIRED');
throws(()=>P.validateFieldEnvelope({...env,variables:[{name:'T',unit:'K'},{name:' T ',unit:'K'}]}),'DUPLICATE_FIELD_VARIABLE');
for(const name of ['constructor','__proto__','toString'])throws(()=>P.capability('earth',name),'UNKNOWN_LAYER');
ok(Object.isFrozen(P.layer_specs.weather.owners));ok(Object.isFrozen(P.layer_specs.weather.requires));
const mutableAxes=[2575,2575,2575],immutableTitan=P.createBodyAdapter({...desc,axes_km:mutableAxes});
mutableAxes[0]=1;mutableAxes[1]=2;mutableAxes[2]=3;
near(immutableTitan.radiusAt(0,0),2575);near(immutableTitan.bodyFixedXYZ(0,0).x_km,2575);
near(immutableTitan.greatCircleKm({lat:0,lon:0},{lat:0,lon:90}).distance_km,2575*Math.PI/2);
eq(immutableTitan.descriptor.axes_km,[2575,2575,2575]);ok(Object.isFrozen(immutableTitan.descriptor.axes_km));
throws(()=>P.createBodyAdapter({...desc,axes_km:Array(3)}),'BODY_RADII_REQUIRED');
eq(P.validateFieldEnvelope(sat).actual_field_loaded,false);

console.log(JSON.stringify({status:'PASS',checks,planetary_bodies:P.bodyIds,scoped_extension:'titan',frame_math:'reference_only',source_envelopes:'reference_only_no_raw_acceptance'}));
