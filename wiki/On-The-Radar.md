# On The Radar

[Explore the map](https://thejollylama.github.io/DecentCanopy/?canopy=radar) · [Creators](Creators-and-Archive.md)

Choose **Map → On The Radar**. Select a blip or use **Explore discoveries**. Giveth is a place to find funding and meet creators. Its donation contract is separate from the projects it serves. A **?** is a recipient we can't name yet, not a warning. A listing is not an endorsement.

## Bring a project or a connection

- **Your Giveth project:** use the project card or paste its public link in **Start a project**. For an existing Canopy project, paste the link in **Edit project**. Review and sign as usual. No extra account, write to Giveth or transfer of ownership is involved.
- **Another project or organization:** use **+ Add** with its public HTTPS link. Choose **Spotted** to share a lead without claiming involvement. Code, introductions, support and participation are distinct connections. The public suggestion is part of your signed creator journey.
- **For You:** connected published creators can check a possible match, suggest another link, keep it private on this browser or sign to share. Viewing or dismissing never publishes. The signature publishes a new version of your existing public profile, not an endorsement by the other party. IPFS copies can persist.
- **Community history:** open an organization to share a dated opportunity, welcoming experience, change, concern or follow-up. Include a public source where possible. Describe what happened, not guesses about motives. Reports are signed accounts, not independent findings. The latest public profiles supply the timeline; editing or removing a journey entry can change it. A follow-up can sit alongside an earlier concern. There is no permanent safety score.

## What updates

On map load, Canopy reads the listed project's stable ID, title, summary, artwork, link and Base receiving address from [Giveth](https://giveth.io/). Round parameters are not identities. A project-scoped signed journey link records the original field fingerprints. The map and project cards follow refreshed values only for unchanged fields; editing a field in Canopy takes priority. The signature, project key, payout address and mint permissions never change on refresh. Remove the link in **My creator → Journey** and publish to disconnect.

Inactive or unlisted projects drop out of the discovery list. If the service is unavailable, the map marks the lookup unavailable and keeps the signed Canopy version. The initial public examples are [Digital Street Musician](https://giveth.io/project/digital-street-musician-doing-free-live-concerts) and [Huottoja University](https://giveth.io/project/huottoja-university-of-ancestral-knowledge). A public listing with a unique matching Base receiving address can identify a mystery. A creator's personal address is not a substitute.

## What the scanner can and cannot see

The hourly [workflow](../.github/workflows/radar.yml) checks the latest 36,000 finalized Base blocks against signing wallets in the verified public creator index. It does **not** crawl every token transfer, score participants or assume all wallets behind one name are equivalent.

| Source | Qualifying evidence |
| --- | --- |
| [Giveth handler](https://basescan.org/address/0x7a5d2a00a25b95fd8739bc52cd79f8f971c37ca1) | A successful canonical receipt pairs a watched sender's Base USDC transfer with the adjacent [DonationMade](https://github.com/Giveth/donation-handler-foundry/blob/main/src/contracts/DonationHandler.sol) for that recipient, asset and amount. The [platform's own recipient](https://giveth.io/project/the-giveth-community-of-makers) is not counted as another project. |
| [Gitcoin Allo](https://github.com/allo-protocol/allo-v2/blob/d262e7e16cd73d05c81e5a283e5ebbc4c1ea720b/scripts/deployments/allo.deployment.json) | A direct `fundPool` call from a watched wallet and matching `PoolFunded` event on the Base proxy. This is funding infrastructure, not proof of a Gitcoin grant or recipient endorsement. |
| [Nouns Builder](https://github.com/BuilderOSS/nouns-protocol/blob/bba8f2f6faf9edb18364e5830d834a6eccc67940/addresses/8453.json) | A positive-weight [vote](https://github.com/BuilderOSS/nouns-protocol/blob/bba8f2f6faf9edb18364e5830d834a6eccc67940/src/governance/governor/IGovernor.sol) by a watched wallet. The Base manager must identify that governor for its token at the event block. Token names are not proof of identity or trustworthiness. |

The [snapshot](../data/radar.json) retains public organization details, a check date and unresolved recipient fingerprints. No donor list, private match feed, vote choice, receipt hash, individual amount or per-event time is published by the scanner. The chain is public; people can independently correlate records. A recipient fingerprint is for deduplication, not encryption.

For You uses browser-side public RPC reads, including a bounded lookback of up to one million blocks for the connected creator and known Giveth recipients. RPC services can see the filters. Scans may miss older activity, delayed runs, new or unsupported contracts, relayed funding calls or events outside the window. A failed scheduled run leaves the previous snapshot intact. Missing history does not mean no activity.

For detected DAO and Allo treasuries, compare two adjacent 18,000-block windows of outgoing Base USDC. The largest destination share is the amount to that address divided by total outflow in that window. A distributor, exchange, bridge or multisig may represent many people. The comparison excludes other assets, self-transfers and burns. Follow the explorer link for the underlying public accounts; a concentration figure cannot explain intent.
