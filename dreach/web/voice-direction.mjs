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

export function directionTag(fixes,note=''){
  const parts=[];
  if(fixes.includes('robotic'))parts.push('natural, human, conversational delivery');
  if(fixes.includes('flat'))parts.push('warm, upbeat, genuinely excited');
  if(note)parts.push(note);
  return parts.length?`[${parts.join(', ')}]`:'';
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
