export const SUPPORTER_DNFT='0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B';
// Decent OutReach opens only for a connected wallet holding this Supporter edition on Base.
export const ENTRY_TOKEN='83';
const MARKET='https://thejollylama.github.io/DecentMarket/';
const tokenOK=/^(0|[1-9]\d{0,77})$/;
export const supporterScanURL=id=>tokenOK.test(String(id??''))?`https://basescan.org/nft/${SUPPORTER_DNFT}/${id}`:'';

// DecentMarket opens this exact Base edition above its Supporter catalog.
export function supporterBuyURL(tokenId){
  const id=String(tokenId??'');
  if(!tokenOK.test(id))return '';
  const url=new URL(MARKET);
  url.search=new URLSearchParams({supporters:'1',chainId:'8453',nftContract:SUPPORTER_DNFT,tokenId:id}).toString();
  return url.href;
}
// Older projects stored the BaseScan token page (`?a=<id>`).
export function supporterTokenId(href){
  if(!URL.canParse(href||''))return '';
  const url=new URL(href),id=url.hostname==='basescan.org'?url.searchParams.get('a'):url.searchParams.get('tokenId');
  return tokenOK.test(id||'')?id:'';
}
// A pasted link counts only when it names this Supporter contract on Base, on DecentMarket or BaseScan.
export function pastedSupporterId(href){
  if(!URL.canParse(href||''))return '';
  const url=new URL(href),same=a=>String(a||'').toLowerCase()===SUPPORTER_DNFT.toLowerCase();
  if(url.hostname==='basescan.org'){
    const [,kind,contract,id]=url.pathname.split('/'),token=kind==='nft'?id:kind==='token'?url.searchParams.get('a'):'';
    return same(contract)&&tokenOK.test(token||'')?token:'';
  }
  const page=url.origin+url.pathname;
  if(page!==MARKET&&page!==MARKET+'index.html'||!same(url.searchParams.get('nftContract'))||(url.searchParams.get('chainId')??'8453')!=='8453')return '';
  return supporterTokenId(href);
}
// DVert ads are minted on the DecentNFT collection on Base and sold from their DecentMarket page.
export const AD_COLLECTION='0x64D5aDc50E5513975EfF7e9ba366B7eE58586fa3';
export const adSaleURL=tokenId=>tokenOK.test(String(tokenId??''))?`${MARKET}?${new URLSearchParams({chainId:'8453',contract:AD_COLLECTION,tokenId:String(tokenId)})}`:'';
/** An ad's token number from "250", "#250" or its DecentMarket page: '' when empty, null when it names something else. */
export function adTokenId(input){
  const raw=String(input??'').trim().replace(/^#/,'');
  if(!raw)return '';
  if(tokenOK.test(raw))return raw;
  if(!URL.canParse(raw))return null;
  const url=new URL(raw),page=url.origin+url.pathname,id=url.searchParams.get('tokenId')||'';
  const contract=(url.searchParams.get('contract')||url.searchParams.get('nftContract')||'').toLowerCase();
  return (page===MARKET||page===MARKET+'index.html')&&contract===AD_COLLECTION.toLowerCase()&&
    (url.searchParams.get('chainId')??'8453')==='8453'&&tokenOK.test(id)?id:null;
}
const shortRef=ref=>/^0x[0-9a-f]{40}$/i.test(ref)?`${ref.slice(0,6)}…${ref.slice(-4)}`:ref;
const clip=text=>text.length>48?text.slice(0,47)+'…':text;
/** Short, readable text for a long project link; the full URL stays in the href. */
export function linkLabel(href){
  if(!URL.canParse(href||''))return String(href||'');
  const url=new URL(href),host=url.hostname.replace(/^www\./,'');
  const parts=url.pathname.split('/').filter(s=>s&&!/^index\.html?$/i.test(s)).map(s=>{try{return decodeURIComponent(s);}catch{return s;}});
  const site=clip(host.endsWith('.github.io')&&parts.length?parts.join('/'):[host,...parts].join('/'));
  const ref=(url.searchParams.get('ref')||'').trim();
  return url.searchParams.has('canopyReferral')?`${site} · ${ref?`invited by ${shortRef(ref)}`:'referral'}`:site;
}
/** Decent wallet fallback: first 6, four ENS breathe marks, last 4. Returns HTML. */
export function walletMark(address){
  if(!/^0x[0-9a-f]{40}$/i.test(address||''))return '';
  const mark='<img class="breathe-mark" src="./assets/ens-eth-breathe.gif" alt="">';
  return `<span class="wallet-mark" title="${address}" aria-label="${address.slice(0,6)}…${address.slice(-4)}"><span aria-hidden="true">${address.slice(0,6)}${mark.repeat(4)}${address.slice(-4)}</span></span>`;
}
