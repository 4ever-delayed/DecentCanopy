import {SUPPORTER_DNFT} from './links.mjs';

// Projects published on DecentCanopy can seed a new DReach project. The picked fields stay editable; nothing is saved until "Create project".
export const CANOPY_DATA='https://thejollylama.github.io/DecentCanopy/data/';
const PINATA='https://gateway.pinata.cloud/ipfs/',imageHosts=new Set(['thejollylama.github.io','gateway.pinata.cloud','euc.li']);
const imageTypes=['image/png','image/jpeg','image/webp','image/gif'];

/** Fits a public description into the project form's limit, ending at a sentence when one fits. */
export function clipDescription(text,max=220){
  const t=String(text??'').replace(/\s+/g,' ').trim();
  if(t.length<=max)return t;
  const room=t.slice(0,max+1),stop=Math.max(room.lastIndexOf('. '),room.lastIndexOf('! '),room.lastIndexOf('? '));
  if(stop>=max/3)return t.slice(0,stop+1);
  let cut=t.slice(0,max-1);
  if(!/\s/.test(t[max-1]))cut=cut.replace(/\s+\S*$/,'');
  return `${cut.replace(/[\s,;:–—-]+$/,'')}…`;
}
/** An https image URL this page may load: IPFS links move to the Pinata gateway, other hosts are skipped. */
export function canopyImage(src){
  const s=String(src??'').trim(),cid=/^(?:ipfs:\/\/(?:ipfs\/)?|https:\/\/[^/]+\/ipfs\/)((?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,100})(?:\/[^?#]*)?)$/.exec(s);
  if(cid)return PINATA+cid[1];
  if(!URL.canParse(s))return '';
  const u=new URL(s);
  return u.protocol==='https:'&&imageHosts.has(u.hostname)?u.href:'';
}
const repoKey=url=>URL.canParse(url)&&new URL(url).hostname==='github.com'?new URL(url).pathname.split('/').filter(Boolean).slice(0,2).join('/').toLowerCase():'';
/** Each creator's projects, with the newest Supporter token on Base listed for any of the project's repositories. */
export function canopyChoices(creators,supporters){
  const tokens=supporters?.byProject||{},contract=SUPPORTER_DNFT.toLowerCase();
  const newest=repos=>{
    const ids=(Array.isArray(repos)?repos:[]).flatMap(r=>tokens[repoKey(r)]||[]).map(id=>String(id).split(':'))
      .filter(([chain,c,t])=>chain==='8453'&&c?.toLowerCase()===contract&&/^\d{1,78}$/.test(t??'')).map(x=>BigInt(x[2]));
    return ids.length?String(ids.reduce((a,b)=>b>a?b:a)):'';
  };
  return (Array.isArray(creators?.creators)?creators.creators:[]).map(c=>c?.record).filter(r=>Array.isArray(r?.projects)).map(r=>({
    creator:(typeof r.name==='string'&&r.name.trim().slice(0,64))||'Canopy creator',
    projects:r.projects.filter(p=>typeof p?.name==='string'&&p.name.trim()).map(p=>({
      name:p.name.trim().slice(0,64),description:clipDescription(p.description),
      link:typeof p.website==='string'&&/^https:\/\/\S+$/i.test(p.website)&&p.website.length<=200?p.website:'',
      supporterId:newest(p.repositories),image:canopyImage(p.image)})),
  })).filter(g=>g.projects.length);
}
let loading;
export function loadCanopyChoices(api=fetch){
  const get=async file=>{const r=await api(CANOPY_DATA+file,{cache:'no-cache'});if(!r.ok)throw Error(`DecentCanopy returned HTTP ${r.status}.`);return r.json();};
  loading??=Promise.all([get('decent-creators.json'),get('supporter-dnfts.json').catch(()=>({}))]).then(([c,s])=>canopyChoices(c,s));
  loading.catch(()=>{loading=null;});
  return loading;
}
/** The project image as a File for the art slots, which check type, size and decoding again. */
export async function canopyImageFile(url,api=fetch){
  const r=await api(url,{cache:'no-cache'});
  if(!r.ok)throw Error(`the image host returned HTTP ${r.status}`);
  const blob=await r.blob(),type=blob.type.split(';')[0];
  if(!imageTypes.includes(type)||blob.size>3*1024*1024)throw Error('it is not a PNG, JPEG, WebP or GIF up to 3 MB');
  return new File([blob],`canopy-art.${type.split('/')[1]}`,{type});
}
