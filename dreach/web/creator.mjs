import { icon } from './icons.mjs';
import { localSample, openVoicePrep, leaveSettings, isRecording } from './settings.mjs';
import { phoneCountries, splitPhone, internationalPhone } from './phone.mjs';
import {ensOK} from './contact-data.mjs';
import {artFields,mountArt,savedArtUrl} from './project-art.mjs';
import {mountVoiceDesk,takeKey} from './voice-desk.mjs';
import {draftBook,loadMedia,saveMedia} from './drafts.mjs';
import {ENTRY_TOKEN,linkLabel,supporterBuyURL,supporterTokenId,walletMark} from './links.mjs';
import {mountRolodex} from './rolodex.mjs';
import {infoButton} from './info.mjs';
import {mountAudienceLabels} from './label-audience.mjs';
import {mountSender,senderEmail,senderReminder,sendWith} from './sender.mjs';
import {SLOT,MESSAGE_MAX,messageRules,INTRO_MAX,introRules,campaignIntroDraft,RECIPIENT_MAX,CLOSING_MAX,CANOPY_URL,closingDraft} from './campaign-message.mjs';
import {EMBEDDED,clearEmbedSession,storeEmbedSession,studioFetch,hostAdvert} from './studio-url.mjs';
import {loadCanopyChoices,canopyImageFile} from './canopy-projects.mjs';
import {VOICE_FIXES,directionTag} from './voice-direction.mjs';

