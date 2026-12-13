import { listingPictures, onBase, readOrbit } from './creator-sale-inventory.mjs';
import { appendEditionImage, element, saleCard } from './creator-sale-card.mjs';
import { createSaleOrbits } from './creator-sale-orbits.mjs';
import { holderControls } from './supporter-list-held.mjs';
import { NFT } from './supporter-connections.mjs';
import { ownedBadge } from './edition-wallet.mjs';
import { shareEdition, sharedOfferIndex } from './edition-share.mjs';
import { economicsButton } from './supporter-economics.mjs';

window.CanopyProjectSales = {
  createSaleOrbits,
  async edition(target, id, issuer) {
    const [kind, chain, collection, tokenId] = id.split(':');
    if (kind !== 'supporter-edition' || chain !== '8453' || collection !== NFT || !/^\d+$/.test(tokenId)) return;
    const panel = element('section'), art = element('div',`Edition #${tokenId}`,'sale-edition-front');
    const share = shareEdition({collection,tokenId}), economics = economicsButton({collection,tokenId});
    art.append(share,economics);
    target.replaceChildren(panel);
    const refresh = () => window.CanopyProjectSales.edition(target,id,issuer);
    const sell = holderControls(tokenId,issuer,refresh);
    const fallback = message => {
      const buy = element('button','Buy','creator-sale-buy'); buy.disabled = true;
      const retry = element('button','Check offers','toolbar-btn'); retry.onclick = refresh;
      panel.replaceChildren(art,buy,sell,element('small',message),retry);
    };
    async function showUnlistedArt() {
      try {
        const model = window.CanopySupporterModel, snapshot = await window.CanopySupporterDNFTs.load();
        const token = snapshot.tokens.find(t => t.chainId===8453 && t.contract.toLowerCase()===collection && t.tokenId===tokenId);
        const {rows:metadataURI} = await onBase(({ethers,provider,blockTag}) =>
          new ethers.Contract(collection,['function uri(uint256) view returns(string)'],provider).uri(tokenId,{blockTag}));
        const pictures = await listingPictures({tokenId,collection,metadataURI},token,model,
          t => window.CanopyRepositoryActivity?.releaseMirror(window.CanopyRepositoryActivityUI?.getData(),t));
        if (art.isConnected) {
          art.replaceChildren(share,economics);
          appendEditionImage(art,pictures.map(p=>p.url),`Edition #${tokenId}`,`Edition #${tokenId} · artwork unavailable`);
        }
      } catch (error) { console.warn('[Canopy edition art]',error.message); }
      if (art.isConnected) ownedBadge(art,collection,tokenId);
    }
    fallback('Checking verified offers…');
    try {
      if (!issuer) throw Error('Issuer not verified.');
      const result = await readOrbit(issuer);
      if (!panel.isConnected) return;
      const rows = result.rows.filter(r=>r.collection.toLowerCase()===collection && r.tokenId===tokenId);
      const index = sharedOfferIndex(new URLSearchParams(location.search), id, rows);
      if (index === -1 || !rows.length) {
        fallback(index === -1 ? 'The shared offer is no longer available. No other offer was selected.' : 'No verified offer for this edition.');
        void showUnlistedArt(); return;
      }
      const select = element('select'), slot = element('div');
      select.setAttribute('aria-label','Offers for this edition');
      rows.forEach((r,i) => select.add(new Option(`${r.source} #${r.listingId} · ${window.ethers.formatUnits(r.priceUnits,r.decimals)} ${r.symbol} each`,String(i))));
      if (index !== null) select.value = String(index);
      panel.replaceChildren(...(rows.length > 1 ? [select] : []),slot);
      const draw = () => {
        const c = saleCard(issuer,rows[Number(select.value)],()=>Date.now()<result.expiresAt,refresh);
        slot.replaceChildren(c.card); setTimeout(()=>{if(c.card.isConnected)c.expire();},Math.max(0,result.expiresAt-Date.now()));
      };
      select.onchange = draw; draw();
    } catch (error) { if (panel.isConnected) { fallback(`Offers unavailable: ${error.message}`); void showUnlistedArt(); } }
  },
  async mount(root) {
    const targets = [...root.querySelectorAll('[data-project-sales]')];
    if (!targets.length) return;
    const notice = text => targets.forEach(target => { if (target.isConnected) target.textContent = text; });
    const retry = () => window.CanopyProjectSales.mount(root);
    notice('Checking editions…');
    try {
      const wallet = targets[0].dataset.creatorWallet;
      const { record, rows, expiresAt } = await readOrbit(wallet);
      if (targets.some(t => t.dataset.creatorWallet !== wallet || !record.projects.some(p => p.key === t.dataset.projectKey))) {
        throw new Error('Displayed projects are no longer in this creator’s current signed public profile');
      }
      for (const target of targets) {
        if (!target.isConnected) continue;
        const offers = rows.filter(row => row.projectKey === target.dataset.projectKey);
        target.replaceChildren();
        if (!offers.length) { target.textContent = 'No editions for sale.'; continue; }
        for (const offer of offers) {
          const c = saleCard(wallet, offer, () => Date.now() < expiresAt, retry);
          target.append(c.card);
          setTimeout(() => { if (c.card.isConnected) c.expire(); }, Math.max(0, expiresAt - Date.now()));
        }
      }
    } catch (error) {
      notice('Could not verify editions. ');
      for (const target of targets.filter(t => t.isConnected)) {
        const button = element('button', 'Try again', 'toolbar-btn'); button.onclick = retry; target.append(button);
      }
      console.error('[Canopy project Supporter sales]', error);
    }
  },
};
