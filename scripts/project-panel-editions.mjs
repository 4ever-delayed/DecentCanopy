import { readOrbit } from './creator-sale-inventory.mjs';
import { projectEmblem } from './canopy-emblems.mjs';
import { element, saleCard } from './creator-sale-card.mjs';

export async function mount(target,node) {
  const record = node.creatorRecord, key = node.creatorProjectKey, office = node.officeProject;
  const valid = record && key && node.creatorCid && !node.creatorDraft;
  const edition = office?.edition, emblem = edition && projectEmblem(edition);
  const wallet = valid ? record.wallet : emblem && window.CanopyPlanningOffice.JOLLY;
  if (!wallet || node.creatorDraft) {
    target.textContent = node.creatorDraft ? 'Publish this project before minting.' : 'No linked Supporter series in this portfolio.';
    return;
  }
  const retry = () => mount(target,node);
  // The creator can list editions still in their wallet (e.g. a series minted without a listing).
  const sellHeld = () => {
    if (!valid) return;
    const holder = element('div','','project-list-held');
    target.append(holder);
    void import('./supporter-list-held.mjs').then(mod => mod.mountListHeld(holder,{ wallet:record.wallet, projectKey:key, onListed:() => setTimeout(retry,4000) }))
      .catch(err => console.warn('[Canopy list held editions]',err));
  };
  try {
    const { rows, expiresAt, record: published } = await readOrbit(wallet);
    if (!target.isConnected) return;
    if (valid && !published.projects.some(p => p.key === key)) throw Error('The published project changed');
    let offers = rows.filter(row => (valid && row.projectKey === key) ||
      (emblem && projectEmblem(row)?.project === emblem.project && row.tokenId === emblem.tokenId &&
        row.collection.toLowerCase() === edition.collection.toLowerCase() && row.metadataURI === edition.metadataURI));
    target.replaceChildren();
    const query = new URLSearchParams(location.search);
    if (query.get('entity') === node.id && query.has('holderOffer')) {
      offers = offers.filter(r => r.seller && r.listingId === query.get('holderOffer') &&
        r.seller.toLowerCase() === query.get('seller')?.toLowerCase());
      if (!offers.length) { target.textContent = 'This specific seller offer is no longer available. No other offer was substituted.'; return; }
    }
    if (!offers.length) { target.textContent = 'No verified editions for sale right now.'; sellHeld(); return; }
    let index = 0;
    const stage = element('div'), rail = element('div','','project-edition-pager');
    const back = element('button','←'), more = element('button','→'), pos = element('small');
    back.setAttribute('aria-label','Previous edition'); more.setAttribute('aria-label','Next edition');
    rail.append(back,pos,more);
    function paint() {
      back.disabled = !index; more.disabled = index === offers.length-1;
      const c = saleCard(wallet,offers[index],() => Date.now() < expiresAt,retry,{ inProject:true });
      stage.replaceChildren(c.card); pos.textContent = `${index+1} / ${offers.length}`;
      setTimeout(() => { if (c.card.isConnected) c.expire(); }, Math.max(0,expiresAt-Date.now()));
    }
    back.onclick = () => { index--; paint(); }; more.onclick = () => { index++; paint(); };
    if (offers.length > 1) target.append(rail);
    target.append(stage); paint(); sellHeld();
  } catch (err) {
    if (!target.isConnected) return;
    console.warn('[Canopy project offers]',err);
    const check = element('button','Check offers','toolbar-btn'); check.onclick = retry;
    target.replaceChildren(element('p','Current offers unavailable.'),check); sellHeld();
  }
}
