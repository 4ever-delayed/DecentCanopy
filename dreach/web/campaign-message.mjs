/** One editable campaign message, stitched from the project's campaign intent and description. No AI service: a seeded shuffle of plain phrases. */
export const SLOT='{first name}';
export const MESSAGE_MIN=40,MESSAGE_MAX=700;
// One Play emails at most this many contacts.
export const RECIPIENT_MAX=10;
const NOTE_BUDGET=380;

function random(seed){
  let h=2166136261;
  for(const ch of seed){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}
  return ()=>{h=h+0x6d2b79f5|0;let t=Math.imul(h^h>>>15,1|h);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
}
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const sentences=s=>(clean(s).match(/[^.!?]+(?:[.!?]+["'’”)]*|$)/g)||[]).map(clean).filter(Boolean);
const end=s=>/[.!?]["'’”)]*$/.test(s)?s:`${s}.`;
// A sentence that leans on the one before it cannot open the excerpt.
const leans=s=>/^(this|that|it|they|these|those|so|but|and|or|also|then|which)\b/i.test(s)||/\b(those|these|such)\b/i.test(s);

function noteChunks(note){
  const chunks=[];
  for(const s of sentences(note).map(end))if(chunks.length&&leans(s))chunks.at(-1).push(s);else chunks.push([s]);
  return chunks.map(c=>c.join(' '));
}
/** The note's opening idea plus one supporting idea, rotated by version. */
export function noteExcerpt(note,variant=0){
  const [lead='',...rest]=noteChunks(note),more=rest.length?rest[variant%rest.length]:'';
  return more&&lead.length+more.length<NOTE_BUDGET?`${lead} ${more}`:lead;
}

export function firstName(name){
  const first=clean(name).split(' ')[0].replace(/\.eth$/i,'');
  return /^[\p{L}][\p{L}'’-]{0,39}$/u.test(first)?first:'friend';
}
export const personalize=(message,contact)=>String(message).replaceAll(SLOT,firstName(contact?.name));

/** Why a message cannot be saved, or '' when it can. */
export function messageRules(message,personal){
  if(typeof message!=='string')return 'Write the campaign message first.';
  const t=message.trim();
  if(t.length<MESSAGE_MIN||t.length>MESSAGE_MAX)return `Keep the message between ${MESSAGE_MIN} and ${MESSAGE_MAX} characters (now ${t.length}).`;
  if(!/\b(AI|generated|automated|synthetic)\b/i.test(t))return 'Keep a line that says this is an AI-generated voice message.';
  if(personal&&!t.includes(SLOT))return `Add ${SLOT} where each contact’s first name belongs, or turn off first names.`;
  if(!personal&&t.includes(SLOT))return `Turn on first names to use ${SLOT}, or remove it.`;
  if(/[{}]/.test(t.replaceAll(SLOT,'')))return `Only ${SLOT} is filled in automatically. Remove other { } placeholders.`;
  return '';
}

// A multi-project campaign opens with its owner's intent, written for that owner's contacts.
export const INTRO_MAX=600;
export const nameList=names=>names.length>1?`${names.slice(0,-1).join(', ')} and ${names.at(-1)}`:names[0]||'these projects';
// It closes with one invitation after the projects, usually to meet them on DecentCanopy.
export const CLOSING_MAX=400,CANOPY_URL='https://thejollylama.github.io/DecentCanopy/';
export const closingDraft=()=>`Thanks for listening, ${SLOT}. Come meet these projects on DecentCanopy: follow their creators, collect a Supporter token, or bring a project of your own.`;
export function closingRules(note){
  const t=typeof note==='string'?note.trim():'';
  if(t.length>CLOSING_MAX)return `Keep the closing invitation under ${CLOSING_MAX} characters.`;
  if(/[{}]/.test(t.replaceAll(SLOT,'')))return `Only ${SLOT} is filled in automatically. Remove other { } placeholders.`;
  return '';
}
export function introRules(note){
  const t=typeof note==='string'?note.trim():'';
  if(!t||t.length>INTRO_MAX)return `Write a campaign introduction (1–${INTRO_MAX} characters).`;
  if(/[{}]/.test(t.replaceAll(SLOT,'')))return `Only ${SLOT} is filled in automatically. Remove other { } placeholders.`;
  return '';
}
export function campaignIntroDraft(names){
  return `Hi ${SLOT}, I’m reaching out with ${names.length} projects I’ve been building: ${nameList(names)}. Each one has its own section below. I’d love to hear which one speaks to you.`;
}
/** One shared recording serves every contact, so its first-name slot reads as “friend”. */
export function campaignIntroWords(note,names){
  return `This is an AI-generated voice message. ${end(clean(personalize(note,{name:''})))} In this email: ${nameList(names)}, each with its own voicemail. Thanks for listening.`;
}

export function stitchMessage({id='',name,description,link,note,personal=false,variant=0}){
  const pick=(r=>list=>list[Math.floor(r()*list.length)])(random(`${id}:${variant}`));
  const greet=personal?pick([`Hi ${SLOT}!`,`Hey ${SLOT},`,`Hello ${SLOT}.`,`Hi there, ${SLOT}.`]):pick(['Hi there!','Hello!','Hey there!','Hi!']);
  const disclose=pick([`This is an AI-generated voice message from the creator of ${name}.`,
    `You’re hearing an AI-generated voice, sharing a note from the creator of ${name}.`,
    `This voicemail uses an AI-generated voice to share news from the team behind ${name}.`,
    `Quick heads-up: this is an AI-generated voice, reading a message from the creator of ${name}.`]);
  const noteFirst=pick([true,false]),named=clean(description).toLowerCase().startsWith(clean(name).toLowerCase());
  const leadIns=(noteFirst?['Quick background: ','A little context: ']:['In a nutshell: ','Here’s the short version: ']).concat(named?[]:[`About ${name}: `]);
  const about=clean(description)?`${pick(leadIns)}${end(clean(description))}`:'';
  const intent=noteExcerpt(note,variant),lead=noteChunks(note)[0]||'';
  const ask=link?pick(['The link is in the message that came with this recording.','You’ll find the link in the message with this recording.',
    'Everything you need is linked in the message that came with this.']):pick(['Reply to this message if you’d like to hear more.','Just reply if you’d like the details.']);
  const bye=pick(['Thanks for listening!','Thanks so much, and talk soon.',`Thank you from all of us at ${name}.`,'Thanks for your time, and have a great day.']);
  const join=(...parts)=>parts.filter(Boolean).join(' ');
  for(const [said,context] of [[intent,about],[lead,about],[intent,''],[lead,''],['',about]]){
    const text=noteFirst?join(greet,disclose,said,context,ask,bye):join(greet,disclose,context,said,ask,bye);
    if(text.length<=MESSAGE_MAX)return text;
  }
  return join(greet,disclose,ask,bye);
}
