import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register,resolveWord,wordFor,proposeRevision,executeReview} from './tir173_five_trit_register.mjs';
import {encodeOrdinal, decodeOrdinal} from './tir173_core.mjs';
test('all 243 values are designated and round-trip in a typed namespace',()=>{
 assert.equal(register.length,243);assert.equal(new Set(register.map(x=>x.code)).size,243);
 for(const v of register) assert.equal(resolveWord(wordFor(v.name)),v);
 assert.equal(register.filter(x=>x.kind==='shape').length,173);
});
test('reserved zero, marker, view controls and ordinals stay distinct',()=>{
 assert.equal(register[0].name,'reserved.zero');
 assert.equal(register[174].name,'marker.noncanonical');
 assert.equal(register[175].name,'view.human');
 assert.equal(register[177].name,'view.raphael');
 assert.equal(decodeOrdinal(encodeOrdinal(1)),1);
 assert.throws(()=>resolveWord({...wordFor('marker.noncanonical'),kind:'shape'}));
 assert.throws(()=>resolveWord({...wordFor('reserved.zero'),kind:'ordinal'}));
});
test('mint is expressible but does not issue authority',()=>{
 assert.equal(resolveWord(wordFor('authority.mint')).kind,'control');
 const current={identity:'cgx:local:synthetic',revision:'s2',contentRoot:'a'.repeat(64),verifiedBindings:['geometry']};
 const result=proposeRevision(current,['geometry','runner','signer','peer']);
 assert.deepEqual(result.missing,['peer','runner','signer']);
 assert.equal(result.baseRevision,'s2');
 assert.equal(result.authorityIssued,false);
 assert.equal(result.writesPerformed,false);
 assert.equal(result.nativeMintPerformed,false);
 assert.equal(proposeRevision(current,['geometry']).disposition,'READY_FOR_REVIEW');
 assert.throws(()=>proposeRevision({...current,contentRoot:'wrong'},['geometry']));
});

test('review interpreter handles only registered pure operators',()=>{
 const r=executeReview({word:wordFor('resolve.describe'),input:{word:wordFor('T173:017')}});
 assert.equal(r.result.slot,17);assert.equal(r.writesPerformed,false);
 assert.equal(executeReview({word:wordFor('authority.mint')}).disposition,'HELD_NO_ADMITTED_HANDLER');
 assert.throws(()=>executeReview({word:wordFor('T173:017')}));
});