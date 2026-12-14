(function () {
  'use strict';

  const BASE_CHAIN_ID = 8453;
  const BACKUP_MANIFEST_URL = 'https://raw.githubusercontent.com/TheJollyLaMa/DecentCanopy/main/data/ipfs-backup.json';
  const SITE_MANIFEST_URL = 'https://raw.githubusercontent.com/TheJollyLaMa/DecentCanopy/main/ipfs-site.json';
  const SITE_CID = /^baf[a-z2-7]{20,100}$/;
  // Resolved against this script, so the orb shares primary-ens.mjs and its lookup cache with the page's modules.
  const ENS_MODULE = new URL('primary-ens.mjs', document.currentScript?.src || new URL('scripts/', location.href)).href;
  const ensNames = new Map();
  let wallet = null, walletRead = 0;

  function shortAddress(address) {
    return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '';
  }

  function paintWallet() {
    const button = document.getElementById('wallet-connect-button');
    const label = document.getElementById('wallet-button-label');
    const address = document.getElementById('wallet-address-label');
    if (!button || !label || !address) return false;

    const name = wallet ? ensNames.get(wallet.address.toLowerCase()) : '';
    button.classList.toggle('connected', Boolean(wallet));
    label.textContent = wallet ? 'Wallet connected' : 'Connect wallet';
    address.textContent = wallet
      ? `${name || shortAddress(wallet.address)} · ${wallet.chainId === BASE_CHAIN_ID ? 'Base' : `Chain ${wallet.chainId}`}`
      : 'Not connected';
    address.title = wallet ? wallet.address : 'No wallet connected';
    button.setAttribute('aria-label', wallet
      ? `Wallet connected: ${name ? `${name}, ` : ''}${wallet.address}`
      : 'Connect wallet using MetaMask');
    return true;
  }

  // Shows the wallet's primary ENS name once found (ethers checks it resolves back to the wallet); until then, the short address.
  async function showEnsName(address) {
    const key = address.toLowerCase();
    try {
      const { ensNameOf } = await import(ENS_MODULE);
      const name = await ensNameOf(window, key);
      if (!name) return;
      ensNames.set(key, name);
      if (wallet?.address.toLowerCase() === key) paintWallet();
    } catch (error) {
      console.warn('[Canopy wallet ENS]', error);
    }
  }

  function publishWalletState(nextWallet) {
    wallet = nextWallet;
    window.decentCanopyWallet = nextWallet;
    window.dispatchEvent(new CustomEvent('decentcanopy:wallet-change', { detail: nextWallet }));
    if (paintWallet() && nextWallet && !ensNames.has(nextWallet.address.toLowerCase())) void showEnsName(nextWallet.address);
  }

  function showWalletMessage(message) {
    const status = document.getElementById('wallet-status-message');
    if (status) status.textContent = message;
  }

  function viewingFromIpfs() {
    const host = window.location.hostname;
    return /\.ipfs\./.test(host) || window.location.pathname.startsWith('/ipfs/') || window.location.protocol === 'ipfs:';
  }

  // The IPFS orb opens the Pinner Canopy directly; these publish the latest site and backup CIDs for its hub card.
  async function loadIpfsSiteStatus() {
    try {
      const response = await fetch(`${SITE_MANIFEST_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) return;
      const manifest = await response.json();
      if (!SITE_CID.test(manifest.cid || '')) return;
      window.decentCanopyIpfsSite = { cid: manifest.cid, latest: window.location.href.includes(manifest.cid), fromIpfs: viewingFromIpfs() };
      window.dispatchEvent(new CustomEvent('decentcanopy:ipfs-site', { detail: window.decentCanopyIpfsSite }));
    } catch {
      // The site pin link is optional; the backup link still shows.
    }
  }

  async function loadIpfsBackupStatus() {
    const stateLabel = document.getElementById('ipfs-state-label');
    const label = text => { if (stateLabel) stateLabel.textContent = text; };
    try {
      const manifestUrl = ['localhost', '127.0.0.1'].includes(window.location.hostname)
        ? 'data/ipfs-backup.json'
        : BACKUP_MANIFEST_URL;
      const response = await fetch(`${manifestUrl}?t=${Date.now()}`, { cache: 'no-store' });
      if (response.status === 404) return label('not pinned');
      if (!response.ok) throw new Error(`Backup manifest request failed with HTTP ${response.status}.`);
      const manifest = await response.json();
      if (manifest.status === 'not-yet-pinned') return label('not pinned');
      if (typeof manifest.cid !== 'string' || !/^[A-Za-z0-9]{20,120}$/.test(manifest.cid)) {
        throw new Error('The backup manifest does not contain a valid content identifier.');
      }
      const date = new Date(manifest.pinnedAt);
      if (Number.isNaN(date.getTime())) throw new Error('The backup manifest has an invalid pin date.');
      label('pinned');
      const button = document.getElementById('ipfs-status-button');
      if (button) button.title = `Pinner Canopy · data backed up ${date.toLocaleString()}`;
      window.decentCanopyIpfsManifest = manifest;
      window.dispatchEvent(new CustomEvent('decentcanopy:ipfs-manifest', { detail: manifest }));
    } catch {
      label('unavailable');
    }
  }

  async function syncWalletState() {
    const read = ++walletRead;
    if (!window.ethereum) {
      publishWalletState(null);
      return;
    }
    const [accounts, chainHex] = await Promise.all([
      window.ethereum.request({ method: 'eth_accounts' }),
      window.ethereum.request({ method: 'eth_chainId' }),
    ]);
    const address = Array.isArray(accounts) ? accounts[0] : null;
    const chainId = Number.parseInt(chainHex, 16);
    if (read === walletRead) publishWalletState(address ? { address, chainId } : null);
  }

  async function connectWallet() {
    const button = document.getElementById('wallet-connect-button');
    if (!window.ethereum) {
      showWalletMessage('No injected wallet detected. Install or enable your wallet to continue.');
      return;
    }
    if (button) button.disabled = true;
    showWalletMessage('');
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      if (!Array.isArray(accounts) || !accounts[0]) throw new Error('The wallet did not return an account.');
      await syncWalletState();
    } catch (error) {
      showWalletMessage(`Wallet connection failed: ${error.message || 'request rejected'}`);
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function selectAccount() {
    if (!window.ethereum?.request) throw new Error('Enable your browser wallet to connect an account.');
    if (wallet) {
      await window.ethereum.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] });
    } else {
      await window.ethereum.request({ method: 'eth_requestAccounts' });
    }
    await syncWalletState();
  }
  window.CanopyWalletAccounts = { selectAccount };

  function linePathsWithTrees(scene) {
    if (!scene) return;
    const trails = scene.querySelector('.canopy-trails');
    const trees = scene.querySelectorAll('.header-forest .forest-tree');
    if (!trails || !trees.length) return;

    const paths = trails.querySelectorAll('path');
    if (!paths.length) return;
    const viewBox = trails.viewBox.baseVal;
    trees.forEach((tree, index) => {
      const path = paths[index % paths.length];
      const fraction = trees.length === 1 ? 0.5 : 0.14 + 0.72 * index / (trees.length - 1);
      const point = path.getPointAtLength(path.getTotalLength() * fraction);
      tree.style.left = `${100 * (point.x - viewBox.x) / viewBox.width}%`;
      tree.style.top = `${100 * (point.y - viewBox.y) / viewBox.height}%`;
    });
  }

  function animateCanopyCritters(header, dialog) {
    if (!header) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const animations = [];
    const movement = {
      squirrel: { speed: 95, pause: 0.9, lift: 9, bounce: 4 },
      fox: { speed: 75, pause: 1.3, lift: 0, bounce: 2 },
      bird: { speed: 130, pause: 1.6, lift: 14, bounce: 2 },
      butterfly: { speed: 55, pause: 0.7, lift: 8, bounce: 5 },
      owl: { speed: 85, pause: 2.8, lift: 10, bounce: 1 },
    };

    function refreshRoutes() {
      animations.splice(0).forEach(animation => animation.cancel());
      if (dialog && !dialog.open) return;
      header.querySelectorAll('.canopy-critter, .dock-critter').forEach((critter, index) => {
        const dock = critter.closest('.header-control-dock');
        const container = dock || header.querySelector('.canopy-critters');
        const trees = [...(dock || header).querySelectorAll(dock ? '.dock-tree' : '.forest-tree')];
        const bounds = container.getBoundingClientRect();
        const size = { width: critter.offsetWidth, height: critter.offsetHeight };
        const points = trees.map(tree => {
          const rect = tree.getBoundingClientRect();
          return {
            x: rect.left + rect.width / 2 - bounds.left - size.width / 2,
            y: Math.max(1, rect.top + rect.height * 0.35 - bounds.top - size.height / 2),
          };
        }).sort((a, b) => a.x - b.x);
        if (points.length < 2) return;
        const species = Object.keys(movement).find(name => critter.classList.contains(`critter-${name}`)
          || critter.classList.contains(`dock-critter-${name}`));
        const profile = movement[species];
        const route = [...points, ...points.slice(1, -1).reverse(), points[0]];
        const frames = [];
        let elapsed = 0;
        function addFrame(point, tilt = 0, facing = 1) {
          frames.push({
            transform: `translate(${point.x}px, ${point.y}px) rotate(${tilt}deg) scaleX(${facing})`,
            offset: elapsed,
          });
        }
        route.slice(0, -1).forEach((start, step) => {
          const end = route[step + 1];
          const facing = end.x >= start.x ? 1 : -1;
          addFrame(start, 0, facing);
          elapsed += profile.pause;
          addFrame(start, 0, facing);
          const travel = Math.max(0.7, Math.hypot(end.x - start.x, end.y - start.y) / profile.speed);
          for (let sample = 1; sample <= 16; sample++) {
            const t = sample / 16;
            const arc = Math.sin(Math.PI * t);
            const bounce = Math.sin(t * Math.PI * (species === 'butterfly' ? 6 : 8));
            elapsed += travel / 16;
            addFrame({
              x: start.x + (end.x - start.x) * t,
              y: Math.max(1, start.y + (end.y - start.y) * t
                - arc * profile.lift - Math.abs(bounce) * profile.bounce * arc),
            }, bounce * arc * (species === 'butterfly' ? 12 : 4), facing);
          }
        });
        frames.push({ ...frames[0], offset: elapsed });
        frames.forEach(frame => { frame.offset /= elapsed; });
        critter.style.transform = frames[0].transform;
        if (reducedMotion.matches) return;
        const animation = critter.animate(frames, {
          duration: elapsed * 1000,
          iterations: Infinity,
          easing: 'linear',
        });
        animation.currentTime = elapsed * 1000 * index / 9;
        animations.push(animation);
      });
    }

    new ResizeObserver(refreshRoutes).observe(header);
    reducedMotion.addEventListener('change', refreshRoutes);
    refreshRoutes();
    return refreshRoutes;
  }

  function init() {
    const walletButton = document.getElementById('wallet-connect-button');
    const ipfsButton = document.getElementById('ipfs-status-button');
    const aboutButton = document.getElementById('decent-head-about-button');
    const aboutDialog = document.getElementById('canopy-about-dialog');

    const header = document.querySelector('.decent-head');
    if (header) {
      const publishHeight = () => document.documentElement.style.setProperty(
        '--decent-head-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
      publishHeight();
      if ('ResizeObserver' in window) new ResizeObserver(publishHeight).observe(header);
      else window.addEventListener('resize', publishHeight);
    }
    const aboutScene = document.querySelector('.about-forest-scene');
    linePathsWithTrees(header);
    linePathsWithTrees(aboutScene);
    animateCanopyCritters(header);
    const refreshAboutRoutes = animateCanopyCritters(aboutScene, aboutDialog);
    loadIpfsBackupStatus();
    loadIpfsSiteStatus();
    walletButton?.addEventListener('click', connectWallet);
    aboutButton?.addEventListener('click', () => {
      aboutDialog?.showModal();
      refreshAboutRoutes?.();
    });
    aboutDialog?.addEventListener('close', () => refreshAboutRoutes?.());
    aboutDialog?.addEventListener('animationend', event => {
      if (event.target === aboutDialog && event.animationName === 'canopy-dialog-in') refreshAboutRoutes?.();
    });
    aboutDialog?.addEventListener('click', event => {
      if (event.target === aboutDialog) aboutDialog.close();
    });
    ipfsButton?.addEventListener('click', () => window.dispatchEvent(new CustomEvent('decentcanopy:pinners-open')));

    if (window.ethereum?.on) {
      const changed = () => {
        if (wallet) publishWalletState(null);
        syncWalletState().catch(error => showWalletMessage(`Could not refresh wallet: ${error.message}`));
      };
      // MetaMask can re-announce the same account or chain (e.g. while waking for a signature);
      // clearing the wallet then would abort the signed action in progress.
      window.ethereum.on('accountsChanged', accounts => {
        if (wallet && Array.isArray(accounts) && String(accounts[0] || '').toLowerCase() === wallet.address.toLowerCase()) return;
        changed();
      });
      // The same account on another chain is not a logout: steward panels stay open through ENS steps on Ethereum.
      window.ethereum.on('chainChanged', chainHex => {
        const chainId = Number.parseInt(chainHex, 16);
        if (wallet && chainId === wallet.chainId) return;
        if (!wallet || !Number.isSafeInteger(chainId)) return changed();
        publishWalletState({ ...wallet, chainId });
        syncWalletState().catch(error => showWalletMessage(`Could not refresh wallet: ${error.message}`));
      });
    }

    window.addEventListener('decentcanopy:supporter-purchased', () => {
      syncWalletState().catch(error => {
        console.error('[Canopy purchase wallet refresh]', error);
        showWalletMessage(`Purchase confirmed, but wallet display could not refresh: ${error.message || 'provider error'}`);
      });
    });
    syncWalletState().catch(error => {
      showWalletMessage(`Could not read wallet state: ${error.message || 'provider error'}`);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
}());
