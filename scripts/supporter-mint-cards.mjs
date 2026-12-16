import { artwork, autoForSale, currentProject, editionFields, journalKey, fitForSale, lockSeries, mintConfig, mintPlan, saleRoom, mintWallet, offerUnits, prepareSeries, restoreSeries, reviewSeries, royaltyBps, savedEditionDraft, checkSavedEdition } from './supporter-mint-session.mjs';
import { prepareAndUpload, walletSigner, UPLOAD_STAGES } from './creator-image-upload.mjs';
import { walletProvider } from './canopy-wallet.mjs';
import { parseRecipients } from './vendor/market/edition-airdrop.mjs';

const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const action = (key,label,light=false) => `<button type="button" data-mint-action="${key}" class="${light?'mint-quiet':'mint-next'}">${esc(label)}</button>`;
const field = (key,title,v,extra='') => `<label>${esc(title)}<input data-field="${key}" value="${esc(v)}" ${extra}></label>`;
const unitField = (key,title,v) => field(key,title,v,'inputmode="numeric" maxlength="20"');
const royaltyInfo = ['💸 Your cut each time a collector resells on Decent Market: 5% of a 20 USDC resale is 1 USDC.',
  '🔒 Set at mint for this series. Your own sales don’t pay it.',
  '⚖️ Higher earns you more per resale; lower leaves resellers more. Other markets may not pay it.'];
