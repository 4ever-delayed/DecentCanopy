import './config.mjs';
import {AD_COLLECTION} from './links.mjs';
const configured=globalThis.DREACH_STUDIO_ORIGIN;
const studio=configured?new URL(configured):null;
if(studio&&studio.protocol!=='https:'&&studio.hostname!=='localhost'&&studio.hostname!=='127.0.0.1')
  throw Error('The DReach studio endpoint must use HTTPS.');

export const STUDIO_ORIGIN=studio?.origin;
export function requireStudioOrigin(){
  if(!STUDIO_ORIGIN)throw Error('The managed DReach studio endpoint has not been configured.');
  return STUDIO_ORIGIN;
}
export const EMBEDDED=STUDIO_ORIGIN!==location.origin;
// A same-origin page that frames DReach (DecentCanopy, the DecentBusking Studio) shares its wallet and context here.
export function host(){
  try{return parent!==window&&parent.location.origin===location.origin?parent.CanopyDReach:null;}
  catch(error){if(error.name==='SecurityError')return null;throw error;}
}
/** The ad the host just minted, offered to open a campaign email or a single project's email. */
export function hostAdvert(){
  const a=host()?.advert;
  return a?.v===1&&String(a.contract).toLowerCase()===AD_COLLECTION.toLowerCase()&&/^(0|[1-9]\d{0,77})$/.test(String(a.tokenId))?{tokenId:String(a.tokenId),title:typeof a.title==='string'?a.title.slice(0,120):''}:null;
}
const tokenKey=`dreach-embed-session:${STUDIO_ORIGIN}`;

export function storeEmbedSession(session){
  if(EMBEDDED&&typeof session.embedToken==='string'&&/^[A-Za-z0-9_-]{43}$/.test(session.embedToken))
    sessionStorage.setItem(tokenKey,session.embedToken);
}
export function clearEmbedSession(){if(EMBEDDED)sessionStorage.removeItem(tokenKey);}
export function studioFetch(path,options={}){
  const url=new URL(path,requireStudioOrigin());
  if(url.origin!==STUDIO_ORIGIN)throw Error('The DReach request must stay on the configured studio origin.');
  const headers=new Headers(options.headers||{});
  const token=EMBEDDED?sessionStorage.getItem(tokenKey):'';
  if(token)headers.set('Authorization',`Bearer ${token}`);
  return fetch(url,{...options,headers,...(EMBEDDED?{mode:'cors'}:{})});
}
