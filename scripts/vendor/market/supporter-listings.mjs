// Canopy adaptation of DecentMarket's sidecar-aware Supporter listings reader.
export const CREATOR_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
export const SELLER_LISTINGS_ABI = [
  'function list(address,uint256,uint256,address,uint256) returns(uint256)',
  'function allowedCollection(address) view returns(bool)', 'function allowedPayToken(address) view returns(bool)',
  'function useProductCreator(address) view returns(bool)', 'function feesConfigured() view returns(bool)',
  'function creatorSource(address) view returns(address)',
  'function paused() view returns(bool)', 'function creatorSaleFeeBps() view returns(uint16)',
  'function resaleFeeBps() view returns(uint16)', 'function feeRecipient() view returns(address)',
  'function sellerListingIds(address) view returns(uint256[])',
  'function nextListingId() view returns(uint256)',
  'function custodied(address,uint256) view returns(uint256)',
  'function getListing(uint256) view returns(tuple(address seller,address creator,address collection,uint256 tokenId,address payToken,uint256 unitPrice,uint256 quantity,uint16 feeBps,uint16 royaltyBps,bool active))',
  'function quote(uint256,uint256) view returns(uint256 total,uint256 sellerProceeds,address royaltyReceiver,uint256 royaltyAmount,uint256 platformFee)',
  'function purchaseWithToken(uint256,uint256,uint256)', 'function purchaseWithETH(uint256,uint256) payable',
  'event ListingCreated(uint256 indexed listingId,address indexed seller,address indexed collection,uint256 tokenId,address payToken,uint256 unitPrice,uint256 quantity,uint16 feeBps)',
  'event Purchased(uint256 indexed listingId,address indexed buyer,address indexed seller,uint256 quantity,address payToken,uint256 totalPaid)',
];
const NFT_READ_ABI = [
  'function collection() view returns(address)',
  'function productCreator(uint256) view returns(address)', 'function productProject(uint256) view returns(bytes32)',
  'function hasRole(bytes32,address) view returns(bool)', 'function isCreatorProjectApproved(address,bytes32) view returns(bool)',
];

