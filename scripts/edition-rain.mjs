export function editionRain(host, front) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const forest = document.createElement('div');
  forest.className = 'edition-rain'; forest.setAttribute('aria-hidden', 'true');
  const clearing = document.createElement('div'); clearing.textContent = '🌲 🐿️ 🌿 🦊 🌳 🦔 🌲'; forest.append(clearing);
  for (let i = 0; i < 13; i++) {
    const seed = document.createElement('i');
    seed.style.setProperty('--x', `${4 + (i * 37) % 91}%`);
    seed.style.setProperty('--delay', `${i % 5 * 130}ms`);
    seed.textContent = '✦';
    if (front) { const image = document.createElement('img'); image.alt = ''; image.referrerPolicy = 'no-referrer'; image.onerror = () => image.remove(); image.src = front; seed.append(image); }
    forest.append(seed);
  }
  host.append(forest); setTimeout(() => forest.remove(), 3200);
}
