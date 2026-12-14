'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ENS = require('../scripts/project-ens');
const Records = require('../scripts/creator-records');
const { Wallet, verifyMessage } = require('../relay/node_modules/ethers');
const wallet = '0x807061df657a7697c04045da7d16d941861caabc';
const canopy = { key: '0e78af11-6bb7-4907-aeb4-23f6ce3ed0e6', website: '' };
const cid = 'bafybeia3rpssssaw66tjeyfjruskllsxtjwzmqxnosrpntk7n6dyxgcuae';
test('ENS association is scoped to the exact project or declared name, not display name', () => {
  assert.equal(ENS.nameFor(wallet, canopy), 'decentcanopy.decentagency.eth');
  assert.equal(ENS.nameFor('0x' + '11'.repeat(20), canopy), '');
  assert.equal(ENS.nameFor(wallet, { key: 'copy', name: 'DecentCanopy', website: '' }), '');
  assert.equal(ENS.nameFor(wallet, { ...canopy, ens: 'custom.eth' }), 'custom.eth');
  assert.equal(ENS.nameFor(wallet, { key: 'bb15e18e-41de-4f79-9479-9ebcc3e5e467' }), 'thegreenteaparty.thejollylama.eth');
  assert.equal(ENS.nameFor(wallet, { key: 'cd695985-650e-472e-8f3b-64cbb9a7f682' }), 'decentbusking.decentagency.eth');
  assert.equal(ENS.nameFor('0x' + '11'.repeat(20), { key: 'cd695985-650e-472e-8f3b-64cbb9a7f682' }), '');
  assert.equal(ENS.nameFor(wallet, { website: 'https://bignuten.thejollylama.eth.limo/' }), 'bignuten.thejollylama.eth');
  assert.equal(ENS.nameFor(wallet, { website: 'https://example.eth.limo.evil.test/' }), '');
});
test('ENS namespace family adds parent-child links across creators without changing signed data', () => {
  const parentName = 'thegreenteaparty.thejollylama.eth';
  const childName = `green-tea-party-kiln-001.${parentName}`;
  const makeNode = (id, wallet, name, ens) => ({ id, name, creatorProjectKey: id, creatorRecord: { wallet, projects: [{ key: id, name, ens }] } });
  const parent = makeNode('parent', wallet, 'The Green Tea Party', parentName);
  const child = makeNode('kiln', '0x' + '22'.repeat(20), 'Kiln', childName);
  const unrelated = makeNode('unrelated', wallet, 'Sibling', 'other.thejollylama.eth');
  const graph = { projects: [parent, child, unrelated], associations: [] };
  const original = JSON.stringify(graph);
  const result = ENS.decorateGraph(graph);
  assert.equal(JSON.stringify(graph), original);
  assert.deepEqual(result.projects, graph.projects);
  assert.equal(result.associations.length, 1);
  assert.equal(result.associations[0].source, 'parent');
  assert.equal(result.associations[0].target, 'kiln');
  assert.equal(result.associations[0].type, 'parent-child');
  assert.equal(result.associations[0].ensNamespace, true);
  assert.match(result.associations[0].note, /not proof/);
  assert.equal(ENS.decorateGraph(result).associations.length, 1);
  const escaped = value => String(value).replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const parentSection = ENS.section(wallet, parent.creatorRecord.projects[0], false, escaped, result);
  assert.match(parentSection, /data-creator-view="kiln"/);
  assert.match(parentSection, /Mama’s project/);
  const childSection = ENS.section(child.creatorRecord.wallet, child.creatorRecord.projects[0], false, escaped, result);
  assert.match(childSection, /Under <button[^>]*data-creator-view="parent"/);
  const duplicate = makeNode('impostor', wallet, 'Other', parentName);
  assert.equal(ENS.decorateGraph({ ...graph, projects: [...graph.projects, duplicate] }).associations.length, 0);
});
test('known Green Tea children link to ENS when no signed project blips exist', () => {
  const section = ENS.section(wallet, { key: 'bb15e18e-41de-4f79-9479-9ebcc3e5e467' }, false, value => value);
  assert.match(section, /https:\/\/explorer\.ens\.domains\/green-tea-party-kiln-001\.thegreenteaparty\.thejollylama\.eth/);
  assert.match(section, /Green Tea Hut #1/);
  assert.doesNotMatch(section, /data-creator-view=/);
});
test('raw-codec IPFS contenthash decodes without hiding resolver errors', async () => {
  const { toUtf8Bytes, sha256 } = require('../relay/node_modules/ethers');
  const raw = '0xe301015512206aaad159d7f4c386bfce288d683706f02559f6962bbf4b5ff2c2a174cbbd157d';
  const decoded = ENS.decodeIpfsContenthash(raw);
  assert.match(decoded, /^ipfs:\/\/bafkrei[a-z2-7]+$/);
  assert.equal(ENS.decodeIpfsContenthash(`0xe30101551220${sha256(toUtf8Bytes('abc')).slice(2)}`),
    'ipfs://bafkreif2pall7dybz7vecqka3zo24irdwabwdi4wc55jznaq75q7eaavvu');
  assert.throws(() => ENS.decodeIpfsContenthash('0xe5011234'), /unsupported/);
  assert.throws(() => ENS.decodeIpfsContenthash(raw + '00'), /unsupported/);
  const error = Object.assign(new Error('Unsupported raw contenthash'), { code: 'UNSUPPORTED_OPERATION', operation: 'getContentHash()', info: { data: raw } });
  const resolver = { getAddress: async () => null, getText: async () => null, getContentHash: async () => { throw error; } };
  assert.equal((await ENS.readProfile('example.eth', { getResolver: async () => resolver })).contenthash, decoded);
  await assert.rejects(ENS.readProfile('example.eth', { getResolver: async () => ({ ...resolver, getContentHash: async () => { throw new Error('RPC failed'); } }) }), /RPC failed/);
});
test('favicon is a bundled PNG derived from ENS avatar and ships in both site formats', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
  assert.match(html, /rel="icon" href="assets\/decentcanopy-ens-favicon\.png"/);
  assert.match(html, /rel="apple-touch-icon" href="assets\/decentcanopy-ens-favicon\.png"/);
  const png = fs.readFileSync(path.join(__dirname, '../assets/decentcanopy-ens-favicon.png'));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 180);
  assert.equal(png.readUInt32BE(20), 180);
  assert.ok(require('../scripts/siteFiles').listSiteFiles().includes('assets/decentcanopy-ens-favicon.png'));
});
test('ENS artwork and proposed contenthash reject unsafe schemes and malformed values', () => {
  assert.equal(ENS.imageUrl(`ipfs://${cid}/art.png`), `https://ipfs.io/ipfs/${cid}/art.png`);
  assert.equal(ENS.imageUrl('https://euc.li/decentcanopy.eth/h'), 'https://euc.li/decentcanopy.eth/h');
  assert.throws(() => ENS.imageUrl('javascript:alert(1)'), /HTTPS/);
  assert.throws(() => ENS.imageUrl('https://user:password@example.com/a'), /HTTPS/);
  assert.throws(() => ENS.imageUrl('ipfs://invalid/a'), /invalid/);
  assert.equal(ENS.contentUri(cid), `ipfs://${cid}`);
  assert.equal(ENS.contentUri(`ipfs://${cid}`), `ipfs://${cid}`);
  for (const invalid of ['invalid', `ipfs://${cid}/index.html`, `https://ipfs.io/ipfs/${cid}`]) assert.throws(() => ENS.contentUri(invalid), /root IPFS CID/);
});
test('actual deployed banner conventions work without a primary address or website contenthash', async () => {
  const calls = [];
  const value = await ENS.readArtwork('planningoffice.decentagency.eth',{getResolver:async()=>({
    getText:async k => {
      calls.push(k);
      return ({header:'https://user:password@bad.invalid/header',banner:null,'com.twitter.header':`ipfs://${cid}/banner.png`})[k];
    }
  })});
  assert.equal(value.avatar,''); assert.equal(value.header,`https://ipfs.io/ipfs/${cid}/banner.png`);
  assert.deepEqual(new Set(calls),new Set(['avatar','header','banner','com.twitter.header']));
  const p = {key:'office-calendar'}, n = {id:`decent-project:${wallet}:${p.key}`,creatorRecord:{wallet},officeProject:{ens:'decentcalendar.decentagency.eth'}};
  assert.equal(ENS.nameFor(wallet,p,n),'decentcalendar.decentagency.eth');
  assert.equal(ENS.nameFor(wallet,{...p,ens:'my-calendar.eth'},n),'my-calendar.eth');
  assert.equal(ENS.nameFor('0x'+'11'.repeat(20),p,n),'');
});
test('weekly reminders trigger at the exact seven-day threshold', () => {
  const week = 7 * 86400000;
  assert.equal(ENS.due(100, 100 + week - 1), false);
  assert.equal(ENS.due(100, 100 + week), true);
  assert.equal(ENS.due(NaN), true);
});
test('ENS onboarding uses independent records, the public website or a published IPFS site, never a guessed website', async () => {
  const load=(text,hash)=>ENS.readArtwork('band.eth',{getResolver:async()=>({getText:async k=>{
    if(k==='header') throw Error('Unavailable');
    return text[k] || null;
  },getContentHash:async()=>hash})},true);
  const result=await load({avatar:`ipfs://${cid}/cover.png`,description:'An album',url:'https://band.example'},null);
  assert.equal(result.avatar,`https://ipfs.io/ipfs/${cid}/cover.png`);assert.equal(result.website,'https://band.example/');
  assert.equal(result.display,'band');assert.equal(result.description,'An album');assert.equal(result.header,'');
  assert.match(result.notices.join(' '),/header unavailable/);
  assert.equal((await load({},`ipfs://${cid}`)).website,'https://band.eth.limo/');
  assert.equal((await load({},null)).website,'');
  assert.match((await load({url:'https://user@unsafe.example'},null)).notices.join(' '),/website unavailable/);
});
test('late ENS reads cannot overwrite another name, a cleared name, or a manual override',async()=>{
  const original=ENS.artworkProfile, waits=[];
  ENS.artworkProfile=()=>new Promise(resolve=>waits.push(resolve));
  try{
    const input={value:'',isConnected:true,closest:()=>({open:true}),setCustomValidity(){}};
    const fields={avatar:{value:''},website:{value:''}}, status={};
    ENS.bindIdentity(input,fields,status);
    input.value='first.eth';input.oninput();const first=ENS.pendingIdentity(input);
    input.value='second.eth';input.oninput();
    fields.website.value='https://manual.test';
    waits[1]({avatar:'https://second.test/img',website:'https://second.test'});await ENS.pendingIdentity(input);
    waits[0]({avatar:'https://first.test/img'});await first;
    assert.equal(fields.avatar.value,'https://second.test/img');assert.equal(fields.website.value,'https://manual.test');
    input.value='third.eth';input.oninput();const third=ENS.pendingIdentity(input);
    input.value='';input.oninput();waits[2]({avatar:'https://third.test/img'});await third;
    assert.equal(fields.avatar.value,'');assert.equal(fields.website.value,'https://manual.test');
  }finally{ENS.artworkProfile=original;}
});
test('latest site CID lookup bypasses stale CDN copies and rejects missing or invalid manifests', async () => {
  const uri = await ENS.latestCanopy(async (url, options) => {
    assert.equal(new URL(url).searchParams.get('t'), '1234');
    assert.equal(options.cache, 'no-store');
    return { ok: true, json: async () => ({ format: 'decentcanopy-site-pin', cid }) };
  }, 1234);
  assert.equal(uri, `ipfs://${cid}`);
  await assert.rejects(ENS.latestCanopy(async () => ({ ok: false, status: 503 })), /503/);
  await assert.rejects(ENS.latestCanopy(async () => ({ ok: true, json: async () => ({ cid }) })), /Invalid/);
});
test('ENS reads resolver records and handles missing resolvers and RPC errors explicitly', async () => {
  const resolver = {
    getAddress: async () => wallet, getContentHash: async () => `ipfs://${cid}`,
    getText: async key => key === 'avatar' ? 'https://euc.li/decentcanopy.eth' : 'https://euc.li/decentcanopy.eth/h',
  };
  const profile = await ENS.readProfile('decentcanopy.eth', { getResolver: async () => resolver });
  assert.equal(profile.avatar, 'https://euc.li/decentcanopy.eth');
  assert.equal(profile.header, 'https://euc.li/decentcanopy.eth/h');
  assert.equal(profile.address, wallet);
  assert.equal(profile.contenthash, `ipfs://${cid}`);
  await assert.rejects(ENS.readProfile('example.eth', { getResolver: async () => null }), /no resolver/);
  await assert.rejects(ENS.readProfile('example.eth', { getResolver: async () => { throw Error('RPC offline'); } }), /RPC offline/);
});
test('optional signed ENS fields preserve all existing signatures and are retained by project replacement', () => {
  const index = require('../data/decent-creators.json');
  for (const entry of index.creators) assert.deepEqual(Records.verify(entry, verifyMessage), entry.record);
  const original = index.creators.find(e => e.record.wallet === wallet).record;
  const project = original.projects.find(p => p.key === canopy.key);
  assert.equal('ens' in project, false);
  const updated = Records.replaceProject(original, { ...project, ens: 'DecentCanopy.eth' });
  assert.equal(updated.projects.find(p => p.key === canopy.key).ens, 'decentcanopy.eth');
  for (const p of original.projects.filter(p => p.key !== canopy.key)) assert.deepEqual(updated.projects.find(other => other.key === p.key), p);
  const blank = Records.replaceProject(original, { ...project, ens: '' });
  assert.deepEqual(blank, original);
  assert.throws(() => Records.replaceProject(original, { ...project, ens: 'https://example.eth/' }), /ASCII ENS/);
  assert.throws(() => Records.replaceProject(original, { ...project, ens: false }), /ENS name/);
  assert.equal(ENS.section(wallet, canopy, false, value => value).includes('data-ens-own="false"'), true);
  assert.equal(ENS.section(wallet, { key: 'none' }, false, value => value), '');
});
test('new ENS-bearing records round-trip through wallet signing and canonical verification', async () => {
  const signer = Wallet.createRandom();
  const base = require('../data/decent-creators.json').creators[0].record;
  const record = Records.validate({ ...base, version: 2, wallet: signer.address, revision: 1, previousCid: null,
    projects: [{ ...base.projects[0], ens: 'my-canopy.eth', related: [] }], funds: [], funding: [], journey: [] });
  const message = Records.message(record);
  const signature = await signer.signMessage(message);
  assert.deepEqual(Records.verify({ message, signature }, verifyMessage), record);
  assert.throws(() => Records.verify({ message: message.replace('my-canopy.eth', 'evil.eth'), signature }, verifyMessage), /authorize/);
});