const receipt = (hash,label) => `<a href="https://basescan.org/tx/${esc(hash)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const short = a => `${a.slice(0,6)}…${a.slice(-4)}`;
const campaignId = s => /^[\w-]{1,128}$/.test(s || '') ? s : '';
const dialog = document.createElement('dialog');
dialog.className = 'canopy-mint-cards'; dialog.id = 'canopy-mint-cards'; dialog.setAttribute('aria-labelledby','mint-card-title');
dialog.innerHTML = `<div class="mint-ribbon"><small data-mint-crumb></small><button type="button" data-mint-close aria-label="Close Supporter mint">✕</button></div>
  <h2 id="mint-card-title" tabindex="-1"></h2><div data-mint-body></div><p data-mint-status role="status" aria-live="polite"></p>`;
document.body.append(dialog);
const at = sel => dialog.querySelector(sel), body = at('[data-mint-body]'), title = at('h2'), status = at('[data-mint-status]');
let state;
function stage(s, id) { s.stage=id; status.textContent=''; paint(s); title.focus({preventScroll:true}); dialog.scrollTop=0; }
function buttonsDisabled(on) {
  body.inert=on; at('[data-mint-close]').disabled=on; dialog.setAttribute('aria-busy',String(on));
}
function identity(s) {
  const w=window.decentCanopyWallet;
  if (w?.address?.toLowerCase() !== s.owner || w.chainId !== 8453) throw Error('Connect the project creator’s wallet on Base in the Canopy header. No transaction was requested.');
}
function remember(s) { for(const el of body.querySelectorAll('[data-field]')) s.d[el.dataset.field]=el.type==='checkbox'?el.checked:el.value; }
function artProof(value,label) {
  let url='', hint='No artwork selected';
  if(value?.trim()) {
    try { url=artwork(value.trim()).replace(/^ipfs:\/\//,'https://ipfs.io/ipfs/'); hint='Loading preview…'; }
    catch(error) { hint=error.message; }
  }
  return `<figure class="mint-proof"><figcaption>${label}</figcaption><div class="mint-art"><span>${esc(hint)}</span>${url ? `<img src="${esc(url)}" alt="${label}" referrerpolicy="no-referrer">` : ''}</div></figure>`;
}
function proofs(d) {
  return artProof(d.image,'Token front')+(d.back?.trim()?artProof(d.back,'Token back'):'');
}
const pickArt = (key,label) => `<button type="button" class="mint-quiet" data-mint-pick="${key}">📷 ${label}</button><input type="file" data-mint-file="${key}" accept="image/png,image/jpeg,image/webp" hidden>`;
function watchPreviews() {
  for(const img of body.querySelectorAll('.mint-art img')) {
    const note=img.previousElementSibling;
    const update=()=>{img.hidden=!img.naturalWidth; note.hidden=!img.hidden; if(img.hidden) note.textContent='Preview unavailable. Check this image before minting.';};
    img.onload=img.onerror=update;
    if(img.complete) update();
  }
}
function titleCard(s) {
  const d=s.d;
  return `<section aria-label="Collectible artwork"><strong>Collectible artwork</strong><div data-art-proofs>${proofs(d)}</div><p class="mint-hint">${s.project.image?'Keep your project cover or choose a different file.':'Choose the front collectors will see.'} Uploading is public and does not change your project.</p>`+
    pickArt('image','Upload front artwork')+`</section>`+field('name','Edition name',d.name,'maxlength="120"')+
    `<label>What will this edition support?<textarea data-field="description" maxlength="1200" rows="2">${esc(d.description)}</textarea></label>`+
    `<details><summary>Artwork links &amp; optional back</summary>${field('image','Front image · HTTPS or IPFS',d.image,'maxlength="2048"')}${pickArt('back','Upload optional back')}${field('back','Back image · HTTPS or IPFS',d.back,'maxlength="2048"')}</details>`+
    action('plan','Next · editions');
}
const saleInfo=['🏷 How many editions go on the Market right after minting, so supporters can buy them.',
  '🧮 It fills itself: everything minted, minus the Agency gift, any airdrop and 1 kept for you. No math needed.',
  '🤲 Want more for yourself? Lower it. The rest stay in your wallet, and you can list them later from your project panel.',
  '0 lists nothing. Supporters can’t buy until you list.'];
function planCard(s) {
  const d=s.d;
  const donationHint="(we think you'll be a hit and want in on the action!)";
  return `<div class="mint-quantities">${unitField('amount','Mint in total',d.amount)}<div class="mint-for-sale">${unitField('list','For sale now',d.list)}<button type="button" class="mint-info" aria-label="What the For sale number means" aria-expanded="false" aria-controls="mint-sale-info">ⓘ</button></div></div>
    <ul id="mint-sale-info" class="mint-info-text" hidden>${saleInfo.map(t=>`<li>${t}</li>`).join('')}</ul>
    <p class="mint-balance" data-mint-balance></p><div data-mint-price>${field('price','Price per edition · Base USDC',d.price,'inputmode="decimal" maxlength="68"')}</div>
    ${s.referral?'<p class="mint-hint">Selling is optional for this referral.</p>':''}
    <details><summary>Royalty &amp; optional Agency gift</summary><div class="mint-royalty">${field('royalty','Creator royalty · 0.00–5.00%',d.royalty,'inputmode="decimal" maxlength="12" placeholder="5.00 (default)"')}<button type="button" class="mint-info" aria-label="How royalties work" aria-expanded="false" aria-controls="mint-royalty-info">ⓘ</button></div>
    <ul id="mint-royalty-info" class="mint-info-text" hidden>${royaltyInfo.map(t=>`<li>${t}</li>`).join('')}</ul>
    <label class="mint-check" title="${donationHint}"><input type="checkbox" data-field="give" aria-description="${donationHint}"${d.give?' checked':''}> Donate 1 in every 10 minted editions to the Agency <span aria-hidden="true">ⓘ</span></label></details>
    <div class="mint-actions">${action('art','← Artwork',true)}${action('review','Next · review')}</div>`;
}
function updatePlan(s) {
  const d=s.d;
  at('[data-mint-price]').hidden=d.list==='0';
  const line=at('[data-mint-balance]'), r=saleRoom(d);
  if(r && /^\d+$/.test(d.list) && BigInt(d.list)>r.room) {
    line.textContent=`For sale can be at most ${r.room}${r.gift?` · ${r.gift} go to the Agency`:''}.`; return;
  }
  try { const plan=mintPlan({...d,price:'1'});
    line.textContent=`${r?.gift?`🎁 ${r.gift} to the Agency · `:''}🏷 ${plan.list} for sale · 👛 ${plan.keep} stay in your wallet.${plan.list==='0'?' Nothing will be on sale yet.':''}`;
  } catch(error) { line.textContent=error.message; }
}
function fitPlan(s) {
  const before=s.d.list; autoForSale(s.d); fitForSale(s.d);
  const input=at('[data-field="list"]');
  if(input && before!==s.d.list) input.value=s.d.list;
}
function reviewProof(s) {
  const d=s.d,p=mintPlan(d);
  return `<div data-art-proofs>${proofs(d)}</div><strong>${esc(d.name)}</strong><p>${esc(d.description)}</p><div class="mint-balance">Mint ${d.amount} · Keep ${p.keep} · List ${p.list}${p.airdrop!=='0'?` · Gift ${p.airdrop}`:''}</div>
    <p>${d.list!=='0'?`${esc(d.price)} USDC each · 10% primary sale fee. `:''}${(royaltyBps(d.royalty)/100).toFixed(2)}% creator royalty.${d.give?` Agency gift: ${BigInt(d.amount)/10n} editions.`:''}</p>`;
}
function reviewCard(s) {
  return reviewProof(s)+`<p class="mint-hint">Save this edition publicly. Later project edits won’t change it. Nothing mints until you confirm in your wallet.</p>
    <div class="mint-actions">${action('art','Edit edition',true)}${action('save','Save & continue')}</div>`;
}
const unsent = j => !j.pending && !j.lastRevertedHash && Object.keys(j.completed).length===0;
function transactionCard(s) {
  const client=s.client,m=client.manifest,j=client.session, step=client.nextStep(), terms=m.version===2?m:j.listTerms;
  let result='';
  if(j.completed.mint) result+=`<div class="mint-receipts">✦ #${esc(j.tokenId)} ${receipt(j.completed.mint.hash,'Mint receipt')}${j.completed.list?' · '+receipt(j.completed.list.hash,'Listing #'+j.listingId):''}</div>`+
    action('arrival','See your project enter the canopy',true)+action('ens-tree','Review project ENS & version children',true);
  if(j.lastRevertedHash) result+=`<p>Your earlier transaction reverted. ${receipt(j.lastRevertedHash,'View receipt')}</p>`;
  if(j.pending) {
    title.textContent='Check your receipt';
    return result+`<p>A ${esc(j.pending.step.split(':')[0])} request is already in progress. Check it here; do not send it again.</p>`+
      (j.pending.hash?receipt(j.pending.hash,'Submitted transaction'):field('hash','Transaction hash from your wallet',s.d.hash,'maxlength="66"'))+action('reconcile','Check receipt');
  }
  if(!step && m.plan?.list!=='0' && m.version===4 && !j.completed.list && !j.listTerms) {
    title.textContent='List your editions';
    return result+`<p>${m.plan.list} edition(s) from this mint. The Market takes 10% on a creator sale. Nothing is for sale yet.</p>`+
      field('price','Price per edition · Base USDC',s.d.price,'inputmode="decimal"')+action('set-list','Review Market approval');
  }
  if(!step && m.plan?.airdrop && m.plan.airdrop!=='0' && !j.recipients) {
    title.textContent='Who gets an edition?';
    return result+`<p>Give exactly ${m.plan.airdrop} from this series. Each recipient gets a separate wallet confirmation.</p>`+
      `<label>One wallet address and quantity per line<textarea rows="4" data-field="rows" maxlength="3200" placeholder="0x… 2">${esc(s.d.rows)}</textarea></label>`+action('set-drop','Review recipients');
  }
  if(!step) {
    title.textContent='Your series is ready';
    return result+`<p>${j.completed.list?`Your listing of ${esc(terms.listQuantity)} at ${esc(ethers.formatUnits(terms.unitPrice,6))} USDC each was confirmed on Base.`:'The mint is confirmed. To sell editions later, open your project panel · 🏷 List for sale.'}</p>`+
      (j.recipients?.length?`<p>${j.recipients.map((_,i)=>receipt(j.completed[`drop:${i}`].hash,`Gift ${i+1}`)).join(' · ')}</p>`:'')+
      action('archive','Start another series…',true);
  }
  const dropping=step.startsWith('drop:'),row=dropping&&j.recipients[Number(step.slice(5))];
  const summary=step==='mint'?`Mint ${m.amount} edition(s) to ${short(m.creator)}${m.give?`, including an Agency gift of ${BigInt(m.amount)/10n} to ${m.giftRecipient}`:''}. Maximum supply ${m.maxSupply}; royalty ${m.royaltyBps/100}% to the creator.`:
    step==='approve'?`Allow ${m.listings} to move ALL your NFTs in this Supporter collection. This approval does not list or sell them.`:
    step==='list'?`Move ${terms.listQuantity} of #${j.tokenId} into Market escrow for ${ethers.formatUnits(terms.unitPrice,6)} USDC each. Primary sale fee: 10%.`:
    `Send ${row.quantity} of #${j.tokenId} to ${row.address}. This gift cannot be undone.`;
  const label=dropping?'Confirm gift':{mint:'Confirm mint',approve:'Confirm operator approval',list:'Confirm listing'}[step];
  title.textContent=dropping?'Give a Supporter edition':{mint:'Review & mint',approve:'Approve the Market',list:'List your editions'}[step];
  if(step==='mint') result+=(s.hasProof?reviewProof(s):`<p>${esc(summary)}</p>`)+`<strong>Edition saved · not minted</strong><details><summary>Mint details</summary>${s.hasProof?`<p>${esc(summary)}</p>`:''}<p>${esc(m.projectId)}</p><p>${esc(m.metadataURI)}</p></details>`;
  else result+=`<p>${esc(summary)}</p>`;
  if(client.quote && client.quote.step===step && Date.now()<client.quote.expires) {
    const q=client.quote;
    result+=`<p class="mint-balance">Base · execution gas cap ${ethers.formatEther(q.gasLimit*q.maxFeePerGas)} ETH. Network data fees are additional.</p>`+
      action('send',`${label} in wallet`);
  } else result+=action('quote','Get gas estimate');
  if(unsent(j)) result+=action('revise','Change this unminted draft',true);
  if(dropping) result+=action('edit-drop','Edit remaining recipients',true);
  return result;
}
function paint(s) {
  if(s!==state) return;
  const crumb=at('[data-mint-crumb]');
  crumb.textContent=`${s.project.name}  /  Supporter series`;
  if(s.stage==='art') { title.textContent='Design your edition'; body.innerHTML=titleCard(s); }
  else if(s.stage==='plan') { title.textContent='Divide the editions'; body.innerHTML=planCard(s); updatePlan(s); }
  else if(s.stage==='review') { title.textContent='Review & mint'; body.innerHTML=reviewCard(s); }
  else if(s.stage==='wallet') { body.innerHTML=transactionCard(s); }
  else if(s.stage==='recipients') {
    title.textContent='Edit recipients';body.innerHTML=`<p>Keep already-confirmed rows unchanged.</p><label>Address and quantity<textarea data-field="rows" rows="4">${esc(s.d.rows)}</textarea></label>`+action('set-drop','Save recipient plan')+action('wallet','Back',true);
  } else if(s.stage==='archive') {
    title.textContent='Start another series?'; body.innerHTML='<p>The previous receipts stay saved. This starts a different series for the same project.</p>'+action('new','Archive receipts & start again')+action('wallet','Keep this series',true);
  } else if(s.stage==='revise') {
    title.textContent='Change the draft?'; body.innerHTML='<p>No transaction was sent. The old file stays public. Save your changes before minting.</p>'+action('revise-confirm','Return to design')+action('wallet','Keep this draft',true);
  } else if(s.stage==='restore') {
    title.textContent='Resume your series'; body.innerHTML='<p>Your saved progress must be checked against Base before you can continue.</p>'+action('restore','Check saved series');
  } else { title.textContent='Supporter series unavailable';body.innerHTML='<p>Close this card and reopen it from the project after connecting its creator’s wallet.</p>'; }
  watchPreviews();
}
async function setup(s) {
  identity(s); s.w ||= mintWallet(s.owner); s.c ||= await mintConfig(); await s.w.check();
}
async function guarded(s,fn) {
  if(!s || s.busy || s!==state) return;
  s.busy=true; buttonsDisabled(true); status.textContent='Checking…';
  try { await fn(); }
  catch(error) {
    if(s!==state) return;
    if(s.client?.progressVerified === false) { s.client=null; s.stage='restore'; }
    if(s.stage==='wallet' && s.client) s.client.quote=null;
    paint(s); status.textContent=error.shortMessage || error.message || 'Request failed. No completion verified.';
  } finally { if(s===state) { s.busy=false; buttonsDisabled(false); } }
}
async function openMint(owner,key,campaign='',trigger=document.activeElement) {
  if(dialog.open) return;
  state?.w?.provider.destroy();
  owner=String(owner || '').toLowerCase();
  const id=`decent-project:${owner}:${key}`;
  const s={owner,key,project:{name:'Project'},stage:'blocked',trigger,d:{},busy:false}; state=s;
  dialog.showModal();
  await guarded(s,async()=>{
    identity(s);
    if(!/^0x[0-9a-f]{40}$/.test(owner) || !/^[\w-]{1,50}$/.test(key || '')) throw Error('Choose a published project.');
    const node=window.GTPData?.getProjectById(id);
    if(node?.creatorDraft) throw Error('Publish your project before minting.');
    const p=(node?.creatorCid && node.creatorRecord?.wallet===owner && node.creatorRecord.projects.find(p=>p.key===key)) || (await currentProject(owner,key)).p;
    s.project=p; s.campaign=campaignId(campaign?.firstProject);
    s.referral=campaignId((typeof campaign==='string' && campaign) || window.canopyReferralForStudio?.(owner));
    s.d={name:`${p.name} Supporter`,description:p.description||'',image:p.image||'',back:'',amount:'10',list:'10',drop:'0',
      price:'10',royalty:'',give:false,rows:'',hash:''};
    if(localStorage.getItem(journalKey(owner,key))) stage(s,'restore'); else stage(s,'art');
  });
}
function enterCanopy(s) {
  const {manifest:m,session:j}=s.client;
  const extra={creator:m.creator,projectKey:m.projectKey,creatorMint:j.completed.mint.hash};
  if(campaignId(m.referral?.referralCampaignId)) extra.referralCampaignId=m.referral.referralCampaignId;
  if(campaignId(m.firstProjectCampaign)) extra.canopyCampaign=m.firstProjectCampaign;
  if(j.listingId!=null) extra.listingId=j.listingId;
  dialog.close();
  window.dispatchEvent(new CustomEvent('decentcanopy:show-mint-arrival',{detail:extra}));
}
async function act(s,key) {
  remember(s);
  if(key==='art'||key==='wallet') return stage(s,key);
  if(key==='plan') { if(s.stage==='art') editionFields(s.d); return stage(s,'plan'); }
  if(key==='review'){ fitPlan(s); mintPlan(s.d);return stage(s,'review'); }
  await setup(s);
  const locked=work=>lockSeries(s.owner,s.key,work);
  if(key==='restore') {
    s.client=await locked(()=>restoreSeries(s.owner,s.key,s.w,s.c)); if(!s.client) throw Error('No saved series at this origin.');
    if(s.client.manifest.proposedUnitPrice) s.d.price=ethers.formatUnits(s.client.manifest.proposedUnitPrice,6);
    if(!s.client.session.pending && s.client.nextStep()==='mint') {
      const saved=savedEditionDraft(s.client.manifest);
      if(saved) Object.assign(s.d,saved,{listTouched:true});
      s.hasProof=Boolean(saved) && await checkSavedEdition(s.client.manifest)
        .catch(error=>{ console.warn('[Supporter edition] Saved copy not confirmed yet:',error.message); return false; });
    }
  } else if(key==='save') {
    status.textContent='Checking your published project and steward approval…';
    await locked(async()=>{
      const review=await reviewSeries(s.owner,s.key,s.d,s.referral?{referralCampaignId:s.referral}:{},s.w,s.c,s.campaign,s.pinCache);
      s.client=await prepareSeries(review,s.w,s.c,s.pinCache||={},message=>{status.textContent=message;});
    });
    s.hasProof=true;
  } else {
    const client=s.client,m=client.manifest,j=client.session;
    if(key==='set-list') await locked(()=>client.prepareListing(m.plan.list,offerUnits(s.d.price.trim())));
    else if(key==='edit-drop') { s.d.rows=j.recipients.map(r=>`${r.address} ${r.quantity}`).join('\n');return stage(s,'recipients'); }
    else if(key==='set-drop') await locked(()=>client.prepareRecipients(parseRecipients(s.d.rows)));
    else if(key==='quote') {
      if(client.nextStep()==='mint' && !s.hasProof && m.version===4) {
        status.textContent='Checking your saved edition on public IPFS…';
        await checkSavedEdition(m); s.hasProof=Boolean(savedEditionDraft(m));
      }
      await client.quoteNext();
    }
    else if(key==='reconcile') {
      await locked(async()=>{await client.verifyProgress(); await client.reconcile(j.pending.hash || s.d.hash.trim());});
    } else if(key==='send') {
      if(j.pending || !client.quote || Date.now()>=client.quote.expires) throw Error('Get a fresh gas estimate for this exact step before confirming.');
      status.textContent='Waiting for your wallet and Base confirmations…';
      await locked(async()=>{ await currentProject(s.owner,s.key); await s.w.check(); await client.execute(); });
    } else if(key==='arrival') {
      await client.verifyProgress(); if(!j.completed.mint) throw Error('No verified mint receipt.'); return enterCanopy(s);
    } else if(key==='ens-tree') {
      await client.verifyProgress();
      if(!j.completed.mint || !window.CanopyEnsHome?.tree) throw Error('A verified mint and the Canopy ENS tools are required.');
      const edition = {collection:m.collection,tokenId:String(j.tokenId),mintHash:j.completed.mint.hash,metadataURI:m.metadataURI};
      const tree = await window.CanopyEnsHome.tree({wallet:s.owner,focusKey:s.key,edition});
      dialog.close();
      return tree;
    } else if(key==='archive'||key==='revise') return stage(s,key);
    else if(key==='new'||key==='revise-confirm') {
      await locked(async()=>{
        await client.verifyProgress(); await s.w.check(); client.assertCurrent();
        const k=journalKey(s.owner,s.key);
        if(key==='revise-confirm') {
          if(!unsent(j)) throw Error('This is no longer an unsent draft. Reopen the series to reconcile it.');
        } else {
          if(j.pending || client.nextStep() || !j.completed.mint ||
            (m.version===4 && ((m.plan.list!=='0' && !j.completed.list) || (m.plan.airdrop!=='0' && !j.recipients)))) throw Error('Finish the current wallet steps first.');
          localStorage.setItem(`${k}:archive:${crypto.randomUUID()}`,JSON.stringify(j));
        }
        localStorage.removeItem(k);
      });
      // Gifting is paused for new drafts; only already-saved series can finish reserved gifts.
      s.client=null; s.pinCache=null; s.hasProof=false; s.d.drop='0'; return stage(s,'art');
    }
  }
  stage(s,'wallet');
  if((key==='save'||key==='restore') && (s.hasProof || s.client.manifest.version!==4) && !s.client.session.pending && s.client.nextStep()==='mint') {
    status.textContent='Checking the Base network fee…';
    await s.client.quoteNext();
    status.textContent=''; paint(s);
  }
}
let previewTimer;
function refreshProofs(s) {
  if(state!==s || s.stage!=='art') return;
  const box=at('[data-art-proofs]');
  remember(s); box.innerHTML=proofs(s.d); watchPreviews();
}
body.addEventListener('input',event=>{
  if(state?.stage==='plan') {
    remember(state);
    if(event.target.dataset.field==='list') state.d.listTouched=true;
    else if(!state.d.listTouched) fitPlan(state);
    updatePlan(state);
  }
  else if(state?.stage==='art' && ['image','back'].includes(event.target.dataset.field)) {
    clearTimeout(previewTimer); previewTimer=setTimeout(refreshProofs,350,state);
  }
});
body.addEventListener('change',event=>{
  const el=event.target, s=state;
  if(s?.stage==='plan') { remember(s); fitPlan(s); updatePlan(s); return; }
  if(!s || s.stage!=='art') return;
  if(['image','back'].includes(el.dataset.field)) {
    clearTimeout(previewTimer); refreshProofs(s);
  }
  const key=el.dataset.mintFile, file=el.files?.[0];
  if(!key || !file) return;
  el.value='';
  void guarded(s,async()=>{
    remember(s); identity(s);
    s.w ||= mintWallet(s.owner);
    await s.w.check();
    const signer=walletSigner(walletProvider(),s.owner);
    const {url}=await prepareAndUpload(file,{address:s.owner,name:`supporter-${key==='image'?'front':'back'}`,
      signer:{async signMessage(message){await s.w.check(); return signer.signMessage(message);}},
      onStage:stage=>{if(state===s && stage!=='done') status.textContent=UPLOAD_STAGES[stage];}});
    await s.w.check(); if(state!==s) return;
    s.d[key]=url; paint(s); status.textContent='Uploaded to public IPFS and selected for this edition. Nothing has been minted.';
  });
});
body.addEventListener('cancel',event=>{if(event.target.matches('[data-mint-file]')) event.stopPropagation();});
body.addEventListener('click',event=>{
  const info=event.target.closest('.mint-info');
  if(info) {const box=at(`#${info.getAttribute('aria-controls')}`);box.hidden=!box.hidden;info.setAttribute('aria-expanded',String(!box.hidden));return;}
  const pick=event.target.closest('[data-mint-pick]')?.dataset.mintPick;
  if(pick && !state?.busy) {at(`[data-mint-file="${pick}"]`).click();return;}
  const key=event.target.closest('[data-mint-action]')?.dataset.mintAction;
  if(key) void guarded(state,()=>act(state,key));
});
dialog.addEventListener('cancel',event=>{ if(state?.busy) event.preventDefault(); });
at('[data-mint-close]').onclick=()=>{if(!state?.busy) dialog.close();};
dialog.addEventListener('close',()=>{if(dialog.open) return; const s=state; state=null; if(s?.w) s.w.provider.destroy(); if(s?.trigger?.isConnected) s.trigger.focus({preventScroll:true});});
document.addEventListener('click',event=>{
  const b=event.target.closest('button[data-creator-studio]');
  if(b) void openMint(b.dataset.creatorWallet,b.dataset.projectKey,b.dataset.campaign,b);
});
window.CanopySupporterMint={open:openMint};
