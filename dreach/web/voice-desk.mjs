import {api,esc,space} from './creator.mjs';
import {localSample,forgetSample,isRecording} from './settings.mjs';
import {draftBook,saveMedia} from './drafts.mjs';
import {walletMark} from './links.mjs';
import {icon} from './icons.mjs';
import {infoButton} from './info.mjs';
import {fee,waiting} from './voice-mail.mjs';
import {RECIPIENT_MAX} from './campaign-message.mjs';

const mounts=new WeakMap();
// The desk re-mounts on a timer; the last error stays until the next press or until the project changes.
const notes=new Map();
export const takeKey=p=>[space.user.id,p.id,'calibration'];
const inboxButton=n=>`<button type="button" class="mini" data-do="inbox">${icon('mail')}Open my inbox${n?` <span class="mini-badge" aria-label="${n} waiting">${n}</span>`:''}</button>`;
// With a project, the desk mounts twice: part 'library' saves and manages your wallet voice (step 2),
// part 'order' chooses who reads the saved message (step 4). Without a project it is the account library.
export async function mountVoiceDesk(root,p,updated,session,part='library'){
  if(!root)return;
  const el=q=>root.querySelector(q);
  const mount=Symbol();mounts.set(root,mount);
  const live=()=>root.isConnected&&mounts.get(root)===mount;
  const again=()=>mountVoiceDesk(root,p,updated,session,part);
  if(!root.dataset.walletWatch){root.dataset.walletWatch='1';const redo=()=>{if(root.isConnected)root.dispatchEvent(new Event('dreach:remount'));else removeEventListener('dreach:wallet',redo);};addEventListener('dreach:wallet',redo);}
  root.addEventListener('dreach:remount',()=>{if(live())again();},{once:true});
  try{
    const desk=await api('voice-desk');if(!live())return;
    const {wallet,own,directory}=desk,ready=own.filter(v=>v.state==='ready'),active=p&&desk.outbox.find(l=>l.id===p.license?.id),need=waiting(desk).count;
    const options=[...ready,...directory],book=draftBook(space.user.id,p?.id||'mailbox','voices');
    const requestForm=p&&p.pitch.saved&&!p.sends.length&&!p.archived&&!p.recorded&&(!p.license?p.voice==='none':!(active?.hash||active?.state==='paying'));
    const saveForm=first=>`<div class="voice-order"><p>${first?'Save the reading from step 1 once, then reuse it for every campaign.':'For a closer match, record a cleaner 1–2 minute reading and save it as a new version, then compare auditions below. Earlier campaigns keep their own version. The ⓘ above has the full routine.'}</p>
      <label class="field">Voice name<input id="voice-label" maxlength="64" placeholder="My studio voice" value="${esc(book.get('label')||'')}"></label>
      <label class="solo"><input id="retain-ok" type="checkbox"> I am an adult and this is only my voice. I approve sending this take to ElevenLabs and saving the reading and voice privately under this wallet.</label>
      <button type="button" class="btn finalize" data-do="enroll" ${space.voiceEnabled?'':'disabled'}>${icon('mic')}${first?'Save my voice':'Save new voice version'}</button></div>`;
    const saved=own.length?own.map(v=>`<div class="voice-order" data-version="${v.id}"><strong>${esc(v.label)}</strong> · ${esc(v.state)}
      ${v.state==='ready'?`<audio controls preload="none" aria-label="My saved calibration reading" data-api-src="/api/voice-reading?id=${v.id}"></audio>
      <a class="mini" data-api-href="/api/voice-reading?id=${v.id}" download="my-reading.${v.type==='audio/mp4'?'m4a':v.type==='audio/mpeg'?'mp3':esc(v.type.split('/')[1])}">Download my reading</a>
      ${v.audition==='ready'?`<p>AI comparison read · ${esc(v.label)}</p><audio controls preload="none" aria-label="AI audition for ${esc(v.label)}" data-api-src="/api/voice-audition?id=${v.id}"></audio>`:v.audition==='reserved'?'<p>Audition reserved. Check ElevenLabs history before another request.</p>':
        `<details><summary>Compare this version</summary><blockquote>${esc(desk.auditionLine)}</blockquote><p>Each version reads the same line. Listen for your accent, pauses and any digital buzz. This stays private.</p><button type="button" class="mini" data-do="audition" ${space.voiceEnabled?'':'disabled'}>Approve line &amp; generate audition · uses voice credits</button></details>`}
      <button type="button" class="mini" data-do="${v.listed?'unlist':'list'}">${v.listed?'Leave':'Join'} the artist list</button>
      <button type="button" class="mini" data-do="retire">Withdraw this version</button>`:''}</div>`).join(''):'';
    const group=(name,list,mine)=>list.length?`<optgroup label="${name}">${list.map(v=>`<option value="${v.id}" data-mine="${mine}" data-who="${mine?'':esc(v.wallet)}">${esc(v.label)}</option>`).join('')}</optgroup>`:'';
    const choices=group('My voices',ready,true)+group('Artists',directory,false);
    const status=!active||['replaced','withdrawn'].includes(active.state)?'':
      active.stale?`<p class="request-state">${icon('clock')} The campaign changed since this request. Choose a voice again.</p>`:
      active.state==='ready'?`<p class="voice-now">${icon('check')} Reader: <strong>${esc(active.label)}</strong> <small>${active.artist===active.payer?'· mine':`· artist ${walletMark(active.artist)}`}</small></p>
        ${active.hash?`<p><a class="tx-link" href="https://basescan.org/tx/${esc(active.hash)}" target="_blank" rel="noreferrer">${icon('check')} Paid ${fee(active.units)} · view the transfer on BaseScan ↗</a></p>`:''}`:
      active.state==='declined'?`<p class="request-state held">${icon('mail')} The artist ${active.reason?'asked for changes':'declined'}.</p>${active.reason?`<blockquote class="artist-note">${esc(active.reason)}</blockquote>`:''}<small>Revise the message, pick another voice, or use mine.</small>`:
      `<p class="request-state">${icon('clock')} ${active.state==='requested'?'Waiting for the artist to approve your message.':active.state==='approved'?'Approved. Pay the artist from your inbox.':'Payment started. Verify it from your inbox.'} ${inboxButton(need)}</p>`;
    const listed=`${icon('market')}Use another artist’s voice · ${directory.length} listed`;
    const picker=options.length>1||directory.length?`<details class="desk-more"><summary>${ready.length>1?'Choose a voice version or artist':listed}</summary><label class="field">Voice<select id="voice-version">${choices}</select></label></details>`:`<select id="voice-version" hidden>${choices}</select>`;
    const order=pick=>`<div class="voice-order voice-use"><p class="voice-now">${icon('check')} <strong id="voice-name"></strong> <small id="voice-who"></small></p>
        ${pick}
        <label class="solo" id="test-fee-row"><input id="test-fee" type="checkbox"> Rehearse the artist fee · pay myself 0.25 USDC per contact (a real Base transfer)</label>
        <p id="voice-price"></p><button type="button" data-do="request" class="btn finalize"></button></div>`;
    const unlockLine=why=>`<p class="desk-line">${icon('wallet')} ${why} Connect your wallet once at the pyramid, top right. <button type="button" class="mini" data-do="pyramid">Open the pyramid</button></p>`;
    const walletLine=`<small>Wallet connected · ${walletMark(wallet)} ${inboxButton(need)}</small>`;
    // First-timers without a saved voice can still ask a listed artist to read.
    const reader=!requestForm?'':ready.length?order(picker):directory.length?
      order(`<label class="field">Artist voice<select id="voice-version">${group('Artists',directory,false)}</select></label>`):
      '<p class="hint">Save your voice in step 2 first. No artists are listed yet.</p>';
    // Once a reader is ready, switching stays possible until recording, but tucked away.
    const chosen=active?.state==='ready'&&!active.stale;
    root.innerHTML=p&&part==='order'?`${status}${!wallet?(chosen?'':unlockLine('Read with the voice saved to your wallet, or hire a listed artist.')):
      chosen&&reader?`<details class="desk-more"><summary>${icon('edit')}Change reader</summary>${reader}</details>`:reader}
      ${wallet&&!status?walletLine:''}<p role="status" class="voice-feedback"></p>`:
      p?`${!wallet?unlockLine('Save your voice to your wallet once and reuse it for every campaign.'):''}
      ${wallet&&!ready.length?`<label class="solo"><input type="checkbox" id="reveal-save" ${book.get('reveal')?'checked':''}> Save my voice to my connected wallet · ${walletMark(wallet)}</label><div id="save-box" ${book.get('reveal')?'':'hidden'}>${saveForm(true)}</div>`:''}
      ${ready.length?`<p class="voice-now">${icon('check')} Saved: <strong>${esc(ready[0].label)}</strong>${ready.length>1?` <small>+${ready.length-1} more</small>`:''}</p>`:''}
      ${wallet&&own.length?`<details class="desk-more"><summary>${icon('edit')}Recalibrate or manage my voices ${infoButton('voice-improve','How to sound more like you')}</summary>${ready.length?saveForm(false):''}${saved}</details>`:''}
      ${wallet?walletLine:''}
      <p role="status" class="voice-feedback"></p>`:
      `<h3>My voices ${infoButton('voice-choose')}</h3>
      ${wallet?`<small>Wallet connected · ${walletMark(wallet)}</small>`:unlockLine('Your saved voices live with your wallet.')}
      ${saved}${wallet?`<p>${inboxButton(need)}</p>`:''}<p role="status" class="voice-feedback"></p>`;
    if(part==='library')root.closest('.road-step')?.classList.toggle('done',ready.length>0||p?.voice==='enrolled');
    const version=el('#voice-version');
    const noteKey=JSON.stringify([space.user.id,p?.id||'',part]),noteState=JSON.stringify([p?.audience,p?.pitchVersion,p?.license]);
    const feedback=(msg,keep=false)=>{el('.voice-feedback').textContent=msg;if(keep)notes.set(noteKey,{msg,noteState});else notes.delete(noteKey);};
    const kept=notes.get(noteKey);if(kept?.noteState===noteState)feedback(kept.msg,true);else notes.delete(noteKey);
    if(el('#voice-label'))el('#voice-label').oninput=e=>book.put('label',e.target.value);
    if(el('#reveal-save'))el('#reveal-save').onchange=e=>{el('#save-box').hidden=!e.target.checked;book.put('reveal',e.target.checked);};
    if(version&&el('[data-do=request]')){
      if(options.some(v=>v.id===book.get('version')))version.value=book.get('version');
      const price=()=>{
        const chosen=version.selectedOptions[0],mine=chosen.dataset.mine==='true';el('#test-fee-row').hidden=!mine;
        if(!mine)el('#test-fee').checked=false;
        const free=mine&&!el('#test-fee').checked,count=space.contacts.filter(c=>c.email&&p.audience.includes(c.id)).length,reach=count>0&&count<=RECIPIENT_MAX;
        el('#voice-name').textContent=chosen.textContent;el('#voice-who').innerHTML=mine?'· mine':`· artist ${walletMark(chosen.dataset.who)}`;
        el('#voice-price').textContent=!reach?(count?`${count} recipients linked · one campaign emails up to ${RECIPIENT_MAX}. Untick some in step 3.`:`Link 1–${RECIPIENT_MAX} email recipients in step 3 first.`):
          free?'Your voice · no fee or artist wait.':`${count} contact${count===1?'':'s'} × 0.25 USDC = ${fee(count*250000)} to ${mine?'you':'the artist'}.`;
        el('[data-do=request]').textContent=free?'Use my voice':'Request artist approval';
        el('[data-do=request]').disabled=!reach;
        book.put('version',version.value);
      };
      version.onchange=el('#test-fee').onchange=price;price();
    }
    root.onclick=async e=>{
      const button=e.target.closest('[data-do]');if(!button||root.inert)return;
      const action=button.dataset.do,v=button.closest('[data-version]')?.dataset.version;
      if(action==='inbox'){dispatchEvent(new Event('dreach:open-inbox'));return;}
      root.inert=true;feedback('');
      try{
        if(isRecording())throw Error('Stop and listen to your take first.');
        if(action==='pyramid'){document.querySelector('#connect-pyramid')?.click();return;}
        if(action==='enroll'){
          const blob=await localSample(takeKey(p));if(!blob||!el('#retain-ok').checked)throw Error('Prepare your voice in step 1, listen, and approve keeping this version.');
          const label=el('#voice-label').value.trim();if(!label)throw Error('Name this voice version.');
          feedback('Enrolling this version with ElevenLabs…');
          const result=await api('library-enroll',blob,{'Content-Type':blob.type,'x-enrollment-consent':'wallet-library-v1','x-voice-label':encodeURIComponent(label)});
          await saveMedia(takeKey(p),null);forgetSample(takeKey(p));book.put('version',result.id);
          if(result.needsVerification)feedback('Complete the provider’s verification in ElevenLabs before generating.',true);
        }
        if(action==='list'||action==='unlist'){await api('voice-list',{id:v,listed:action==='list'});await again();return;}
        if(action==='audition'){
          feedback('Generating one private comparison read…');
          await api('voice-audition',{id:v,script:desk.auditionLine,approved:true});await again();
          const section=el(`[data-version="${v}"]`)?.closest('details');if(section)section.open=true;
          return;
        }
        if(action==='retire'){
          if(!confirm('Withdraw this version, delete the library reading, and stop future use? Already delivered copies cannot be recalled. Manage provider history separately.'))return;
          await api('voice-retire',{id:v});
        }
        if(action==='request')await api('voice-request',{project:p.id,version:version.value,selfTest:el('#test-fee').checked,session});
        dispatchEvent(new Event('dreach:ankh'));
        await updated();
      }catch(err){feedback(err.message,true);}
      finally{root.inert=false;}
    };
    // The library part reports the newest saved reading, so step 1 can show where its take went.
    return part==='library'?ready[0]||null:chosen;
  }catch(err){root.textContent=`Voice library unavailable: ${err.message}`;}
}
