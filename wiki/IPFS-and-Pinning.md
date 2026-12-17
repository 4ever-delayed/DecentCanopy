# IPFS & community pinning

[Wiki home](Home.md) · [Admin playbook](Admin-Playbook.md)

## Three kinds of records

- **Creator records and artwork:** choosing and uploading a portrait, project cover or banner in the editor puts the image on public IPFS after a free upload signature. **Sign & publish** then attaches its URL to the signed profile and project in the discovery index. The publication workflow pins the signed envelope. The next successful manifest refresh picks up the referenced image CIDs for community pinners; an unpublished draft or an ordinary HTTPS link without an IPFS reference does not add a file this way.
- **Supporter editions:** **Save & continue** first tries IPFS Desktop on a browser that has enrolled or pinned the Canopy there. It requires a confirmed recursive pin. Otherwise the creator authorizes Canopy's relay to put that exact edition file on public IPFS. Neither path accepts a save until the browser reads matching public bytes. Saving pins the **edition details**, not arbitrary artwork URLs. Unminted drafts are not assigned to community nodes: after mint, a successful registry/manifest refresh makes the edition CID and discoverable IPFS media available to other pinners. A listed CID is not proof every node already has it.
- **The whole site:** [Pin Canopy Site to IPFS](../.github/workflows/pin-site-ipfs.yml) pins the website as one folder after each Pages publish. Open `https://<cid>.ipfs.inbrowser.link/` using the CID in [ipfs-site.json](../ipfs-site.json) or 🌐 on the Pinner Canopy hub card. Use a subdomain gateway so wallets and publishing work. The archive, bundled signed creators and Rabbit Hole (`/rabbit-hole/`) work from that copy; the relay, newest index, Pinata, PeerJS and RPCs are still servers. See [the README](../README.md#the-whole-canopy-on-ipfs).
- **Agency project content:** [Pin Agency Project CIDs](../.github/workflows/pin-agency-cids.yml) uses the same community secret for other Agency projects. Give it a static-site repository and ref to upload that site as one folder straight from GitHub (no personal node needs to stay online), and/or existing CIDs to pin by hash. Results, including the source commit, are recorded in `data/agency-pins.json`. Pin first, then point an ENS `contenthash` at the recorded CID; only a `pinned` row means Pinata confirmed it holds the content.
- **Canopy backup:** [Pin Canopy Data to IPFS](../.github/workflows/pin-ipfs-backup.yml) packages the public dataset, creator index, archive manifest and reward settings. The header IPFS orb shows its status (pinned / not pinned); 💾 on the Pinner Canopy hub card opens it.
- **Canopy pin manifest:** [Refresh Canopy pin manifest](../.github/workflows/canopy-pin-manifest.yml) rebuilds [canopy-pin-manifest.json](../data/canopy-pin-manifest.json) every six hours. It merges every CID Canopy holds: site and data backups, Agency pins, ENS sites/avatars/banners, signed creator records and media, and Base Supporter DNFT metadata/artwork/media from the v0.2 collection (shown under DecentMarket, which mints and lists them). Each CID is listed once with its kinds, apps, projects and sources. CIDs another live [pinning branch](#pinning-branches) already rewards, such as DecentBusking's music, are left out so no CID is paid by two programs; the manifest's `branches` summary records their counts and overlap instead. If a branch or the Base RPC is unavailable, the previous split and entries are kept. The Canopy pinner network on the Busking worker reads this file from GitHub and probes random entries. It is kept out of the published site because it records the site's own CID. It is a list to pin recursively, not a guarantee that anyone holds them.

The original frozen Artizen archive is preserved unchanged. A separate [all-seasons capture](../data/artizen-comprehensive-capture.json) records the public catalog and Season 0–7 financial tables, retrieval dates, source hashes and coverage gaps. Compressed original responses live in [source captures](../data/artizen-source-captures/) and are included in the whole-site IPFS snapshot; the JSON data backup includes the parsed comprehensive capture and earlier Season 7 capture. Empty tables and absent rows are not zero balances. This preserves the returned public evidence, not a guarantee that upstream Artizen records are complete or current.

The October 10 capture contains 3,251 distinct projects, including all 3,116 frozen catalog projects and curated/supplemental projects. 1,823 have at least one financial row; 1,428 have none. Returned financial rows by season: 0–3: zero rows, 4: 89, 5: 95, 6: 1,025, 7: 1,212. The public catalog is still dated September 7 and contains 250 funds and 9,547 relationships. These counts describe the available sources, not certified completeness of Artizen’s underlying records.

The community `PINATA_JWT` belongs in GitHub Actions secrets. It is never committed or supplied to the browser. A CID identifies content; it does not guarantee someone will keep serving it.

### ENS publication and site snapshots

[The published ENS readback](../data/ens-publication.json) records the December 7,
2026 UTC publication, not a live ENS index. Project panels, creator project cards,
map blips and the Supporter tree reuse its approved artwork previews. The creator
panel also links the published subnames. Explicit new signed project artwork still
takes priority; signed profiles and immutable token metadata are not rewritten.
The existing manifest builder includes the published original site/art CIDs in
addition to historical deployment evidence, without changing the Busking split.

Use [ENS Explorer's subnames view](https://explorer.ens.domains/decentagency.eth/subnames)
for the tree, and a name's `/records` page for v1 record management. The newer ENS
App profile is not the tree or the v1 editor; upgrading a name is not necessary
just to access those controls.

The Pages website URL and ENS contenthash are separate records. A new Pages
deployment does not change ENS. A pinned site CID fixes all bundled bytes,
including `data/repository-activity.json`, at that build's date. Republishing
activity produces a new snapshot; the old CID never updates itself. Pages can
show the newer build while ENS deliberately retains a protected older build.
Updating ENS to a newer build requires a separate owner signature.

This freshness limit is not a pause in pinning rewards. Enrollment, node approval,
availability checks and campaign settlement remain on the existing worker and Base
contracts, not inside the bundled activity JSON. No additional Render service is
needed to preserve those live functions. A future live activity feed could improve
freshness, but must retain its timestamps and an explicit unavailable state.

Pinning the site recursively holds its bundled files; it does not automatically
pin separate CIDs mentioned inside JSON. Rewarded nodes must keep the current
manifest's roots pinned, remain reachable and meet the campaign's checks. Pinata
holding a root does not prove an individual pinner holds it. Stage and verify new
roots on participating nodes before expanding a live manifest; never remove
existing pins or reset enrollments during an artwork/website refresh. Browser-local
drafts, preferences and Kubo origin permission are separate on Pages and an ENS
gateway; continuing on Pages preserves the existing browser context.

## Verify or recover the backup

1. Open the 📡 Pinner Canopy (the header IPFS orb) and choose 🧰 on the 🌳 hub card. To pin every Canopy record and earn, stay in the [Pinner Canopy](#canopy-pinner-network) instead.
2. **✓ Verify backup** retrieves the latest published manifest through the public gateway and compares the returned byte length and SHA-256, then checks the backup format/version and complete public file list. The limit is 20 MiB. Failures and wrong bytes are errors, not successful pins. No wallet or key is needed.
3. To keep a public copy, tick the consent box and choose **📌 Verify & pin in IPFS Desktop**. Verification happens before the pin request and again afterwards, read back from your own node. A copy pinned here helps but earns nothing; earning nodes join the Pinner Canopy.
4. Manual fallback: copy the CID or `ipfs pin add <CID>` command and use Desktop/Kubo yourself. Signed creator exports can be independently pinned too.

Personal Pinata accounts are no longer offered: the goal is a community of nodes that hold the data and earn for it.

### Local Kubo setup

The browser talks only to `http://127.0.0.1:5001`. Start Kubo/IPFS Desktop with its API bound to loopback. Allow the exact Canopy origin in `API.HTTPHeaders.Access-Control-Allow-Origin` and POST in `API.HTTPHeaders.Access-Control-Allow-Methods`, then restart the daemon. For example, an origin is `https://thejollylama.github.io` (no repository path). The [pinner network setup](#canopy-pinner-network) shows the full block; DecentBusking uses the same origin, so one setup serves both. Preserve other deliberate origin entries; do not use `*` or expose the API publicly. Browser local-network permissions or HTTPS mixed-content rules may prevent direct access: the manual pin command remains available and errors are displayed.

### Public backup recovery

**Verify & download recovery JSON** retrieves and verifies the exact published backup and downloads those original bytes. It does not overwrite the live creator index, re-sign profiles, publish records, replace the frozen Artizen archive, or restore anything to browser storage. Recovery is a portable dataset for offline inspection or steward-controlled repository recovery. Individual signed creator imports retain their separate signature-verification flow.

Only the existing allowlisted public datasets are included. Unpublished creator drafts, wallet secrets and local preferences are excluded. The shared file list is used by both the backup publisher and browser validator. The browser's hash comparison trusts the repository's published manifest, not an independent signature or a live-chain audit.

New backups also include the public repository-activity snapshot. Earlier backups without
that newly added file remain recoverable; all original required datasets are still required.
The whole-site snapshot includes cached official Supporter artwork previews. Activity can
be regenerated from public sources and is not a credential or an independently verified
capability claim. See [build activity and freshness](Creators-and-Archive.md#public-build-activity-and-release-freshness).

The storage session and host capability interface are pinned, unmodified DecentHead v2.0.0 modules (`072a5206489d0e4a3f2576c56f8debb729d933c9`). Canopy supplies its own public-backup validation and UI; this does not replace its Header renderer or claim the full Header consumer migration milestone.

## Canopy pinner network

The header **IPFS orb** opens the 📡 **Pinner Canopy** directly (also in the right ankh menu and About; `?pinning=decentbusking` deep-links a branch). Every branch hangs from the trunk. The 🌳 hub is Canopy itself and shows how many CIDs it holds in total. Its card shows Canopy's own records (🌳) beside each app's share. Solid webs are what Canopy pinners hold: 🛍️ DecentMarket (Supporter DNFT metadata, art and media), Canopy's own creator records, ENS art and Agency sites. Dashed webs lead to branches with their own pinner programs, like 🎸 DecentBusking; dotted pink strands show CIDs a branch shares with a Canopy app (DBusk DNFT media listed on DecentMarket). Stars on the outer ring are community nodes, drawn from the Canopy and every live branch.

### Pinning branches

Each data-producing dapp runs its own community pinning program and fund. [pinning-branches.json](../data/pinning-branches.json) lists them:

| Branch | Program | Fund | Holds |
| --- | --- | --- | --- |
| 🌳 DecentCanopy | live, here | `dcanopy-pinners` | Canopy records, creators, Supporter DNFTs, DecentMarket and project sites |
| 🎸 DecentBusking | live, joined in DecentBusking | `dbusk-pinners` | music, albums and DBusk DNFTs |
| 🥜 BigNuten | planned | — | — |

The **📌 Pin & earn with** radios under the map choose a branch. 🌳 shows the Canopy steps below. A live branch shows its CIDs, nodes and pot and hands off to that dapp, because each keeps its own profile rules. Planned branches show 🌱 soon. A branch's `image` (an `assets/` image, such as BigNuten's avatar) replaces its emoji on the map and radio. Allies outside the Agency can be listed with `affiliation: "ally"`. One IPFS Desktop node can serve every branch; IPFS stores each CID once however many programs list it.

### Join the Canopy program

1. 🔗 Connect the wallet that should receive rewards.
2. 🌱 Publish a signed [Canopy creator record](Creators-and-Archive.md). Only published creators can enroll.
3. 🖥️ Run [IPFS Desktop](https://docs.ipfs.tech/install/ipfs-desktop/) and let this site reach it. In **Settings → IPFS Config**, keep your other entries and set:

   ```json
   "API": {
     "HTTPHeaders": {
       "Access-Control-Allow-Origin": ["https://thejollylama.github.io", "http://127.0.0.1:5001", "https://webui.ipfs.io"],
       "Access-Control-Allow-Methods": ["PUT", "POST", "GET"]
     }
   },
   ```

   Restart IPFS, and allow local-network access if the browser asks. Never add `"*"` or expose port 5001. The checker must reach your node from the internet; see DecentBusking's [reachability guide](https://github.com/TheJollyLaMa/DecentBusking/blob/main/wiki/Earn-by-Pinning.md#3-check-that-the-internet-can-reach-you).
4. 📌 **Pin the Canopy** pins every CID in the [Canopy pin manifest](#three-kinds-of-records) to your IPFS Desktop, six at a time. Small records go first; site builds, code archives and media go last. CIDs your node already has finish almost instantly. Some CIDs have no IPFS node advertising them yet, for example new uploads or data held only by a pinning service. When a CID is not found within 6 seconds, a copy is fetched from the Pinata gateway, then Filebase. Kubo checks the hash of every block in that copy, and whichever source finishes first wins. Large site builds can still take minutes. Failed CIDs are listed (🕳️); run again later. Once your node holds a CID, it advertises it, so the next pinner gets it from you.
5. ✍️ **Join** signs an enrollment and pins your private ownership marker. **Check my setup** asks the verifier to probe your node.
6. ⚸ A steward approves the node. Approvals and suspensions are owner-signed in the same dialog.

The shared verifier on the DecentBusking worker (`/api/canopy/pinners`) checks about hourly: the ownership marker plus random manifest CIDs, fetched directly from your peer. A **campaign day** is a full New York day with at least 20 checks and 90% passing. Active pinners join open pinner campaigns automatically.

Rewards come from Canopy campaigns paid from the `dcanopy-pinners` router fund. Rewards are in ETH for now, with USDC, Ommm and Supporter NFTs as options. Enrollment, a passing check or a qualifying day is not a payment. Paid rewards depend on a published campaign, a funded pot and settlement on Base. Probes show availability, not exclusive storage; sybil resistance is limited to the creator gate and steward approval.

### Fund Us

**⚸ ✨ Fund Us ✨ ⚸** (ankh menu, About, or the pot chip in the Pinner Canopy) shows each Canopy fund's live balances on the [settlement router](https://basescan.org/address/0x8ecca903e2a6Daa8CCbB933700e4F2C58C44A4B5):

| Fund | Pays for |
| --- | --- |
| 📌 `dcanopy-pinners` | Pinner campaign rewards |
| 🤝 `dcanopy-referral` | Referral rewards when a referred creator mints their own Supporter series |
| 🎉 `decentcanopy-promotionals` | Onboarding and other promotional campaigns |

Anyone can contribute ETH, USDC or Ommm on Base. The panel checks the network, fund, asset approval and balance, simulates the call, then journals the transaction hash until the router's `FundFunded` event proves it. An unresolved contribution blocks another send until **Check** resolves it. A contribution is a public, final transfer to the router fund, not a purchase or an investment.

### 🎁 Campaigns

**🎁 Campaigns · 📌 🤝** (creator ankh menu) lists live offers. Each card shows its gifts (Ξ ETH first, with optional 💵 USDC, 🕉️ Ommm and ✦ Supporter NFT), how many awards are left and when claims close. One ⓘ explains the steps and shows the frozen 📜 terms.

| Campaign | You do | Reward |
| --- | --- | --- |
| 📌 Pinner | Hold the Canopy on an approved node for the required full New York days | Paid from `dcanopy-pinners`; enrollment and claims are automatic, and you can claim manually if eligible |
| 🤝 Supporter referral | ✍️ Join, 🔗 share your invite link; your invitee joins through it, publishes, and ✦ mints their own Supporter series | Paid from `dcanopy-referral` once a steward reviews the mint |

An invite link (`?canopyReferral=<campaign>&ref=<name>.eth`, or `ref=<wallet>` when the referrer has no primary ENS name) is remembered for the browser session and shows who invited you. An ENS name is resolved when the link opens; check the wallet. Legacy offers only accept referred wallets new to **all** promotions. A split Canopy offer instead checks for a **first Canopy creator, project and mint**: a returning Busking participant can join under their recorded inviter before publishing. Referrer ETH, new creator ETH and the creator’s #79 gift are identified separately. An offer may restrict who can refer. A referrer previewing their own 🛸 card cannot submit it.

Opening a map does not replay a saved invitation. To preview your own card again, open your referral link. A connected newcomer can resume an eligible invitation on the plain homepage or find it in 🎁 Campaigns.

If you switched wallets before setting up your creator, reopen your invite. If your browser reconnects the old wallet, Canopy checks for an already connected wallet with your current linked address. Otherwise choose its extension on the invitation and select that account. Check the address and switch to Base if asked. You can also choose a wallet from the header and return to the homepage. For an open, unclaimed split referral, Canopy shows the original inviter again. Choose **That’s them** and sign once to join with the new wallet. The old signature and any rewards are not transferred. Opening a project or another direct link still takes you there.

For an open, usable invitation, the 🛸 card stays until the visitor joins with a referrer. The main ⓘ shows that offer's actual terms and rewards; the signed join accepts its terms version. If the offer is unavailable, closed or otherwise unusable, the visitor can close the card. After joining, the card shows the path to publish a creator and project, obtain steward approval, mint a Supporter series and submit the mint for review; the creator editor, campaign and optional Canopy tour are one tap away. Reopen the campaign from 🎁 Campaigns to continue the steps later.

**Stewards** open 🗓️ **Admin DCal**. Pinner offers retain **Fund & Activate**. For referrals use **Manage** on the live offer, or open a prospective offer with different prizes. Funding, publication and payouts are separate confirmations. See the [referral and settlement steps](Admin-Playbook.md#pinner-and-referral-campaigns).

The flows are ported from DecentBusking's promotions (see [NOTICE](../scripts/vendor/busking/NOTICE)) and run on the same promotions worker under the `decentcanopy` application.

### Where Supporter data lives

A Supporter DNFT's on-chain `uri()` points to IPFS metadata that names its artwork and media. DecentMarket mints and lists tokens; it does not store their data. Canopy refreshes [supporter-dnfts.json](../data/supporter-dnfts.json) every six hours and scans the DNFT registry. Every metadata, image and media CID enters the Canopy pin manifest under DecentMarket. Pinners holding the Canopy hold those copies too.

### Legacy $0.10 USDC program (removed)

The weekly gateway checks, the $0.10 USDC queue, the pinner GitHub form and the in-app pinner signup and review were removed. [community-pinners.json](../data/community-pinners.json) stays as the historical registry for settled pinner entries. Pinning rewards now come from 📌 pinner campaigns.

## Limits

### Proposed expanded profiles

The [expanded profile design](Expanded-Profiles.md) separates small signed discovery
records from larger, self-pinned public JSON sections. The chosen qualification
requires approved pinner status, a DecentData pass within eight days, and availability
checks of referenced profile content. **Design only:** no capacity allowance has
been chosen, no larger profiles are enabled, and reward amounts/caps are unchanged.
Pinning a backup does not automatically pin content referenced by CID inside it.

Gateway availability is not proof of independent storage or unique participants. A gateway that fetches on demand can appear to serve a pin it does not retain. Prefer a dedicated pinned-content gateway or Kubo `Gateway.NoFetch = true`; sybil resistance and cryptographic storage proofs are not implemented.

Backing up JSON does not preserve every remotely hosted image or historical website. Public profiles and older revisions may persist forever; pin only data that was intended for publication.
