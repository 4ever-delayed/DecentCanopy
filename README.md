# DecentCanopy

## Marathon sprint

The [public sprint record](wiki/Marathon-Sprint.md) separates reviewed source,
frontend publication and remaining deployment/integration gates. The Agency map
now includes six administrative releases and the single **Jolly Sim Siddhi**
homestead product direction, with Arduino Smarthome retained as its backbone
source lineage rather than a second site/header rollout. No new contracts,
ENS transactions or fund movement are included in this frontend sprint.

## ENS websites

[decentcanopy.decentagency.eth](https://decentcanopy.decentagency.eth.limo)
is DecentCanopy's ENS name, a subname of `decentagency.eth`. On 2026-12-06 its
contenthash moved to the pinned build of `b8ce637`
(`bafybeig5el3o7xt57lgwbz2lz5ek7kqjzqlaswfp77liics4fypiwypqbu`, held in
[agency pins](data/agency-pins.json) so site pruning never releases it), and it
gained `header`, `keywords`, a `supporter` record for Supporter #79 on Base and
`url` pointing at the full GitHub Pages app
([tx](https://etherscan.io/tx/0xd7503fc6f1dbdd7df5c8881b0c92b58f2af45708f4365cbfc5ba3c374b64dd17)).
The `.eth.limo` copy is a dated IPFS snapshot and does not update on its own.
The older **[decentcanopy.eth](https://decentcanopy.eth.limo)** is unchanged.

[Public deployment evidence](data/ens-project-deployments.json) records all four
approved names (Calendar, Pilgrimages, Canopy and Planning Office), source commits,
IPFS CIDs, artwork checksums and nine successful transactions. All names remain
owned by the DecentAgency owner. Total gas was **0.001269445153856883 ETH**, below
the approved 0.003 ETH cap. No other names or existing contenthashes were changed.
Banner images are set as both `com.twitter.header` and `banner` records; the
content-equivalent CIDv0 banner URLs support the ecosystem's existing profile reader.
Public site/artifact bytes were verified before signing. These are fixed,
reviewed public snapshots, not automatic whole-library synchronization; ENS
gateway caching and profile-image support vary.

## First versioned Supporter release: token 79 / listing 9

The About dialog now distinguishes **DecentCanopy's own verified edition**
from the map's inventory of other projects' tokens. Published first tag:
**[v0.1.0](https://github.com/TheJollyLaMa/DecentCanopy/releases/tag/v0.1.0)**;
prepared terms: **1,000 editions, 10 USDC each on Base**. This is a regular
release labeled **beta / preview**; [release notes](wiki/Release-Notes-v0.1.0.md)
record the scope. Shared Head verification at Base block **53547424** checked
the exact frozen metadata, 1,000 minted editions, at least 12 confirmations,
active 10 USDC listing and escrow stock (1,000 then, not live availability).
Current About uses the existing external checkout, which rechecks price/stock.

- [Support Canopy — 10 USDC](https://thejollylama.github.io/DecentHead/supporter/buy.html?chainId=8453&escrow=0x31b07b83e99A9bdF379bf40225b8A80d3804C89d&listingId=9&priceUSDC=10000000)
- [Verified public mint/listing evidence](https://github.com/TheJollyLaMa/DecentCanopy/releases/download/v0.1.0/supporter-minted.json)
- [Mint receipt](https://basescan.org/tx/0xde8d3fbf8dcc7f602e3c848c1eb4dd33bc582492fa68cb13864203c4aae7b041)

Frozen Supporter manifests/art remain unchanged. Both existing ENS websites
retain their dated pre-mint snapshots; current GitHub Pages has verified support
links. A future ENS repoint needs a separately reviewed build. No equity, yield,
ownership or financial return is promised, and no Discord announcement was sent.

See [Supporter release readiness and outstanding-work dispositions](wiki/Supporter-Release.md)
for the complete issue/PR/remote-branch audit, exact-tag rendering requirements,
immutable DecentHead workflow pins, validation and remaining steward gates.

### Standalone DBusk radio host

The header mounts **DBusk.decentagency.eth** from
[DBuskRadio](https://github.com/A-Decent-Agency/DBuskRadio),
pinned to tested product commit **`f6e024e0224b0e0abfde3aad97ec9bd6adfc931f`**
through `scripts/canopy-radio.js`. This is an immutable commit artifact,
**not a tag or release**. The ES module closure is
`widget.js → widget/radio-widget.js → js/radio-client.mjs + js/radio-broadcast.mjs`;
all relative imports stay on the same CDN commit, not mutable main. The product
adapts DecentBusking `ec323e693b03f418b35463ec90252862cf55c29a` to use the same
continuous HLS broadcast as the main radio, with complete songs and producer
gong gaps. Normal-speed playback catches up only inside known gong padding.
The original extraction is preserved separately by the product's provenance
manifest. No second radio engine, wallet request or live-room seat is introduced.

Canopy restores the origin/main compact shell: original header/toolbar offsets,
colors, spacing, play/pause, 🎼 WQXR / 🎸 DecentBusking station-switch button,
48px volume slider (36px on mobile), quiet 8% volume and WQXR initial selection.
Unlike the old autoplay attempt, mounting stays silent until a user gesture.
The product's public `render` adapter moves shared native controls into
Canopy's light DOM; it does not duplicate radio polling, voting or gateway logic.
No product panel, theme chooser or compact toolbar is imposed on the header.
Thumbs, the running tally and a word-free link to the DecentBusking landing page
(the circular `decentbusking.decentagency.eth` avatar plus ↗) appear only while the
🎸 DecentBusking station is selected; WQXR classical shows none of them. Click/tab
to the quiet status line for **Radio details** (also described in its tooltip);
the optional panel exposes full show/title/artist, session and error status. Escape or Close returns
focus to the disclosure. Station-switch behavior still starts the chosen station.
The default product shadow view remains independently themeable through CSS
tokens and `::part`; other hosts may supply their own render adapter.
An existing/late DecentHead session is reused without rendering a second head,
requesting accounts, connecting, switching chains or signing.

Validation: `node --test test/canopy-radio.test.js test/agency-map.test.js test/agency-release-map.test.js test/share-view.test.js test/agency-pins.test.js`.
Product tests exercise the actual mount, vote success/error/duplicates,
offline/media/station behavior and destroy/remount; host tests cover the pin,
quiet options, import failure/retry, pending import cancellation and pagehide
cleanup. A separate product/browser test does not prove production media/codec
compatibility or actual deployed vote access.

Rollout order: review [Busking #280](https://github.com/TheJollyLaMa/DecentBusking/pull/280)
and its shared transport + radio-only CORS allowlist first; separately authorize
worker deployment and verify actual exact host origins. Then review the frozen
product closure and this Canopy pin. Defaults include GitHub Pages
`https://thejollylama.github.io`, `https://a-decent-agency.github.io`,
`https://decentcanopy.eth.limo`, `https://dbusk.decentagency.eth.limo`.
Other IPFS/ENS gateways need explicit `RADIO_ALLOWED_ORIGINS`; no wildcard
authenticated API or credentialed CORS is introduced. CORS/Origin checks are
not authentication: anonymous IDs are spoofable, and the existing per-ID/play
duplicate check and 5,000-ID/play capacity cap are not per-person rate limits.
Use a new dedicated browser page for authorized live CORS/media/handoff/tally
checks; never reuse a user's active Canopy page.

No production restart/configuration, real vote/transaction, ENS/contenthash
write, IPFS credential pin, tag/release, announcement, or supporter
mint/list/transfer is included. ENS ownership and unsigned record preparation,
deployment CID/contenthash and supporter terms/permissions remain separate
human approval gates; no speculative contenthash or release URL is published.

### Ecosystem offers, needs, and crossovers

In the **DecentAgency map** (`?canopy=agency`), use **Capability lens** to show
projects with inspected offers, expressed needs, or explicit candidate crossovers.
**Offers & needs overview** opens an accessible portfolio index; project and
repository sidepanels carry source links and the next validation step for each
candidate.

The overview is also a **check-before-coding desk**: expand a Now / Next project
to see its expressed needs and possible donors, or expand a donor offer to compare
its distinct consumers, evidence, limitations and per-application validation.
Groups use exact project/offer identities, not similar names. Focus is
steward-selected; alphabetical groups and consumer counts are not impact rankings.
Missing donors mean unestablished reuse, not proof that no existing code exists.

Use the [reuse-first build workflow](wiki/Reuse-First.md) before implementation:
check actual source and unfinished work, record reuse/adapt/extract/build-new
decisions, test the receiving app and update approved public evidence after delivery.
The desk does not automatically scan repositories or publish local work.
Two synthetic visitor portfolios exercise shared donors, identical labels,
multiple needs and empty states without adding fake records to the public map.

These are curated findings, not live GitHub synchronization or proof that two
codebases interoperate. Implementations, documented examples, and issue-reported
needs are labeled separately. A missing entry means unreviewed or unestablished,
not no capability or no need. Counts measure review coverage, not project worth
or impact. Private/local review results stay outside the repository and site
until the steward approves publication.

The optional `offers`/`needs` arrays in `data/agency-map.json` use stable local IDs,
labels, details, evidence, and a review state. Each `capability-match` relationship
must reference a specific source offer and target need, remain `proposed`, and
include evidence and a concrete `nextTest`. Matches are curated deliberately,
not inferred automatically from shared tags. Signed creator records are unchanged;
this map does not publish associations under a creator's wallet.

> **Extracted from [TheJollyLaMa/TheGreenTeaParty](https://github.com/TheJollyLaMa/TheGreenTeaParty)** — the fractal map + sidepanel + contract graph sub-system now lives here as its own standalone project.

**DecentCanopy** is a fractal constellation visualization and data layer for mapping multi-project stewardship, coordination, and public ledger associations across decentralized networks.

**The next chapter:** a wallet-authorized home for independent creators, their projects, progress and new funding sources. Artizen's existing project/fund graph is retained as a frozen historical archive, not a live platform connection. No record in that archive establishes whether a payout was or was not made. Creators may optionally document their own Artizen experiences, separately and explicitly as self-reports.

Public profiles are signed, portable IPFS records. For now, a community pinning account, relay and repository index provide publication and discovery; **discovery is not yet fully decentralized**. Anyone can retain the signed exports independently. There is no Artizen login, token requirement, or joining airdrop.

## Canopy wiki

Start with the [version-controlled wiki](wiki/Home.md): [creators & archive](wiki/Creators-and-Archive.md), [development payroll](wiki/Development-Payroll.md), [admin allocations & settlements](wiki/Admin-Playbook.md), [IPFS & pinning](wiki/IPFS-and-Pinning.md), and [deployment & troubleshooting](wiki/Deployment.md).
These pages live in this repository, not the separate GitHub Wiki, so documentation changes receive the same review as code.

## Overview

DecentCanopy provides:

- **Fractal Constellation View** — A Mandelbrot-inspired interactive spiral map displaying projects as nodes with dynamic zoom and pan controls
- **Association Mapping** — Visual representation of project relationships, shared funding pools, and curator overlap
- **DecentAgency map** — A dated, curated project/repository inventory with Now / Next / Inventory focus, evidence-linked lineage and reuse proposals, and a keyboard-accessible node index at `?canopy=agency`
- **Sidepanel Details** — Project information, season/phase context, parent/child relationships, and cross-project associations
- **Public project sources** — Lazy, read-only provider-neutral fund/payroll overlay on Busking project sidepanels; exact source-reported payout units and explorer evidence, explicit unknown balances and unresolved weekly reconciliation ([schema, sources & limitations](wiki/Public-Sources.md))
- **Shared Data Layer** — Normalized access to projects, associations, activity, and metrics via `scripts/data-layer.js`
- **Artizen Snapshot** — Local JSON data derived from public Artizen season/funding records for deterministic rendering
- **DecentHead Header** — Animated forest canopy, About modal, IPFS status, and injected-wallet connection controls
- **Repo Payroll** — USDC rewards and an owner-gated Base Settlement Router panel, with legacy ledger compatibility retained
- **IPFS Canopy Backup** — Versioned public data snapshots pinned to IPFS through Pinata
- **Opt-in Participation** — Previewed browser-local imports, website-card drafts, season funding, and explicitly unverified activity replay
- **Public Wallet Links** — Ethereum, Optimism, and Base explorer links, matching-address associations, and requested read-only native balances
- **Distributed Globe** — Consent-based country/city/precise locations and symbolic off-Earth markers, with accessible card navigation
- **Decent Creators** — Wallet-authorized profiles, editable projects, journey updates, optional exit experiences, and prospective or reported funding sources
- **Pinner Canopy** — community IPFS nodes hold every Canopy, Supporter DNFT and DecentMarket CID, and the map links each dapp's own pinning branch (🎸 DecentBusking live, 🥜 BigNuten soon); verified nodes earn from campaigns funded by `dcanopy-pinners` (ETH now; USDC, Ommm and Supporter NFTs optional). **⚸ ✨ Fund Us ✨ ⚸** shows and tops up the pinner, referral and promotional funds

## How to use everything (quick guide)

A hands-on tour of what's here. Each item links to the detailed section below.

### Visiting the canopy

1. Open https://thejollylama.github.io/DecentCanopy/. Whole Canopy is the Decent Creators map, without duplicate Artizen archive blips. The **Map** dropdown lists DecentAgency first, followed by Whole Canopy, Green Tea and the Artizen archive last. The **🧭 Tour** opens on a first visit and can be replayed from the toolbar.
2. **Explore:** scroll to zoom and drag to pan. Click any blip to open its card. Use **View** to switch between all entities, projects, funds, or creators, and search for anything by name. Selecting a fund opens its own fund canopy; use the return control to come back.
3. **Make it your view (optional):** in the tour, pick your creator card or add a local one. The canopy then opens on you. This is a browser-local preference; clear it from **Participate / import**.
4. **ⓘ Data notes:** the tab on the right edge holds snapshot dates, counts, and limits. Click to stash it.
5. **Canopy switch:** choose **Green Tea canopy** (or `/?canopy=green-tea`) for The Green Tea Party cluster.
   **Green Tea Hut #1** is its first project, currently at **Materials & Equipment Gathering**. Its project card links the [repository](https://github.com/TheJollyLaMa/GreenTeaHut_01), [live public ledger](https://thejollylama.github.io/GreenTeaHut_01/web/), and [treasury page](https://thejollylama.github.io/GreenTeaHut_01/web/treasury.html). Repository-curated details also appear on its linked signed project card, without changing the signed profile or frozen archive. Current funding total, goal, location, and outcomes are unavailable. The Optimism ledger is **accounting/history only, never a deposit address**. The previous Base treasury (`ProjectTreasuryLedger`, [V1](https://basescan.org/address/0x757B1F856f2Faea5a661820f9da56af032B1F9a1)) is retired; **do not deposit to V1**. Use Base only for deposits to the active `ProjectTreasuryV2` ([BaseScan](https://basescan.org/address/0xf75d1688D01fE29235B3bde450B615e4f3d2254A)). ETH and Base USDC deposit/payout tests passed on V2. The contract owner is `0x807061DF657A7697c04045dA7d16D941861cAABc`. Tests do not establish a current balance, and historical funding figures are not treasury balances or payout evidence. Green Tea Hut #1 is not currently using Artizen for fundraising.
6. **Globe view:** see creators, projects, and funds that opted in to a location. Drag to turn and select a marker to open its card.
7. **About** (click the header text): independent-creator mission, archive context, the wiki, contributor info, and community pinning. The separate **three-tree icon** stays visible but only opens administration for the registered owner wallet.

See [Features](#features) and [Artizen Canopy](#artizen-canopy).

### DecentAgency: mapping our current work

Choose **DecentAgency map** in the canopy switch, or open
[`?canopy=agency`](https://thejollylama.github.io/DecentCanopy/?canopy=agency).
Projects and their public repositories are separate nodes; the DecentAgency initiative
is the steward-described umbrella, not a claim of legal ownership or GitHub organization membership.
External integration candidates, such as cadCAD, do not receive an umbrella association.

- **Now:** BigNuten, Canopy, Busking observation, the Planning Office, and independent settlements discovery.
  **Next:** DLend, Pilgrimages and BabelBet preparation/review.
  **Inventory** means not prioritized here, not inactive or abandoned.
- Use **View**, **Focus**, and search to explore. The **Project / repo index** is a
  keyboard-accessible alternative to selecting canvas nodes. Selecting an index entry
  clears filters so every node remains reachable.
  Creator editing, archive tours, local imports, and location tools remain in the
  other canopy views; they do not modify this curated inventory.
- Cards show purpose, current understanding, one candidate next move, source links,
  and incoming/outgoing connections. Proposed reuse is not an implemented dependency.
- The November 2 local / November 3 UTC sweep adds distinct Planning Office,
  DecentSettlementsRouter, DBuskRadio and DVert references. Router and DLend share
  the ArtFi source repository but remain separate entities, not duplicated balances.
  Compact update cards label merged source, open/unmerged PRs and undelivered plans.
  Longer review context remains available in disclosures.
- Targeted project `reviewedAt` dates do not re-date the older capability inspection.
  BigNuten's local continuity is not hosted/cross-browser synchronization, its
  Supporter listing is unconfigured, and financial closures consolidated into #412
  do not mean delivered finance. Pilgrimages PR #6 subsequently merged with its
  separately evidenced v0.1.1 release; BabelBet PR #5 remains unmerged preparation.
- **Solid blue** means source-observed; **dashed amber** steward-reported;
  **dashed purple** proposed only; **dashed gray** unresolved.
  These are planning evidence states, not the creator graph's wallet/transaction trust states.
- Week-one Busking schedule/payroll completion is explicitly a steward report, not a
  receipt reconciliation. BigNuten's IPFS stall is reported, not reproduced by the map.
  Funding balances and payout status remain unavailable here.

The inventory lives in [`data/agency-map.json`](data/agency-map.json), validated by
[`scripts/data-adapter/agency-adapter.js`](scripts/data-adapter/agency-adapter.js).
Update its review date, source links, and relationship notes when revisiting it.
Optional project `updates` contain up to six evidence-backed `merged`, `in-flight`
or `planned` entries; these states never establish deployment or financial activity.
Every agency project/repository panel labels these as dated plans and supplies
an explicit public source link or unresolved-identity notice. Shared source
repositories show all separate project contexts instead of inheriting the first
product's status (notably ArtFi lending versus the independent settlements router).
The public activity observer adds up to ten open and ten recently updated
issue/PR signposts per repository, with source timestamps, explicit capped and
unavailable states and full backlog links. Closed PRs are not called merged
without merge evidence; issue closures do not imply deployment or payments.
An optional unique `entityId` distinguishes infrastructure from its source repository.
The three standalone widgets already have their own repositories, ENS identities
and Supporter editions: DJuke (`djuke.decentagency.eth`, token 72), DVert
(`dvert.decentagency.eth`, token 73) and DBuskRadio (`dbusk.decentagency.eth`, token 74).
Their cards link commit-pinned clone/adaptation guides and October 24 release
ENS/mint/listing snapshots. This is historical public evidence, not a new
resolution, stock or price check. No duplicate registrations or mints are needed.
Public repository identities were checked at that date; issue links are not a live
status feed. Names without resolved public identities remain project nodes with no
guessed repository URL. Private code, repository metadata, credentials, and health
records must not be added to this public file.

The curated seed map is separate from [GitHub connector #11](https://github.com/TheJollyLaMa/DecentCanopy/issues/11):
optional public-only GitHub sign-in and repository selection live in the creator editor.
Sign-in requires [relay OAuth configuration](wiki/Deployment.md#github-sign-in-setup).
Creators can separately publish self-declared project repository links through **My creator**;
these appear in the creator/whole canopy, not as edits to the curated agency inventory.
The seed map exercises the existing data-layer and sidepanel path
without rewriting signed creator records or the frozen archive. The generic schema,
creator linking, and public ledger adapters remain tracked in #17, #11, and #14.
BigNuten reuse follows its existing
[#337 epic](https://github.com/TheJollyLaMa/BigNuten_Vanilla/issues/337), not a new backlog.

The normal Pages/IPFS site package includes the map and scripts; the data-backup package
also retains the map. Validate with:

```bash
node --test test/agency-map.test.js test/ipfs-backup.test.js test/artizen-adapter.test.js test/share-view.test.js
```

### As a creator

**Expanded profiles (design only):** the proposed [pinner-qualified storage model](wiki/Expanded-Profiles.md)
keeps small signed discovery records and references larger self-pinned public content.
No expanded allowance is enabled yet; current size and repository-count limits remain.

- **Create / edit:** connect your wallet, then choose **My creator**. Fill in your name, bio, HTTPS website/avatar and optional location label. Add projects, status updates and new funding sources. Your connected wallet controls only its own new profile; an archived project link does not prove ownership or change that project.
- **Link GitHub repositories:** choose **Sign in with GitHub / choose repositories** to browse accessible public repos in a multi-select dropdown, or paste public `https://github.com/owner/repository` URLs (one per line). Load further pages as needed; there is no fixed repository-count cap, but the existing 16 KB whole-profile budget remains. OAuth requests no additional scopes and stores GitHub credentials only in relay memory for at most ten minutes. Review links, consent and sign to publish them as **self-declared** associations, not ownership proofs. **Disconnect GitHub** revokes the session token without removing selected URLs; **Unlink all repositories** and publish again to remove current map links. Old signed IPFS records remain available. [Privacy and setup](wiki/Creators-and-Archive.md#public-github-repository-links).
- **Connect to other Decent creators:** link a project to **related Decent projects** (any wallet's). Point a funding source at a **Decent fund** on the canopy and, once paid, add the chain + transaction hash.
- **Run a fund:** choose **Add a Decent fund** to publish a fund blip you steward. Include its treasury (Base/Ethereum/Optimism) and the Decent projects it supports.
- **Line meanings:**
  - Dashed amber = claimed by one side.
  - Solid blue = confirmed by both wallets.
  - Glowing green = ledger-verified. A public-chain transfer was found from the steward's signing-wallet treasury to the creator's signing wallet.
  - See [Creators & the archive](wiki/Creators-and-Archive.md#how-lines-earn-trust).
- **Your journey:** add project progress and milestones. Optionally choose **Artizen experience**, write your account, attach an evidence URL, and select a self-reported payout experience—or leave it **Not shared**. No payout status is inferred. Do not publish anyone else's private information.
- **Rabbit Hole meeting room:** connect your wallet and open your creator blip. Choose **🕳️ Open my Rabbit Hole**, then **📋 Copy invite link** (or copy it from inside the room) and send it to the people you want to talk with. Each wallet gets its own room at `rabbit-hole/?host=<wallet>&room=lounge`; **🔐 New private room** creates an unlisted room name. Tick **Show a "Knock on my Rabbit Hole" button** in **My creator** to put a knock button on your public blip. See [Rabbit Hole](wiki/Creators-and-Archive.md#rabbit-hole-meeting-rooms).
- **Preview:** consent to local storage and choose **Save draft & preview my blip**. This creates a browser-local, unsigned preview, not a public update.
- **Publish:** consent to public publication, then **Sign & publish to the canopy**. No payment, gas, GitHub account, Artizen identity, or token holding is required. A signature proves wallet control, not factual truth. The workflow verifies, pins and indexes the record; the dialog distinguishes pending, published and failed states.
- **Take your data with you:** **Sign & download portable record** exports the readable signed message. Restore it with the signed-import control while using the same wallet, or independently pin the JSON using Pinata/IPFS Desktop. Public IPFS copies and previous versions may persist permanently; clearing a local draft cannot recall them.
- **Local-only edits:** on any card, **Edit website / wallet / location** saves drafts in your browser only. **Participate / import** previews a participation JSON (website cards, season funding, boosts, purchases) and powers **Replay imported activity**. Nothing local is uploaded. See [Opt-in participation prototype](#opt-in-participation-prototype).
- **Public wallet utility:** a linked wallet shows explorer links on Ethereum, Optimism, or Base and can read its public native balance on request. A wallet link is not proof of identity or wealth.

### Pinning the canopy data (Pinner Canopy)

1. Click the header **IPFS** orb: it opens the **📡 Pinner Canopy** (also in the right ankh menu and About). The map shows every branch's data hanging from the Canopy and the pinners holding it.
2. Under the map, **📌 Pin & earn with** picks a branch: 🌳 Canopy here, or 🎸 DecentBusking, which hands off to its own program. Under **My node**, follow the checklist: wallet, published creator record, IPFS Desktop, **📌 Pin the Canopy**, then **Join**. A steward approves the node.
3. The verifier probes your node about hourly. A full New York day with 20+ checks at 90%+ passing counts toward pinner campaigns paid from `dcanopy-pinners`. Checks are not payments. See [Canopy pinner network](wiki/IPFS-and-Pinning.md#canopy-pinner-network).
4. **⚸ ✨ Fund Us ✨ ⚸** shows each fund's balance and lets anyone add ETH, USDC or Ommm on Base.

### Contributing code and ideas

1. About → **File an Issue** to join the contributor whitelist (GitHub username + wallet).
2. Pitch ideas or pick up funded issues labeled `bounty: <amount> USDC`. Idea authors share 20% via `idea-credit: @username`. Testing issues use `test-bounty:` with `/test-complete`.
3. Merged pull requests queue payouts automatically in `payroll-queue.json`. See [Contributor Payroll](#contributor-payroll).

### Admin (repository owner) playbook

- **Admin opener:** connect the registered owner wallet (`role: "owner"` in `contributor-accounts.json`, currently TheJollyLaMa). The **three trees** spin and sparkle, enlarge on hover/focus, and open the admin workspace independently of About. For everyone else they remain a quiet, inactive part of the title. Reduced-motion preferences suppress animations. The owner-only **💸 Payroll** toolbar button remains a shortcut.
- **Allocations & deposits:** expand **Fund allocations & USDC deposits**, inspect an exact slug, then create it with a public HTTPS/IPFS metadata URI (requires `DEFAULT_ADMIN_ROLE`) or deposit Base USDC into an existing active allocation. The panel confirms approvals and deposits, links transactions, checks account/network again before each send, and never requests unlimited approval. Inspect again after a write to refresh its balance. Creation does **not** change payroll routing or activate incentives. Dev payroll targets `decentcanopy-repo-dev`; pinner, referral and promotional campaigns pay from `dcanopy-pinners`, `dcanopy-referral` and `decentcanopy-promotionals`. See the [admin playbook](wiki/Admin-Playbook.md).
- **Payroll & settlement:** expand **Payroll**, review entries, and pay on Base. Then run **Settle Payroll** with the confirmed payout hash (roles: contributor, implementer, idea-originator, tester, legacy airdrop, pinner). The router's `PAYROLL_ROLE` and owner-wallet checks authorize payment; hiding controls is not security. Deposits and approvals are **not** settlement transactions.
- **Approving pinners:** open **📡 Pinner Canopy · approvals** in Operations (or the Pinner Canopy itself with the owner wallet) and sign **Approve** or **Suspend** per node. The worker re-verifies the owner signature. Creator profile publication does not need owner approval; valid signatures, bounded payloads and version checks authorize it.
- **Legacy pinner program (removed):** the $0.10 USDC weekly check, its GitHub form and the in-app pinner signup/review are gone; community pinning runs through the 📡 Pinner Canopy ([IPFS & pinning](wiki/IPFS-and-Pinning.md#canopy-pinner-network)). Historical `pinner` queue entries remain settleable.
- **Publishing relay:** creator publishing posts to the relay on Render (see [In-app requests and the relay](#in-app-requests-and-the-relay)). If it is down, the editor says so and keeps your signed export.
- **IPFS site:** **Pin Canopy Site to IPFS** pins the whole website after each Pages publish; the CID is in `ipfs-site.json`. See [The whole canopy on IPFS](#the-whole-canopy-on-ipfs).
- **IPFS backup:** **Pin Canopy Data to IPFS** runs on data pushes and daily. It needs the `PINATA_JWT` Actions secret, which is never committed or exposed to the browser.
- **Frozen archive:** do not refresh Artizen data. `scripts/sync-artizen-data.js` refuses to overwrite it while `data/artizen-archive.json` is frozen. Existing snapshot, curation and legacy ledger history are retained.
- **One-time setup:** see the [maintainer setup checklist](#setup-checklist-maintainer).
- **Before pushing:** `node --test` and `node scripts/validatePayrollQueue.js`.

## Architecture

```
DecentCanopy/
├── index.html                    Main constellation view (app entrypoint)
├── .env.example                  Environment variable template
rabbit-hole/
└── index.html                    Per-creator, wallet-verified peer-to-peer video room (standalone; can be pinned to IPFS)
styles/
├── spiral.css                    Canvas, toolbar, sidepanel & legend styling
├── decent-head.css               Forest header and responsive wallet/IPFS controls
├── participation.css             Consent, import, profile and globe dialogs
└── onboarding.css                Beginner tour and About "Build the canopy with us" styles
scripts/
├── config.js                     Chain IDs, supported networks, contract address slots
├── mode-router.js                Resolves prototype vs app mode from URL
├── network.js                    Chain ID parsing & supported-chain helpers
├── contract-adapter.js           Public contract ABIs + read/write placeholder calls
├── data-layer.js                 Shared data access module (GTPData)
├── payroll.js                    Multi-currency payroll parsing and ledger rules
├── payroll-admin.js              Wallet-gated shared-router payout panel
├── router-admin.js               Named allocation inspection, creation and exact USDC deposits
├── data-adapter/
│   ├── interface.js              Adapter method contract & validation
│   ├── mock-adapter.js           Local Artizen JSON loader (prototype mode)
│   ├── app-adapter.js            On-chain data adapter (app mode, wires contract-adapter)
│   └── artizen-adapter.js         Public project/fund graph and curated creator links
├── spiral.js                     Canvas fractal map — rendering, pan/zoom, interaction
├── decent-head.js                Wallet connect and IPFS status header behavior
├── participation-model.js        Validates reported data, wallet/location links and ledger reads
├── participation.js              Browser-local consent, imports, edits, exports and deletion
├── canopy-globe.js               Opt-in Earth/space projection and accessible card navigation
├── artizen-account.js            Retained legacy module (not loaded by the site)
├── creator-records.js            Canonical wallet-signed profile schema and independent verification
├── ledger-proof.js               Public-RPC transfer checks for ledger-verified funding lines
├── decent-creators.js            Creator editor, local drafts, signed exports and public cards
├── publishCreator.js             Verify, pin and index creator publications
├── onboarding.js                 First-visit tour, local "your view" preference, data-notes drawer
├── pinDataBackup.js              Packages public canopy data and pins it to IPFS
├── pinSite.js                    Pins the whole website as one IPFS folder (writes ipfs-site.json)
├── siteFiles.js                  The public website file list, shared by Pages and the IPFS site pin
├── data/
│   ├── projects.json             Artizen project records (season, phase, outcome, funding totals, …)
│   ├── associations.json         Relationship edges (source, target, type)
│   └── activity.json             Public season/funding activity feed
```

The header and About modal share tree-lined SVG pathways and species-specific canopy-to-canopy
critter routes. Modal critters stop when it closes; reduced-motion preferences disable movement.
Artizen labels in the body toolbar and About modal use the logo also used by ArtFi.

### Flow

```
index.html
  └─ loads scripts in order:
       config.js        → GTPConfig  (chain IDs, contract address slots)
       mode-router.js   → GTPModeRouter  (prototype | app)
       contract-adapter.js → GTPContractAdapter  (ABIs + call stubs)
       data-adapter/interface.js  → GTPDataAdapterInterface
       data-adapter/mock-adapter.js → GTPMockDataAdapter
       data-adapter/app-adapter.js  → GTPAppDataAdapter
       data-adapter/artizen-adapter.js → GTPArtizenDataAdapter
       participation-model.js → validation and read-only ledger helpers
       participation.js → consented, browser-local overlay
       data-layer.js    → GTPData  (loads + normalises data via active adapter)
       canopy-globe.js  → opt-in globe and card-selection events
       spiral.js        → renders fractal canvas, wires sidepanel & filters
```

- **Prototype mode** (default): `GTPData` uses the local Artizen JSON snapshot; no wallet or chain needed.
- **App mode** (`?mode=app` or path `/app`): `GTPData` uses `GTPAppDataAdapter` which delegates reads/writes to `GTPContractAdapter`. Contract addresses are configured in `scripts/config.js` (or loaded from environment at build time — see `.env.example`).

## Data Schema

### Projects (`data/projects.json`)

Each project record requires:

```json
{
  "id": "artizen-s1-example",
  "name": "Project Name",
  "track": "Season 1 · Founding",
  "status": "funded",
  "raised": 7800,
  "goal": 12000,
  "season": 1,
  "seasonTitle": "Season 1 · Founding",
  "phase": "closeout",
  "fundingOutcome": "winner",
  "communityRaised": 5400,
  "matchFunding": 2400,
  "artifactSales": 340,
  "stewards": 8,
  "description": "...",
  "location": "Portland, OR"
}
```

**Required fields:** `id`, `name`, `track`, `status`, `raised`, `goal`  
**Common optional fields:** `season`, `seasonTitle`, `phase`, `round`, `fundingOutcome`, `communityRaised`, `matchFunding`, `artifactSales`, `lastUpdate`, `publicUpdate`, `stewards`, `description`, `repoUrl`, `artizenUrl`, `nextAction`, `location`

### Associations (`data/associations.json`)

Defines relationships between projects:

```json
{
  "source": "proj-001",
  "target": "proj-002",
  "type": "collaboration"
}
```

**Required fields:** `source`, `target`  
**Optional fields:** `type` (e.g., `collaboration`, `shared-steward`, `research-link`, `funding-pool`)

### Activity (`data/activity.json`)

Public season/funding entries for the activity feed:

```json
{
  "type": "allocation-finalized",
  "title": "Season allocation settled",
  "date": "2026-07-30",
  "projectId": "artizen-s1-example",
  "amount": 2400
}
```

**Required fields:** `type`, `title`, `date`  
**Optional fields:** `projectId`, `amount`

## Development

This repository intentionally favors **zero build-step, zero npm** minimal dependencies — plain HTML/CSS/JS served statically.

**Setup:**

```sh
# 1. Clone
git clone https://github.com/TheJollyLaMa/DecentCanopy.git
cd DecentCanopy

# 2. (Optional) copy env example — only needed when wiring real contracts
cp .env.example .env
# Edit .env with RPC URLs and deployed contract addresses
```

**Run locally:**

```sh
# Option 1 — open directly in a browser (some fetch() calls may not work due to CORS)
open index.html

# Option 2 — use a simple static server (recommended)
npx serve .
# or: python3 -m http.server 3000
```

Then visit `http://localhost:3000` (or the port shown by `serve`).

**Tests:**

```sh
npm ci --prefix relay            # the relay's dependency, which some tests import
node test/run-affected.mjs       # tests affected by your changes vs origin/main
```

The runner follows imports and test files that read sources by path. `--list` shows what would run and why, `--full` runs every test file (about 4 s), and `node test/run-affected.mjs <files…>` treats the named files as the change. Failing files are rerun once on their own (tests that then pass are listed as flaky) and once on the merge base; only failures that do not also happen there exit non-zero. Pull requests run the same selection in the **Tests** workflow. `test/run-affected.mjs` is an identical copy of [DecentBusking's](https://github.com/TheJollyLaMa/DecentBusking/blob/main/test/run-affected.mjs); update it there first. The import graph cannot see contracts with other repositories (for example the modules in `scripts/vendor/busking/`), so run the affected tests in both repositories when those change. Browser rehearsals under `test/browser/` are run separately with Playwright.

**Modes:**

| Mode | URL | Data source |
|------|-----|-------------|
| DecentAgency map | `/?canopy=agency` | Curated project, repository and reuse map; first in the Map dropdown |
| Whole Canopy / Decent Creators (default) | `/` or `/?canopy=creators` | One merged map of wallet-authorized profiles, independent projects, funding sources, journeys and browser-local creator cards; historical archive blips and cross-scope edges are excluded |
| Artizen archive | `/?canopy=artizen` | Unchanged historical project/fund snapshot and separately attributed curation; no new creator overlay or local annotations in this view |
| Green Tea canopy | `/?canopy=green-tea` | The Green Tea Party and its directly associated curated project cluster |
| App | `/?mode=app` or `/app` | On-chain via `GTPContractAdapter` (requires wallet + configured addresses) |

## Features

### Interactive Canvas

- **Zoom & Pan:** Scroll or use ±buttons to zoom; drag to pan
- **Focus Mode:** Click a project node to focus its branch context
- **Association Toggle:** Toggle visual connection lines on/off
- **Breadcrumb Navigation:** Navigate through focused hierarchy

### Details Sidebar

Click any project node to open a details panel showing:

- Track and status badge
- Description and priority information
- Funding progress bar
- Parent/ancestor relationships
- Child/descendant projects
- Associated projects (shared stewardship, collaboration, research links)
- Project and fund artwork from the Artizen public index, and a creator's profile picture when one is curated

### First visit: tour, your view, and data notes

- **🧭 Tour** opens automatically on a first visit and can be replayed from the toolbar. It explains projects, funds, creators, lines, and halos, then points to TheJollyLaMa's card as a filled-in example.
- **Make it your view** is optional. A visitor can keep exploring, pick an existing creator card as "me", or add a local creator card (name, HTTPS website, and an `artizen.fund` profile link) with explicit local-storage consent. After that, the canopy opens on that card. This is a browser-local preference, not verified ownership. Clear it from **Participate / import**.
- **ⓘ Data notes** is a tab on the right edge (docked to the details sidebar when it is open). It holds the snapshot date, counts, and data limits. Stash it with one click; the choice is remembered. It opens automatically inside a fund canopy, where it holds the "return" control.

### Filtering

- Filter by season track (e.g., "Season 1 · Founding", "Season 2 · Public Goods")
- Filter by status/phase (e.g., "curation", "competition", "funded", "archived")
- Search by project name or description

## Artizen Canopy

The default landing view includes the historical graph; `/?canopy=artizen` isolates the **frozen archive**:

- Artizen project and fund records appear as distinct node types.
- The public index's `submitted`, `curated`, and `funded` project-to-fund relationships are rendered as connections, with season metadata retained where present.
- Search covers names, descriptions, tags, and facets. The **View** filter switches between all entities, projects, funds, or creators and their connected project neighborhood.
- The historical **TheJollyLaMa** creator node and its stated project associations are retained separately in `data/artizen-curation.json`, with rationale shown on each curated edge. qArt-code remains a curated entry outside the checked-in index. New profiles do not replace this curation.
- The side panel labels the source of each relationship. Curated links are dashed and gold; Artizen-index links remain separate.
- Selecting any fund opens a focused fund canopy: projects directly linked to that fund, plus their direct links to other projects, funds, and creator nodes. The summary distinguishes direct Artizen project–fund records from locally curated links, and the return control restores the complete Artizen view.

The Artizen matching index used for this snapshot does not include creator fields, project fundraising totals, artifact-purchase records, or proof of public-ledger transactions. Individual Artizen project pages may provide creator bylines, but the importer does not crawl thousands of detail pages; creator links are therefore limited to the local curation file for now. This view does not infer or display missing data as fact. In particular, an Artizen `funded` relationship is shown as a source relationship record, not as a verified on-chain transaction.

The browser reads the checked-in `data/artizen.json` rather than requesting Artizen. All existing seasons and relationship labels are retained unchanged. The archive manifest records the source date and freeze policy. Source labels such as `funded`, historical fund availability and dated totals **do not establish that any payout was or was not made**. No further Artizen refresh is expected; the old sync command is explicitly disabled.

The creator overlay can additionally use a **separate financial capture** from the public [artizen.fyi Season 7 leaderboard](https://artizen.fyi/projects?season=7), stored in `data/artizen-financial-captures.json`. It checks every archived project and curated project, including TheJollyLaMa’s projects. Projects not listed remain unknown, not zero. It includes sales, Venus sales, match, Venus extras, prize and bonus; “Raised” is their sum, not proof of payment. The capture timestamp is our retrieval date, not proof that the underlying source is current. Frozen files and the archive-only view are unchanged. Reported totals affect glow and appear in project details; node size still reflects connections. Signed creator projects with an explicit historical reference also display the corresponding capture in their blips and profile dropdown cards, labeled as a self-reported association, not verified ownership. BigNuten and qArt-code additionally use exact wallet/project-key curated historical associations until their signed references are filled in; these are labeled locally curated, and explicit signed references take precedence. Signed records are never rewritten.

The living map now reads `data/artizen-comprehensive-capture.json`, a separate public catalog and **Season 0–7 capture**. `node scripts/captureArtizenArchive.js` explicitly collects every returned row, validates table shapes and exact numeric values, checks sales/raised reconciliation, and retains compressed original responses with SHA-256 hashes in `data/artizen-source-captures/`. Its coverage report lists projects with no financial rows. Seasons 0–3 returned explicitly empty tables; older tables omit Bonus, which is shown as not supplied rather than zero. Project cards expose individual season details, never a summed lifetime total. Glow still uses the Season 7 capture, not the sum of history.

The earlier `data/artizen-financial-captures.json` is retained as a dated Season 7 capture; `node scripts/captureArtizenFinancials.js` only recaptures that file and does not refresh the all-seasons display. Unmatched public projects appear as separate `artizen-supplement:` blips with no invented creator/fund relationships. Neither collector changes the frozen archive, infers matches from names, accesses Artizen accounts or browser caches, or claims upstream completeness/freshness. No scheduled source refresh is enabled. The whole-site IPFS snapshot includes raw source evidence; the JSON data backup includes both parsed financial datasets.

Choose **Green Tea canopy** in the canopy switch (or open `/?canopy=green-tea`) to focus on The Green Tea Party and directly associated projects such as DecentCanopy, Green Tea Party Kiln, and Green Tea Hut #1. This focused view uses the same Artizen snapshot and only includes locally curated `associated-project` links for this cluster.

**Share view** copies a versioned URL reopening the current map’s canopy, search, project/creator selection or fund neighborhood, filters, focus/connections toggles, details panel and world-space pan/zoom. It also updates the address bar, so copying it works if clipboard permission is denied. The link preserves the current host and site path (Pages, ENS or an IPFS gateway); IPFS links remain fixed to that snapshot. On other viewport sizes the center and zoom are preserved, not identical screen pixels. Local imports and private drafts are not uploaded or included, and selecting a private/local blip cannot produce a public share link. Search text is included in the URL: only share text you intend to disclose. Globe dialogs, wallet state and editor contents are not shared. Unavailable entities or malformed view settings produce an explicit status message.

### Opt-in participation prototype

**Participate / import** accepts a previewed, versioned JSON file with explicit consent to browser-local storage. Nothing is uploaded, published to IPFS, or sent to Artizen. Wallet connection is optional and does **not** authenticate an Artizen account or prove ownership. Artizen credentials and session cookies must never be entered or imported. Website editing on data cards is a local annotation, not an authorized owner update. Direct HTTPS links are required; misleading links and concealed destinations are not appropriate.

The legacy local-import prototype remains available for retained history. It does not automate boosting or access Artizen accounts. New public editing uses the independent wallet-signed creator system, not an Artizen integration. The archive-only view excludes local overlays.

Imports are limited to 2 MB and 1,000 records per array. Saving replaces the prior imported bundle, preserving separately edited website, wallet, and location drafts. Download the local bundle to retain it or revoke consent to delete it from this browser. Downloads and any copies made elsewhere are not deleted by revocation. Local imports are **excluded** from repository IPFS backups.

Use this schema (the button downloads a minimal starter template). Existing project/fund IDs are available in the website editor; newly introduced creators use `local-creator:` IDs. This is a DecentCanopy exchange format, **not** a claim that arbitrary Artizen exports already match it:

```json
{
  "format": "decentcanopy-participation",
  "version": 1,
  "coverage": "My partial history, season 7; not a complete lifetime record",
  "entities": [
    {
      "id": "local-creator:me",
      "kind": "creator",
      "name": "My display name",
      "websiteUrl": "https://example.org"
    }
  ],
  "connections": [],
  "events": []
}
```

Existing entity records may include `funding: { "raised": 500, "goal": 1000, "currency": "USD", "season": 7, "asOf": "2026-10-03T12:00:00Z" }`. These are season-specific participant claims, displayed with their timestamp, not instant statistics. Only USD is supported for funding comparisons; fund availability is not treated as money raised. Node halos scale logarithmically with reported raised USD and do not imply creator wealth. Records without funding remain visible and are not treated as zero-funded.

Connections contain `source`, `target`, and one of `creator-associated`, `collaboration`, `fund-member`, or `fund-steward` (creator → fund only). Events contain a unique `id`, `target`, `date` (ISO timestamp), positive `amount`, and `type`: `boost`, `purchase`, or `counter-change`. A purchase requires `currency: "USD"`; boost and counter-change amounts are whole **boost counts**, not spent point balances. Optional `actor` must reference a creator. Aggregate `counter-change` records cannot have an actor. Do not include private buyer identities without their permission.

All imported records remain **participant-reported, unverified**, regardless of any supplied verification flags. Creator cards summarize attributed boosts by destination within the imported coverage only—not a verified all-time tally. **Replay imported activity** animates visible targets chronologically, with larger purchase pulses and smaller boost pulses; actor journeys remain unverified and counter changes have no actor. Historical playback is compressed, not a live event stream. Reduced-motion preferences disable replay. Neither purchases nor boosts automatically alter fundraising totals, avoiding double counting.

#### Participate through a card

1. Search for a project, fund, or creator, open its side-panel card, and choose **Edit website / wallet / location**.
2. Review the browser-local storage consent. Add a direct HTTPS website and save the website draft separately.
3. Enter a public EVM address and choose **Ethereum**, **Optimism**, or **Base**, or use the connected wallet address. Blank the address and save to remove the link.
4. Separately opt in to a location. Choose a city/country label, coordinates at your preferred precision, or **Off Earth**. Save wallet/location to persist these drafts.
5. Open **Globe view** to turn and tilt the globe, follow connections, and select a marker or its accessible list entry to return to the card.

To introduce a new creator, download the participation JSON template, replace the display name and `local-creator:me` identifier, and add permitted links/data before previewing and saving it. No user authentication or verified owner edits are claimed in this prototype. Shared community publishing and Artizen account linking remain future work requiring approved integration and authentication.

#### Public wallets and ledger utility

Entity import records optionally accept:

```json
{
  "publicWallet": {
    "address": "0x1111111111111111111111111111111111111111",
    "chainId": 8453
  },
  "sharedLocation": {
    "consent": true,
    "precision": "city",
    "label": "My chosen city",
    "latitude": 40.7,
    "longitude": -74.0
  }
}
```

These are fields within an entity, not a standalone import. The address above is an example, not a real participant association. Addresses are normalized to lowercase; invalid/zero addresses and unsupported networks are rejected. Each card links directly to that chain's public explorer. Profiles declaring the same address **on the same chain** gain a `shared-public-wallet` graph connection. A shared treasury does not imply the same person owns the projects. These links remain participant-declared and unverified.

**Read public native balance (provider request)** explicitly queries the injected wallet provider on the selected chain for `eth_blockNumber` and `eth_getBalance`. It does not request a signature, send payments, switch networks, scan transaction histories, or contact a separate RPC service configured by DecentCanopy. The provider may contact its configured RPC operator, which learns the queried address. Results show ETH, block number, and read time; they are provider-reported, ephemeral, and not saved/exported. The selected network must match; network changes and malformed responses surface errors.

A public balance is **not** Artizen fundraising, verified income, or personal wealth. Wallet ownership, Artizen account ownership, purchase attribution, and transaction semantics are not established by a link or balance lookup. Future verified ledger activity needs chain-specific receipt/log validation and an approved way to tie records to the appropriate Artizen entities. The graph separates declared associations from public ledger observations.

#### Historical creator cards

The Artizen account/login preview is retired. Historical profiles and curated associations remain archived; no new integration or authenticated collections are promised. **Create / edit my Decent Creator** opens a separate wallet-authorized profile rather than claiming ownership of an archive card.

#### A filled-in creator canopy: TheJollyLaMa

`data/artizen-curation.json` shows what a fully connected creator card looks like. Every field is public and labeled with its source:

- **Profile picture** — `creator.image` (TheJollyLaMa's Artizen creator avatar, the public image shown beside their posts and profile on Artizen), labeled by `imageSource`. Project and fund cards show their artwork from the Artizen public index; clicking the artwork opens the real Artizen page (`artizen.fund/index/p/<slug>` for projects, `artizen.fund/index/mf/<slug>` for funds, or a curated `artizenPageUrl`). Add `creator.artizenPageUrl` to make the avatar open the creator's Artizen profile.
- **Projects** — Decent Jukebox (now [DecentBusking](https://thejollylama.github.io/DecentBusking/)), BigNuten, qArt-code, The Green Tea Party, Green Tea Hut #1, DeCent Canopy, and ArtFi. Their website, repository, campaign, and community links vary; some projects retain historical Artizen references. The [A Decent Agency Discord](https://discord.gg/tkBfwT3YMN) has a channel for every project.
- **Projects you support** — Green Tea Party Kiln is **Mama's project**. It sits in The Green Tea Party envelope; TheJollyLaMa supports it with creator-declared `boosted` and `collected-artifacts` edges. It never counts as TheJollyLaMa's project or toward their total. Related projects (one hop of `associated-project`) are not pulled into a creator's own project list.
- **`publicStats`** — the "Total", boosts, boost bonus, and season-7 fund submissions read from each public Artizen project page. They're dated (`capturedAt`) and are not live. Project halos use these totals for brightness when no participant-reported funding exists.
- **`artizenProfile`** — the PRO badge, bio, boost points, ART tokens, recent boosts, and `stewardship: []` (shown as **None**), all read from the public creator profile.
- **No fund memberships** — every fund submission is still pending review, so none is shown as membership (`fundMembershipNote`). The account panel lists **Fund submissions** (submitted, curated, or funded records from the public graph) and says plainly that a submission is not membership. Season submissions on project cards are marked "pending review" (`publicStats.submissionStatus`).
- **`boosted` edges** — a recent boost whose project is in the index (Marsita the Ultra), plus the Kiln. Other recent boosts are listed by name only.
- **Artifact associations** remain creator-declared `collected-artifacts` edges, not a verified collection.

Use **My creator** for new records rather than rewriting historical curation. Historical links may no longer resolve, and remote artwork is not guaranteed to remain available.

#### Location choices and privacy

- **Country:** label-only is supported; supplied coordinates are rounded to whole degrees.
- **City:** label-only is supported; supplied coordinates are rounded to one decimal.
- **Precise:** both coordinates are required and retained up to six decimal places.
- **Off Earth / space:** the label is retained; Earth coordinates are discarded. A random symbolic position outside the globe is chosen for the page session, stable through redraws—not an astronomical position.

**Request my precise browser location** requires the separate location checkbox and the browser's geolocation permission. It fills the editor only; saving still requires your choice. Browser accuracy is reported, not guaranteed. Results arriving after closing the editor or withdrawing location consent are discarded. No automatic GPS request, address lookup, reverse-geocoding, or third-party map/geocoder calls occur. City/country names without coordinates appear in the accessible list but are not plotted at invented coordinates.

The globe is an orthographic, schematic latitude/longitude sphere, not a country-boundary basemap. Far-side Earth markers are hidden until the view is turned; space markers remain symbolic. Connections are recorded graph associations, not flights, proximity proof, or money transfers. The Green Tea globe is restricted to that canopy's project cluster; the Artizen globe includes all locally opted-in entities, independent of search filters.

Location and wallet drafts persist only in browser storage with the rest of participation data, are included in explicit downloads, and are **not** in automatic IPFS backups. Precise locations plus public wallet addresses can expose identity, home/work locations, and financial activity. Share only what participants permit; opt-in is not a reason to republish someone else's private data. Uncheck location consent and save to remove that card's location, or revoke participation consent to delete all local data. Already exported copies cannot be recalled.

### The whole canopy on IPFS

**Pin Canopy Site to IPFS** ([workflow](.github/workflows/pin-site-ipfs.yml), [script](scripts/pinSite.js)) runs after each successful GitHub Pages publish, daily, or on demand. It pins the exact files Pages serves ([`scripts/siteFiles.js`](scripts/siteFiles.js)) as **one folder** (CIDv1) and writes the root [`ipfs-site.json`](ipfs-site.json) with the CID, gateway links, file digest and the 5 most recent versions (older site versions are unpinned from the community account). An unchanged site is not re-pinned. 🌐 on the Pinner Canopy hub card links to the latest copy.

- Open it at `https://<cid>.ipfs.inbrowser.link/` (verifies content in your browser) or `https://<cid>.ipfs.dweb.link/`. Use a **subdomain** gateway: each site gets its own origin, so wallet signing, local drafts and relay publishing work. Path gateways (`…/ipfs/<cid>/`) still show the map but share one origin with every other site, so the relay does not accept publishing from them.
- The canopy is at the root and the Rabbit Hole at `/rabbit-hole/`; its back link returns to the same IPFS copy.
- **Works without GitHub/Pages:** the frozen Artizen archive, the bundled signed creator index (signatures are re-verified in the browser), funds/projects ledgers shipped with that version, the Rabbit Hole, and wallet signing.
- **Still uses servers:** the newest creator index (raw GitHub, with fallback to the bundled copy), the publishing relay on Render (accepts `*.ipfs.inbrowser.link`, `*.ipfs.dweb.link`, `*.ipfs.w3s.link` origins; disable with `ALLOW_IPFS_GATEWAYS=false`), Pinata, PeerJS signalling for video rooms, radio streams and Base RPCs.

The header radio starts with WQXR at 8% volume; DecentBusking remains selectable. Classical audio is loaded directly by the browser’s audio element, without requiring a CORS fetch or proxy. A transient stream/media failure triggers at most two reconnects (after 1.5 and 3 seconds), with explicit tuning/retrying status before a final retry button. Autoplay denial still requires a user click. Pausing, switching stations or leaving the page cancels pending reconnects. IPFS preserves the player code, not the external live station’s availability.
- A CID is a fixed version. Pin it yourself (`ipfs pin add <cid>`) to help keep it alive. A stable name (IPNS/DNSLink) is future work.

### IPFS Backup

The **Pin Canopy Data to IPFS** workflow publishes the public canopy JSON datasets under `data/` (including the full Artizen snapshot and creator curation), plus the payroll queue, contributor wallet registry, and asset configuration, as a versioned JSON bundle on Pinata's public IPFS network. It runs when those source datasets change on `main`, once a day (to pick up bot commits, which do not trigger push workflows), or on manual dispatch. The workflow updates `data/ipfs-backup.json` with the latest CID, the bundle's `payloadSha256`/`payloadBytes`, and up to 10 `recentCids`; the header's IPFS status control reads that public manifest and links to the backup.

Before using it, create a Pinata JWT limited to public file uploads and add it to the repository's Actions secrets as `PINATA_JWT`. Never put the token in browser code or commit it. The workflow reports missing credentials or upload failures instead of claiming success. The bundle is content-addressed; unchanged source data reuses the existing pinned backup.

The backup also includes the public community registries (`data/community-creators.json`, `data/community-pinners.json`). It includes contributor wallet addresses and payroll ledger data. As with the repository itself, these records are public; IPFS copies are content-addressed and may remain available independently of later repository edits.

## Community Rewards

Community pinners earn through the [Pinner Canopy](#pinner-canopy-community-pinners) and campaigns funded from `dcanopy-pinners`; the former USDC pinning queue in [`community-rewards.json`](community-rewards.json) is retired. New creator profiles have no joining reward and require no historical token verification. Legacy records are retained, not deleted.

### First Project creator campaign (implemented; not activated)

The toolbar **First Project** opens public onboarding. Admin **DCal** prepares an
editable draft: twelve registrations maximum, five native Base USDC per reviewed
participant, sixty USDC total. Joining is public; minting requires steward approval
of both the creator and their current signed, published project. Existing published
profiles may join, but the Supporter mint must follow registration and fall within
the campaign window. An active creator-owned sale listing is required at claim,
review and payment preparation. Human review remains necessary: wallets are not
unique people. The once-per-wallet router reference is independent of campaign ID.

**Prepare allocation controls** only fills `decentcanopy-promotionals` / `60.00`.
Creation, token approval, deposit, campaign publication, creator/project authorization
and reward payment remain separate explicit actions. There is no automatic payment
or chain-enforced atomic listing check at payout. Steward review authorizes minting
separately from approving a reward, and preserves existing creator allowances.

Reuse: the existing Busking campaign journal and guarded
`routerPayout` (uncommitted `feat/ommm-campaign-rewards`, base `1c3a7a6`) supply
campaign settlement, not a second Canopy ledger. The canonical creator-record verifier
at `e9fceef06afb381ec93164e08ea4c0cc440394b8` verifies current public GitHub
publications. The read-only steward CLI in draft #77 and the First Project browser
approval now share `published-creator.mjs` for revision-pinned index loading,
`creator-records.js` for whole-index signature/CID/duplicate checks, and its
canonical project-ID helper. The Node CLI itself is not imported into the browser.
The unchanged Market `readCreatorListings` reader
(uncommitted `feat/supporter-community-integration`, base `95460b1`) renders only
creator-owned inventory for currently published projects, not all-market/resale
indexing. Over 100 recorded seller listings produces explicit unavailability.
Licenses and source notices accompany vendored helpers.

Activation order:

Live Base contracts (deployed, configured, verified and granted December 1, 2026):

| Role | Address |
| --- | --- |
| Collection: DecentNFT v0.2 | `0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B` |
| Creator minter: CreatorSupporterMinter v0.1 | [`0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD`](https://basescan.org/address/0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD#code) |
| Seller listings: DecentSupporterListings v0.1 | [`0x77a4D39E1926dB9870De6172aB8079c2CfA68946`](https://basescan.org/address/0x77a4D39E1926dB9870De6172aB8079c2CfA68946#code) |

Steps 1 and 3 are done. Step 2 waits for the Busking campaign worker release.

1. Use Market's CreatorSupporterMinter v0.1 sidecar with the existing Base v0.2
   collection; do not activate the incompatible v0.4 path for this integration.
   The collection admin must grant the sidecar `DEFAULT_ADMIN_ROLE`, which carries
   collection-wide v0.2 authority. Review that trust boundary before any grant.
   Separately deploy/configure seller listings, provenance, assets, fees and gift
   recipient as described in Market's
   [creator-minter runbook](https://github.com/TheJollyLaMa/DecentMarket/blob/feat/supporter-community-integration/docs/CREATOR-PERMISSIONS.md).
2. Upgrade the existing Busking worker, retain its durable campaign store and set
   `SUPPORTER_CREATOR_COLLECTION_ADDRESS`, `SUPPORTER_CREATOR_MINTER_ADDRESS` and
   `SUPPORTER_SELLER_LISTINGS_ADDRESS` to the verified matching contracts. Add
   Canopy's actual ENS/IPFS origins to `IPFS_ALLOWED_ORIGINS`; GitHub Pages shares
   the existing permitted origin. Radio-only origins do not authorize mutations.
3. Set those same verified addresses in `firstProject` in `community-rewards.json`
   and Market's `community-supporter.json`. The creator minter's
   `collection()` and listings' `creatorSource(collection)` must match. Null means
   unavailable; never substitute legacy Agency NFT/escrow addresses.
4. Re-run the local mint/list/purchase and First Project rehearsals, then obtain
   separate approval for deployment, role grants, campaign funding and publication.

Receiving verification: creator/router/community tests cover publication changes and
calendar edge cases; Market's local cross-app `FirstProjectCampaign.cjs` rehearses a
real mint/list and five synthetic USDC payout. Its `community-supporter.browser.mjs`
checks Canopy's controls and unavailable deployment state at desktop/375/320.
These local tests are not live funding or a deployment approval. Market's
`npm run accept:creator-supporter:live-fork` replays steward authorization, mint,
gift, listing, purchase and the Busking First Project verifier against the deployed
contracts on a fork of the latest Base block. Canopy keeps creator approval and minting
gated whenever any of these values is null or the on-chain wiring does not match.

### Pinner Canopy: community pinners

Anyone can help keep the dataset decentralized:

- **Verify a backup:** 🧰 on the Pinner Canopy hub card verifies the published backup bytes, downloads a recovery copy, or pins it in your own IPFS Desktop.
- **Hold the whole Canopy:** **📡 Pinner Canopy** pins every CID in the [Canopy pin manifest](wiki/IPFS-and-Pinning.md#three-kinds-of-records) to IPFS Desktop, six at a time. That covers Canopy creators and sites, ENS art, and DecentMarket Supporter DNFT metadata/art/media.
- **Branches:** each data-producing dapp runs its own [pinning branch](wiki/IPFS-and-Pinning.md#pinning-branches) and fund. DecentBusking's music is rewarded in DecentBusking, so the Canopy manifest leaves those CIDs out and no CID is paid twice.
- **Earn:** published Canopy creators enroll their node with a signed **Join**, and a steward approves it. The shared verifier on the DecentBusking worker (`/api/canopy/pinners`) probes the ownership marker and random manifest CIDs about hourly. A full New York day with 20+ checks at 90%+ passing counts toward pinner campaigns paid from `dcanopy-pinners`.
- **Fund it:** **⚸ ✨ Fund Us ✨ ⚸** shows `dcanopy-pinners`, `dcanopy-referral` and `decentcanopy-promotionals` balances on the Base router and accepts ETH, USDC or Ommm from anyone.

Probes show availability from your peer, not exclusive storage. Sybil resistance is limited to the creator gate and steward approval. Qualifying days are not payments; a published campaign, a funded pot and Base settlement are required. Setup and limits: [Canopy pinner network](wiki/IPFS-and-Pinning.md#canopy-pinner-network). The former $0.10 USDC weekly program is retired.

**Creator referrals:** In Admin DCal, select a referral → **Manage** or **Payouts**. A higher prize for the first approved Canopy project mint is a *new offer*, not a rewrite of existing terms. The split editor separates the referrer’s ETH from the new creator’s ETH and one DecentCanopy #79 gift. The upgrade is gated on the shared worker; topping up `dcanopy-referral` does not enable it. An offer may also gift each #79 recipient an optional one-year 🪪 `.eth` name (they pick one or decline; the steward registers it on Ethereum mainnet). **Manage** can gift one to a referrer or newcomer at any time, the steward ankh's **🪪 .eth gifts** can gift one to any wallet outside a campaign, and recipients see theirs in the right ankh's **✨ For You**. See the [steward walkthrough](wiki/Admin-Playbook.md#pinner-and-referral-campaigns).

### Wallet-authorized creator publications

[`creator-records.js`](scripts/creator-records.js) defines bounded, canonical, readable signed messages. A profile contains a wallet, revision, previous CID, timestamp, name/bio/HTTPS links, optional location consent, projects, Decent funds, funding sources and journey records.

- Limits: 20 projects, 10 funds, 30 funding sources, 40 journey updates and 16 KB per canonical profile. Longer histories can be retained in independent exports.
- Format version 2 adds:
  - `funds[]`: name, purpose, status, optional `treasury {chain, address}`, and `supports` (Decent project IDs).
  - Per-project `wallet` and `related` (Decent project IDs).
  - Per-funding `fundRef`, `chain` and `txHash`.
  - Version 1 records stay valid with their original canonical form.
  - References must be `decent-project:<wallet>:<key>` or `decent-fund:<wallet>:<key>`; same-wallet references must exist in the record.
- Claims across wallets become map edges: `claimed` (one side), `mutual` (both wallets) or `ledger`. [`ledger-proof.js`](scripts/ledger-proof.js) checks a referenced transaction's receipt over public RPC (Base, Ethereum, Optimism). It requires success and either a native transfer or an ERC-20 `Transfer` log from treasury to recipient. It upgrades an edge only when the treasury is the steward's signing wallet and the recipient is the creator's signing wallet. Verified proofs are cached in `localStorage`, and at most 25 transactions are checked per load.
- Project ownership and historical links are self-reported. Existing historical records cannot be overwritten by creator publications.
- Funding stages distinguish exploring, applied, pledged, received and ended. Amounts are optional and require a currency; the map does not aggregate unlike currencies or assume any receipt.
- Artizen-experience updates default to **Not shared**. Other selectable statuses are received, partially received, not received, uncertain and not applicable. All are explicit creator reports, never platform conclusions.
- The relay verifies the signature and forwards `creator-publish`. [`creator-publish.yml`](.github/workflows/creator-publish.yml) verifies it again, requires the next revision and matching previous CID, then pins the signed envelope using the Actions `PINATA_JWT` secret. It indexes the record in [`data/decent-creators.json`](data/decent-creators.json), alongside explicit success/error receipts.
- Retry of an already-published identical version is idempotent. Stale/conflicting versions must be reloaded and signed again. Publication requests expire after six hours; the relay requires a fresh signature within ten minutes. Published signatures remain verifiable without an expiry. Concurrent publishers use bounded optimistic index-update retries rather than a GitHub concurrency group that could discard pending requests.
- The browser verifies indexed signatures with ethers before adding them to the map. An unavailable or invalid creator index is reported without hiding the historical archive.
- Exports contain the original signed message and signature. Other tools can recover its EVM signing wallet and validate the schema without trusting the repo or Artizen. Keep the export, pin it yourself, or reference its CID elsewhere.
- Updating removes a profile only from the latest discovery index, not from old IPFS copies. There is no wallet-recovery or public-profile removal flow yet. Lost signing keys cannot be recovered by a login.
- This bootstrap still depends on the relay, GitHub index and community pinning availability. It does not claim censorship-resistant discovery or permanent availability from a single pinning account.

### Steward preparation for Supporter project approval

The draft DecentMarket creator collection requires both an authorized creator
wallet and a separate, manually approved Canopy project. Before approving a
project, a steward can prepare a **read-only** review from the current public
index (the Node signature dependency is installed with `npm ci --prefix relay`):

```sh
node scripts/prepare-supporter-approval.js <creator-wallet> <project-key>
```

The tool reads the public GitHub `main` revision and its immutable index
snapshot, checks that `main` did not change during the read, verifies canonical
wallet signatures and indexed records, and rejects invalid CIDs, duplicate
wallets, or missing projects. It reports the source revision, observation time,
record revision, project ID and hash, and the proposed contract-call arguments.
The CID is checked for format only, not IPFS availability or content. The
profile is a signed **self-report**, not independent proof of project ownership.
It does not use a local browser draft, choose a contract or chain, connect a
wallet, sign, send a transaction or automatically approve anything.

Review the evidence and re-run the check immediately before a separately
authorized approval. An approval does not stay synchronized with Canopy: a
steward must monitor eligibility and manually revoke it if needed. Project
keys are case-sensitive. Test the preparer with
`node --test test/supporter-approval.test.js`.

### In-app requests and the relay

The browser never holds a GitHub token or the community Pinata token. Creator publishing uses the Render relay:

1. **Browser** builds a readable message with [`creator-records.js`](scripts/creator-records.js) and asks the connected wallet to sign it (`personal_sign`, no transaction).
2. **Relay** ([`relay/server.js`](relay/server.js), hosted on Render) does the following:
   - checks the origin allowlist, the 16 KB body limit, the signature, a 10-minute freshness window, and rate limits per IP and per wallet
   - validates the record with the same checks as the workflow
   - forwards it as a `creator-publish` `repository_dispatch` event
   - serves `GET /publications/<id>` status from the creator index; publication versions use previous-CID/revision checks
3. **Workflow** re-verifies the signature, pins and indexes the record, and publishes an explicit outcome. Retired in-app reward requests ([`reward-messages.js`](scripts/reward-messages.js) airdrop claims) get a 410 from the relay.

**Deploy the relay on Render:**
1. New → Blueprint, pick this repository. [`render.yaml`](render.yaml) defines the `decentcanopy-relay` web service (`npm ci --prefix relay`, `node relay/server.js`, health check `/health`).
2. Set the `GITHUB_TOKEN` environment variable in Render to a **fine-grained personal access token** limited to `TheJollyLaMa/DecentCanopy`, with *Contents: Read and write* (needed for `repository_dispatch`) and *Metadata: Read*. Never commit it. That permission can also push to the repository, so treat the token like a deploy key: keep it only in Render, consider branch protection on `main`, and rotate it if it leaks.
3. Keep `ALLOWED_ORIGINS=https://thejollylama.github.io` (comma-separated; add `http://localhost:3000` for local testing).
4. If the service URL differs from `https://decentcanopy-relay.onrender.com`, update `relay.url` in [`community-rewards.json`](community-rewards.json).

**Roll out Supporter edition saving relay-first.** Set `CANOPY_EDITION_PIN_JWT` privately on the Render service to a dedicated Pinata key whose only permission is the legacy `pinFileToIPFS` endpoint (it cannot list, unpin or delete; not the GitHub Actions token). Deploy the updated relay **before** releasing the mint cards on Pages/IPFS. From an allowed origin, an empty JSON `POST /supporter-editions` must return `400` (not `404` for the old relay or `503` for missing configuration). That only checks readiness: rehearse **Save & continue** with an authorized steward test project, verify the saved public bytes and stop **before** confirming a mint.

The route accepts only a current published creator’s time-limited signature for this origin, project and exact edition bytes. It checks the signed project in both the reviewed revision and the current index, and reconstructs the allowed metadata before uploading. Edition files are capped at 16 KiB, with limits of 20 requests/IP, 6 distinct save attempts/wallet and 120 verified-creator saves overall per hour per running relay instance (unpublished signers never count toward the overall limit). The relay never accepts a creator’s provider credentials. Keep a provider-side quota in place as well; in-memory limits reset on restart. The browser independently checks the returned file before preparing the Base mint. The existing creator-publish workflow and the image-only upload service are unchanged.

Run the relay locally with `npm ci --prefix relay`, then set secrets in your environment and run `node relay/server.js` (port 8787). Render's free tier sleeps when idle; submissions wait up to 75 seconds. Public publication confirmation polls for up to five minutes and reports unconfirmed status rather than claiming success.

### Base receipt reader for Whole Canopy

Open **Whole Canopy → DecentBusking → Project ledgers & receipts → Settlements Router**. The linked projects are public configuration or creator declarations. A payment is a different line: it needs a checked receipt for a published creator's signing wallet. A creator need not have a GitHub account to appear as a payee. The [creator guide](wiki/Creators-and-Archive.md#project-ledgers-and-creator-payments) explains the marks, supported events and signer controls.

**Base catalog.** [The signed inventory](data/base-ledger-inventory.json) backfills the map without rewriting anyone's creator record. A `contract-link` says how a project relates to an address; a `repo-contract` says which repository documents it. Open **sources & dates** to see the distinction between a deployment, configured use, Supporter edition, or historical contract. A source revision or release date is **not** a deployment or payment date. An entry without a reviewed Base source remains unresolved; catalog entries do not enable new receipt readers.

With the relay dependencies installed, `node scripts/build-base-inventory.mjs --check` verifies the steward's signature and checks whether rebuilding from the public sources and current catalog inputs reproduces the signed rows. To review an update, run `node scripts/build-base-inventory.mjs --candidate /path/to/new-candidate.json`. The [builder](scripts/build-base-inventory.mjs) extracts reviewed fields from specific revisions and edition releases; it does not crawl wallets, sign, or broadcast. Only after review, sign the exact [inventory message](scripts/base-inventory.js) offline and verify the `{inventory, signature}` envelope. The browser rejects a missing or invalid attestation without hiding separately published creator links.

To enable observation, deploy the updated **relay and site**, and set `ALCHEMY_API_KEY` in the **relay's private environment** for [Alchemy Base mainnet](https://dashboard.alchemy.com/). Do not put this key in Pages, IPFS, browser config or a served directory. No wallet or transaction is needed. For a local site, configure `relay.url` to a loopback relay and allow that site's exact origin; a static-only loopback preview checks its own `ledger/threads` route, never the production reader. Optionally set `CANOPY_LEDGER_CHECKPOINT` to a file **outside the web root on a persistent volume**. Without it, a restart begins with a fresh bounded sample. There is no public RPC fallback.

On an existing Render service, `sync: false` in the [blueprint](render.yaml) does not insert a secret. Set or confirm the Alchemy app key in that service's private Environment settings; **never put a wallet signing key there**. Check `/ledger/threads` after deploying: `404` means the route is absent, `503` means receipts are unavailable, and `200` with `status:"observed"` **and fresh Base coverage** is the activation check. No payment or mint is needed to test it.

- `GET /ledger/threads` on the configured relay takes **no parameters**. HTTP 200 returns `{format:"canopy-ledger-threads", version:1, chainId:8453, status:"observed", checkedAt, scope, epoch, coverage, events}`. `coverage` includes `from`, `through`, `blockHash`, `blockTime`, `confirmations`, dated `samples`, `retainedLimit`, `gap` and `truncated`. HTTP 503 means **unknown**; `/health` being up does not mean receipts were observed.
- The reader checks the signed public index, then polls roughly every 30 seconds while the service is running. It scans up to 1,000 recent blocks per pass, in 100-block queries, with safe subdivision when a provider rejects a range, and three confirmations (including the event block). A catch-up beyond that bounded window remains marked as a gap. It also checks the [documented pinner sample at block 55642373](https://github.com/TheJollyLaMa/DecentBusking/blob/6f32659beba992c492f6772fac475dd83fec11a3/docs/deployments/2026-11-10-within-pilot-funding.json). It retains at most 512 events. Sleep, outages and retention can leave gaps; this is not a lifetime payment history.
- A stored locator or discovery log alone is not a receipt. The relay matches the emitter, topics, data, transaction, log index and canonical block against a successful receipt, and rechecks the head after reading. A restart rechecks retained locators. First observation, recovery, changed scope, missed windows and reorgs do not replay historical payments as new.
- In Whole Canopy, `CanopyWeave.currentGraph()` returns a copy of the composed `{projects, associations}` before display filters. Shared resource IDs are `github-repo:owner/name` and `evm-contract:8453:address` (lowercase). `repository-link`, `repository-reference` and `contract-link` carry their sources; `ledger-payout` and `ledger-permission` carry individual receipts in `evidence[]`. A receipt's identity includes chain, emitter, transaction hash and log index. `projectId` appears on classified evidence only when attributable. `CanopyLedgerThreads.snapshot()` returns the current observed relay feed, or `null` when unobserved. The local map can include explicitly labeled drafts; it is **not** the public relay index.

Network-free checks: `npm ci --prefix relay` then `node --test test/ledger-threads.test.js test/office-projects.test.mjs test/repository-activity.test.js`. With the loopback preview open, `PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node test/browser/ledger-threads.mjs` rehearses two purposes paid to one non-GitHub creator, live versus historical lights, and reader outages using fixture receipts only.

### Setup checklist (maintainer)

- Add the `PINATA_JWT` Actions secret with public upload permission. **Publish Decent Creator** uses it for onboarding; **Pin Canopy Data to IPFS** publishes the whole dataset. Include creator index, archive manifest and reward settings in backups. The Pinner Canopy reads the manifest from **Refresh Canopy pin manifest**.
- Deploy the relay ([In-app requests and the relay](#in-app-requests-and-the-relay)).
- Set **Settings → Pages → Source → GitHub Actions**. [`publish-site.yml`](.github/workflows/publish-site.yml) deploys `main` on pushes and after creator/reward/backup workflows; bot commits otherwise do not trigger regular push deployments.
- Fund and activate the shared router's `decentcanopy-repo-dev` allocation with **Base USDC**, approve that asset and recipients, and grant the settlement wallet the necessary router role. Configuring rewards does not fund the router.

## Data Layer API

The `GTPData` module exposes:

```javascript
// Load data
GTPData.load(basePath)

// Selectors
GTPData.getProjects()
GTPData.getAssociations()
GTPData.getActivity()
GTPData.getProjectById(id)
GTPData.getNeighborIds(id)  // Find related projects via associations
GTPData.buildAdjacency()    // Build full graph
GTPData.getMetrics(projects)  // Aggregate metrics
GTPData.getFilterOptions()  // Available tracks, statuses, locations, and entity kinds
GTPData.filterProjects(state)  // Apply filters

// Filter state
GTPData.getFilterState()  // Returns a snapshot copy { track, status, search }
GTPData.filterState  // { track, status, search } — legacy direct reference (read-only intent)
GTPData.setFilter(key, value)
GTPData.onFilterChange(callback)
```

## Core Principle

> If a feature increases engagement but decreases agency, don't build it.
> If a feature decreases engagement but increases agency, seriously consider building it.

DecentCanopy prioritizes stewardship visibility and cross-project coordination over engagement metrics.

## Contributor Payroll

New contributors: open **About → Build the canopy with us → File an Issue**. It opens the [`contributor-request.yml`](.github/ISSUE_TEMPLATE/contributor-request.yml) template (GitHub username, wallet, what you want to help with, links) so the owner can whitelist you in `contributor-accounts.json`. Then pitch ideas or pick up bounty issues.

Merged pull requests can queue new rewards from linked issues labeled `bounty: <amount> USDC`. Duplicate labels for the same token are rejected. Optional `idea-credit: @username` splits each bounty 80/20; amounts beyond ledger precision are rejected, not rounded. Testing uses `test-bounty: <amount> USDC`, `/test-complete`, and owner-only `/test-approved`. Legacy asset configuration remains only for historical ledger compatibility and settlement.

Only registered wallets can receive entries: bounty, idea, and testing roles use `contributor-accounts.json`; `airdrop` entries must pay the verified Artizen wallet recorded for that claim in `data/community-creators.json`; and `pinner` entries must pay an approved wallet in `data/community-pinners.json`. GitHub Actions add entries to `payroll-queue.json` and accrue per-token account totals. Token addresses, decimals, the shared Base router, and the configured `decentcanopy-repo-dev` fund slug are in `payroll-assets.json`.

Connect the registered repository-owner wallet in the header; click the **three trees** (or the owner-only **💸 Payroll** shortcut) and expand **Payroll**. The icon's activation is only a UI gate; the router role and owner checks below are the real authorization. The panel checks Base, the router's `PAYROLL_ROLE`, fund status/balance, token approval, contributor identity, and on-chain work-reference replay protection before offering a payout. If a recipient has not yet been approved on the shared router, the panel can add them only when the connected wallet also has `CONTRIBUTOR_ADMIN_ROLE`; it never revokes or changes other repositories' contributor approvals.

The `decentcanopy-repo-dev` fund must be created, active, and funded on the existing shared router before payouts can succeed; supported assets must also be router-approved. The repository configuration does not deploy a router or create/fund this allocation. After the panel confirms a `payout()` transaction on Base, run the owner-only **Settle Payroll** GitHub Actions workflow with the exact contributor, issue, role, currency, and confirmed transaction hash. That workflow moves only the matching entry to settled and commits the ledger update to `main`; it does not send the payment itself. Do not run it before the on-chain transaction is confirmed.

The header's animated forest and critters remain. Its text opens About with the independent-creator mission, archive provenance, public-data consent, wiki, open-source contribution links and community pinning; the separate tree control opens only the admin workspace.

Validate locally with:

```sh
node --test
node scripts/validatePayrollQueue.js
```

## Next Steps

- Contract adapter for reading project registry and treasury data on-chain
- Multi-network support (Ethereum, Optimism, Base, others)
- Live data integration from public ledgers
- Cross-repository project discovery
- Quadratic funding and governance primitives

## Known Limitations / Assumptions

- **App mode is a scaffold.** `GTPAppDataAdapter` and `GTPContractAdapter` return placeholder results until real contract addresses are configured in `scripts/config.js` and a wallet provider is present.
- **No build step.** Scripts are loaded as plain `<script>` tags in order. There is no bundler or tree-shaking; all global variables (`GTPConfig`, `GTPData`, etc.) are intentional.
- **CORS on file://**: `fetch()` calls to local JSON fail when opening `index.html` directly from the filesystem. Use a local HTTP server (`npx serve .`).
- **Data views have separate source scope.** `/` and `/?canopy=creators` show the same independent-creator map without historical archive blips; `/?canopy=artizen` isolates the frozen archive. Explicit historical references can still enrich a creator's card without adding archive nodes. Historical remote artwork/links may become unavailable.

## Attribution

DecentCanopy is an extraction of the DeCentCanopy sub-system originally developed as part of **[TheJollyLaMa/TheGreenTeaParty](https://github.com/TheJollyLaMa/TheGreenTeaParty)**.

Files faithfully extracted from that project (commit `310c4cc`):

| File | Origin |
|------|--------|
| `scripts/spiral.js` | `TheGreenTeaParty/scripts/spiral.js` v0.33 |
| `scripts/data-layer.js` | `TheGreenTeaParty/scripts/data-layer.js` |
| `scripts/contract-adapter.js` | `TheGreenTeaParty/scripts/contract-adapter.js` |
| `scripts/config.js` | `TheGreenTeaParty/scripts/config.js` |
| `scripts/mode-router.js` | `TheGreenTeaParty/scripts/mode-router.js` |
| `scripts/network.js` | `TheGreenTeaParty/scripts/network.js` |
| `scripts/data-adapter/*` | `TheGreenTeaParty/scripts/data-adapter/*` |
| `styles/spiral.css` | `TheGreenTeaParty/styles/spiral.css` |
| `data/*.json` | `TheGreenTeaParty/data/*.json` |

## License

Code: [Apache-2.0](LICENSE) · Art and docs: [CC BY 4.0](LICENSES/CC-BY-4.0.txt) · Please keep the [NOTICE](NOTICE) and give The Jolly LaMa / A Decent Agency a head nod when you reuse this work.
Support the work with a [Supporter DNFT](https://thejollylama.github.io/DecentMarket/).

## Supporter DNFT coins (Base + Optimism)

The manual-only **Send approved Canopy invitation once** workflow sends the
approved v0.1.0 map/support invitation with the official token front PNG attached.
It reuses pinned Head protocol `599241344849af1921f6a9a59431f4b2f300d417` for
on-chain verification and durable delivery markers, with the same concurrency
group as the generic notifier. It does not enable scheduled announcements.
Existing sent markers skip delivery; pending markers block ambiguous retries.
The webhook remains an Actions secret, never a browser credential.
Independent community release integration is tracked in
[Market #72](https://github.com/TheJollyLaMa/DecentMarket/issues/72), building on
creator authorization #47 rather than duplicating the minter in Canopy.

**About → DecentCanopy editions** has only Canopy's matching editions in a searchable one-edition rolodex,
not an all-at-once token wall. Previous/Next, left/right arrow keys on the stage,
horizontal trackpad scrolling and touch swipes browse it. Search matches project,
description, metadata type/category, chain, version and `available`/`legacy`.
Matched official release dates (or declared metadata release dates) order newest
first; undated editions follow with no invented date or cross-chain token-ID
chronology. Scan timestamps never determine release age.
Share [Canopy's editions directly](https://thejollylama.github.io/DecentCanopy/?supporters=1)
to open About at the rolodex without overlaying the first-visit tour. The
[beginner tour link](https://thejollylama.github.io/DecentCanopy/?tour=1)
explicitly reopens the five-step tour, including for returning visitors.

About uses one live-inventory **DecentCanopy editions** section. The duplicate
static token-79 checkout and repeated support copy have been removed. The
inventory card retains its current-listing **Support on DecentMarket** link and the buyer's live purchase checks;
opening About does not request a wallet. No token or payment is required to participate.

For **all A Decent Series Supporters**, use
[Market's Supporter DNFT Star, Canopy selected](https://thejollylama.github.io/DecentMarket/?supporters=1&chainId=8453&nftContract=0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B&tokenId=79).
The selected purchase card opens above the series catalog; closing it reveals the
other observed Base offerings. Unavailable reads are not successful listings.

Historical reuse decision: About originally needed in-place checkout without changing the existing raw
injected-wallet/ethers UMD header. Adapted Planning Office
`js/supporter-checkout.js` at `940859b` (Apache-2.0), retaining explicit consent,
exact allowance, context guards and receipt/event checks rather than importing its
ES-module wallet session/progress-feed dependencies. Added exact frozen-URI checking.
Model tests exercise approvals, rejected consent, changed price/account, failed
receipts and event mismatch; the panel browser verifier covers About's scope,
inline consent, narrow layouts and themed links. Matching sidepanel rolodexes and
held-edition reads remain separate.

Project, repository, and creator detail sidepanels use the same rolodex for
their matching editions only. A blue/yellow/green glow, slow coin swivel and
sparkles distinguish the editions; reduced-motion preferences keep static glow.
Click/tap the summary (or use the keyboard) to expand its supply/minted count,
last-observed price/stock, creator wallet, chain, contract/token ID, metadata claims,
and DecentMarket / explorer links. Missing/broken artwork falls back to initials.
The current external checkout supports the deployed Base NFT's 10/100-USDC
listings only. Links carry the actual observed `priceUSDC` (including Busking's
100-USDC edition), which checkout rechecks. Historical Optimism editions and
unsupported currencies/collections remain discoverable with explicit no-checkout
states, not misleading buy links.
These are cached public-ledger observations, **not ownership verification or a live
price quote**. Creator matches use the contract's `creatorOf`, not token ownership
or inferred GitHub repository ownership. A project panel never inherits every
Supporter DNFT belonging to its steward.

Fresh creator listings do not wait for the scheduled Supporter snapshot to show
their collectible front. When indexed artwork is missing, the shared sale
inventory reads the exact Base collection/token URI verified with the listing,
using public IPFS gateways and Canopy's existing bounded `fetchJSON` reader.
This feeds the project offer, creator shelf and map orbit together; it never
substitutes the project's portrait for token artwork. Gateway/metadata failures
leave artwork explicitly unavailable and do not manufacture a successful image
or extend the offer's chain-verification lifetime.

### Owned editions and Jolly's Planning Office

**Why are these trees connected?** In Whole Canopy, open either published creator's **Connections to other creators**. Each path names its evidence and opens the intermediate blips. Shared links, checked purchases, observed holdings and project-attributed payouts are separate reasons. The [map guide](wiki/Creators-and-Archive.md#why-two-creator-trees-connect) explains the scope, freshness and unknown states.

On a public creator panel, current holdings are read automatically for the **profile
signer**, not the connected viewer. Created, held and traded editions are distinct.
On project/repository panels the separate held-editions view still reads the connected viewer's wallet, filtered to that project. **Check / refresh
holdings** requests read-only ERC-1155 `balanceOfBatch` calls on the configured
Base/Optimism RPCs (up to 64 IDs per batch), pins reads to a block and verifies the
network. It never requests a signature, wallet switch, allowance or payment.
Quantities, block numbers, wallet and timestamp are shown. Holdings include
gifts/transfers and creator-retained units; they are **not purchase history**.
No wallet balance is inferred from escrow stock or `creatorOf`. Refresh after a
purchase/transfer. Account changes clear prior results; late responses cannot
replace a newer wallet's view. Failed contract groups remain explicitly unknown,
not zero, while successful groups remain visible. Discovery covers only the
known contract/escrow inventory: a complete zero read is not proof of no other
Supporter holdings, especially when registry/metadata discovery is incomplete.
Public RPC operators can observe these explicit wallet queries; results are not
stored in the creator record or published as a new snapshot.

All published creators have the same public searchable signed-project list. Only
the signer can edit those projects or start their next series. Jolly's panel
also links to the [Planning Office](https://a-decent-agency.github.io/); the tile previews
the public construction flight (The Jolly LaMa / A Decent Agency, Apache-2.0).
Jolly's searchable list also shows the A Decent Agency planning umbrella, its
projects, and explicitly labeled external references. It reads the Office's
public [board export](https://a-decent-agency.github.io/data/project.json),
[repository recall](https://a-decent-agency.github.io/data/project-recall.json)
and [progress](https://a-decent-agency.github.io/data/progress.json), not its
private board or device-local plans. A dated bundled copy covers network failure.
These annotations do not authorize a mint or modify any signature. The frozen
Artizen archive remains separate. Zoom in for project names or hover a blip.
The Secret Pyramid identifies A Decent Agency, not its member projects.

In the project panel, the creator can edit the project portrait and banner, or
choose **Mint a new Supporter series**. First and later series use the same
Canopy cards: design the collectible, choose how many to keep or list, then
review and save the edition. Mint, Market approval and listing
are separate Base wallet confirmations. A verified mint unlocks the canopy
entrance without waiting for a listing. **About → Map key & display settings**
contains the heat/motion settings; there is no second activity drawer.
See [Creators and the frozen archive](wiki/Creators-and-Archive.md) for the profile
art, account controls and project workflow.

`data/supporter-dnfts.json` is a version-1 snapshot with `tokens`, `byProject`
(normalized `owner/repo`), `byCreator` (wallet, or self-declared `github:login` when
known), and per-chain read status. The registry/escrow addresses come from
DecentMarket's deployed Optimism and Base contracts. No wallet is required.

To refresh locally (Node 22+; ethers v6 reuses the existing relay dependency):

```sh
npm ci --prefix relay --omit=dev
node scripts/build-supporter-dnfts.mjs
node --test test/supporter-dnfts.test.js
```

The **Refresh Supporter DNFTs** scheduled/dispatch workflow refreshes every six
hours. Its successful completion lets the existing Pages workflow publish the
committed snapshot; IPFS site packaging includes it, and the daily data backup
pins it too. Optional `SUPPORTER_RPC_10` / `SUPPORTER_RPC_8453` environment variables
accept comma-separated RPC endpoints. Public RPCs/gateways can throttle or fail;
chain errors retain prior observations, token errors retain prior matching tokens,
and unavailable metadata can fall back to an explicitly labeled on-chain Supporter
listing note (with real counters/stock and an initials coin),
and the UI explicitly labels incomplete/stale snapshots. An empty unavailable
snapshot is not evidence that no Supporter DNFTs exist. Registries/listings are
bounded at 10,000 entries to avoid unbounded scheduled jobs.

Matching prefers metadata `properties.repo` (GitHub URL), then
`properties.project`, then whole-word project names in legacy names/descriptions.
The project alias catalog comes from the existing agency map, project details,
and creator repository declarations / GitHub Pages project URLs. A token must
reference “Supporter” in its metadata or listing note; achievement tokens are
excluded. This accommodates S11 releases (1,000 editions, $10 USDC on Base, 10%
royalty; repo, version/tag, commit, code archive CID, license metadata) without
inventing those values when they are not present on-chain. Unknown explicit repos
remain discoverable; unmatched tokens are still indexed by their creator wallet.

Releases prepared with the DecentHead ENS deployment gate also carry
`properties.site_cid` (the exact-commit site pinned at preparation) and
`properties.ens_name`. Coin details then link the pinned release site and its
`.eth.limo` name. Malformed values are dropped. The ENS name may serve an earlier
version until its owner signs; the release's `supporter-ens-deployed.json` asset
records when it switched.

**Market limitation:** DecentMarket currently has no listing deep-link router.
Support links carry `chainId`, `nftContract`, `tokenId`, and `listingId` as query
context but open the market view; select the displayed chain and listing/token ID
there. Canopy does not initiate a transaction. A future DecentMarket change can
consume this context without changing the snapshot or Canopy links.

Initial ledger capture (2026-10-21): **Optimism: BigNuten 3 token IDs,
DecentHead 2, DecentBusking 1** (including BigNuten v2.0.0 token ID 5).
Base: 70 achievement token IDs, no escrow listings or Supporter tokens observed.
IPFS metadata was unavailable on the attempted public gateways: the six observed
Supporter entries use on-chain listing-note names and initials artwork. Fifteen
other Optimism IDs could not be classified (one further ID is an achievement); coverage is explicitly partial, not a
claim that these six are every existing Supporter DNFT.


## Link previews

Public entry pages include static Open Graph and Twitter large-image metadata,
with an absolute HTTPS image URL. The 1200 x 630 JPEG at
`assets/social-preview.jpg` previews this public website without a connected wallet.
Keep the image in the deployed artifact when changing the build. After updating
it, check the raw HTML and image response as a crawler; Discord and other services
may cache earlier previews. ENS/IPFS snapshots need a separate site publication;
metadata alone does not update an existing immutable snapshot.
