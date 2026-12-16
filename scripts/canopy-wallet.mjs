// The header may republish an equal wallet object (e.g. after a purchase refresh), so signed
// flows compare the account and chain rather than object identity.
export const sameWallet = (live, current) => !!live?.address && !!current?.address &&
  live.address.toLowerCase() === current.address.toLowerCase() && live.chainId === current.chainId;

// Standalone panels may run without the header. A missing selected extension is not permission to use another.
export const walletProvider = (win = window) => 'provider' in (win.CanopyWalletAccounts || {}) ? win.CanopyWalletAccounts.provider : win.ethereum;

export async function campaignWallet(win) {
  const current = win.decentCanopyWallet, raw = walletProvider(win);
  if (!current?.address || current.chainId !== 8453 || !raw) throw new Error('Connect your wallet on Base using the header');
  const provider = new win.ethers.BrowserProvider(raw);
  const signer = await provider.getSigner();
  const check = async () => {
    const [accounts, chain, address] = await Promise.all([
      raw.request({ method: 'eth_accounts' }), raw.request({ method: 'eth_chainId' }), signer.getAddress(),
    ]);
    if (raw !== walletProvider(win) || !sameWallet(win.decentCanopyWallet, current) || Number(chain) !== 8453 ||
        accounts[0]?.toLowerCase() !== current.address.toLowerCase() || address.toLowerCase() !== current.address.toLowerCase())
      throw new Error('Wallet or Base network changed; refresh before continuing');
  };
  await check();
  return { address: current.address, signer, provider, ethers: win.ethers, check };
}
