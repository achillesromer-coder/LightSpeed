import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeSymbol as e,decodeSymbol as d,resolveViewDefaults as p,describeExpression as x} from './tir173_expression_bridge.mjs';
test('existing ordinal and typed shape both round-trip; zero stays ordinal-only',()=>{
  for(let n=1;n<=173;n++){assert.equal(d('ordinal',e('ordinal',n)),n);assert.equal(d('shape',e('shape',n)),n);}
  assert.equal(e('ordinal',1),'00000');assert.throws(()=>d('shape','00000'));
});
test('digit, marker, lens and unassigned scopes cannot alias shape admission',()=>{
  for(let n=0;n<=9;n++) assert.equal(d('digit',e('digit',n)),n);
  assert.equal(d('marker',e('marker',174)),174);
  assert.throws(()=>d('shape',e('marker',174)));
  for (let n=175;n<=177;n++) assert.equal(d('control',e('control',n)),n);
  assert.throws(()=>e('control',178));assert.throws(()=>d('shape','abcde'));
});
test('profile precedence and explicit sharing',()=>{
  assert.equal(p({session:'compact',profile:'stacked'}).source,'session');
  assert.equal(p({profile:'stacked',viewport:400}).source,'profile');
  assert.equal(p({viewport:400}).layout,'compact');
  assert.deepEqual(p({brand:'Apple',provider:'Google'}),p({brand:'Android'}));
  assert.equal(p().externalSharing,'explicit_opt_in');
});
test('operator revision and sources are explicit, no execution implied',()=>{
  const c=new Map([['optics.reflectance',{revision:'v1',inputs:['medium'],output:'power.ratio'}]]);
  const a={operator:'optics.reflectance',revision:'v1',inputs:['medium.water'],source:'synthetic.fixture'};
  assert.deepEqual(x(a,c).bindings,[{name:'medium',ref:'medium.water'}]);
  assert.equal(x(a,c).executionPerformed,false);
  assert.equal(x({...a,revision:'v2'},c).state,'UNRESOLVED');
  assert.equal(x({...a,inputs:[]},c).state,'UNRESOLVED');
  assert.throws(()=>x({...a,source:'<script>'},c));
});
