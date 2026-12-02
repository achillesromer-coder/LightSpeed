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


/* Shared angular overlay composition across existing facet types. */
const cam={latitude_deg:0,longitude_deg:0};
const view={schema:'cgx/planetary-overlay-workset/1',body_id:'earth',frame:'IAU_EARTH',coordinate_type:'planetocentric/east-positive',view_epoch_utc:earth.epoch_utc};
const geo={id:'habitat',kind:'geometry',envelope:{...earth,layer:'ecology'},geometry:[{type:'point',coordinates:[[0,0]]},{type:'polyline',coordinates:[[0,-20],[0,20],[0,180]]}]};
const field={id:'weather',kind:'field',envelope:earth};
const overlay=P.composeMapOverlays({...view,entries:[geo,field]},cam);
eq(overlay.layers.length,2);eq(overlay.total_angular_samples,4);eq(overlay.layers[0].points.length,1);eq(overlay.layers[0].segments.length,1);
near(overlay.layers[0].points[0].x,0);near(overlay.layers[0].points[0].y,0);
eq(overlay.layers[1].actual_field_loaded,false);eq(overlay.layers[0].source_rights_approved,false);eq(overlay.native_registered,false);
ok(Object.isFrozen(overlay.layers));ok(Object.isFrozen(overlay.layers[0].segments[0]));
const backside=P.projectOverlayPoint('earth',{latitude_deg:0,longitude_deg:180},cam);eq(backside.visible,false);
const yaw=P.projectOverlayPoint('earth',{latitude_deg:0,longitude_deg:90},{latitude_deg:0,longitude_deg:90});near(yaw.x,0);near(yaw.depth,1);
const pitch=P.projectOverlayPoint('earth',{latitude_deg:-30,longitude_deg:0},{latitude_deg:30,longitude_deg:0});near(pitch.y,0);near(pitch.depth,1);
const stale=P.composeMapOverlays({...view,view_epoch_utc:'2026-11-02T08:00:00Z',entries:[geo]},cam);
eq(stale.layers[0].time_state,'OUTSIDE_VALIDITY');eq(stale.layers[0].points.length,0);eq(stale.layers[0].segments.length,0);
const timed={...geo,envelope:{...geo.envelope,valid_from_utc:'2026-11-01T00:00:00Z',valid_to_utc:'2026-11-02T00:00:00Z'}};
eq(P.composeMapOverlays({...view,view_epoch_utc:'2026-11-01T12:00:00Z',entries:[timed]},cam).layers[0].points.length,1);
eq(P.composeMapOverlays({...view,view_epoch_utc:'2026-10-31T23:59:59Z',entries:[timed]},cam).layers[0].time_state,'NOT_YET_VALID');
throws(()=>P.composeMapOverlays({...view,entries:[geo,geo]},cam),'DUPLICATE_OVERLAY_ID');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,envelope:{...geo.envelope,body_id:'mars'}}]},cam),'OVERLAY_BODY_OR_FRAME_MISMATCH');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,envelope:{...geo.envelope,frame:'J2000'}}]},cam),'OVERLAY_BODY_OR_FRAME_MISMATCH');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,envelope:{...geo.envelope,source_sha256:'bad'}}]},cam),'EXACT_SOURCE_HASH_REQUIRED');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,envelope:{...geo.envelope,valid_from_utc:earth.epoch_utc}}]},cam),'OVERLAY_VALIDITY_REQUIRED');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,envelope:{...geo.envelope,valid_from_utc:'2026-11-02T00:00:00Z',valid_to_utc:'2026-11-03T00:00:00Z'}}]},cam),'INVALID_OVERLAY_VALIDITY');
throws(()=>P.composeMapOverlays({...view,entries:[{...field,geometry:geo.geometry}]},cam),'FIELD_GEOMETRY_REQUIRES_QUALIFIED_DECODER');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,geometry:[{type:'point',coordinates:[[0,0,1]]}]}]},cam),'ANGULAR_PAIR_REQUIRED');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,geometry:[{type:'polyline',coordinates:Array.from({length:2049},()=>[0,0])}]}]},cam),'OVERLAY_POINT_BUDGET');
throws(()=>P.composeMapOverlays({...view,entries:[{...geo,geometry:[{type:'point',coordinates:[[91,0]]}]}]},cam),'INVALID_PLANETOCENTRIC_COORDINATES');
throws(()=>P.composeMapOverlays({...view,body_id:'saturn',frame:'IAU_SATURN',entries:[{...geo,envelope:{...sat,layer:'terrain'}}]},cam),'OVERLAY_LAYER_NOT_APPLICABLE_OR_UNQUALIFIED');
throws(()=>P.composeMapOverlays({...view,body_id:'mars',frame:'IAU_MARS',entries:[{...geo,envelope:{...env,layer:'ecology'}}]},cam),'OVERLAY_LAYER_NOT_APPLICABLE_OR_UNQUALIFIED');


