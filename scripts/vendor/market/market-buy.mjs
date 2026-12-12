/* DecentMarket a617442380f7b8f19ac6f8b6ac8e0890c41c9935 · The Jolly LaMa / A Decent Agency · Apache-2.0. See LICENSE and NOTICE. */
export default (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // <stdin>
  var stdin_exports = {};
  __export(stdin_exports, {
    BASE: () => BASE,
    MARKET_ESCROW_ABI: () => MARKET_ESCROW_ABI,
    executeMarketPurchase: () => executeMarketPurchase,
    parseMarketPurchase: () => parseMarketPurchase,
    parseSupporterPrice: () => parseSupporterPrice
  });

  // js/vendor/ethers.umd.min.js
  var ethers_umd_min_default = globalThis.ethers;

  // js/config/contracts.js
  var CONTRACTS = {
    base: {
      chainId: "0x2105",
      // 8453 in decimal
      chainName: "Base Mainnet",
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      rpcUrls: ["https://mainnet.base.org"],
      blockExplorerUrls: ["https://basescan.org"],
      addresses: {
        DNFT: "0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B",
        DNFT_BUSKING: "0x64D5aDc50E5513975EfF7e9ba366B7eE58586fa3",
        ESCROW: "0x31b07b83e99A9bdF379bf40225b8A80d3804C89d",
        BNUT: "0x25ACb773159Af5a5c672DEfe31C7Fff6a9A93736",
        USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
      }
    }
  };
  var SUPPORTED_CHAIN_IDS = Object.values(CONTRACTS).map((c) => c.chainId);

  // js/supporter-mint.mjs
  var ethers = globalThis.ethers || ethers_umd_min_default;
  var BASE = CONTRACTS.base.addresses;

  // js/market-listings.mjs
  var MARKET_ESCROW_ABI = [
    "function nextListingId() view returns(uint256)",
    "function paused() view returns(bool)",
    "function listings(uint256) view returns(address nftContract,uint256 tokenId,uint256 priceETH,address priceToken,uint256 priceAmount,uint256 available,bool active,string note)",
    "function purchaseWithETH(uint256,uint256) payable",
    "function purchaseWithToken(uint256,uint256)",
    "event Purchased(uint256 indexed listingId,address indexed buyer,uint256 amount,address indexed paymentToken,uint256 totalPaid)"
  ];
  var same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  function parseMarketPurchase(search) {
    const params = new URLSearchParams(search);
    for (const key of ["chainId", "escrow", "listingId"]) {
      if (params.getAll(key).length !== 1) throw new Error(`Exactly one ${key} required`);
    }
    if (params.get("chainId") !== "8453" || !same(params.get("escrow"), BASE.ESCROW) || !/^(0|[1-9]\d*)$/.test(params.get("listingId") || ""))
      throw new Error("A valid Base Market escrow listing link is required");
    return params.get("listingId");
  }
  function parseSupporterPrice(search) {
    const params = new URLSearchParams(search);
    const price = params.get("priceUSDC") ?? "10000000";
    if (params.getAll("priceUSDC").length > 1 || !["10000000", "100000000"].includes(price))
      throw new Error("Supporter price must be exactly 10 or 100 USDC");
    return price;
  }
  var listingTerms = (listing) => [
    listing.nftContract.toLowerCase(),
    String(listing.tokenId),
    String(listing.priceETH),
    listing.priceToken.toLowerCase(),
    String(listing.priceAmount)
  ].join(":");
  function listingPrices(listing) {
    const prices = [];
    const trim = (value) => value.replace(/\.0+$/, "");
    if (listing.priceETH > 0n) prices.push({ method: "eth", label: `${trim(ethers.formatEther(listing.priceETH))} ETH` });
    if (listing.priceAmount > 0n && listing.tokenInfo) prices.push({
      method: "token",
      label: `${trim(ethers.formatUnits(listing.priceAmount, listing.tokenInfo.decimals))} ${listing.tokenInfo.symbol}`
    });
    return prices;
  }
  async function executeMarketPurchase({ listing, method, provider, escrow, tokenFor, nftFor, account, assertSession, status, quantity = 1n, onConfirmed }) {
    if (!["eth", "token"].includes(method)) throw new Error("Unknown payment method");
    if (!listing.purchasable) throw new Error("This listing is not verified for purchase");
    if (typeof quantity !== 'bigint' || quantity < 1n || quantity > listing.available) throw new Error('Quantity exceeds the verified listing');
    const price = (method === "eth" ? listing.priceETH : listing.priceAmount) * quantity;
    if (price <= 0n) throw new Error("This payment method is unavailable");
    const verify = async () => {
      await assertSession();
      if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Switch to Base before buying");
      const [raw, paused, stock] = await Promise.all([
        escrow.listings(listing.id),
        escrow.paused(),
        nftFor(listing.nftContract).balanceOf(BASE.ESCROW, listing.tokenId)
      ]);
      if (listingTerms(raw) !== listingTerms(listing) || !raw.active || raw.available < quantity || paused || stock < raw.available)
        throw new Error("Listing changed, sold out, paused or uncovered. Refresh and review it again.");
      const count = await escrow.nextListingId();
      let reserved = 0n;
      for (let id = 0n; id < count; id++) {
        const other = await escrow.listings(id);
        if (other.active && same(other.nftContract, listing.nftContract) && other.tokenId === BigInt(listing.tokenId)) reserved += other.available;
      }
      if (stock < reserved) throw new Error("Escrow inventory is reserved by overlapping listings. Refresh after the steward corrects it.");
      await assertSession();
    };
    status("Checking current price and stock...");
    await verify();
    if (method === "token") {
      const token = tokenFor(listing.priceToken);
      if (await token.balanceOf(account) < price) throw new Error("Insufficient payment-token balance");
      if (await token.allowance(account, BASE.ESCROW) < price) {
        await assertSession();
        status(`Approve exactly ${ethers.formatUnits(price, 6)} USDC for ${quantity} in your wallet.`);
        const receipt2 = await (await token.approve(BASE.ESCROW, price, { chainId: 8453n })).wait();
        if (receipt2?.status !== 1) throw new Error("Payment-token approval did not confirm");
      }
    }
    await verify();
    status(`Confirm purchase of ${quantity} in your wallet...`);
    const tx = method === "eth" ? await escrow.purchaseWithETH(listing.id, quantity, { value: price, chainId: 8453n }) : await escrow.purchaseWithToken(listing.id, quantity, { chainId: 8453n });
    status("Purchase submitted. Waiting for confirmation; do not submit again...");
    const receipt = await tx.wait();
    if (receipt?.status !== 1) throw new Error(`Purchase not confirmed. Check ${tx.hash} before retrying.`);
    const event = receipt.logs.filter((log) => same(log.address, BASE.ESCROW)).map((log) => {
      try {
        return escrow.interface.parseLog(log);
      } catch {
        return null;
      }
    }).find((event2) => event2?.name === "Purchased" && event2.args.listingId === BigInt(listing.id) && same(event2.args.buyer, account) && event2.args.amount === quantity && same(event2.args.paymentToken, method === "eth" ? ethers.ZeroAddress : listing.priceToken) && event2.args.totalPaid === price);
    if (!event) throw new Error(`Receipt lacks the expected purchase event. Inspect ${tx.hash}; do not retry blindly.`);
    onConfirmed?.(receipt);
    return tx.hash;
  }
  return __toCommonJS(stdin_exports);
})();