export const esc = value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const $ = s=>document.querySelector(s);
export let space;
// The device login, known even while the Supporter gate keeps the workspace closed.
export let signedIn=null;
export function acceptHolder(session,wallet){
  if(!session?.holder||session.wallet?.toLowerCase()!==wallet)throw Error('The studio did not verify the selected wallet.');
  storeEmbedSession(session);
  signedIn=session;
}
// The server's last answer: {open, wallet, error, keys, access}. Only an open gate loads the workspace.
export let gate=null;
/** The Supporter edition that opens the studio, as the server last reported it. */
export const studioKey=()=>gate?.keys?.studio||ENTRY_TOKEN;
/** Which keyed areas this pyramid wallet opens: campaigns, enter (Brainstorm tab), start, pass. */
export const keyAccess=()=>gate?.open&&gate.access||{};
const keyLink=id=>`<a class="gate-link" href="${esc(supporterBuyURL(id))}" target="_blank" rel="noreferrer">Supporter #${esc(id)} on DecentMarket ↗</a>`;
let currentProject;
const firstEntry=new URLSearchParams(location.hash.slice(1));
export const enteringByLink=firstEntry.has('invite');
if(enteringByLink) history.replaceState(null,'',location.pathname);
// Pasting a first-entry link into an already open studio tab can be a fragment-only navigation.
addEventListener('hashchange',()=>{
  if(new URLSearchParams(location.hash.slice(1)).has('invite'))location.reload();
});
export async function api(url,data,extra={}) {
  const res = await studioFetch('/api/'+url,data === undefined ? {cache:'no-store'} : {method:'POST',
    headers:{'Content-Type':'application/json','x-workspace':space?.user?.id||signedIn?.id||'',...extra},body:data instanceof Blob?data:JSON.stringify(data)});
  if (!res.ok) {
    if (res.status === 401 && (space || signedIn)) {clearEmbedSession();location.reload();}
    // A shut gate, or an area this wallet's Supporters don't open: re-read the gate so the view follows.
    if (res.headers.get('x-dreach-gate') === 'closed' || res.headers.get('x-dreach-keys')) refreshGate();
    throw Error((await res.text())||`Local server: ${res.status}`);
  }
  const result=await res.json();
  if(url==='connect')storeEmbedSession(result);
  return result;
}
export async function sync() { space = await api('workspace'); }
let gateCheck=null;
/** Asks the server whether the pyramid wallet holds the entry Supporter, loads the workspace if so, and announces the answer. */
export function refreshGate(){
  return gateCheck??=(async()=>{
    try{
      const was=!!gate?.open;
      gate=await api('gate');
      // Reload the workspace on first entry or when the gate reopens; it was refused while closed.
      if(gate.open&&(!space||!was))await sync();
    }catch(e){
      gate={open:false,wallet:gate?.wallet??null,error:e instanceof TypeError?'The local studio server is not answering. Check that it is running, then check again.':e.message};
    }finally{gateCheck=null;}
    if(space&&!gate.open){space.connected=gate.wallet;if(!gate.wallet)space.adminActive=false;}
    dispatchEvent(new Event('dreach:gate'));
    return gate.open;
  })();
}
export const gateWallet=()=>space?space.connected:gate?.wallet??null;
// Saved campaigns still resolve exact run IDs; new pickers show each identity once.
export function catalogProjects(preferred=[]){
  const byId=new Map(space.projects.map(p=>[p.id,p])),ordered=[];
  for(const id of [...preferred,...(space.working||[])]){const p=byId.get(id);if(p&&!ordered.some(v=>v.catalog===p.catalog))ordered.push(p);}
  const groups=new Map();
  for(const p of space.projects){if(!groups.has(p.catalog))groups.set(p.catalog,[]);groups.get(p.catalog).push(p);}
  for(const [catalog,runs] of groups){
    if(ordered.some(p=>p.catalog===catalog))continue;
    const readiness=p=>[
      p.sends.filter(s=>s.state==='sent').length,
      p.takes?.length>0&&p.takes.every(t=>t.ready)?1:0,
      p.pitch?.saved?1:0,p.mint?1:0,p.license?.state==='ready'||p.voice==='enrolled'?1:0,
    ];
    runs.sort((a,b)=>{const x=readiness(a),y=readiness(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return y[i]-x[i];return 0;});
    ordered.push(runs[0]);
  }
  return ordered;
}
export async function unlock(holderAddress) {
  if(enteringByLink)return false;
  signedIn=await api('session');
  if(holderAddress!==undefined&&(!signedIn?.holder||!holderAddress||signedIn.wallet?.toLowerCase()!==holderAddress)){
    clearEmbedSession();signedIn=null;
  }
  if (!signedIn) return false;
  $('#connect-pyramid').setAttribute('aria-label','Workspace account');
  return refreshGate();
}
function alertAt(form,error) {
  if(!form.isConnected)form=$('#main');
  let node = form.querySelector('[role=alert]');
  if (!node) { node=document.createElement('p'); node.setAttribute('role','alert'); form.append(node); }
  node.textContent=error.message;
}
function field(name,title,value='',type='text',extra='') {
  return `<label class="field">${title}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
}
export function connectDialog(dialog) {
  if(signedIn?.holder){
    dialog('Your workspace','WALLET VERIFIED',`<p>${walletMark(signedIn.wallet)}</p><p>${signedIn.email?esc(signedIn.email):'Link your campaign email in Campaigns.'}</p>
      <button id="lock" class="btn">Lock private records</button>`);
    $('#lock').onclick=async()=>{try{await api('lock',{});clearEmbedSession();location.reload();}catch(e){alertAt($('#modal-body'),e);}};
    return;
  }
  if (signedIn) {
    const w=gateWallet(),open=!!gate?.open,admin=open&&!!w&&w===space?.adminWallet.toLowerCase(),id=studioKey();
    const entry=`<a class="gate-link" href="${esc(supporterBuyURL(id))}" target="_blank" rel="noreferrer">Get Supporter #${id} on DecentMarket ↗</a>`;
    dialog('Local workspace','DEVICE ACCESS',`<p>${esc(signedIn.email)}</p>
      <section class="wallet-connect"><h3>${icon('wallet')} Wallet</h3>${w?`<p class="state ok">${icon('check')} Connected · ${walletMark(w)}${admin?' · admin':''}</p>
        ${open?`<p>Your saved voice, artist inbox${admin?', admin desk and session token mint':''} are open for 4 hours.</p>`:
          gate?.error?`<p>${esc(gate.error)}</p>`:`<p>This wallet doesn’t hold Supporter #${id}, so Decent OutReach stays closed. Disconnect and connect a wallet that holds it.</p><p>${entry}</p>`}
        <button id="wallet-off" class="btn">Disconnect wallet</button>`:
        `<p>Decent OutReach opens for a wallet holding Supporter #${id}. One free signature connects it for 4 hours, with your saved voice and artist inbox${space?.isAdmin?', plus the admin desk':''}. No payment or transaction.</p><button id="wallet-on" class="btn finalize">${icon('wallet')}Connect wallet</button><p>${entry}</p>`}
        <p role="alert"></p></section>
      <button id="lock" class="btn">Lock workspace</button>`);
    $('#lock').onclick=async()=>{try{await api('lock',{}); location.reload();}catch(e){alertAt($('#modal-body'),e);}};
    const go=(id,fn)=>{const b=$('#'+id);if(b)b.onclick=async()=>{b.disabled=true;try{await fn();await refreshGate();connectDialog(dialog);}catch(e){b.disabled=false;alertAt($('#modal-body .wallet-connect'),e);}};};
    go('wallet-on',async()=>{const {unlock}=await import('./voice-mail.mjs');await unlock();});
    go('wallet-off',async()=>{const {disconnect}=await import('./voice-mail.mjs');await disconnect();});
    return;
  }
  dialog('Connect','LOCAL WORKSPACE',`<form id="enter"><div class="chips">${['Email','Wallet','Both'].map((m,i)=>
    `<label class="chip"><input type="radio" name="mode" value="${m}" ${!i?'checked':''}>${m}</label>`).join('')}</div>
    ${field('email','Email (required)',firstEntry.get('email')||'','email','required maxlength="254" autocomplete="email"')}
    ${EMBEDDED?field('invite','Private invitation code',firstEntry.get('invite')||'','password','maxlength="128" autocomplete="off"'):''}
    <p id="wallet-hint" hidden>Your wallet will ask to share an address. No signature or transaction.</p>
    <p role="alert"></p>
    <div class="modal-actions"><button class="btn primary">Enter workspace</button></div></form>`);
  const f=$('#enter');
  f.onchange=()=>{ $('#wallet-hint').hidden=f.elements.mode.value==='Email'; };
  f.onsubmit=async e=>{
    e.preventDefault(); const b=f.querySelector('button'); if(b.disabled)return;
    b.disabled=true;f.querySelector('[role=alert]').textContent='';
    try {
      let wallet='';
      if(f.elements.mode.value!=='Email') {
        if(!globalThis.ethereum?.request) throw Error('No wallet provider in this browser. Open a wallet-enabled browser or choose Email.');
        b.textContent='Waiting for wallet…';
        [wallet]=await globalThis.ethereum.request({method:'eth_requestAccounts'});
        if (!wallet) throw Error('No wallet address shared.');
      }
      b.textContent='Opening workspace…';
      await api('connect',{email:f.elements.email.value,invite:firstEntry.get('invite')||f.elements.invite?.value.trim()||'',wallet}); location.reload();
    } catch(err){
      alertAt(f,err.message==='Open your private first-entry link in this browser.'
        ? Error('This browser needs your invitation. Open the private link for this email, then choose Enter workspace. Connecting a wallet alone does not unlock it.')
        : err);
      b.textContent='Enter workspace';b.disabled=false;
    }
  };
}
export function landing() {
  return `<div class="arrival"><h1 class="sr-only">Decent OutReach · A Decent Agency</h1></div>`;
}
const image = (c,type)=>c.art && c.ens ? `<img class="ens-${type}" alt="" loading="lazy" referrerpolicy="no-referrer" src="https://metadata.ens.domains/mainnet/${type}/${encodeURIComponent(c.ens)}">`:'';
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement && e.target.className.startsWith('ens-')) e.target.hidden=true;},true);
export function contactFace(c) {
  const lines=[c.email,c.phone,c.wallet&&!c.ens?walletMark(c.wallet):''].filter(Boolean);
  return `<span class="avatar canopy">${image(c,'avatar')||icon('book')}</span><span class="rolo-name"><strong>${esc(c.name)}</strong>${c.ens?`<small class="mono">${esc(c.ens)}</small>`:''}${lines.map(l=>l.startsWith('<')?`<small>${l}</small>`:`<small>${esc(l)}</small>`).join('')}${c.googleLabels?.length?`<small>Google: ${esc(c.googleLabels.join(' · '))}</small>`:''}</span>`;
}
export function mountContactBook(root,query='') {
  const q=query.toLowerCase(),items=space.contacts.filter(c=>[c.name,c.email,c.phone,c.ens,c.wallet,...(c.googleLabels||[])].some(x=>x.toLowerCase().includes(q)));
  mountRolodex(root,{items,label:'Contacts',empty:query?'No matching contacts.':'Add yourself and the people who agreed to receive your project test email.',
    card:c=>`<button type="button" class="rolo-face" data-action="private-card" data-id="${c.id}" aria-label="Edit ${esc(c.name)}">${contactFace(c)}</button>`});
}
export function editCard(id,dialog,refresh) {
  const c=space.contacts.find(x=>x.id===id)||{};
  const phone=splitPhone(c.phone);
  dialog(c.id?'Edit contact':'Add contact','PRIVATE DIRECTORY',`${image(c,'header')}<form id="card-edit">
    ${field('name','Display name',c.name,'text','required maxlength="80"')}
    ${field('email','Email',c.email,'email','maxlength="254"')}
    <div class="field"><label for="contact-phone">Phone</label><div class="phone-row">
      <select name="phoneCountry" aria-label="Phone country code" autocomplete="tel-country-code">
        ${phoneCountries.map(([id,name,code])=>`<option value="${id}" aria-label="${name} (+${code})" ${phone.country===id?'selected':''}>${String.fromCodePoint(...Array.from(id,ch=>ch.codePointAt(0)+0x1f1a5))} ${id}</option>`).join('')}
        <option value="international" aria-label="Other country (enter full international number)" ${phone.country==='international'?'selected':''}>&#127760; INTL</option>
      </select>
      <input id="contact-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="32" value="${esc(phone.number)}" placeholder="202 555 0123">
    </div></div>
    ${field('wallet','Wallet (optional)',c.wallet,'text','maxlength="42"')}${field('ens','ENS name (optional)',c.ens,'text','placeholder="creator.eth"')}
    <label class="solo"><input name="art" type="checkbox" ${c.art?'checked':''}> Load public ENS avatar and banner from ENS metadata</label>
    <small>Private to this workspace. Saving an endpoint does not authorize delivery.</small>
    <div class="modal-actions"><button class="btn primary">Save contact</button></div></form>`);
  const f=$('#card-edit');f.onsubmit=async e=>{e.preventDefault();try {
    const data=Object.fromEntries(new FormData(f));
    data.phone=internationalPhone(data.phoneCountry,data.phone);delete data.phoneCountry;
    await api('contact',{...data,id:c.id,art:data.art==='on'});
    await sync(); $('#modal').close();refresh();
  } catch(err){alertAt(f,err);}};
}
const allRecorded=p=>p.takes.length>0&&p.takes.every(t=>t.ready);
function takeList(p){
  const rows=p.takes.map(t=>`<article class="voice-row"><div><small>${esc(t.label)}</small> <span class="state${t.ready?' ok':''}">${t.ready?'Recorded':'Not recorded'}</span></div>
    ${t.ready?`<audio controls preload="none" aria-label="${esc(t.label)}" data-api-src="/api/audio/${p.id}/${t.key}"></audio>`:''}</article>`).join('');
  return p.takes.length>3?`<details class="desk-more"><summary>${icon('play')}All voicemails · ${p.clips.length}/${p.takes.length} recorded</summary>${rows}</details>`:rows;
}
function redoPanel(p){
  if(!p.recorded||!p.takes.length||!p.takes.every(t=>t.ready)||p.archived||p.sends.length)return '';
  const licensed=p.license&&!p.license.own,versions=p.redo.takes;
  const symbols={loud:'🔉',pops:'💥',robotic:'🤖',flat:'😐'};
  const chips=Object.entries(VOICE_FIXES).filter(([,fix])=>!licensed||fix.kind==='sound')
    .map(([key,fix])=>`<label class="chip"><input type="checkbox" data-voice-fix="${key}">${symbols[key]} ${esc(fix.label)}</label>`).join('');
  const history=versions.length>1?`<div class="voice-take-history">${versions.map(v=>`<article class="voice-take">
      <div><strong>${v.take===0?'Original':`Take ${v.take+1}`}</strong><small>${esc(v.label)} · ${v.recorded}/${p.takes.length}</small></div>
      <audio controls preload="none" aria-label="${esc(v.label)}" data-api-src="/api/audio/${p.id}/${p.takes[0].key}?take=${v.take}"></audio>
      ${v.currentCount?`<span class="state ok">${v.current?'In use':`${v.currentCount} in use`}</span>`:''}
      ${v.complete&&!v.current?`<button type="button" class="mini use-voice-take" data-take="${v.take}">Use for all</button>`:!v.complete?'<span class="state held">Incomplete</span>':''}
    </article>`).join('')}</div>`:'';
  return `<section class="redo-panel"><div class="label-row"><h4>${icon('wave')} Redo the voicemail</h4>${infoButton('voicemail-redo')}</div>
    <p>Keep your words and voice. Tick what to change:</p><div class="chips voice-fixes">${chips}</div>
    ${!licensed?`<label class="field" for="voice-direction-note">How should it sound? <small>Optional · 120 characters max</small>
      <input id="voice-direction-note" maxlength="120" placeholder="Warm and excited, like telling a friend good news"></label>`:''}
    <button type="button" id="redo-voicemail" class="btn finalize" disabled>Tick what to change</button>
    ${p.redo.reserved?`<p class="hint">A voice request is unresolved. Check ElevenLabs history before clearing it.</p>
      <button type="button" id="clear-voicemail-redo" class="mini danger">Clear reserved request</button>`:''}
    ${history}</section>`;
}
function testEmail(p) {
  const list=space.contacts.filter(c=>p.audience.includes(c.id)&&c.email), sent=new Map(p.sends.map(x=>[x.contact,x.state]));
  const fresh=list.filter(c=>!sent.has(c.id));
  return `<div class="test-email">
    ${list.length?list.map(c=>`<div class="recipient">${esc(c.name)} · ${esc(c.email)} <span class="state">${esc(sent.get(c.id)||'ready')}</span></div>`).join(''):'<p class="hint">No project contacts with an email.</p>'}
    ${allRecorded(p)?`<label class="solo"><input id="te-voice" type="checkbox" checked> Attach ${p.pitch.personal?'each contact’s own voicemail':'the voicemail'}</label><small class="voice-redo-hint">Sound off? Redo it in step 4 — your words stay.</small>`:
      p.clips.length?'<small>Record the remaining voicemails in step 4 to attach audio.</small>':'<small>No recordings yet. Record in step 4, or send the text only.</small>'}
    ${emailAd(p)}
    <iframe class="te-preview" title="Project email preview" sandbox data-api-src="/api/project-letter?id=${p.id}&amp;voice=${allRecorded(p)?1:0}"></iframe>
    ${$('#creator-reel')?.dataset.bundle==='session'?'<p>This is one section of your campaign email. Use Play your campaign (step 6 below) to send all your projects in one email.</p>':$('#creator-reel')?.dataset.bundle?'<p>This is one section of your multi-project email. Use Send campaign above to send all sections together.</p>':!fresh.length?`<p>No new recipients to email. Sent or unresolved deliveries are not retried.</p>${senderReminder()}`:!keyAccess().campaigns?campaignKeyNote():`<p>Play sends one email to each ready recipient above. Use only contacts who agreed to this test.</p>
      <div id="te-sender"></div>
      <button id="te-send" class="btn primary" ${space.projectSend||senderEmail()?'':'disabled'}>${icon('play')}Play email campaign · send ${fresh.length}</button>`}
    <p role="status" id="te-status"></p></div>`;
}
// A single-project email can open with a minted ad, like a campaign email; the ad just minted in the DVert Studio is filled in.
function emailAd(p){
  if($('#creator-reel')?.dataset.bundle)return '';
  const a=p.advert,opens=a?`${icon('play')} Opens with <a class="project-link" href="${esc(a.saleURL)}" target="_blank" rel="noreferrer">${esc(a.title)} · ad #${esc(a.tokenId)} ↗</a>`:'';
  if(p.sends.length||!keyAccess().campaigns)return opens?`<p class="link-row">${opens}</p>`:'';
  const offered=a?null:hostAdvert();
  return `<form id="te-ad" class="link-form"><div class="field"><div class="label-row"><label for="te-ad-input">${icon('play')} Open with an ad (optional)</label>${infoButton('campaign-ad')}</div>
      <input id="te-ad-input" name="advert" maxlength="400" autocomplete="off" value="${esc(a?.tokenId||offered?.tokenId||'')}" placeholder="Ad token number, e.g. 250, or its DecentMarket link">
      ${a?`<small class="link-row">${opens}</small>`:offered?`<small>${icon('check')} Your new ad${offered.title?` “${esc(offered.title)}”`:''} · token #${esc(offered.tokenId)}</small>`:''}</div>
    <div class="chips"><button class="btn finalize">${icon('play')}${a?'Update ad':'Put ad on top'}</button>${a?'<button type="button" class="mini" id="te-ad-remove">Remove ad</button>':''}</div>
    <p role="status" class="alert" id="te-ad-status"></p></form>`;
}
function campaignKeyNote(){
  const k=gate?.keys||{};
  return `<div class="keys-note"><span class="key-medal" aria-hidden="true">☥ #${esc(k.campaigns)}</span><p>Playing this campaign needs Supporter #${esc(k.campaigns)}, which opens Campaigns. Your project, voicemails and preview stay open with Supporter #${esc(studioKey())}.</p><p class="gate-links">${keyLink(k.campaigns)}</p></div>`;
}
function mountTestEmail(p,reload) {
  const adForm=$('#te-ad');
  if(adForm){
    const save=async value=>{
      if(!value&&!p.advert){$('#te-ad-status').textContent='Enter the ad’s token number, for example 250.';return;}
      const controls=[...adForm.querySelectorAll('button,input')];controls.forEach(c=>c.disabled=true);
      $('#te-ad-status').textContent=value?'Reading the ad from Base…':'Removing the ad…';
      try{await api('project-ad',{id:p.id,advert:value});await reload();if(adForm.isConnected)showReel(reload);}
      catch(err){if(adForm.isConnected){controls.forEach(c=>c.disabled=false);$('#te-ad-status').textContent=err.message;}else alertAt($('#main'),err);}
    };
    adForm.onsubmit=e=>{e.preventDefault();save(adForm.elements.advert.value.trim());};
    const remove=$('#te-ad-remove');if(remove)remove.onclick=()=>save('');
  }
  const voice=$('#te-voice'), frame=$('#creator-reel .te-preview');
  if(voice&&frame){
    const book=draftBook(space.user.id,p.id),saved=book.get('attach');
    const preview=()=>{frame.dataset.apiSrc=`/api/project-letter?id=${p.id}&voice=${voice.checked?1:0}`;};
    if(saved===false){voice.checked=false;preview();}
    voice.onchange=()=>{book.put('attach',voice.checked);preview();};
  }
  const b=$('#te-send');if(!b)return;
  mountSender($('#te-sender'),{shared:space.projectSend,onChange:()=>{b.disabled=!(space.projectSend||senderEmail());}});
  b.onclick=async()=>{
    if(messageChanged(p)){ $('#te-status').textContent='Save your message changes in step 3 before sending.';return; }
    const recipients=space.contacts.filter(c=>p.audience.includes(c.id)&&c.email).map(c=>c.email);
    b.disabled=true;$('#te-status').textContent='Sending…';
    try{const {results}=await sendWith('project-send',{id:p.id,approved:true,recipients,voice:!!voice?.checked});
      await reload();if(!b.isConnected)return;showReel(reload);
      $('#te-status').textContent=results.map(r=>`${r.email}: ${r.state}`).join(' · ');
    }catch(err){if(b.isConnected){$('#te-status').textContent=err.message;b.disabled=false;}else alertAt($('#main'),err);}
  };
}
export function projectsView() {
  return `<div class="pagehead"><span class="eyebrow">2 / PROJECTS</span><h1>Projects.</h1>
    <p>Create a project, add your voice, then review and send its test email. Texts and voicemails stay previews.</p></div>
    ${projectEditor()}<div class="chips"><button class="btn" data-tab="outreach">${icon('mail')}Campaigns</button><button class="btn" data-tab="review">${icon('canopy')}Brainstorm</button></div>`;
}
function formAudience(root,field='audience',picked=new Set()){
  if(!root)return;
  const contacts=field==='contact'?space.contacts.filter(c=>c.email):space.contacts;
  root.innerHTML='<div data-labels></div><div class="chips" data-recipients></div>';
  const draw=(items,checked)=>{
    root.querySelector('[data-recipients]').innerHTML=items.map(c=>`<label class="chip"><input name="${field}" type="checkbox" value="${esc(c.id)}" ${checked.has(c.id)?'checked':''}>${esc(c.name)} ${c.email?`<small>${esc(c.email)}</small>`:''}</label>`).join('')||'<p>No matching contacts. Add or import contacts in the Contacts panel.</p>';
  };
  draw(contacts,picked);
  const list=root.querySelector('[data-recipients]');
  mountAudienceLabels(root.querySelector('[data-labels]'),contacts,(items,auto,filtered)=>{
    draw(items,new Set(auto?items.map(c=>c.id):[]));
    list.onchange=e=>{
      if(filtered&&e.target.checked&&list.querySelectorAll('input:checked').length>RECIPIENT_MAX){
        e.target.checked=false;root.querySelector('[role=status]').textContent=`Choose up to ${RECIPIENT_MAX} recipients per Play.`;
      }
      root.dispatchEvent(new Event('input',{bubbles:true}));
    };
    root.dispatchEvent(new Event('input',{bubbles:true}));
  });
}
export function contactActions(){
  return `<div class="chips contact-actions"><button type="button" class="btn" data-action="google-contacts">${icon('mail')}Import Gmail contacts</button>
    <button type="button" class="btn" data-action="private-card">${icon('book')}Add contact</button>
    <button type="button" class="btn" data-action="link-contacts">${icon('layers')}Link contacts</button>
    <button type="button" class="btn" data-action="add-sheet">${icon('studio')}Add SpreadSheet</button></div>`;
}
export function refreshProjectContacts() {
  const form=$('#project-form'),group=$('#project-contacts');
  if(group){
    const selected=new Set(new FormData(form).getAll('audience'));
    formAudience(group,'audience',selected);
  }
}
export function projectForm(withContacts=true) {
  return `<div class="creator-panel" id="project-create"><button type="button" class="mini" id="new-project" aria-controls="project-form">+ New project</button>
    <form id="project-form" class="project-compose" ${space.projects.length?'hidden':''}><h3 id="identity-title">New project details</h3>
    <div class="field" id="canopy-pick" hidden><div class="label-row"><label for="canopy-project">${icon('canopy')} From DecentCanopy (optional)</label>${infoButton('canopy-project')}</div>
      <select id="canopy-project" name="canopy"><option value="">Choose a Canopy project…</option></select><small role="status" id="canopy-status"></small></div>
    <div class="ens-row">${field('ens','Project ENS (optional)','','text','maxlength="255" placeholder="project.eth" autocomplete="off"')}
      ${space.user.wallet?'<button type="button" id="ens-lookup" class="mini">From my wallet</button>':''}</div>
    <div class="ens-search" role="status" id="ens-status"></div>
    ${artFields()}
    ${field('name','Project name','','text','required maxlength="64"')}
    <label class="field">Public project description<textarea name="description" rows="2" required maxlength="220" placeholder="What are you making, and who is it for?"></textarea></label>
    ${field('link','Project link (optional)','','url','maxlength="200" placeholder="https://…"')}
    ${field('supporterId','Supporter token (optional)','','text','maxlength="400" placeholder="Token number, e.g. 83, or its DecentMarket link"')}
    ${withContacts?`<div id="initial-contacts"><h3>Project contacts</h3><div id="project-contacts"></div>${contactActions()}</div>`:''}
    <small id="edit-effect" hidden>Saving an edit clears the prepared email and any open session share. Prepare and share the updated project in card 4.</small>
    <div class="modal-actions"><button id="identity-save" class="btn finalize">Create project</button><button type="button" class="mini" id="identity-cancel">Cancel</button></div></form></div>`;
}
export function projectEditor(){return projectForm()+'<div id="creator-reel" class="creator-panel"></div>';}
export function projectDetails(p,{art=true,editLink=false,editToken=false}={}){
  const token=supporterTokenId(p.supporterURL);
  return `<div class="project-card">${art&&p.artKinds.length?`<div class="project-art">${['header','avatar'].filter(k=>p.artKinds.includes(k)).map(k=>`<img class="project-${k}" data-api-src="${savedArtUrl(p.id,k)}" alt="Project ${k==='header'?'banner':'avatar'}">`).join('')}</div>`:''}
    <p class="project-pitch">${esc(p.description)}</p>${p.ens?`<p class="mono">${esc(p.ens)}</p>`:''}
    ${p.link||editLink?`<div class="link-row" id="link-row">${p.link?`<a class="project-link" href="${esc(p.link)}" target="_blank" rel="noreferrer" title="${esc(p.link)}">${icon('link')}${esc(linkLabel(p.link))} ↗</a>`:'<span class="hint">No project link yet</span>'}${editLink?`<button type="button" class="iconbtn" id="link-edit" aria-label="Edit project link" title="Edit project link">${icon('edit')}</button>${infoButton('campaign-link')}`:''}</div>`:''}
    ${p.supporterURL||editToken?`<div class="link-row" id="token-row">${p.supporterURL?`<a class="project-link" href="${esc(p.supporterURL)}" target="_blank" rel="noreferrer">${icon('market')}Supporter token${token?` #${esc(token)}`:''} on DecentMarket ↗</a>`:'<span class="hint">No Supporter token linked</span>'}${editToken?`<button type="button" class="iconbtn" id="token-edit" aria-label="${p.supporterURL?'Change':'Link'} Supporter token" title="${p.supporterURL?'Change':'Link'} Supporter token">${icon('edit')}</button>${infoButton('supporter-token')}`:''}</div>`:''}</div>`;
}
export function mountProjectForm(created,scope='projects') {
  const f=$('#project-form'),ens=f.elements.ens,status=$('#ens-status'),filled=new Map(),edited=new Set(),art=mountArt(f),open=$('#new-project');
  const owner=space.user.id,book=draftBook(owner,scope),fields=['name','ens','artEns','description','link','supporterId'];
  formAudience(f.querySelector('#project-contacts'));
  const imageKey=(project,kind)=>[owner,scope,'project-draft',project||'new',kind];
  let timer,sequence=0,original=null;
  const pickRow=$('#canopy-pick'),pick=$('#canopy-project'),pickStatus=$('#canopy-status');
  let choices=null,placed=null,pickSeq=0;
  function drawPick(){
    const have=new Set(space.projects.map(p=>p.name.trim().toLowerCase()));
    pick.innerHTML='<option value="">Choose a Canopy project…</option>'+choices.map((g,gi)=>`<optgroup label="${esc(g.creator)}">${g.projects.map((c,pi)=>have.has(c.name.toLowerCase())?
      `<option disabled>${esc(c.name)} · already in your projects</option>`:`<option value="${gi}:${pi}">${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
  }
  async function offerCanopy(){
    pickRow.hidden=false;
    if(choices){drawPick();return;}
    if(pick.disabled)return;
    pick.disabled=true;pickStatus.textContent='Loading DecentCanopy projects…';
    try{choices=await loadCanopyChoices();if(f.isConnected){drawPick();pickStatus.textContent='';}}
    catch(err){pickStatus.textContent=`DecentCanopy projects are unavailable right now. ${err.message}`;}
    finally{pick.disabled=false;}
  }
  // A pick fills the details and puts its image in an empty art slot; a later pick replaces only what the previous pick placed.
  pick.onchange=async()=>{
    const [gi,pi]=pick.value.split(':').map(Number),group=choices?.[gi],c=group?.projects[pi],seq=++pickSeq;
    if(placed&&placed.input.files[0]===placed.file){placed.input.value='';placed.input.dispatchEvent(new Event('change',{bubbles:true}));}
    placed=null;
    if(!c){pickStatus.textContent='';return;}
    for(const [k,v] of Object.entries({name:c.name,description:c.description,link:c.link,supporterId:c.supporterId})){
      f.elements[k].value=v;f.elements[k].dispatchEvent(new Event('input',{bubbles:true}));
    }
    const done=`Filled from ${group.creator}’s DecentCanopy profile. Review, then create the project.`;
    if(!c.image){pickStatus.textContent=`${done} No image to bring over; add art below if you like.`;return;}
    pickStatus.textContent='Loading the project image…';
    try{
      const file=await canopyImageFile(c.image);
      const wide=await createImageBitmap(file).then(b=>{const w=b.width>=480;b.close();return w;},()=>false);
      if(seq!==pickSeq||!f.isConnected)return;
      const input=f.querySelector(`[data-slot="${wide?'header':'avatar'}"] input`);
      if(input.files.length){pickStatus.textContent=`${done} Your own ${wide?'banner':'avatar'} stays.`;return;}
      const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;placed={input,file:input.files[0]};
      input.dispatchEvent(new Event('change',{bubbles:true}));
      pickStatus.textContent=`${done} Its image is the ${wide?'banner':'avatar'}.`;
    }catch(err){if(seq===pickSeq&&f.isConnected)pickStatus.textContent=`${done} The image did not load (${err.message}); add art below if you like.`;}
  };
  function saveDraft(){
    if(f.hidden)return;
    const values=Object.fromEntries(fields.map(k=>[k,f.elements[k].value]));
    book.put('project-form',{project:original?.id,expected:original?.identityVersion??0,values,art:f.elements.art.checked,
      audience:new FormData(f).getAll('audience'),images:art.draftState()});
    const note=f.querySelector('[data-draft-status]');if(note)note.textContent='Private draft saved in this tab.';
  }
  async function clearDraft(){
    const saved=book.get('project-form');book.put('project-form',null);
    await Promise.all(['header','avatar'].filter(k=>saved?.images?.[k]?.file).map(k=>saveMedia(imageKey(original?.id,k),null)));
  }
  f.insertAdjacentHTML('beforeend','<small role="status" data-draft-status></small>');
  f.addEventListener('input',()=>{try{saveDraft();}catch(e){alertAt(f,Error(`Draft not saved: ${e.message}`));}});
  f.addEventListener('change',async e=>{
    const slot=e.target.closest('[data-slot]');if(!slot)return;
    try{await saveMedia(imageKey(original?.id,slot.dataset.slot),e.target.files?.[0]||null);saveDraft();}catch(err){alertAt(f,err);}
  });
  f.addEventListener('click',async e=>{const slot=e.target.closest('[data-slot]');if(slot&&e.target.closest('button'))try{await saveMedia(imageKey(original?.id,slot.dataset.slot),null);saveDraft();}catch(err){alertAt(f,err);}});
  function reset(p=null,show=false){
    sequence++;clearTimeout(timer);filled.clear();edited.clear();status.replaceChildren();original=p;f.inert=false;
    f.querySelector('[data-draft-status]').textContent='';
    f.reset();formAudience(f.querySelector('#project-contacts'));f.querySelector('[role=alert]')?.remove();
    if(p){
      for(const k of ['ens','name','description','link','artEns'])f.elements[k].value=p[k]||'';
      f.elements.supporterId.value=supporterTokenId(p.supporterURL);
      f.elements.art.checked=p.ensArt??p.art;
    }
    art.reset(p);f.hidden=!show;open.setAttribute('aria-expanded',String(show));
    pickSeq++;placed=null;pickStatus.textContent='';pickRow.hidden=true;if(show&&!p)offerCanopy();
    $('#identity-title').textContent=p?'Edit project details':'New project details';$('#identity-save').textContent=p?'Save project details':'Create project';
    $('#edit-effect').hidden=!p;if($('#initial-contacts'))$('#initial-contacts').hidden=!!p;
    if(show)ens.focus();
  }
  open.setAttribute('aria-expanded',String(!f.hidden));
  if(!f.hidden)offerCanopy();
  open.onclick=()=>{if(!f.hidden&&!original){ens.focus();return;}reset(null,true);};
  $('#identity-cancel').onclick=async()=>{try{await clearDraft();reset();open.focus();}catch(err){alertAt(f,err);}};
  f.addEventListener('input',e=>{if(e.target!==ens){edited.add(e.target.name);filled.delete(e.target.name);}});
  function lookup(){
    const name=ens.value.trim().toLowerCase(),seq=++sequence;clearTimeout(timer);
    for(const [key,value] of filled)if(f.elements[key].value===value)f.elements[key].value='';
    filled.clear();status.replaceChildren();if(!ensOK.test(name))return;
    if(space.projects.some(p=>p.ens===name&&p.catalog!==original?.catalog)){
      status.textContent='This ENS already has a saved project. Choose it in the project list instead.';return;
    }
    status.innerHTML='<img src="./assets/ens-eth-breathe.gif" alt="">Searching ENS for details…';
    timer=setTimeout(async()=>{
      if(!f.isConnected)return;
      try{
        const profile=await api('ens-profile',{name});
        if(!f.isConnected||seq!==sequence)return;
        if(!profile.found){status.textContent='No ENS resolver found. You can enter the project details yourself.';return;}
        let count=0;
        for(const [key,v] of Object.entries(profile.fields)){
          if(!['name','description','link','supporterId'].includes(key)||edited.has(key)||f.elements[key].value)continue;
          f.elements[key].value=v;filled.set(key,v);count++;
        }
        const suggest=name==='decentcanopy.eth'&&!profile.fields.description&&!f.elements.description.value&&!edited.has('description');
        if(suggest){
          const pitch="A Decent Agency's living map of creators, projects, repos and Supporter tokens on Base, woven together by code and public ledgers.";
          f.elements.description.value=pitch;filled.set('description',pitch);
        }
        status.textContent=[`ENS found · ${count} field${count===1?'':'s'} filled.`,suggest?'Added your Canopy rehearsal description (not an ENS record).':'',profile.art.length?`Available art: ${profile.art.join(' and ')}.`:'',...profile.warnings].filter(Boolean).join(' ');saveDraft();
      }catch(err){if(f.isConnected&&seq===sequence)status.textContent=`ENS lookup unavailable. Enter details manually. ${err.message}`;}
    },400);
  }
  ens.oninput=lookup;
  f.onsubmit=async e=>{e.preventDefault();const b=$('#identity-save');if(b.disabled)return;b.disabled=true;f.inert=true;open.disabled=true;try{
    const d=new FormData(f),editing=!!original;
    const p=await api(editing?'project-edit':'project',{...(editing?{id:original.id,expected:original.identityVersion??0}:{audience:d.getAll('audience')}),
      name:d.get('name'),description:d.get('description'),link:d.get('link').trim(),supporterId:d.get('supporterId').trim(),ens:d.get('ens').trim(),
      art:d.get('art')==='on',artEns:d.get('art')==='on'?d.get('artEns').trim():'',artwork:art.selection()});
    await clearDraft();await sync();if(!f.isConnected)return;
    reset();await created(p.id,editing);
  }catch(err){alertAt(f,err);}finally{b.disabled=false;f.inert=false;open.disabled=false;}};
  const look=$('#ens-lookup');
  if(look)look.onclick=async()=>{const before=ens.value;look.disabled=true;look.textContent='Looking up…';try{
    const {name}=await api('ens-name',{});
    if(name&&ens.value===before){ens.value=name;lookup();art.update();}else if(!name)alertAt(f,Error('No primary ENS name on this wallet. Type the name instead.'));
  }catch(err){alertAt(f,err);}finally{look.disabled=false;look.textContent='From my wallet';}};
  const saved=book.get('project-form');
  if(saved){
    const p=saved.project?space.projects.find(p=>p.id===saved.project):null;
    if(saved.project&&(!p||(p.identityVersion??0)!==saved.expected))alertAt(f.parentElement,Error('Your saved project changed. Reopen it before applying the private draft.'));
    else{
      reset(p,true);
      for(const k of fields){f.elements[k].value=saved.values[k]||'';if(f.elements[k].value)edited.add(k);}
      f.elements.art.checked=saved.art;f.querySelectorAll('[name=audience]').forEach(n=>n.checked=saved.audience.includes(n.value));
      f.querySelector('[data-draft-status]').textContent='Private project draft restored. Not submitted.';
      const seq=sequence;f.inert=true;
      art.restore(saved.images||{},k=>loadMedia(imageKey(saved.project,k)),()=>f.isConnected&&sequence===seq)
        .catch(err=>alertAt(f,err)).finally(()=>{if(sequence===seq)f.inert=false;});
    }
  }
  return {edit:p=>reset(p,true),close:()=>reset()};
}
let standaloneForm;
export function mountProjects(){
  standaloneForm=mountProjectForm(id=>{currentProject=id;leaveSettings();showReel(sync);});
  showReel(sync);
}
// Campaigns tab: every project's outreach, solo, with no brainstorm session.
const confirmed=sends=>sends.filter(r=>r.state==='sent');
function deliveryStatus(sends){
  const sent=confirmed(sends).length,unconfirmed=sends.length-sent;
  return [sent&&`${sent} sent`,unconfirmed&&`${unconfirmed} unconfirmed`].filter(Boolean).join(' · ');
}
function projectHistories(projects,bundles){
  const catalog=new Map(projects.map(p=>[p.id,p.catalog])),history=new Map();
  function add(identities,sends){
    const receipts=confirmed(sends);if(!receipts.length)return;
    for(const id of new Set(identities)){
      const h=history.get(id)||{campaigns:0,emails:0,last:''};
      h.campaigns++;h.emails+=receipts.length;
      for(const r of receipts)if(r.at>h.last)h.last=r.at;
      history.set(id,h);
    }
  }
  for(const p of projects)add([p.catalog],p.sends);
  for(const b of bundles)add(b.projects.filter(id=>catalog.has(id)).map(id=>catalog.get(id)),b.sends);
  return history;
}
const stage=p=>p.sends.length?[p.sends.every(r=>r.state==='sent')?'Sent':'Check delivery',deliveryStatus(p.sends)]:allRecorded(p)?['Ready to send','Recorded']:p.pitch.saved?['Message saved','Record next']:
  p.voice==='enrolled'||p.license?['Voice ready','Write next']:['Not started','Prepare voice'];
export function campaignsBoardView(){
  return `<div class="pagehead"><span class="eyebrow">3 / CAMPAIGNS</span><h1>Campaigns.</h1>
    <p>Run a project’s outreach on its own: your voice, its message, its contacts. No brainstorm needed. To share projects with others, use Brainstorm.</p></div>
    <section class="bundle-zone" aria-labelledby="bundle-title"><div class="bundle-head"><h2 id="bundle-title">${icon('layers')}Multi-project campaigns</h2><button type="button" id="bundle-new" class="mini">${icon('plus')}New multi-project campaign</button></div>
      <p class="hint">Send several projects in one email: each project keeps its own message, art, links and voicemail.</p>
      <div class="campaign-board" id="bundle-board"></div><div id="bundle-panel" class="bundle-panel"></div></section>
    <h2 class="bundle-title">${icon("mail")}Single-project campaigns</h2>
    <div class="campaign-board" id="campaign-board"></div><div id="creator-reel" class="creator-panel" data-fixed></div>
    <div class="chips"><button class="btn" data-tab="projects">${icon('layers')}New project</button><button class="btn" data-tab="review">${icon('canopy')}Brainstorm</button></div>`;
}
export function mountCampaignsBoard(){
  const board=$('#campaign-board');if(!board)return;
  const draw=()=>{
    if(!space.projects.length){board.innerHTML='<p class="hint">No projects yet. Create one in Projects first.</p>';$('#creator-reel').textContent='';return;}
    const pid=currentProjectId(),history=projectHistories(space.projects,space.bundles);
    board.innerHTML=catalogProjects([pid]).map(p=>{const [state,next]=stage(p),n=p.audience.length,h=history.get(p.catalog);
      return `<button type="button" class="campaign-tile panel${p.id===pid?' on':''}" data-campaign="${esc(p.id)}" aria-pressed="${p.id===pid}">
        <span class="campaign-top"><span class="metric-icon">${icon(state==='Sent'?'check':'mail')}</span><span class="tiny">Current run: ${esc(state)}</span></span>
        <strong>${esc(p.name)}</strong><small>${n?`${n} contact${n===1?'':'s'}`:'No contacts yet'} · ${esc(next)}</small>
        <small>Project history: ${h?`${h.campaigns} campaign${h.campaigns===1?'':'s'} · ${h.emails} email${h.emails===1?'':'s'} sent<br>Last send: <time datetime="${esc(h.last)}">${esc(new Date(h.last).toLocaleString())}</time>`:'No confirmed sends yet'}</small></button>`;}).join('');
  };
  board.onclick=e=>{const t=e.target.closest('[data-campaign]');if(!t)return;
    delete $('#creator-reel').dataset.bundle;
    currentProject=t.dataset.campaign;leaveSettings();draw();showReel(reload);};
  const reload=async()=>{await sync();if(board.isConnected){draw();drawBundles();}};
  draw();showReel(reload);
  const drawBundles=mountBundles(id=>{currentProject=id;$('#creator-reel').dataset.bundle=openBundle;leaveSettings();draw();showReel(reload);$('#creator-reel').scrollIntoView({block:'start'});},draw);
}
// A multi-project campaign opens with its owner's intent; with voicemails attached, a spoken intro comes first.
let introNotice='';
export function mountCampaignIntro(box,{scope,id,projects,state,refresh}){
  if(!box)return;
  const s=state||{note:'',words:'',voice:null,locked:false},book=draftBook(space.user.id,'campaign-intro',scope,id);
  const text=s.locked?s.note:book.get('text')??(s.note||campaignIntroDraft(projects.map(p=>p.name)));
  const q=`scope=${encodeURIComponent(scope)}&amp;id=${encodeURIComponent(id)}`,redo=label=>s.locked?'':`<button type="button" class="mini" id="intro-redo">${label}</button>`;
  const spoken=!s.note?'<small>Save your introduction to hear how it opens the email.</small>':!s.voice?'<small>Record one of these projects in your own voice to add a spoken intro.</small>':
    s.ready?`<blockquote class="script-quote">${esc(s.words)}</blockquote><audio controls preload="none" data-api-src="/api/campaign-intro-audio?${q}"></audio>${redo('Redo intro')}`:
    s.reserved?`<p class="hint">An intro request was reserved but no audio came back. Check your ElevenLabs history before recording again.</p>${redo('Clear reserved request')}`:
    s.stale?`<p class="hint">Your introduction or projects changed. Clear the old intro, then record the new words.</p>${redo('Clear old intro')}`:
    s.locked?'':`<blockquote class="script-quote">${esc(s.words)}</blockquote><label class="solo"><input type="checkbox" id="intro-ok"> I approve these exact words in my AI voice (${esc(s.voice)}).</label>
      <button type="button" class="btn" id="intro-record">${icon('mic')}Record intro in my voice</button><small>Needed when voicemails are attached.</small>`;
  box.innerHTML=`<div class="campaign-intro"><div class="label-row"><h4>${icon('mail')} Campaign intent${s.ready?` <span class="state ok">intro recorded</span>`:''}</h4>${infoButton('campaign-intro')}</div>
    <p class="hint">Opens the email, before your project sections. Tell your contacts why these projects travel together. ${esc(SLOT)} becomes each contact’s first name.</p>
    <textarea id="intro-note" rows="4" maxlength="${INTRO_MAX}" aria-label="Campaign introduction" ${s.locked?'readonly':''}>${esc(text)}</textarea>
    ${s.locked?'<small>Played with this introduction.</small>':`<div class="chips"><button type="button" class="btn finalize" id="intro-save">${icon('check')}Save introduction</button></div>`}
    <div class="intro-voice">${spoken}</div><p role="status" id="intro-status"></p></div>`;
  const note=box.querySelector('#intro-note'),status=m=>{box.querySelector('#intro-status').textContent=m;};
  const dirty=()=>!s.locked&&note.value.trim()!==s.note;
  status(introNotice||(s.note&&dirty()?'Unsaved changes. Save the introduction to use them.':''));introNotice='';
  const act=(sel,fn)=>{const b=box.querySelector(sel);if(b)b.onclick=async()=>{b.disabled=true;
    try{const done=await fn();if(done){introNotice=done;await refresh();}}catch(err){status(err.message);}finally{if(b.isConnected)b.disabled=false;}};};
  note.oninput=()=>{book.put('text',note.value);status(dirty()?'Unsaved changes. Save the introduction to use them.':'');};
  act('#intro-save',async()=>{
    const problem=introRules(note.value);if(problem)throw Error(problem);
    await api('campaign-intro',{scope,id,note:note.value});book.put('text',null);
    return s.voice&&(s.ready||s.stale)&&note.value.trim()!==s.note?'Introduction saved. Clear the old intro to record the new words.':'Introduction saved.';
  });
  act('#intro-record',async()=>{
    if(dirty())throw Error('Save your introduction first, then record it.');
    if(!box.querySelector('#intro-ok').checked)throw Error('Approve the exact intro words first.');
    status('Recording your intro…');await api('campaign-intro-voice',{scope,id,script:s.words,approved:true});return 'Intro voicemail ready.';
  });
  act('#intro-redo',async()=>{
    if(s.reserved&&!confirm('Clear this reserved intro request? Check your ElevenLabs history first; recording again makes a new request.'))return '';
    await api('campaign-intro-redo',{scope,id});return 'Old intro cleared.';
  });
}
// Multi-project campaigns: one email per contact carrying every chosen project.
let openBundle=null;
const projectReady=p=>!p.pitch.saved?'Save its message (step 3)':!p.mint?'Rehearse its Supporter mint':'';
function bundleForm(b){
  const chosen=new Set(b?.projects||[]),offered=b?null:hostAdvert(),closing=b?b.closing:{note:closingDraft(),url:CANOPY_URL};
  return `<form id="bundle-form" class="bundle-form"><div class="field"><label for="bundle-name">Campaign name</label><input id="bundle-name" name="name" maxlength="80" required value="${esc(b?.name||'')}" placeholder="Decent Agency winter outreach"></div>
    <div class="field"><div class="label-row"><label for="bundle-ad">${icon('play')} Open with an ad (optional)</label>${infoButton('campaign-ad')}</div>
      <input id="bundle-ad" name="advert" maxlength="400" autocomplete="off" value="${esc(b?.advert?.tokenId||offered?.tokenId||'')}" placeholder="Ad token number, e.g. 250, or its DecentMarket link">
      ${offered?`<small>${icon('check')} Your new ad${offered.title?` “${esc(offered.title)}”`:''} · token #${esc(offered.tokenId)}</small>`:''}</div>
    <fieldset><legend>Projects (2–5)</legend>${catalogProjects([...chosen]).map(p=>`<label class="solo"><input type="checkbox" name="project" value="${esc(p.id)}" ${chosen.has(p.id)?'checked':''}> ${esc(p.name)}</label>`).join('')||'<p class="hint">Create projects first.</p>'}</fieldset>
    <fieldset><legend>Contacts</legend><p class="hint">Choose consenting contacts now or save a draft without them. If a project needs a new audience or has a past campaign, it starts a fresh run without old messages or voice permissions.</p>
      <div class="bundle-contacts"></div></fieldset>
    <div class="field"><div class="label-row"><label for="bundle-closing">${icon('canopy')} Closing invitation (optional)</label>${infoButton('campaign-closing')}</div>
      <textarea id="bundle-closing" name="closingNote" rows="3" maxlength="${CLOSING_MAX}">${esc(closing?.note||'')}</textarea>
      <input name="closingUrl" type="url" inputmode="url" maxlength="300" aria-label="Closing invitation link" value="${esc(closing?.url||'')}" placeholder="https://…"></div>
    <div class="chips"><button type="submit" class="btn finalize">${icon('check')}Save campaign</button><button type="button" class="mini" id="bundle-cancel">Cancel</button></div><p role="status" class="alert" id="bundle-form-status"></p></form>`;
}
function bundleDetail(b){
  const projects=b.projects.map(id=>space.projects.find(p=>p.id===id)).filter(Boolean),sent=new Map(b.sends.map(x=>[x.contact,x.state]));
  const list=b.contacts.map(id=>space.contacts.find(c=>c.id===id)).filter(c=>c?.email),fresh=list.filter(c=>!sent.has(c.id));
  const blockers=projects.map(p=>[p,projectReady(p)]).filter(([,r])=>r),recorded=projects.every(allRecorded),session=!!b.session,locked=b.sends.length>0||session;
  return `<h3>${esc(b.name)}</h3>
    ${b.advert?`<p class="link-row">${icon('play')} Opens with <a class="project-link" href="${esc(b.advert.saleURL)}" target="_blank" rel="noreferrer">${esc(b.advert.title)} · ad #${esc(b.advert.tokenId)} ↗</a></p>`:''}
    <ol class="bundle-projects">${projects.map(p=>`<li><button type="button" class="mini" data-prepare="${esc(p.id)}">${esc(p.name)} · ${locked?'View':'Prepare'}</button> <span class="state${projectReady(p)?'':' ok'}">${esc(projectReady(p)||(allRecorded(p)?'Ready · voicemail recorded':'Ready · no voicemail yet'))}</span></li>`).join('')}</ol>
    ${b.closing?`<p class="hint">${icon('canopy')} Closes with your invitation${b.closing.url?` to ${esc(linkLabel(b.closing.url))}`:''}.</p>`:''}
    ${b.missing?'<p class="alert">A project in this campaign was deleted. Edit the campaign.</p>':''}
    ${list.length?list.map(c=>`<div class="recipient">${esc(c.name)} · ${esc(c.email)} <span class="state">${esc(sent.get(c.id)||'ready')}</span></div>`).join(''):'<p class="hint">No contacts chosen yet.</p>'}
    ${session||projects.length<2?'':'<div id="bundle-intro"></div>'}
    ${recorded?'<label class="solo"><input id="bundle-voice" type="checkbox" checked> Attach each project’s voicemail</label>':'<small>Record every project’s voicemail in its own campaign (step 4) to attach audio.</small>'}
    ${projects.length>=2?`<iframe class="te-preview" title="Campaign email preview" sandbox data-api-src="/api/bundle-letter?id=${esc(b.id)}&amp;voice=${recorded?1:0}"></iframe>`:''}
    ${session?'<p>Played from a brainstorm. Open that session’s card 4 for its delivery record.</p>':blockers.length?`<p class="hint">Before sending: ${blockers.map(([p,r])=>`${esc(p.name)}: ${esc(r)}`).join(' · ')}. Use Prepare above, then return here to send one combined email.</p>`:
      !b.intro?.note?'<p class="hint">Write and save the campaign introduction above before sending.</p>':!fresh.length?`<p>No new recipients to email. Sent or unresolved deliveries are not retried.</p>${senderReminder()}`:
      `<p>Sends one email to each ready recipient, with all ${projects.length} projects. Use only contacts who agreed to this test.</p><div id="bundle-sender"></div><button type="button" id="bundle-send" class="btn finalize" ${space.projectSend||senderEmail()?'':'disabled'}>${icon('play')}Send campaign · ${fresh.length} email${fresh.length===1?'':'s'}</button>`}
    <div class="chips">${locked?`<small>${session?'Brainstorm campaigns stay with their session.':'Sent campaigns are kept as a record.'}</small>`:`<button type="button" class="mini" id="bundle-edit">${icon('edit')}Edit</button><button type="button" class="mini" id="bundle-delete">${icon('trash')}Delete</button>`}</div>
    <p role="status" id="bundle-status"></p>`;
}
function mountBundles(prepare,refreshProjects){
  const board=$('#bundle-board'),panel=$('#bundle-panel');if(!board)return ()=>{};
  const reload=async(id=openBundle)=>{await sync();openBundle=id;draw();refreshProjects();};
  const showForm=b=>{
    panel.innerHTML=bundleForm(b);const f=$('#bundle-form');
    formAudience(f.querySelector('.bundle-contacts'),'contact',new Set(b?.contacts||[]));
    $('#bundle-cancel').onclick=()=>{draw();};
    f.onsubmit=async e=>{e.preventDefault();
      const data={id:b?.id,name:f.elements.name.value,projects:[...f.querySelectorAll('[name=project]:checked')].map(n=>n.value),contacts:[...f.querySelectorAll('[name=contact]:checked')].map(n=>n.value),
        advert:f.elements.advert.value.trim(),closing:{note:f.elements.closingNote.value,url:f.elements.closingUrl.value.trim()}};
      const button=f.querySelector('[type=submit]'),label=button.innerHTML;button.disabled=true;$('#bundle-form-status').textContent='';
      button.textContent=data.advert&&data.advert!==String(b?.advert?.tokenId||'')?'Reading the ad from Base…':'Saving…';
      try{const saved=await api('bundle-save',data);await reload(saved.id);}catch(err){$('#bundle-form-status').textContent=err.message;}finally{button.disabled=false;button.innerHTML=label;}};
  };
  function draw(){
    const list=space.bundles||[];
    board.innerHTML=list.length?list.map(b=>`<button type="button" class="campaign-tile panel${b.id===openBundle?' on':''}" data-bundle="${esc(b.id)}" aria-pressed="${b.id===openBundle}">
      <span class="campaign-top"><span class="metric-icon">${icon(b.sends.length&&b.sends.every(r=>r.state==='sent')?'check':'layers')}</span><span class="tiny">${b.sends.length?deliveryStatus(b.sends):'DRAFT'}</span></span>
      <strong>${esc(b.name)}</strong><small>${b.projects.map(id=>esc(space.projects.find(p=>p.id===id)?.name||'deleted project')).join(' + ')} · ${b.contacts.length} contact${b.contacts.length===1?'':'s'}</small></button>`).join(''):'';
    const b=list.find(x=>x.id===openBundle);
    if(!b){panel.textContent='';return;}
    panel.innerHTML=bundleDetail(b);
    panel.querySelectorAll('[data-prepare]').forEach(button=>button.onclick=()=>prepare(button.dataset.prepare));
    const members=b.projects.map(id=>space.projects.find(p=>p.id===id)).filter(Boolean);
    mountCampaignIntro($('#bundle-intro'),{scope:'bundle',id:b.id,projects:members,state:b.intro,refresh:()=>reload(b.id)});
    const voice=$('#bundle-voice'),frame=panel.querySelector('.te-preview');
    if(voice&&frame)voice.onchange=()=>{frame.dataset.apiSrc=`/api/bundle-letter?id=${encodeURIComponent(b.id)}&voice=${voice.checked?1:0}`;};
    $('#bundle-edit')&&($('#bundle-edit').onclick=()=>showForm(b));
    $('#bundle-delete')&&($('#bundle-delete').onclick=async()=>{if(!confirm(`Delete “${b.name}”? Its projects stay.`))return;
      try{await api('bundle-delete',{id:b.id});await reload(null);}catch(err){$('#bundle-status').textContent=err.message;}});
    const send=$('#bundle-send');if(send){
      mountSender($('#bundle-sender'),{shared:space.projectSend,onChange:()=>{send.disabled=!(space.projectSend||senderEmail());}});
      send.onclick=async()=>{
      if(voice?.checked&&b.intro?.voice&&!b.intro.ready){$('#bundle-status').textContent='Record the campaign intro in your voice first, or untick the voicemails.';return;}
      const recipients=b.contacts.map(id=>space.contacts.find(c=>c.id===id)).filter(c=>c?.email).map(c=>c.email);
      send.disabled=true;$('#bundle-status').textContent='Sending…';
      try{const {results}=await sendWith('bundle-send',{id:b.id,approved:true,recipients,voice:!!voice?.checked});
        await reload(b.id);$('#bundle-status').textContent=results.map(r=>`${r.email}: ${r.state}`).join(' · ');
      }catch(err){$('#bundle-status').textContent=err.message;send.disabled=false;}};}
  }
  board.onclick=e=>{const t=e.target.closest('[data-bundle]');if(!t)return;openBundle=t.dataset.bundle===openBundle?null:t.dataset.bundle;draw();};
  $('#bundle-new').onclick=()=>{openBundle=null;draw();showForm(null);};
  draw();return draw;
}
export function mountCampaignDetails(id,updated){
  currentProject=id;showReel(async()=>{await sync();updated();});
}
const road=(n,glyph,title,done,body)=>`<li class="road-step${done?' done':''}" data-step="${n}"><span class="road-dot" aria-hidden="true"><b>${n}</b>${icon('check')}</span><div class="road-body"><h3>${icon(glyph)} ${title}</h3>${body}</div></li>`;
function banner(p){
  const art=k=>p.artKinds.includes(k)?`<img class="banner-${k}" data-api-src="${savedArtUrl(p.id,k)}" alt="">`:'';
  return `<summary class="banner-strip">${art('header')}<span class="banner-id">${art('avatar')||`<span class="banner-avatar">${icon('canopy')}</span>`}
    <span class="banner-name"><span class="eyebrow">PROJECT DETAILS</span><strong>${esc(p.name)}</strong></span>${icon('next')}</span></summary>`;
}
let voiceWatcher;
// Newest ready wallet voice per signed-in user, so a re-drawn step 1 doesn't flash "Not recorded yet" before the desk answers.
const savedVoices=new Map();
function watchVoice(fn){removeEventListener('dreach:voice',voiceWatcher);voiceWatcher=fn;addEventListener('dreach:voice',fn);}
// Each brainstorm keeps one private copy of the speaker's take for their own inbox; it follows the take, one upload at a time.
const takesSeen=new Map(),takeHashes=new WeakMap();
let returnQueue=Promise.resolve();
async function takeHash(blob){
  if(!takeHashes.has(blob))takeHashes.set(blob,[...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(b=>b.toString(16).padStart(2,'0')).join(''));
  return takeHashes.get(blob);
}
export const currentProjectId=()=>currentProject||(space&&catalogProjects()[0]?.id);
const emailed=p=>space.contacts.filter(c=>c.email&&p.audience.includes(c.id)).length;
const wordsFinal=p=>p.archived||p.sends.length>0||p.recorded||!!p.license?.paid;
const messageChanged=p=>!p.pitch.saved||!!$('#pitch-text')&&
  ($('#pitch-text').value.trim()!==p.pitch.text||$('#pitch-personal').checked!==p.pitch.personal);
function messageStep(p){
  if(wordsFinal(p))return `<p class="letter-copy">${esc(p.pitch.text)}</p><small>${p.pitch.personal?`${SLOT} becomes each contact’s first name. `:''}${
    p.archived||p.sends.length?'Sent · read only.':p.license?.paid?'A reader was paid for these exact words, so they are final for this project.':'Recorded words are locked. Discard the recordings in step 4 to edit them.'}</small>`;
  if(!p.intent)return '<p class="hint">Pin your campaign intent above first. The message is stitched from it and your project description.</p>';
  return `<p>Stitched from your campaign intent and project description. Edit freely, or try another version.</p>
    <div class="label-row"><label class="solo"><input type="checkbox" id="pitch-personal"> Greet each contact by first name</label>${infoButton('first-name')}</div>
    <div class="field"><label for="pitch-text">Words your voice will read</label><textarea id="pitch-text" rows="7" maxlength="${MESSAGE_MAX}"></textarea></div>
    <p class="pitch-meta"><small id="pitch-count"></small> <span id="pitch-state" class="state"></span></p>
    <p id="pitch-why" class="hint" role="status"></p>
    <div class="chips"><button type="button" id="pitch-another" class="mini">${icon('reset')}Try another version</button><button type="button" id="pitch-save" class="btn finalize">Save message</button></div>`;
}
// A standalone run picks its own recipients here; brainstorms and multi-project campaigns choose theirs elsewhere.
function recipientsBlock(p){
  const n=emailed(p);
  return `<section class="project-recipients"><div class="label-row"><h4>${icon('book')} Email recipients</h4>${infoButton('recipients')}</div>
    <p class="pitch-meta"><span class="state${n?' ok':' held'}">${n?`${icon('check')} ${n} of ${RECIPIENT_MAX}`:`None yet · tick 1–${RECIPIENT_MAX}`}</span></p>
    <div id="recipient-picker"></div><p role="status" id="recipients-status" class="hint"></p></section>`;
}
function recordStep(p){
  if(!p.pitch.saved)return '<p class="hint">Save your message in step 3 first.</p>';
  const choice=p.license||p.voice==='none'?'<div class="voice-library-panel" id="voice-order"></div>':
    p.voice==='enrolled'?`<p class="voice-now">${icon('check')} Reader: your project voice <small>· this project only</small></p>`:'<p class="hint">This project’s voice is unavailable. See step 2.</p>';
  const reader=`<p id="record-blocked" class="hint" role="status" hidden>Save your changes in step 3 before choosing a reader or recording.</p><div id="reader-choice">${choice}</div>`;
  if(p.voice!=='enrolled')return reader;
  if(!p.takes.length)return `${reader}<p class="hint">Link contacts with an email in step 3 first. Each one gets their own voicemail.</p>`;
  const todo=p.takes.filter(t=>!t.ready),open=!p.archived&&!p.sends.length;
  return `${reader}
    ${todo.length&&open?`<section id="record-review"><h4>Exact words to record</h4><div id="record-words"></div></section>
      <button type="button" id="record-takes" class="btn finalize" aria-describedby="record-review record-blocked" ${space.voiceEnabled?'':'disabled'}>${icon('mic')}Approve words &amp; record ${todo.length>1?`${todo.length} voicemails`:'the voicemail'}</button>
      <small>Reads your saved message exactly · about ${todo.reduce((a,t)=>a+t.script.length,0)} ElevenLabs characters.</small>`:''}
    ${takeList(p)}
    ${open&&allRecorded(p)?redoPanel(p):''}
    ${p.recorded&&open&&!p.license?.paid?'<button type="button" id="discard-takes" class="mini danger">Discard recordings to edit the words</button>':''}`;
}
// Unsaved words survive a refresh; they are dropped once saved or when the saved message changes elsewhere.
function mountMessage(p,box,status,reload,updateActions){
  const text=$('#pitch-text');if(!text)return;
  const personal=$('#pitch-personal'),book=draftBook(space.user.id,p.id,'message');
  let draft=book.get('pitch');
  if(draft&&draft.base!==p.pitchVersion){draft=null;book.put('pitch',null);}
  let variant=draft?.variant??p.pitch.variant,generated=draft?.generated??p.pitch.text;
  text.value=draft?.text??p.pitch.text;personal.checked=draft?.personal??p.pitch.personal;
  const paint=()=>{
    if(!text.isConnected)return;
    const why=messageRules(text.value,personal.checked),changed=messageChanged(p);
    const n=emailed(p);
    $('#pitch-count').textContent=`${text.value.trim().length}/${MESSAGE_MAX} characters${personal.checked?` · ${n} personal voicemail${n===1?'':'s'}`:''}`;
    $('#pitch-why').textContent=why;
    const pill=$('#pitch-state');pill.textContent=changed?(p.pitch.saved?'Unsaved changes':'Not saved yet'):'Saved';pill.classList.toggle('ok',!changed);
    $('#pitch-save').disabled=!!why||!changed;
    text.closest('.road-step').classList.toggle('done',!changed);
    updateActions();
    book.put('pitch',changed?{base:p.pitchVersion,text:text.value,personal:personal.checked,variant,generated}:null);
  };
  const busy=value=>{text.closest('.road-step').inert=value;updateActions(value);};
  const restitch=async v=>{
    busy(true);
    try{const r=await api('message-draft',{id:p.id,variant:v,personal:personal.checked});variant=v;generated=text.value=r.text;return true;}
    catch(err){alertAt(box,err);return false;}finally{if(text.isConnected){busy(false);paint();}}
  };
  text.oninput=paint;
  $('#pitch-another').onclick=async()=>{
    if(text.value.trim()!==generated.trim()&&!confirm('Replace your edited words with a new version?'))return;
    if(await restitch((variant+1)%10000))status('New version stitched. Edit it, or save it when it sounds like you.');
  };
  personal.onchange=async()=>{
    if(text.value.trim()===generated.trim()){await restitch(variant);return;}
    if(personal.checked&&!text.value.includes(SLOT)){
      const greeted=text.value.replace(/^\s*(Hi there|Hey there|Hello|Hey|Hi)\b\s*([!,.]?)/i,(m,g,mark)=>`${g.split(' ')[0]} ${SLOT}${mark||','}`);
      text.value=greeted.includes(SLOT)?greeted:`Hi ${SLOT}! ${text.value.trim()}`;
    }else if(!personal.checked)text.value=text.value.replace(/,?\s*\{first name\}/g,'');
    paint();
  };
  $('#pitch-save').onclick=async()=>{
    busy(true);
    try{
      await api('message-save',{id:p.id,text:text.value,variant,personal:personal.checked,expected:p.pitchVersion});
      book.put('pitch',null);await reload();if(!box.isConnected)return;showReel(reload);
      status(p.mint?'Message saved. Prepare the test email again in step 5.':'Message saved. Choose who reads it in step 4.');
    }catch(err){alertAt(box,err);}
    finally{if(text.isConnected){busy(false);paint();}}
  };
  paint();
}
// The campaign intent seeds this project's message; the session Opening Note stays with the recap.
function intentBlock(p,editing){
  const locked=p.archived||p.sends.length>0,draft=draftBook(space.user.id,p.id,'intent').get('text');
  if(!editing&&p.intent)return `<section class="campaign-intent"><div class="label-row"><h3>${icon('book')} Campaign intent</h3>${locked?'':`<button type="button" id="intent-edit" class="iconbtn" aria-label="Edit campaign intent" title="Edit">${icon('edit')}</button>`}</div>
    <blockquote class="intent-pin">${esc(p.intent)}</blockquote></section>`;
  return `<section class="campaign-intent"><h3>${icon('book')} Campaign intent</h3>
    <p class="hint">Why are you reaching out with ${esc(p.name)}? A few sentences in your own words. Step 3 stitches the voicemail from this and your project description.</p>
    <div class="field"><label for="intent-text">Campaign intent</label><textarea id="intent-text" rows="3" maxlength="600">${esc(draft??p.intent??'')}</textarea></div>
    <div class="chips"><button type="button" id="intent-save" class="btn finalize">${icon('check')}Pin intent</button>${p.intent?'<button type="button" id="intent-cancel" class="mini">Cancel</button>':''}</div></section>`;
}
function mountIntent(p,box,reload,status){
  const book=draftBook(space.user.id,p.id,'intent'),edit=$('#intent-edit'),text=$('#intent-text');
  if(edit)edit.onclick=()=>{$('.campaign-intent').outerHTML=intentBlock(p,true);mountIntent(p,box,reload,status);$('#intent-text')?.focus();};
  if(!text)return;
  text.oninput=()=>book.put('text',text.value);
  if($('#intent-cancel'))$('#intent-cancel').onclick=()=>{book.put('text',null);$('.campaign-intent').outerHTML=intentBlock(p,false);mountIntent(p,box,reload,status);};
  $('#intent-save').onclick=async ev=>{
    const b=ev.currentTarget;b.disabled=true;
    try{
      await api('project-intent',{id:p.id,intent:text.value,expected:p.intentVersion??0});
      book.put('text',null);await reload();if(!box.isConnected)return;showReel(reload);
      status(p.pitch.saved?'Intent pinned. Your saved message is unchanged · use “Try another version” in step 3 to restitch from it.':'Intent pinned. Step 3 now stitches from it.');
    }catch(err){alertAt(box,err);}finally{b.disabled=false;}
  };
}
function showReel(reload) {
  const box=$('#creator-reel');if(!box)return;
  if(!space.projects.length){box.textContent='No saved projects.';return;}
  const p=space.projects.find(s=>s.id===currentProject)||catalogProjects()[0];
  const session=box.dataset.session,fixed=box.hasAttribute('data-fixed'),projectVoice=!p.license&&p.voice!=='none';
  const linked=space.contacts.filter(c=>p.audience.includes(c.id)),linkOpen=!p.archived&&!p.sends.length&&!p.recorded,tokenOpen=!p.archived&&!p.sends.length;
  const pickOpen=linkOpen&&!session&&!box.dataset.bundle;
  const runs=space.projects.filter(v=>v.catalog===p.catalog);
  box.innerHTML=`${fixed?'':`<label class="field">Your project<select id="choose-project">${catalogProjects([p.id]).map(v=>`<option value="${v.id}" ${v.id===p.id?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label>
    ${runs.length>1?`<label class="field">Campaign run<select id="choose-run">${runs.map((v,i)=>`<option value="${v.id}" ${v.id===p.id?'selected':''}>Run ${runs.length-i} · ${esc(v.archived?'Archived':stage(v)[0])} · ${v.audience.length} contacts</option>`).join('')}</select></label>`:''}`}
    ${session||box.dataset.bundle?'':`<details><summary>Start another campaign with this project</summary><p>Choose the new run’s contacts. Keep the project details and artwork, not the old message, recordings, or approvals.</p><div id="new-run-contacts"></div><button type="button" id="new-run" class="mini">Start new run</button></details>`}
    <details class="project-banner">${banner(p)}<div class="banner-body">${projectDetails(p,{art:false,editLink:linkOpen,editToken:tokenOpen})}
      <div class="banner-contacts"><h4>${icon('book')} Linked contacts</h4><div id="banner-contacts"></div></div>
      ${fixed?'':`<div class="chips">${p.archived||p.sends.length?'<small>Saved session or delivery record · read only</small>':'<button id="project-edit" class="mini">Edit details</button><button id="project-delete" class="mini danger">Delete project</button>'}</div>`}</div></details>
    ${intentBlock(p,!p.intent)}
    <ol class="roadmap">
    ${road(1,'mic','Prepare your voice',p.voice!=='none',`<p>Connect your mic and read a short passage. Your take stays ${session?'private to you':'in this browser'}.</p>
      <div class="chips"><button type="button" id="prepare-voice" class="btn">${icon('mic')}Prepare voice</button><span id="take-state" class="state"></span></div>
      <div id="saved-reading" hidden></div>
      ${session?'<p id="reading-return" class="reading-return" role="status" hidden></p>':''}`)}
    ${road(2,'wave',`Save your voice ${infoButton('voice-clone')}`,p.voice==='enrolled'||!!p.license,!space.voiceEnabled?'<p class="hint">Voice cloning is off. Add ELEVENLABS_API_KEY to the server’s .env and restart. The ⓘ above shows where to get one.</p>':`<p class="voice-on"><span class="state ok">${icon('check')} ElevenLabs key ready</span></p>
      ${projectVoice?'':'<div class="voice-library-panel" id="voice-desk"></div>'}
      ${p.voice==='none'?`<details class="desk-more"><summary>${icon('mail')}No wallet? Clone my voice for this project only</summary><label class="solo"><input type="checkbox" id="enroll-ok"> I am an adult and recorded only myself. Send my reviewed take to ElevenLabs for this project only.</label>
        <button id="enroll-project" class="btn finalize">Create my project voice</button><small>Temporary voice: disabled at session close or after seven days. Provider history may remain.</small></details>`:''}
      ${projectVoice&&p.voice==='enrolled'?`<p class="voice-now">${icon('check')} Project voice ready <small>· this project only</small></p>`:''}
      ${p.voice==='pending'?'<p class="hint">The previous voice request is unresolved. Check ElevenLabs history before trying anything else.</p>':''}
      ${p.voice==='withdrawn'?'<p class="hint">This project voice was disabled. Use a new project for another enrollment.</p>':''}
      ${p.voice==='expired'?'<p class="hint">This temporary project voice expired. Save a wallet voice or use a new project.</p>':''}
      ${projectVoice&&['pending','enrolled'].includes(p.voice)?'<button id="withdraw-project" class="mini">Disable voice &amp; clear local clips</button>':''}`)}
    ${road(3,'edit',`Write your message ${infoButton('campaign-message')}`,p.pitch.saved,messageStep(p)+(pickOpen?recipientsBlock(p):''))}
    ${road(4,'play',`Choose the reader &amp; record ${infoButton('voice-choose')}`,p.takes.length>0&&p.takes.every(t=>t.ready),recordStep(p))}
    ${road(5,'mail','Review the test email',p.sends.length>0||box.dataset.bundle==='session'&&!!p.mint,p.sends.length||p.mint?testEmail(p):!p.pitch.saved?'<p class="hint">Save your message in step 3 first.</p>':
      '<p>Prepare personalized drafts for this project’s contacts. Nothing is sent yet.</p><button id="creator-mint" class="btn finalize">Prepare test email</button>')}
    </ol><p role="status" id="project-status"></p>`;
  const status=msg=>{ if(box.isConnected && $('#project-status')) $('#project-status').textContent=msg; };
  mountIntent(p,box,reload,status);
  const choose=$('#choose-project');if(choose)choose.onchange=e=>{currentProject=e.target.value;leaveSettings();showReel(reload);};
  const run=$('#choose-run');if(run)run.onchange=choose.onchange;
  formAudience(box.querySelector('#new-run-contacts'));
  const fresh=$('#new-run');if(fresh)fresh.onclick=async()=>{
    fresh.disabled=true;
    try{const ids=[...fresh.closest('details').querySelectorAll('[name=audience]:checked')].map(n=>n.value);
      currentProject=(await api('project-run',{id:p.id,contacts:ids})).id;leaveSettings();await reload();showReel(reload);
    }catch(err){alertAt(box,err);}finally{fresh.disabled=false;}
  };
  if($('#project-edit'))$('#project-edit').onclick=()=>standaloneForm.edit(p);
  if($('#project-delete'))$('#project-delete').onclick=async ev=>{
    if(!confirm(`Permanently delete “${p.name}” from this workspace and any open session? Its local drafts, art and recordings will be removed. Contacts stay.${p.voice!=='none'?' This does not delete a voice at ElevenLabs.':''}`))return;
    const b=ev.currentTarget;b.disabled=true;
    try{await api('project-delete',{id:p.id,expected:p.identityVersion??0});await reload();if(box.isConnected){leaveSettings();standaloneForm.close();showReel(reload);}}
    catch(err){alertAt(box,err);}finally{b.disabled=false;}
  };
  const take=$('#take-state'),returnLine=$('#reading-return');
  const copyKept=()=>!!session&&['queued','reserved','sent','uncertain'].includes(space.privateReadings?.find(r=>r.session===session)?.state);
  // Saving a voice in step 2 moves the take out of this browser into the wallet library; step 1 plays it from there.
  let savedVoice=savedVoices.get(space.user.id)||null;
  function pill(blob){
    if(!take.isConnected)return;
    const kept=!blob&&copyKept(),saved=!blob&&!kept&&p.voice==='none'?savedVoice:null;
    if(saved)take.innerHTML=`${icon('check')} Saved to your voice · ${esc(saved.label)}`;
    else take.textContent=blob?'Reading ready':p.voice!=='none'?'Voice already chosen':kept?'Reading saved':'Not recorded yet';
    take.classList.toggle('held',!blob&&!kept&&!saved&&p.voice==='none');
    take.classList.toggle('ok',!!saved);
    take.closest('.road-step').classList.toggle('done',!!blob||kept||!!saved||p.voice!=='none');
    const shelf=$('#saved-reading');if(!shelf)return;
    shelf.hidden=!saved;
    if(saved&&shelf.dataset.version!==saved.id){
      shelf.dataset.version=saved.id;
      shelf.innerHTML=`<audio controls preload="none" aria-label="My saved reading · ${esc(saved.label)}" data-api-src="/api/voice-reading?id=${encodeURIComponent(saved.id)}"></audio>`;
    }
  }
  const takeState=async reason=>{
    let blob=null;try{blob=await localSample(takeKey(p));}catch{}
    pill(blob);
    if(returnLine)returnQueue=returnQueue.then(()=>privateCopy(reason==='discard')).catch(e=>{if(returnLine.isConnected){returnLine.hidden=false;returnNote(null,'',e.message);}});
  };
  function returnNote(r,phase,error){
    if(!returnLine?.isConnected)return;
    const to=`<strong>${esc(space.user.email)}</strong>`,pill=word=>` <span class="state ok">${icon('check')} ${word}</span>`;
    const [bad,text]=error?[true,`Email copy not saved · ${esc(error)}`]:phase==='saving'?[false,`Copy for ${to} · saving…`]:
      r?.state==='queued'?[false,space.projectSend?`Copy for ${to} · arrives with the recap${pill('Saved')}`:`Copy saved for ${to} · email is off, so download it in card 5${pill('Saved')}`]:
      r?.state==='reserved'?[false,`Copy for ${to} · sending…`]:
      r?.state==='sent'?[false,`Copy for ${to}${pill('Emailed')}`]:
      r?.state==='uncertain'?[true,`Copy for ${to} · delivery unconfirmed. Check your inbox; it is not resent.`]:
      r?.state==='removed'?[false,'No email copy · you removed it. A new take saves one.']:
      r?.state==='expired'?[false,'Email copy expired · a new take saves one.']:[false,`Copy for ${to} · arrives with the recap`];
    returnLine.classList.toggle('bad',bad);
    returnLine.innerHTML=`${icon(bad?'close':'mail')}<span>${text}${infoButton('reading-return')}</span>`;
  }
  async function privateCopy(discarded){
    if(!returnLine.isConnected||isRecording())return;
    const k=JSON.stringify([session,...takeKey(p)]),row=()=>space.privateReadings?.find(r=>r.session===session);
    let blob=null;try{blob=await localSample(takeKey(p));}catch{}
    const hash=blob?await takeHash(blob):null,prev=takesSeen.get(k),r=row();
    takesSeen.set(k,hash);
    // Shown while there is a take, or a copy still on its way (saving a voice clears the browser take but keeps the copy).
    const paint=(r,phase,error)=>{
      if(!returnLine.isConnected)return;
      pill(blob);
      returnLine.hidden=!blob&&!error&&!['queued','reserved','sent','uncertain'].includes(r?.state);
      if(!returnLine.hidden)returnNote(r,phase,error);
    };
    // The copy follows the take on screen. After it is removed or expires, only a new take brings it back; only Discard withdraws it.
    const fresh=!!hash&&(!r||(r.state==='queued'&&r.hash!==hash)||(['expired','removed'].includes(r.state)&&prev!==undefined&&hash!==prev));
    const withdrawn=discarded&&!hash&&!!prev&&r?.state==='queued'&&r.hash===prev;
    try{
      if(fresh){paint(r,'saving');await api('queue-reading',blob,{'Content-Type':blob.type,'x-session':session,'x-enrollment-consent':'private-return-v1'});await reload();}
      else if(withdrawn){await api('private-reading-remove',{id:session});await reload();}
      paint(row());
    }catch(e){
      if(prev===undefined)takesSeen.delete(k);else takesSeen.set(k,prev);
      paint(row(),'',e.message);
    }
  }
  $('#prepare-voice').onclick=()=>openVoicePrep(takeKey(p),takeState);
  takeState();
  const refreshDesk=async()=>{await reload();if(box.isConnected)showReel(reload);};
  let readerReady=!p.license&&p.voice==='enrolled',messageBusy=false,actionBusy=false;
  const desks=[['#voice-desk','library'],['#voice-order','order']];
  const mountDesks=q=>desks.forEach(([sel,part])=>{
    const root=$(sel);if(root&&!root.contains(document.activeElement))mountVoiceDesk(root,q,refreshDesk,session,part).then(async ready=>{
      if(part==='order'&&root.isConnected){readerReady=ready;updateMessageActions();}
      if(part==='library'&&root.isConnected&&ready!==undefined&&ready?.id!==savedVoice?.id){
        savedVoice=ready;savedVoices.set(space.user.id,ready);let blob=null;try{blob=await localSample(takeKey(p));}catch{}pill(blob);
      }
    });
  });
  mountDesks(p);
  watchVoice(async()=>{
    if(!box.isConnected||messageBusy||actionBusy)return;
    const before=JSON.stringify([p.license,p.voice]);
    await sync();if(!box.isConnected||messageBusy||actionBusy)return;
    const now=space.projects.find(v=>v.id===p.id);
    if(JSON.stringify([now?.license,now?.voice])!==before)await refreshDesk();
    else mountDesks(now||p);
  });
  function updateMessageActions(busy=messageBusy){
    messageBusy=busy;
    const blocked=busy||messageChanged(p);
    if($('#record-blocked'))$('#record-blocked').hidden=!blocked;
    if($('#reader-choice'))$('#reader-choice').inert=blocked||actionBusy;
    if($('#record-review'))$('#record-review').hidden=blocked;
    if($('#record-takes'))$('#record-takes').disabled=blocked||actionBusy||!readerReady||!space.voiceEnabled;
    for(const selector of ['#creator-mint','#te-send'])if($(selector))$(selector).disabled=blocked||actionBusy;
  }
  const words=$('#record-words'),todo=p.takes.filter(t=>!t.ready);
  if(words){
    const transcript=t=>`<p class="letter-copy record-script">${esc(t.script)}</p>`;
    if(todo.length===1)words.innerHTML=transcript(todo[0]);
    else mountRolodex(words,{items:todo,label:'Exact words to record',unit:'voicemail',batch:3,
      card:t=>`<strong>${esc(t.label)}</strong>${transcript(t)}`});
  }
  mountMessage(p,box,status,reload,updateMessageActions);
  updateMessageActions();
  mountRolodex($('#banner-contacts'),{items:linked,label:`${p.name} contacts`,empty:'No contacts linked yet. Choose them in step 3.',card:c=>`<div class="rolo-face">${contactFace(c)}</div>`});
  const picker=$('#recipient-picker');
  if(picker){
    const list=space.contacts.filter(c=>c.email),on=id=>p.audience.includes(id);
    mountRolodex(picker,{items:list,label:'Choose email recipients',empty:`No contacts with an email yet. <button type="button" class="mini" data-tab="book">${icon('book')}Open Contacts</button>`,
      card:c=>`<label class="rolo-face pick${on(c.id)?' on':''}"><input type="checkbox" value="${esc(c.id)}" ${on(c.id)?'checked':''}>${contactFace(c)}</label>`});
    // Each tick saves at once; the rolodex shows one batch, so the list comes from the saved audience, not the DOM.
    picker.onchange=async e=>{
      const n=e.target;if(n.type!=='checkbox')return;
      const say=$('#recipients-status'),section=picker.closest('.project-recipients');
      if(n.checked&&emailed(p)>=RECIPIENT_MAX){n.checked=false;say.textContent=`One campaign emails up to ${RECIPIENT_MAX} contacts. Untick one first.`;return;}
      const ids=n.checked?[...p.audience,n.value]:p.audience.filter(id=>id!==n.value);
      section.inert=true;actionBusy=true;say.textContent='Saving…';
      try{
        await api('project-audience',{id:p.id,contacts:ids,expected:p.audience});
        await reload();if(!box.isConnected)return;showReel(reload);
        const count=emailed(space.projects.find(v=>v.id===p.id)||p);
        if($('#recipients-status'))$('#recipients-status').textContent=`Saved · ${count} recipient${count===1?'':'s'}.${p.mint?' Prepare the test email again in step 5.':''}`;
      }catch(err){n.checked=!n.checked;say.textContent=err.message;}
      finally{actionBusy=false;section.inert=false;}
    };
  }
  const identity=changes=>api('project-edit',{id:p.id,expected:p.identityVersion??0,name:p.name,description:p.description,link:p.link||'',supporterId:supporterTokenId(p.supporterURL),
    ens:p.ens||'',art:p.ensArt??p.art??false,artEns:p.artEns||'',artwork:Object.fromEntries(p.artKinds.map(k=>[k,'keep'])),...changes});
  const linkEdit=box.querySelector('#link-edit');
  if(linkEdit)linkEdit.onclick=()=>{
    const row=box.querySelector('#link-row');
    row.innerHTML=`<form class="link-form"><div class="field"><div class="label-row"><label for="link-input">Project link</label>${infoButton('campaign-link')}</div><input id="link-input" name="link" type="url" inputmode="url" maxlength="200" value="${esc(p.link||'')}" placeholder="https://"></div>
      <div class="chips"><button class="btn finalize">Save link</button><button type="button" class="mini" id="link-cancel">Cancel</button></div></form>`;
    const f=row.querySelector('form');f.elements.link.focus();
    row.querySelector('#link-cancel').onclick=()=>showReel(reload);
    f.onsubmit=async e=>{
      e.preventDefault();const b=f.querySelector('.btn');b.disabled=true;
      try{
        const link=f.elements.link.value.trim();
        await identity({link});
        await reload();if(box.isConnected){showReel(reload);status(link?'Project link saved. Prepare the test email again.':'Project link removed.');}
      }catch(err){b.disabled=false;alertAt(f,err);}
    };
  };
  const tokenEdit=box.querySelector('#token-edit');
  if(tokenEdit)tokenEdit.onclick=()=>{
    const row=box.querySelector('#token-row');
    row.innerHTML=`<form class="link-form"><div class="field"><div class="label-row"><label for="token-input">Supporter token</label>${infoButton('supporter-token')}</div><input id="token-input" name="token" maxlength="400" autocomplete="off" value="${esc(supporterTokenId(p.supporterURL))}" placeholder="Token number, e.g. 83, or its DecentMarket link"></div>
      <div class="chips"><button class="btn finalize">Save token link</button>${p.supporterURL?'<button type="button" class="mini" id="token-remove">Remove</button>':''}<button type="button" class="mini" id="token-cancel">Cancel</button></div></form>`;
    const f=row.querySelector('form');f.elements.token.focus();
    row.querySelector('#token-cancel').onclick=()=>showReel(reload);
    const save=async supporterId=>{
      const controls=[...f.querySelectorAll('button,input')];controls.forEach(c=>c.disabled=true);
      try{
        await identity({supporterId});
        await reload();if(box.isConnected){showReel(reload);status(supporterId?'Supporter token linked. Prepare the test email again in step 5; your voicemail stays.':'Supporter token link removed. Prepare the test email again in step 5.');}
      }catch(err){controls.forEach(c=>c.disabled=false);alertAt(f,err);}
    };
    f.onsubmit=e=>{e.preventDefault();save(f.elements.token.value.trim());};
    if(row.querySelector('#token-remove'))row.querySelector('#token-remove').onclick=()=>save('');
  };
  mountTestEmail(p,reload);
  function on(selector,action) {
    const b=$(selector);if(!b)return;
    b.onclick=async()=>{const controls=[...box.querySelectorAll('button,select,input,textarea')], old=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
      actionBusy=true;updateMessageActions();
      try {if(isRecording())throw Error('Stop and review your recording before continuing.');
        const msg=await action();await reload();if(!box.isConnected)return;showReel(reload);status(msg);}
      catch(e){alertAt(box,e);}
      finally{actionBusy=false;controls.forEach((el,i)=>el.disabled=old[i]);if(b.isConnected)updateMessageActions();}};
  }
  const redoButton=$('#redo-voicemail');
  if(redoButton){
    const paintRedo=()=>{
      const fixes=[...box.querySelectorAll('[data-voice-fix]:checked')].map(input=>input.dataset.voiceFix);
      const note=$('#voice-direction-note')?.value.trim()||'';
      const button=$('#redo-voicemail');
      if(!fixes.length){button.textContent='Tick what to change';button.disabled=true;return;}
      const delivery=fixes.some(f=>VOICE_FIXES[f].kind==='delivery');
      const characters=p.takes.reduce((sum,t)=>sum+t.script.length,0);
      const tag=directionTag(fixes,note);
      button.textContent=p.redo.reserved?'Clear reserved request first':delivery&&!space.voiceEnabled?'ElevenLabs is off':delivery?`Redo ${p.takes.length} voicemail${p.takes.length===1?'':'s'} · ~${characters+(tag?tag.length+1:0)*p.takes.length} characters`:'Fix the sound · free';
      button.disabled=p.redo.reserved||delivery&&!space.voiceEnabled;
    };
    box.querySelectorAll('[data-voice-fix]').forEach(input=>input.addEventListener('change',paintRedo));
    $('#voice-direction-note')?.addEventListener('input',paintRedo);
    on('#redo-voicemail',async()=>{
      const fixes=[...box.querySelectorAll('[data-voice-fix]:checked')].map(input=>input.dataset.voiceFix);
      const result=await api('voicemail-redo',{id:p.id,fixes,note:$('#voice-direction-note')?.value||'',approved:true});
      return result.characters?`New voicemail take ready · about ${result.characters} ElevenLabs characters used${result.mastered?'':'; mastering unavailable, so the original audio was kept'}.`:'Sound fixed for free. Listen again, then prepare the test email in step 5.';
    });
  }
  for(const button of box.querySelectorAll('.use-voice-take')){
    button.onclick=async()=>{
      const controls=[...box.querySelectorAll('button,select,input,textarea')],old=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
      try{
        if(isRecording())throw Error('Stop and review your recording before continuing.');
        await api('voicemail-take',{id:p.id,take:Number(button.dataset.take)});
        await reload();if(box.isConnected){showReel(reload);status('Voicemail take restored. Listen, then prepare the test email in step 5.');}
      }catch(e){alertAt(box,e);}
      finally{controls.forEach((el,i)=>el.disabled=old[i]);}
    };
  }
  on('#clear-voicemail-redo',async()=>{
    await api('voicemail-redo-clear',{id:p.id});return 'Reserved redo cleared. Check ElevenLabs history before trying again.';
  });
  on('#creator-mint',async()=>{
    if(messageChanged(p))throw Error('Save your message changes in step 3 before preparing the email.');
    await api('mint',{id:p.id});return 'Test email prepared. Nothing sent.';
  });
  on('#enroll-project',async()=>{
    if(!$('#enroll-ok').checked)throw Error('Review your recording and consent first.');
    const sample=await localSample(takeKey(p)); if(!sample)throw Error('Prepare your voice in step 1 and listen back first.');
    status('Uploading approved sample to ElevenLabs…');
    const r=await api('enroll',sample,{'Content-Type':sample.type,'x-project':p.id,'x-enrollment-consent':'solo-reviewed-project-v1'});
    return r.needsVerification?'Complete verification in ElevenLabs before synthesis.':'Enrolled. Review and approve your scripts next.';
  });
  on('#record-takes',async()=>{
    if(messageChanged(p))throw Error('Save your message changes in step 3, then review the exact words before recording.');
    const todo=p.takes.filter(t=>!t.ready);
    let mastered=true;
    try{
      for(const [i,t] of todo.entries()){
        if(!box.isConnected)break;
        status(`Recording ${t.label}${todo.length>1?` · ${i+1} of ${todo.length}`:''}…`);
        const result=await api('synthesize',{id:p.id,key:t.key,script:t.script,approved:true});
        mastered=mastered&&result.mastered!==false;
      }
    }catch(err){await reload();if(box.isConnected)showReel(reload);throw err;}
    return `${todo.length>1?'Voicemails':'Voicemail'} recorded${mastered?'':'; audio mastering was unavailable, so the original audio was kept'}. Listen, then prepare the test email in step 5.`;
  });
  on('#discard-takes',async()=>{
    if(!confirm('Delete these recordings so you can change the words? ElevenLabs characters already used are not refunded.'))return '';
    await api('message-discard',{id:p.id});return 'Recordings discarded. Edit the message in step 3, then record again.';
  });
  on('#withdraw-project',async()=>{
    await api('withdraw',{id:p.id}); return 'Disabled locally. Delete the provider-side voice and history in ElevenLabs separately.';
  });
}

export function connectionSettings() {
  return `<div class="pagehead"><h1>Settings.</h1><p>Connection status. Project setup and voice recording are in Projects.</p></div>
    <section class="panel"><div id="account-voice-desk"></div></section><section class="panel"><h2>Connections</h2>
    <div class="line"><strong>ElevenLabs voice</strong><span class="state">${space.voiceEnabled?'Configured':'Off'}</span></div>
    <div class="line"><strong>Project test emails</strong><span class="state">${space.projectSend?'Enabled':'Off'}</span></div>
    <div class="line"><strong>Brainstorm recap</strong><span class="state">Local rehearsal</span></div>
    <p>Texts and voicemail delivery are not connected.</p>
    <details><summary>Configure connections locally</summary><p>Keep credentials in the server’s .env, never in this browser. Restart the server after changes.</p>
    <p>Voice: ELEVENLABS_API_KEY. Test email: authenticated SMTP and STUDIO_PROJECT_SEND=1. The recap is rehearsal-only until real Base delivery verification is connected.</p></details>
    <div class="chips"><button class="btn" data-tab="projects">Open Projects</button></div></section>
    <section class="panel access-admin" id="access-admin" aria-labelledby="access-admin-title" hidden></section>
    <section class="panel project-step"><h2>Examples</h2><p>Optional fictional contacts, calendar, campaign presets and mock activity. Separate from your project test.</p>
    <button class="btn" data-tab="examples">Open examples</button></section>`;
}
const keyAreas=[['studio','Studio entry','Opens Decent OutReach: Contacts and Projects.'],['campaigns','Campaigns','Single and multi-project email campaigns.'],
  ['join','Join a brainstorm','Opens a session when its host lets you in.'],['brainstorm','Brainstorm studio','Opens the studio any time and starts sessions.']];
const passLine=p=>!p?'No start pass is granted.':p.used?`Used ${esc(new Date(p.used).toLocaleString())} to start a session. Grant again for a fresh pass.`
  :`Ready for ${esc(p.email)} · granted ${esc(new Date(p.granted).toLocaleString())}.`;
/** Admin only: which Supporter opens each area, and the one-time start pass. */
export async function mountAccessAdmin(){
  const box=$('#access-admin');if(!box||!space?.adminActive)return;
  let d;try{d=await api('access-admin');}catch{return;}
  if(!box.isConnected)return;
  box.hidden=false;
  box.innerHTML=`<h2 id="access-admin-title"><span class="key-medal" aria-hidden="true">☥</span> Access keys</h2>
    <p>Which Supporter edition opens each part of Decent OutReach. Each person’s pyramid wallet is checked on Base.</p>
    <form id="keys-form" class="keys-grid" novalidate>${keyAreas.map(([k,title,say])=>`<label class="key-field"><span class="key-stone" aria-hidden="true">☥</span>
      <span class="key-copy"><strong>${title}</strong><small>${say}</small></span><span class="key-input"><span aria-hidden="true">#</span><input name="${k}" inputmode="numeric" autocomplete="off" maxlength="11" required value="${esc(d.keys[k])}" aria-label="${title}: Supporter token number"></span></label>`).join('')}
      <div class="modal-actions"><button class="btn finalize">Save access keys</button></div><p role="status" id="keys-status"></p></form>
    <div class="start-pass"><h3>One-time start pass</h3>
      <p>Lets one reserved participant who holds Supporter #${esc(d.keys.join)} start one brainstorm before they hold Supporter #${esc(d.keys.brainstorm)}. Granting again replaces it with a fresh pass.</p>
      <p class="pass-line" id="pass-line">${passLine(d.pass)}</p>
      ${d.reserved.length?`<label class="field">Reserved participant<select id="pass-email">${d.reserved.map(e=>`<option${d.pass?.email===e?' selected':''}>${esc(e)}</option>`).join('')}</select></label>
      <div class="modal-actions"><button type="button" id="pass-grant" class="btn">Grant start pass</button>${d.pass&&!d.pass.used?'<button type="button" id="pass-withdraw" class="btn">Withdraw pass</button>':''}</div>`:'<p class="hint">No reserved participants are set up on this server.</p>'}
      <p role="status" id="pass-status"></p></div>`;
  const after=async(where,text)=>{await refreshGate();await mountAccessAdmin();const n=$(where);if(n)n.textContent=text;};
  const f=$('#keys-form');
  f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');if(b.disabled)return;b.disabled=true;$('#keys-status').textContent='Checking…';
    try{await api('access-keys',Object.fromEntries(new FormData(f)));await after('#keys-status','Access keys saved.');}
    catch(err){if(b.isConnected){b.disabled=false;$('#keys-status').textContent=err.message;}}};
  const pass=(id,data,done)=>{const b=$('#'+id);if(b)b.onclick=async()=>{b.disabled=true;
    try{await api('start-pass',data());await after('#pass-status',done);}catch(err){if(b.isConnected){b.disabled=false;$('#pass-status').textContent=err.message;}}};};
  pass('pass-grant',()=>({email:$('#pass-email').value}),'Start pass granted.');
  pass('pass-withdraw',()=>({withdraw:true}),'Start pass withdrawn.');
}
export function mountAccountVoices(){
  const root=$('#account-voice-desk');mountVoiceDesk(root,null,mountAccountVoices);
  watchVoice(()=>{if(root.isConnected&&!root.contains(document.activeElement))mountVoiceDesk(root,null,mountAccountVoices);});
}
