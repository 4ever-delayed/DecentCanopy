'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const R = require('../scripts/creator-records');
const identity = require('../scripts/graph-identity');

const base = () => R.validate({ format:'decentcanopy-creator', version:2, consent:true, wallet:'0x'+'1'.repeat(40), name:'Newcomer', bio:'',
  previousCid:null, revision:1, updatedAt:'2026-12-11T19:00:00.000Z', projects:[], funds:[], funding:[], journey:[] });

test('a creator without ENS keeps an uploaded banner; ENS identity still carries its own', () => {
  const art = 'https://gateway.pinata.cloud/ipfs/bafybanner', other = 'https://gateway.pinata.cloud/ipfs/bafyother';
  const uploaded = R.validate(R.setCreatorIdentity(base(), null, '', art));
  assert.deepEqual(R.creatorIdentity(uploaded), { ens:'', header:art });
  assert.ok(R.isCreatorBanner(uploaded.journey[0]) && !R.isBanner(uploaded.journey[0]));
  // Re-saving keeps one entry with the same key; clearing the field removes it.
  const replaced = R.setCreatorIdentity({ ...base(), journey:[...uploaded.journey] }, uploaded, '', other);
  assert.equal(replaced.journey.length, 1);
  assert.equal(replaced.journey[0].key, uploaded.journey[0].key);
  assert.equal(R.creatorIdentity(replaced).header, other);
  assert.deepEqual(R.setCreatorIdentity({ ...base(), journey:[...uploaded.journey] }, uploaded, '', '').journey, []);
  const named = R.setCreatorIdentity(base(), uploaded, 'artist.eth', other);
  assert.deepEqual(R.creatorIdentity(named), { ens:'artist.eth', header:other });
  assert.throws(() => R.setCreatorIdentity(base(), null, '', 'http://127.0.0.1/x.png'), /HTTPS|local/);
});

test('a reloaded signed banner is painted without waiting for or requiring primary ENS', async () => {
  const url = 'https://gateway.pinata.cloud/ipfs/bafybanner';
  const record = JSON.parse(JSON.stringify(R.validate(R.setCreatorIdentity(base(),null,'',url))));
  const node = {id:`decent-creator:${record.wallet}`,kind:'creator',creatorCid:'public',creatorRecord:record,name:record.name};
  let release;
  const updates=[];
  const resolver = identity.create({ens:{artworkProfile:async()=>({header:'https://example.org/fallback.png'})},primaryName:()=>new Promise(done=>{release=done;}),
    loadImage:async src=>({src}),changed:id=>updates.push(id)});
  const state = resolver.get(node);
  await state.initial;
  assert.equal(state.banner,url); assert.equal(state.bannerSource,'Creator profile banner');
  assert.deepEqual(updates,[node.id]);
  release('newcomer.eth'); await state.ready;
  assert.equal(state.banner,url);
});