test('published ENS records cover signed and planning projects without treating aliases as new owners', () => {
  const snapshot = require('../data/ens-publication.json');
  assert.equal(ENS.validatePublication(snapshot), snapshot);
  const escape = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const html = ENS.publishedSection({ officeProject: { id: 'big-nuten' } }, escape);
  assert.match(html, /bignuten\.decentagency\.eth/);
  assert.match(html, /bnute\.decentagency\.eth/);
  assert.match(html, /https:\/\/thejollylama\.github\.io\/BigNuten_Vanilla\//);
  assert.match(html, /https:\/\/explorer\.ens\.domains\/bignuten\.decentagency\.eth\/records/);
  assert.match(html, /Published contenthash/);
  assert.match(html, /Base address/);
  assert.match(html, /not a live synchronization/);
  assert.doesNotMatch(ENS.publishedSection({ officeProject: { id: 'dreach' } }, escape), /ENS \/ IPFS website|Published contenthash/);
  const duplicate = structuredClone(snapshot);
  duplicate.projects[1].names.push(duplicate.projects[0].names[0]);
  assert.throws(() => ENS.validatePublication(duplicate), /Ambiguous/);
});

test('approved artwork travels with both hosts and keeps explicit project art ahead of reviewed defaults', async () => {
  const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
  const Art = require('../scripts/project-art');
  const { officeOverlay } = await import('../scripts/office-projects.mjs');
  const snapshot = ENS.publication, index = require('../data/decent-creators.json');
  const graph = officeOverlay(Records.apply({ projects: [], associations: [] }, index.creators),
    require('../data/agency-map.json'), { mode:'unavailable', snapshot:null }, snapshot);
  const paths = new Set(require('../scripts/siteFiles').listSiteFiles());
  for (const profile of [...Object.values(snapshot.profiles), ...Object.values(snapshot.creators)]) {
    for (const art of Object.values(profile.artwork)) {
      assert.ok(paths.has(art.local));
      const bytes = fs.readFileSync(path.join(__dirname, '..', art.local));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), art.previewSha256);
    }
  }
  for (const project of snapshot.projects) {
    const node = graph.projects.find(n => n.officeProject?.id === project.id);
    assert.ok(node, project.id);
    const info = Art.describe(node, ENS);
    assert.equal(info.explicit.avatar[0].url, snapshot.profiles[project.names[0]].artwork.avatar.local, project.id);
    assert.equal(info.explicit.banner[0].url, snapshot.profiles[project.names[0]].artwork.header.local, project.id);
  }
  const node = structuredClone(graph.projects.find(n => n.creatorProjectKey === canopy.key));
  node.creatorRecord.projects.find(p => p.key === canopy.key).image = 'https://example.org/custom.png';
  assert.equal(Art.describe(node, ENS).explicit.avatar[0].url, 'https://example.org/custom.png');
  const reviewed = snapshot.profiles[snapshot.projects.find(p => p.id === 'decent-canopy').names[0]].artwork.avatar;
  for (const gateway of ['https://ipfs.io/ipfs/', 'https://dweb.link/ipfs/']) {
    node.creatorRecord.projects.find(p => p.key === canopy.key).image = reviewed.uri.replace('ipfs://', gateway);
    assert.equal(Art.describe(node, ENS).explicit.avatar[0].url, reviewed.local, gateway);
  }
});