/* Synthetic fixed-field fixtures; no original source records committed. */
const wxRow=(date,flux=' 80.0')=>{
 const row=Array(130).fill(' ');const put=(a,b,v)=>{const s=String(v).padStart(b-a+1,' ');if(s.length!==b-a+1)throw Error('fixture width');for(let i=0;i<s.length;i++)row[a-1+i]=s[i];};
 put(1,10,date.replace(/-/g,' '));put(12,15,2500);put(17,18,10);
 for(let i=0;i<8;i++){put(20+i*3,21+i*3,10);put(48+i*4,50+i*4,4);}
 put(44,46,80);put(80,82,4);put(84,86,'0.2');put(88,88,1);put(90,92,20);put(94,98,flux);put(100,100,0);put(114,118,' 82.0');return row.join('');
};
const wxText=(rows,extra='')=>'DATATYPE CssiSpaceWeather\nVERSION 1.2\nUPDATED 2025 Mar 21 12:40:00.00\nNUM_OBSERVED_POINTS '+rows.length+'\nBEGIN OBSERVED\n'+rows.join('\n')+'\nEND OBSERVED\n'+extra;
const wx=P.parseSpaceWeatherText(wxText([wxRow('2025-03-20')]));
eq(wx.records.length,1);eq(wx.records[0].kp_times10,Array(8).fill(10));eq(wx.records[0].f107_adjusted_sfu,80);eq(wx.records[0].f107_observed_column_sfu,82);eq(wx.records[0].f107_adjusted_center81_sfu,null);eq(wx.spatial_field,false);eq(wx.live_data,false);eq(wx.raw_bytes_verified,false);ok(Object.isFrozen(wx.records[0].ap));
const more=P.parseSpaceWeatherText(wxText([wxRow('2025-03-19'),wxRow('2025-03-20')]));
const cmp=P.compareSpaceWeatherSnapshots(wx,more);eq(cmp.exact_record_overlap,1);eq(cmp.right_only,1);eq(cmp.left_contained,true);eq(cmp.delete_authorised,false);
const different=P.parseSpaceWeatherText(wxText([wxRow('2025-03-20',' 81.0')]));
eq(P.compareSpaceWeatherSnapshots(wx,different).conflicting_shared_records,1);eq(P.compareSpaceWeatherSnapshots(wx,different).left_contained,false);
const extra='NUM_MONTHLY_FIT_POINTS 1\nMONTHLY_FIT_TYPE CSSI synthetic_fixture\nBEGIN MONTHLY_FIT\n'+wxRow('2026-12-01')+'\nEND MONTHLY_FIT\n';
const monthly=P.parseSpaceWeatherText(wxText([wxRow('2025-03-20')],extra));
eq(monthly.monthly_fit_type,'CSSI synthetic_fixture');
const context=P.spaceWeatherTemporalContext(monthly,'2026-12-02T00:00:00Z');
eq(context.records.length,1);eq(context.records[0].section,'MONTHLY_FIT');eq(context.records[0].period,'MONTHLY_REFERENCE_NOT_DAILY');eq(context.live_data,false);eq(context.geometry,null);
eq(P.spaceWeatherTemporalContext(wx,'2026-12-02T00:00:00Z').records.length,0);
throws(()=>P.parseSpaceWeatherText(wxText([wxRow('2025-02-30')])),'SPACE_WEATHER_DATE_ORDER');
throws(()=>P.parseSpaceWeatherText(wxText([wxRow('2025-03-20'),wxRow('2025-03-20')])),'SPACE_WEATHER_DATE_ORDER');
throws(()=>P.parseSpaceWeatherText(wxText([wxRow('2025-03-20').slice(1)])),'SPACE_WEATHER_FIXED_WIDTH');
throws(()=>P.parseSpaceWeatherText(wxText([wxRow('2025-03-20')]).replace('POINTS 1','POINTS 2')),'SPACE_WEATHER_SECTION_COUNT');
throws(()=>P.parseSpaceWeatherText(wxText([wxRow('2025-03-20','  xx ')])),'SPACE_WEATHER_NUMERIC_FIELD');
throws(()=>P.compareSpaceWeatherSnapshots(wx,{...wx,updated_utc:'2026-01-01T00:00:00Z'}),'SPACE_WEATHER_SNAPSHOT_MISMATCH');
throws(()=>P.compareSpaceWeatherSnapshots(monthly,{...monthly,monthly_fit_type:'different'}),'SPACE_WEATHER_SNAPSHOT_MISMATCH');
throws(()=>P.parseSpaceWeatherText(wxText([wxRow('2025-03-20')],extra.replace('BEGIN MONTHLY_FIT','MONTHLY_FIT_TYPE duplicate\nBEGIN MONTHLY_FIT'))),'SPACE_WEATHER_FIT_METADATA');

console.log(JSON.stringify({status:'PASS',checks,planetary_bodies:P.bodyIds,scoped_extension:'titan',frame_math:'reference_only',source_envelopes:'reference_only_no_raw_acceptance'}));
