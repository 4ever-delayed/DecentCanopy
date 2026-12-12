import test from 'node:test';
import assert from 'node:assert/strict';
import { editionNumber, editionURL, sharedOfferIndex } from '../scripts/edition-share.mjs';
import { resolveSharedEdition } from '../scripts/creator-sale-inventory.mjs';
import { ESCROW, NFT, SELLER } from '../scripts/supporter-connections.mjs';
import view from '../scripts/share-view.js';

test('an exact offer link opens the edition panel without carrying the sender’s filters, wallet or camera', () => {
  const url = new URL(editionURL('https://example.test/DecentCanopy/?mode=archive&x=3&wallet=private#old',
    {collection:NFT.toUpperCase(),tokenId:'85',market:SELLER,listingId:'0'}));
  assert.equal(url.pathname,'/DecentCanopy/'); assert.equal(url.hash,'');
  assert.deepEqual(view.read(url.href),{entity:`supporter-edition:8453:${NFT}:85`,focus:true,details:true});
  assert.deepEqual([...url.searchParams.keys()].sort(),['canopy','view','entity','focus','details','offerMarket','holderOffer'].sort());
  assert.equal(url.searchParams.get('holderOffer'),'0'); assert.equal(url.searchParams.get('offerMarket'),SELLER);
  assert.ok(!new URL(editionURL(url.href,{collection:NFT,tokenId:'85'})).searchParams.has('holderOffer'));
  assert.throws(()=>editionURL(url.href,{collection:NFT,tokenId:2n**256n}));
});

test('listing zero is scoped to its market; expired links never fall back to another offer', () => {
  const rows = [ESCROW, SELLER].map(market => ({collection:NFT,tokenId:'85',market,listingId:'0'}));
  const params = new URL(editionURL('https://example.test/',rows[1])).searchParams, id = params.get('entity');
  assert.equal(sharedOfferIndex(params,id,rows),1);
  assert.equal(sharedOfferIndex(params,id,[rows[0]]),-1);
  assert.equal(sharedOfferIndex(params,id,[]),-1);
  params.delete('offerMarket'); assert.equal(sharedOfferIndex(params,id,rows),-1);
  params.delete('holderOffer'); assert.equal(sharedOfferIndex(params,id,rows),null);
});

test('a shared mint needs no purchase history: verify the Base issuer, reject unminted IDs and other collections',async () => {
  const id=`supporter-edition:8453:${NFT}:85`, issuer='0x'+'11'.repeat(20);
  let minted=1n;
  const read=async fn=>({rows:await fn({ethers:{ZeroAddress:'0x'+'00'.repeat(20),isAddress:()=>true,Contract:class{
    totalMinted=async(token,at)=>{assert.equal(token,'85');assert.deepEqual(at,{blockTag:88});return minted;};
    productCreator=async()=>issuer;
  }},blockTag:88})});
  assert.equal((await resolveSharedEdition(id,read)).issuer,issuer);
  minted=0n; await assert.rejects(resolveSharedEdition(id,read),/not been minted/);
  assert.equal(editionNumber(id.replace(NFT,SELLER)),null);
  await assert.rejects(resolveSharedEdition(id+':other',()=>assert.fail()),/Invalid/);
});
