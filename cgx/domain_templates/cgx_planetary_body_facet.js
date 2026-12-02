/* Cognigrex planetary facet: source-qualified, portable body-scoped math and capability planning.
   This is a reusable read-only capability, NOT a second registry, ephemeris solver,
   planetary weather model, native CGX mint, or scientifically resolved raster data. */
(function (scope, factory) {
  'use strict';
  const facet = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = facet;
  if (scope) scope.CGXPlanetaryFacet = facet;
})(typeof globalThis === 'object' ? globalThis : undefined, function () {
  'use strict';
  const PI = Math.PI, DEG = PI / 180;
  const bodies = Object.freeze({
    earth: Object.freeze({
      id:'earth',naif_id:399,label:'Earth',frame:'IAU_EARTH',kind:'solid',
      axes_km:Object.freeze([6378.137,6378.137,6356.752314245]),
      reference:'WGS84 reference spheroid for educational geometry; high-precision ECEF requires ITRF/EOP',
      height_reference:'spheroid', coordinate:'planetocentric/east-positive',
      weather:'EARTH_METEO_SOURCE_REQUIRED',visual:'SOURCE_IMAGE_AVAILABLE_IN_EARTH_ONLY_VIEW',
      source:'https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/pck.html',
      source_status:'BOUNDED_APPROXIMATION_NOT_LOADED_KERNEL'
    }),
    mars: Object.freeze({
      id:'mars',naif_id:499,label:'Mars',frame:'IAU_MARS',kind:'solid',
      axes_km:Object.freeze([3396.19,3396.19,3376.20]),
      reference:'Approximate reference radii; confirm with loaded PCK before ephemeris or survey work',
      height_reference:'reference_spheroid',coordinate:'planetocentric/east-positive',
      weather:'MARS_MCD_OR_OBSERVATION_REQUIRED',visual:'PROCEDURAL_PLACEHOLDER_ONLY',
      source:'https://www-mars.lmd.jussieu.fr/mars/info_web/',
      source_status:'BOUNDED_APPROXIMATION_NOT_LOADED_KERNEL'
    }),
    saturn: Object.freeze({
      id:'saturn',naif_id:699,label:'Saturn',frame:'IAU_SATURN',kind:'gas_giant',
      axes_km:Object.freeze([60268,60268,54364]),
      reference:'Approximate reference ellipsoid at conventional 1-bar pressure level; not a physical surface',
      height_reference:'one_bar_pressure_level',coordinate:'planetocentric/east-positive',
      weather:'SATURN_PRESSURE_LEVEL_OBSERVATION_REQUIRED',visual:'PROCEDURAL_PLACEHOLDER_ONLY',
      source:'https://science.nasa.gov/saturn/facts/',
      source_status:'BOUNDED_APPROXIMATION_NOT_LOADED_KERNEL'
    })
  });
  const bodyIds=Object.freeze(Object.keys(bodies));
  function fail(code){ throw new Error(code); }
  function finite(n,code='NON_FINITE_NUMBER'){if(typeof n!=='number'||!Number.isFinite(n))fail(code);return n;}
  function body(id){if(typeof id!=='string'||!Object.hasOwn(bodies,id))fail('UNKNOWN_BODY');return bodies[id];}
  function wrapLongitude(x){finite(x); let r=((x+180)%360+360)%360-180; return Object.is(r,-0)?0:r;}
  function location(id,lat_deg,lon_deg){
    let b=body(id);finite(lat_deg);finite(lon_deg);if(lat_deg < -90||lat_deg>90||Math.abs(lon_deg)>36000)fail('INVALID_PLANETOCENTRIC_COORDINATES');
    return Object.freeze({body_id:b.id,frame:b.frame,latitude_deg:lat_deg,longitude_deg:wrapLongitude(lon_deg),coordinate_type:'planetocentric/east-positive'});
  }
  function radiusAt(id,lat_deg,lon_deg){
    const loc=location(id,lat_deg,lon_deg),[a,b,c]=body(id).axes_km, t=loc.latitude_deg*DEG,l=loc.longitude_deg*DEG;
    let dx=Math.cos(t)*Math.cos(l),dy=Math.cos(t)*Math.sin(l),dz=Math.sin(t);
    const R=1/Math.sqrt(dx*dx/(a*a)+dy*dy/(b*b)+dz*dz/(c*c));
    return R;
  }
  function bodyFixedXYZ(id,lat_deg,lon_deg,height_km=0){
    let b=body(id),L=location(id,lat_deg,lon_deg);finite(height_km);
    if(b.kind==='gas_giant' && height_km!==0)fail('GAS_GIANT_HAS_NO_SURFACE_ALTITUDE_DATUM');
    if(Math.abs(height_km)>1000000||radiusAt(id,lat_deg,lon_deg)+height_km<=0)fail('INVALID_HEIGHT');
    const rad=radiusAt(id,lat_deg,lon_deg)+height_km,lat=L.latitude_deg*DEG,lon=L.longitude_deg*DEG;
    return Object.freeze({body_id:b.id,frame:b.frame,representation:'REFERENCE_ELLIPSOID_RADIAL',units:'km',
      x_km:rad*Math.cos(lat)*Math.cos(lon),y_km:rad*Math.cos(lat)*Math.sin(lon),z_km:rad*Math.sin(lat),
      coordinate_type:'planetocentric/east-positive',not_ephemeris_transformed:true});
  }
  function angularSeparation(a,b){
    if(!a||!b||a.body_id!==b.body_id||a.frame!==b.frame)fail('CROSS_BODY_OR_FRAME_DISTANCE_FORBIDDEN');
    const lat1=a.latitude_deg*DEG,lat2=b.latitude_deg*DEG,dd=(b.longitude_deg-a.longitude_deg)*DEG;
    const ss=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dd/2)**2;
    return 2*Math.asin(Math.min(1,Math.sqrt(Math.max(0,ss))));
  }
  function greatCircleKm(id,p,q){
    if(body(id).kind!=='solid')fail('NO_SOLID_SURFACE_ROUTE');
    let a=location(id,p.lat,p.lon),b=location(id,q.lat,q.lon),[x,y,z]=body(id).axes_km;
    const mean=(x+y+z)/3;
    return Object.freeze({body_id:id,distance_km:mean*angularSeparation(a,b),
      method:'SPHERICAL_MEAN_RADIUS_APPROXIMATION',not_ground_route:true});
  }
  function normalisePressurePa(p){finite(p);if(p<=0||p>1e10)fail('INVALID_PRESSURE');return p;}
  const layer_specs=Object.freeze({
    globe:Object.freeze({id:'globe',owners:['Earth.cgx','Raphael.cgx'],requires:[],procedure:'PURE_PROJECTIVE_RENDER',science:'ILLUSTRATIVE_GEOMETRY'}),
    weather:Object.freeze({id:'weather',owners:['Eco.cgx','Earth.cgx'],requires:['body_matched_observation_or_model','epoch','coordinates','pressure_or_height_datum','units','rights'],procedure:'FIELD_ENVELOPE_VALIDATION_ONLY',science:'MODEL_DATA_REQUIRED'}),
    terrain:Object.freeze({id:'terrain',owners:['Earth.cgx','Eco.cgx','Romer.cgx'],requires:['body_specific_topography_source','crs','vertical_datum','time','rights'],procedure:'SOURCE_BOUND_RENDER',science:'NO_SYNTHETIC_TERRAIN_EVIDENCE'}),
    ecology:Object.freeze({id:'ecology',owners:['Eco.cgx'],requires:['local_habitat_evidence','ecological_sampling','stewardship_review'],procedure:'OBSERVATION_AND_MODEL_JOIN',science:'ECO_CONTEXT_SPECIFIC'}),
    trajectory:Object.freeze({id:'trajectory',owners:['Romer.cgx','EMASSC.cgx'],requires:['ephemeris','frame_transform','epoch','dynamical_model','solver_execution_receipt'],procedure:'NAIF_OR_GMAT_BOUND_EXECUTION',science:'NO_NATIVE_SOLVER_IN_FACET'}),
    atmosphere:Object.freeze({id:'atmosphere',owners:['Earth.cgx','Eco.cgx','EMASSC.cgx'],requires:['body_matched_vertical_profiles','pressure_datum','coordinates','epoch','source_and_units'],procedure:'COLUMN_MODEL_BOUND',science:'NO_SHARED_EARTH_COMPOSITION_ASSUMPTION'})
  });
  for(const layer of Object.values(layer_specs)){Object.freeze(layer.owners);Object.freeze(layer.requires);}
  function capability(id,name){
    const b=body(id);if(typeof name!=='string'||!Object.hasOwn(layer_specs,name))fail('UNKNOWN_LAYER');const layer=layer_specs[name];
    let state='HOLD_SOURCE_OR_RUNTIME',required=[...layer.requires],reason='Verified body-specific source and native execution evidence required';
    if(name==='globe'){state='LOCAL_PROJECTION_ONLY';required=[];reason='Illustrative body-specific reference projection, not survey-grade terrain';}
    if(name==='ecology'&&b.kind!=='solid'){state='NOT_APPLICABLE';required=[];reason='Surface ecology tool not applicable to a gas giant';}
    if(name==='ecology'&&id!=='earth'&&b.kind==='solid'){state='HOLD_NO_EVIDENCE';reason='No ecological evidence admitted for this body';}
    if(name==='terrain'&&b.kind!=='solid'){state='NOT_APPLICABLE';required=[];reason='A gas giant has no solid-ground terrain datum';}
    return Object.freeze({body_id:id,layer:name,state,required:Object.freeze(required),reason,owners:layer.owners,procedure:layer.procedure,model_status:layer.science});
  }
  function bodyWorkset(id,layers=Object.keys(layer_specs)){
    if(!Array.isArray(layers)||layers.length>20)fail('INVALID_WORKSET');body(id);
    return Object.freeze({schema:'cgx/planetary-body-facet',body_id:id,frame:body(id).frame,
      layers:Object.freeze([...new Set(layers)].map(x=>capability(id,x))),
      source_validation_required:true,native_registered:false,datum_verified_from_pck:false});
  }
  function validUtcEpoch(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))return false;
    const t=Date.parse(value);if(!Number.isFinite(t))return false;
    const canonical=value.replace(/(?:\.(\d{1,3}))?Z$/,(_,fraction)=>'.'+(fraction||'').padEnd(3,'0')+'Z');
    return new Date(t).toISOString()===canonical;
  }
  function validateFieldEnvelope(envelope){
    if(!envelope||typeof envelope!=='object'||Array.isArray(envelope))fail('FIELD_ENVELOPE_REQUIRED');
    if(JSON.stringify(envelope).length>65536)fail('FIELD_ENVELOPE_TOO_LARGE');
    const id=envelope.body_id;const b=body(id);
    if(!['weather','atmosphere','terrain'].includes(envelope.layer))fail('INVALID_FIELD_LAYER');
    if(envelope.frame!==b.frame)fail('BODY_FRAME_MISMATCH');
    if(envelope.coordinate_type!=='planetocentric/east-positive')fail('COORDINATE_CONVENTION_MISMATCH');
    if(!validUtcEpoch(envelope.epoch_utc))fail('INVALID_EPOCH');
    if(typeof envelope.source_id!=='string'||envelope.source_id.length<3||envelope.source_id.length>256)fail('SOURCE_ID_REQUIRED');
    if(typeof envelope.source_sha256!=='string'||!/^[a-f0-9]{64}$/.test(envelope.source_sha256))fail('EXACT_SOURCE_HASH_REQUIRED');
    if(typeof envelope.license_ref!=='string'||!envelope.license_ref.trim()||envelope.license_ref.length>300)fail('RIGHTS_REFERENCE_REQUIRED');
    if(!Array.isArray(envelope.variables)||!envelope.variables.length||envelope.variables.length>64||Array.from(envelope.variables).some(v=>!v||typeof v!=='object'||Array.isArray(v)||typeof v.name!=='string'||typeof v.unit!=='string'||!v.name.trim()||!v.unit.trim()||v.name.length>128||v.unit.length>128))fail('VARIABLE_UNITS_REQUIRED');
    if(new Set(envelope.variables.map(v=>v.name.trim())).size!==envelope.variables.length)fail('DUPLICATE_FIELD_VARIABLE');
    if(b.kind==='gas_giant'&&(envelope.layer==='terrain'||envelope.terrain_surface===true))fail('NO_SATURN_SOLID_TERRAIN');
    if(b.kind==='gas_giant'){
      if(envelope.vertical_coordinate!=='pressure_pa')fail('PRESSURE_LEVEL_REQUIRED');normalisePressurePa(envelope.level_value);
    }else if(envelope.vertical_coordinate==='altitude_km'){
      finite(envelope.level_value);
    }else if(envelope.vertical_coordinate==='pressure_pa'){
      normalisePressurePa(envelope.level_value);
    }else fail('VERTICAL_COORDINATE_REQUIRED');
    return Object.freeze({state:'REFERENCED_DATA_NOT_ADMITTED',body_id:id,layer:envelope.layer,frame:b.frame,
      source_hash_present:true,owner_review_required:true,raw_bytes_verified:false,actual_field_loaded:false,source_rights_approved:false,
      data_not_interpreted_as_truth:true});
  }

  // Shared, source-referenced overlay projection. This is not a field decoder,
  // ephemeris transform, geodesic solver, rights decision, or native admission.
  function projectOverlayPoint(id,point,camera){
    if(!point||!camera)fail('OVERLAY_POINT_AND_CAMERA_REQUIRED');
    const p=location(id,point.latitude_deg,point.longitude_deg);
    const v=location(id,camera.latitude_deg,camera.longitude_deg);
    const t=p.latitude_deg*DEG,l=p.longitude_deg*DEG,phi=v.latitude_deg*DEG,theta=v.longitude_deg*DEG;
    const X=Math.cos(t)*Math.sin(l),Y=Math.sin(t),Z=Math.cos(t)*Math.cos(l);
    // Inverse of the existing planetary canvas camera transform.
    const y=Y*Math.cos(phi)+Z*Math.sin(phi),z1=-Y*Math.sin(phi)+Z*Math.cos(phi);
    const x=X*Math.cos(theta)-z1*Math.sin(theta),depth=X*Math.sin(theta)+z1*Math.cos(theta);
    return Object.freeze({x,y,visible:depth>=0,depth});
  }
  function composeMapOverlays(workset,camera){
    if(!workset||typeof workset!=='object'||workset.schema!=='cgx/planetary-overlay-workset/1')fail('OVERLAY_WORKSET_REQUIRED');
    if(JSON.stringify(workset).length>131072)fail('OVERLAY_BUDGET');
    const b=body(workset.body_id);
    if(workset.frame!==b.frame||workset.coordinate_type!=='planetocentric/east-positive')fail('OVERLAY_FRAME_OR_COORDINATE_MISMATCH');
    if(!validUtcEpoch(workset.view_epoch_utc))fail('INVALID_OVERLAY_VIEW_EPOCH');
    location(b.id,camera?.latitude_deg,camera?.longitude_deg);
    if(!Array.isArray(workset.entries)||!workset.entries.length||workset.entries.length>32)fail('OVERLAY_ENTRY_BUDGET');
    const view=Date.parse(workset.view_epoch_utc),seen=new Set();
    let pointCount=0;
    const layers=Array.from(workset.entries,entry=>{
      if(!entry||typeof entry.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(entry.id)||seen.has(entry.id))fail('INVALID_OR_DUPLICATE_OVERLAY_ID');
      seen.add(entry.id);
      const e=entry.envelope;
      if(!e||e.body_id!==b.id||e.frame!==b.frame||e.coordinate_type!==workset.coordinate_type)fail('OVERLAY_BODY_OR_FRAME_MISMATCH');
      if(!validUtcEpoch(e.epoch_utc))fail('INVALID_EPOCH');
      if(typeof e.source_id!=='string'||!e.source_id.trim()||e.source_id.length>256||typeof e.source_sha256!=='string'||!/^[a-f0-9]{64}$/.test(e.source_sha256))fail('EXACT_SOURCE_HASH_REQUIRED');
      if(typeof e.license_ref!=='string'||!e.license_ref.trim()||e.license_ref.length>300)fail('RIGHTS_REFERENCE_REQUIRED');
      const cap=capability(b.id,e.layer);
      if(cap.state==='NOT_APPLICABLE'||cap.state==='HOLD_NO_EVIDENCE')fail('OVERLAY_LAYER_NOT_APPLICABLE_OR_UNQUALIFIED');
      const epoch=Date.parse(e.epoch_utc);
      let from=epoch,to=epoch;
      if(Object.hasOwn(e,'valid_from_utc')||Object.hasOwn(e,'valid_to_utc')){
        if(!validUtcEpoch(e.valid_from_utc)||!validUtcEpoch(e.valid_to_utc))fail('OVERLAY_VALIDITY_REQUIRED');
        from=Date.parse(e.valid_from_utc);to=Date.parse(e.valid_to_utc);
        if(from>epoch||to<epoch||from>to)fail('INVALID_OVERLAY_VALIDITY');
      }
      const time_state=view<from?'NOT_YET_VALID':view>to?'OUTSIDE_VALIDITY':'WITHIN_DECLARED_VALIDITY';
      const segments=[],points=[];
      if(entry.kind==='field'){
        validateFieldEnvelope(e);
        if(Object.hasOwn(entry,'geometry'))fail('FIELD_GEOMETRY_REQUIRES_QUALIFIED_DECODER');
      }else if(entry.kind==='geometry'){
        // Geometry review accepts only 2D angular samples. It cannot imply
        // altitude, physical surface distance, an orbit or a measured field.
        if(!Array.isArray(entry.geometry)||entry.geometry.length>256||entry.geometry.length===0)fail('OVERLAY_GEOMETRY_REQUIRED');
        for(const shape of entry.geometry){
          if(!shape||!['point','polyline'].includes(shape.type)||!Array.isArray(shape.coordinates)||shape.coordinates.length<(shape.type==='point'?1:2)||(shape.type==='point'&&shape.coordinates.length!==1))fail('INVALID_OVERLAY_GEOMETRY');
          pointCount+=shape.coordinates.length;if(pointCount>2048)fail('OVERLAY_POINT_BUDGET');
          const projected=Array.from(shape.coordinates,p=>{
            if(!Array.isArray(p)||p.length!==2)fail('ANGULAR_PAIR_REQUIRED');
            return projectOverlayPoint(b.id,{latitude_deg:p[0],longitude_deg:p[1]},camera);
          });
          if(time_state!=='WITHIN_DECLARED_VALIDITY')continue;
          if(shape.type==='point'){if(projected[0].visible)points.push(projected[0]);}
          else for(let i=1;i<projected.length;i++){
            // Conservative limb handling: omit any segment with a hidden endpoint.
            // No guessed horizon interpolation or far-side connection.
            if(projected[i-1].visible&&projected[i].visible)segments.push(Object.freeze([projected[i-1],projected[i]]));
          }
        }
      }else fail('UNKNOWN_OVERLAY_KIND');
      return Object.freeze({id:entry.id,kind:entry.kind,layer:e.layer,source_id:e.source_id,source_sha256:e.source_sha256,
        license_ref:e.license_ref,epoch_utc:e.epoch_utc,time_state,capability_state:cap.state,
        points:Object.freeze(points),segments:Object.freeze(segments),
        raw_bytes_verified:false,source_rights_approved:false,actual_field_loaded:false,scientific_validation:false});
    });
    return Object.freeze({schema:'cgx/planetary-overlay-projection/1',body_id:b.id,frame:b.frame,view_epoch_utc:workset.view_epoch_utc,
      coordinate_type:workset.coordinate_type,projection:'EXISTING_REFERENCE_ORTHOGRAPHIC_CAMERA',layers:Object.freeze(layers),
      total_angular_samples:pointCount,native_registered:false,scientific_validation:false,review_only:true});
  }

  function samplePalette(id,lat,lon){
    body(id);finite(lat);finite(lon);
    // Procedural visualization ONLY; RGB values are synthetic, NOT instrument observations.
    const w=Math.sin(lat*0.094+lon*0.018)*Math.cos(lon*0.039-lat*0.021);
    if(id==='mars'){
      const craters=Math.sin(lat*0.49+3*Math.cos(lon*.08))*Math.sin(lon*.48);
      const h=(w+craters*.4)*24;return [Math.round(158+h),Math.round(75+h*.75),Math.round(49+h*.45)];
    }
    if(id==='saturn'){
      const band=Math.sin(lat*.32+Math.sin(lat*.076)*2.4)+.35*Math.cos(lat*.09);
      const tint=band*16;return [Math.round(191+tint),Math.round(162+tint*.86),Math.round(113+tint*.68)];
    }
    const ocean=w<-.10;
    if(ocean)return [Math.round(19+7*w),Math.round(72+13*w),Math.round(111+18*w)];
    const snow=Math.abs(lat)>65;
    if(snow)return [186,211,211];
    return [Math.round(50+12*w),Math.round(116+21*w),Math.round(78+17*w)];
  }
  function createBodyAdapter(descriptor){
    // A scoped descriptor is not a new global registry entry. Native admission remains external.
    if(!descriptor||typeof descriptor!=='object'||Array.isArray(descriptor))fail('BODY_DESCRIPTOR_REQUIRED');
    const {id,naif_id,frame,kind,axes_km,source}=descriptor;
    if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{1,40}$/.test(id))fail('INVALID_BODY_ID');
    if(Object.hasOwn(bodies,id))fail('BUILTIN_BODY_SHADOW_FORBIDDEN');
    if(!Number.isInteger(naif_id)||naif_id<1||naif_id>999999)fail('NAIF_ID_REQUIRED');
    if(typeof frame!=='string'||!/^IAU_[A-Z][A-Z0-9_]{1,35}$/.test(frame))fail('BODY_FRAME_REQUIRED');
    if(!['solid','gas_giant'].includes(kind))fail('BODY_CLASS_REQUIRED');
    if(!Array.isArray(axes_km)||axes_km.length!==3)fail('BODY_RADII_REQUIRED');
    const fixedAxes=Object.freeze(Array.from(axes_km));
    if(fixedAxes.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<=0||v>10000000))fail('BODY_RADII_REQUIRED');
    if(typeof source!=='string'||!/^https:\/\//.test(source))fail('BODY_SOURCE_REQUIRED');
    const ref=Object.freeze({id,naif_id,frame,kind,axes_km:fixedAxes,source,
      verified_pck:false,semantic_authority:'SOURCE_REVIEW_ONLY'});
    const loc=(lat,lon)=>{finite(lat);finite(lon);if(lat< -90||lat>90||Math.abs(lon)>36000)fail('INVALID_PLANETOCENTRIC_COORDINATES');
      return Object.freeze({body_id:id,frame,latitude_deg:lat,longitude_deg:wrapLongitude(lon),coordinate_type:'planetocentric/east-positive'});};
    const rad=(lat,lon)=>{let p=loc(lat,lon),t=p.latitude_deg*DEG,l=p.longitude_deg*DEG,[a,b,c]=fixedAxes;
      return 1/Math.sqrt((Math.cos(t)*Math.cos(l)/a)**2+(Math.cos(t)*Math.sin(l)/b)**2+(Math.sin(t)/c)**2);};
    const xyz=(lat,lon,h=0)=>{let p=loc(lat,lon);finite(h);if(kind==='gas_giant'&&h!==0)fail('GAS_GIANT_HAS_NO_SURFACE_ALTITUDE_DATUM');
      if(Math.abs(h)>1e6||rad(lat,lon)+h<=0)fail('INVALID_HEIGHT');const R=rad(lat,lon)+h,t=p.latitude_deg*DEG,l=p.longitude_deg*DEG;
      return Object.freeze({body_id:id,frame,x_km:R*Math.cos(t)*Math.cos(l),y_km:R*Math.cos(t)*Math.sin(l),z_km:R*Math.sin(t),
        units:'km',not_ephemeris_transformed:true,source_status:'UNVERIFIED_PCK_DESCRIPTOR'});};
    const route=(p,q)=>{if(kind!=='solid')fail('NO_SOLID_SURFACE_ROUTE');const a=loc(p.lat,p.lon),b=loc(q.lat,q.lon);
      return Object.freeze({body_id:id,distance_km:fixedAxes.reduce((x,y)=>x+y,0)/3*angularSeparation(a,b),
        method:'SPHERICAL_MEAN_RADIUS_APPROXIMATION',not_ground_route:true});};
    return Object.freeze({descriptor:ref,location:loc,radiusAt:rad,bodyFixedXYZ:xyz,greatCircleKm:route,
      local_projection_only:true,requires_source_qualification:true,native_registered:false});
  }
  function inspectFacet(){
    return Object.freeze({schema:'cgx/planetary-body-facet',root:'Cognigrex.cgx',stable_carrier:'Earth.cgx',
      source_authority:'BODY_SPECIFIC',bodies:bodyIds,layer_names:Object.keys(layer_specs),
      native_registered:false,model_trained:false,atmosphere_solver:false,ephemeris_solver:false,
      procedural_render_data:false,safe_to_publish_source_only:true});
  }
  return Object.freeze({bodies,bodyIds,layer_specs,body,location,wrapLongitude,radiusAt,bodyFixedXYZ,
    angularSeparation,greatCircleKm,normalisePressurePa,capability,bodyWorkset,validateFieldEnvelope,
    samplePalette,createBodyAdapter,inspectFacet,projectOverlayPoint,composeMapOverlays});
});