export async function readCreatorListings(config, wallet, projectKeys, { ethers, provider, blockTag, includeArtURI = false, includeResales = false, exactId, extraId, sellerProjects }) {
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  if (config?.chainId !== 8453 || [config.collectionAddress, config.minterAddress, config.listingsAddress, wallet].some(address =>
    !ethers.isAddress(address) || same(address, ethers.ZeroAddress))) throw new Error('Verified Base v0.2 collection, creator minter sidecar and seller listings must be configured');
  if (!Array.isArray(projectKeys) || (!projectKeys.length && !sellerProjects) || projectKeys.length > 20 ||
      new Set(projectKeys).size !== projectKeys.length || projectKeys.some(key => !/^[a-zA-Z0-9_-]{1,50}$/.test(key))) throw new Error('Choose current signed public project keys');
  if (Number((await provider.getNetwork()).chainId) !== 8453) throw new Error('Read Supporter listings on Base');
  const listings = new ethers.Contract(config.listingsAddress, SELLER_LISTINGS_ABI, provider);
  const minter = new ethers.Contract(config.minterAddress, NFT_READ_ABI, provider);
  const nft = new ethers.Contract(config.collectionAddress, ['function balanceOf(address,uint256) view returns(uint256)', 'function uri(uint256) view returns(string)'], provider);
  const at = blockTag == null ? {} : { blockTag };
  const [collection, source, allowed, attributed, fees, paused, creatorFee, resaleFee, recipient] = await Promise.all([
    minter.collection(at), listings.creatorSource(config.collectionAddress, at), listings.allowedCollection(config.collectionAddress, at),
    listings.useProductCreator(config.collectionAddress, at), listings.feesConfigured(at), listings.paused(at),
    listings.creatorSaleFeeBps(at), listings.resaleFeeBps(at), listings.feeRecipient(at),
  ]);
  if (!same(collection, config.collectionAddress) || !same(source, config.minterAddress) || !allowed || !attributed ||
      !fees || paused || creatorFee !== 1000n || resaleFee !== 500n || same(recipient, ethers.ZeroAddress)) throw new Error('Creator sale configuration unavailable or changed; refresh after steward review');
  const keysFor = (issuer, keys) => new Map(keys.map(key => [ethers.id(`decent-project:${issuer.toLowerCase()}:${key}`), key]));
  const keys = keysFor(wallet, projectKeys);
  let ids;
  if (exactId !== undefined) ids = [BigInt(exactId)];
  else if (includeResales) {
    const count = await listings.nextListingId(at);
    const start = count > 128n ? count - 128n : 0n;
    const recent = Array.from({ length: Number(count - start) }, (_, i) => start + BigInt(i));
    // Keep every original creator offer discoverable even if unrelated sellers fill the recent window.
    const primary = start ? await listings.sellerListingIds(wallet, at) : [];
    if (primary.length > 100) throw new Error('Creator exceeds bounded listing discovery.');
    ids = [...new Set([...primary,...recent,...(extraId && BigInt(extraId) < count ? [BigInt(extraId)] : [])])];
  } else ids = await listings.sellerListingIds(wallet, at);
  if (!includeResales && ids.length > 100) throw new Error('This creator has over 100 recorded listings; bounded project discovery is unavailable, not empty');
  const rows = [];
  const observed = [];
  for (let n = 0; n < ids.length; n += 16) observed.push(...await Promise.all(ids.slice(n,n+16).map(id => listings.getListing(id, at))));
  for (const [i,id] of ids.entries()) {
    const listing = observed[i];
    const issuer = listing.creator, ownMint = same(issuer,wallet);
    if (!listing.active || listing.quantity <= 0n || listing.unitPrice <= 0n || !same(listing.collection, config.collectionAddress) ||
        (!includeResales && !same(listing.seller, wallet)) || (!ownMint && !(sellerProjects?.has(issuer.toLowerCase()) && same(listing.seller,wallet)))) continue;
    const projectHash = await minter.productProject(listing.tokenId, at);
    const key = (ownMint ? keys : keysFor(issuer,sellerProjects.get(issuer.toLowerCase()))).get(projectHash);
    if (!key || !same(await minter.productCreator(listing.tokenId, at), issuer)) continue;
    if (!await minter.hasRole(ethers.id('CREATOR_ROLE'), issuer, at) || !await minter.isCreatorProjectApproved(issuer, projectHash, at)) throw new Error('Steward approval for this creator/project is currently unavailable; sale display requires re-review');
    if (!await listings.allowedPayToken(listing.payToken, at)) throw new Error('A listed payment asset is no longer enabled');
    const asset = same(listing.payToken, CREATOR_USDC) ? { symbol: 'USDC', decimals: 6 } :
      same(listing.payToken, ethers.ZeroAddress) ? { symbol: 'ETH', decimals: 18 } : null;
    if (!asset) throw new Error('A creator listing uses an unsupported payment asset; do not treat it as USDC');
    const [[total, proceeds, , royalty, fee], reserved, held] = await Promise.all([listings.quote(id, 1, at),
      listings.custodied(config.collectionAddress, listing.tokenId, at), nft.balanceOf(config.listingsAddress, listing.tokenId, at)]);
    if (total !== listing.unitPrice) throw new Error('Creator listing quote does not match its price');
    if (reserved < listing.quantity || held < reserved) throw new Error('Creator listing inventory is not fully funded');
    // Art is optional; its absence cannot substitute for any of the sale checks.
    const art = includeArtURI ? { metadataURI: await nft.uri(listing.tokenId, at).catch(() => '') } : {};
    rows.push({ listingId: id.toString(), tokenId: listing.tokenId.toString(), projectKey: key,
      quantity: listing.quantity.toString(), priceUnits: listing.unitPrice.toString(),
      payToken: listing.payToken, ...asset, ...art, ...(sellerProjects && {issuer: issuer.toLowerCase()}), ...(includeResales && { seller: listing.seller,
        proceeds: String(proceeds), royalty: String(royalty), fee: String(fee) }) });
  }
  return rows;
}
