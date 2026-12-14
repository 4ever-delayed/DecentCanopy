import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { newerEnsRelease } from '../scripts/canopy-ens-gift.mjs';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url));

// The tag is a content hash, so any change to the .eth gift code changes it and open tabs notice before signing.
test('index.html tags the .eth gift modules with their content hash', () => {
  const tag = createHash('sha256').update(read('scripts/canopy-ens-gift.mjs')).update(read('scripts/vendor/busking/ens-name-gift.mjs'))
    .digest('hex').slice(0, 12);
  const html = read('index.html').toString();
  for (const module of ['scripts/canopy-ens-gift.mjs', 'scripts/vendor/busking/ens-name-gift.mjs']) {
    assert.ok(html.includes(`"./${module}":"./${module}?v=${tag}"`), `set ${module}?v=${tag} in the index.html import map`);
  }
});

test('an open tab learns of a newer live .eth gift release, and stays quiet when current or offline', async () => {
  const loaded = 'https://example.org/DecentCanopy/scripts/canopy-ens-gift.mjs?v=aaa';
  const asked = [];
  const site = tag => ({ fetch: async (url, options) => {
    asked.push([String(url), options.cache]);
    return { ok: true, text: async () => `{"./scripts/canopy-ens-gift.mjs":"./scripts/canopy-ens-gift.mjs?v=${tag}"}` };
  } });
  assert.equal(await newerEnsRelease(site('bbb'), loaded), 'bbb');
  assert.match(asked[0][0], /^https:\/\/example\.org\/DecentCanopy\/index\.html\?release=\d+$/);
  assert.equal(asked[0][1], 'no-store');
  assert.equal(await newerEnsRelease(site('aaa'), loaded), null);
  assert.equal(await newerEnsRelease(site('bbb'), loaded.replace('?v=aaa', '')), null, 'an untagged local build never reloads');
  assert.equal(await newerEnsRelease({ fetch: async () => { throw new Error('offline'); } }, loaded), null);
  assert.equal(await newerEnsRelease({ fetch: async () => ({ ok: false, text: async () => '' }) }, loaded), null);
});
