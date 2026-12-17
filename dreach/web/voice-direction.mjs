export const VOICE_FIXES=Object.freeze({
  loud:{label:'Too loud',kind:'sound'},
  pops:{label:'Popping P’s',kind:'sound'},
  robotic:{label:'Robotic',kind:'delivery'},
  flat:{label:'Flat / bored',kind:'delivery'},
});

export function normalizeDirection(fixes,note=''){
  if(!Array.isArray(fixes)||fixes.length<1||fixes.length>4||
    fixes.some(f=>!Object.hasOwn(VOICE_FIXES,f))||new Set(fixes).size!==fixes.length)
    throw Error('Choose one or more valid sound or delivery changes.');
  if(typeof note!=='string'||note.length>120)throw Error('Keep the direction note to 120 characters.');
  const clean=note.replace(/[\[\]]/g,' ').replace(/\s+/g,' ').trim();
  return {fixes:[...fixes].sort(),note:clean};
}

export const soundOnly=fixes=>fixes.every(f=>VOICE_FIXES[f]?.kind==='sound');
export const deliveryFixes=fixes=>fixes.some(f=>VOICE_FIXES[f]?.kind==='delivery');

/**
 * Delivery direction for a redo, kept out of the spoken words: ElevenLabs reads `previous_text` as the lines before
 * the message, so it shapes the tone without being said. Bracketed text inside the message gets read aloud.
 */
export function directionContext(fixes,note=''){
  const parts=[];
  if(fixes.includes('robotic'))parts.push('in a natural, human, conversational way');
  if(fixes.includes('flat'))parts.push('warmly, sounding upbeat and genuinely excited');
  if(note)parts.push(`(${note})`);
  return parts.length?`They smiled and said ${parts.join(', ')}:`:'';
}

/** Lower stability and some style give a cloned voice more expression for Robotic or Flat. */
export function directionSettings(fixes){
  const flat=fixes.includes('flat'),robotic=fixes.includes('robotic');
  return {stability:flat?0.35:robotic?0.4:0.5,similarity_boost:robotic||fixes.includes('pops')?0.65:0.75,style:flat?0.4:robotic?0.2:0};
}

export function directionLabel(direction){
  if(!direction)return 'Original take';
  try{
    const parsed=JSON.parse(direction);
    const labels=(parsed.fixes||[]).map(f=>VOICE_FIXES[f]?.label).filter(Boolean);
    if(parsed.note)labels.push(parsed.note);
    return labels.join(' · ')||'Voice redo';
  }catch{return 'Voice redo';}
}
