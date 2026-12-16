import {walletOK,contactData} from './contact-data.mjs';
import {walletMark} from './links.mjs';
import {holderStatus,canEnter} from './holder-status.mjs';
import {clearEmbedSession,EMBEDDED,host} from './studio-url.mjs';
import {api,esc,acceptHolder,gate,signedIn} from './creator.mjs';

export const holderPanel=()=>!!host()||EMBEDDED;
export function hostIdentity(){return host()?.identity;}
let identity,allowed;
async function selected(){
  const connected=hostIdentity();
  const address=connected?connected.address:(await globalThis.ethereum?.request({method:'eth_accounts'}))?.[0];
  return walletOK.test(address||'')?address.toLowerCase():'';
}
export async function activeHolder(){return (identity=await selected());}
export function watchIdentity(){
  const reset=async()=>{
    const now=await selected();
    if(identity!==now){clearEmbedSession();location.reload();}
  };
  if(host())parent.addEventListener('decentcanopy:wallet-change',reset);
  else globalThis.ethereum?.on?.('accountsChanged',reset);
}
async function prove(){
  const wallet=await selected();
  if(!wallet||wallet!==identity)throw Error('The active wallet changed. Reopen DReach.');
  if(signedIn?.holder&&gate?.open&&signedIn.wallet?.toLowerCase()===wallet)return;
  const {message,challengeId}=await api('holder-challenge',{wallet});
  const {signMessage}=await import('./voice-mail.mjs');
  const signature=await signMessage(wallet,message);
  if(await selected()!==wallet)throw Error('The active wallet changed. Nothing was saved.');
  const session=await api('holder-verify',{wallet,challengeId,signature});
  if(await selected()!==wallet)throw Error('The active wallet changed. Reopen DReach.');
  acceptHolder(session,wallet);
}

export async function showHolderEntry(root,onOpen){
  const address=await activeHolder();
  root.hidden=false;
  root.innerHTML='<section class="gate-door"><h1 id="gate-title">Decent OutReach</h1><p role="status"></p><div class="gate-actions"></div><div class="holder-draft"></div></section>';
  const status=root.querySelector('[role=status]'),actions=root.querySelector('.gate-actions'),draft=root.querySelector('.holder-draft');
  if(!address){status.textContent='Connect your wallet in Canopy to check your Supporters. No signature is needed to browse.';return;}
  const headline=root.querySelector('h1'),showName=()=>{
    const ens=hostIdentity()?.ens;
    headline.innerHTML=`Connected · ${ens?esc(ens)+' ':''}${walletMark(address)}`;
  };
  showName();
  if(host())parent.addEventListener('dreach:identity',showName);
  status.textContent='Checking your Supporters on Base…';
  try{allowed=await holderStatus(address);}
  catch(error){status.textContent=`${error.message} Reopen the panel to try again.`;return;}
  if(!root.isConnected||await selected()!==address)return;
  if(!canEnter(allowed)){status.textContent='This wallet does not hold a DReach access Supporter on Base.';return;}
  status.textContent='You can start here without a signature. Sign only to save or open private records.';
  actions.innerHTML=(allowed.studio?'<button class="btn" data-draft="book">Add contact</button><button class="btn" data-draft="projects">Start project</button><button class="btn" data-private="book">Open saved records</button>':'')
    +(allowed.campaigns?'<button class="btn" data-private="outreach">Link campaign email</button>':'')
    +(allowed.brainstorm?'<button class="btn" data-private="review">Open private brainstorm</button>':'');
  if(!allowed.brainstormId)draft.textContent='Brainstorm opens when the DReach Supporter is minted and configured.';
  let busy=false;
  async function open(tab,save){
    if(busy)return;
    busy=true;status.textContent='Verify this wallet to access private data. No transaction or payment.';
    try{
      await prove();
      if(save)await save();
      await onOpen(tab);
    }catch(error){status.textContent=error.message;}finally{busy=false;}
  }
  actions.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||busy)return;
    if(b.dataset.private){void open(b.dataset.private);return;}
    const contact=b.dataset.draft==='book';
    draft.innerHTML=`<form><label class="field">${contact?'Contact':'Project'} name<input name="name" required maxlength="${contact?80:64}"></label>
      ${contact?'<label class="field">Email<input type="email" name="email" required maxlength="254"></label>':'<label class="field">Description<textarea name="description" required maxlength="220"></textarea></label>'}
      <button class="btn finalize" type="submit">Save ${contact?'contact':'project'}</button></form>`;
    const f=draft.querySelector('form');
    f.onsubmit=event=>{
      event.preventDefault();
      const fields=Object.fromEntries(new FormData(f));
      void open(b.dataset.draft,()=>contact?api('contact',contactData(fields)):api('project',{...fields,link:'',ens:'',audience:[],artwork:{}}));
    };
  };
}

export async function googleEmail(root,onLinked){
  root.innerHTML='<section class="panel"><h2>Campaign email</h2><p>Choose your Google account to save your email for this wallet. Sending mail asks for separate permission.</p><div data-google-button></div><p role="status">Loading Google sign-in…</p></section>';
  const box=root.querySelector('[data-google-button]'),status=root.querySelector('[role=status]');
  try{
    const {clientId}=await api('google-config');
    if(!clientId)throw Error('Google sign-in is not configured on this studio yet.');
    const {loadGoogle}=await import('./google-client.mjs'),google=await loadGoogle();
    const {nonce}=await api('google-challenge',{});
    if(!box.isConnected)return;
    google.id.initialize({client_id:clientId,nonce,auto_select:false,callback:async ({credential})=>{
      if(!box.isConnected)return;
      try{
        if(!credential)throw Error('Google did not confirm an email.');
        await api('google-verify',{credential});
        await onLinked();
      }catch(error){status.textContent=`${error.message} Reopen Campaigns to try again.`;}
    }});
    google.id.renderButton(box,{type:'standard',text:'continue_with',theme:'outline'});
    status.textContent='';
  }catch(error){status.textContent=error.message;}
}
