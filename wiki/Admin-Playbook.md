# Admin playbook

[Wiki home](Home.md) · [Deployment](Deployment.md)

## Open your workspace

The three trees always remain in the title. They do nothing for visitors; only the wallet registered with `role: "owner"` in [contributor accounts](../contributor-accounts.json) activates their spin/sparkle and admin opener. The text still opens About. The owner-only Payroll toolbar button is another shortcut.

The current owner wallet is `0x807061DF657A7697c04045dA7d16D941861cAABc`. Connect it on **Base (8453)** to use the allocation controls. Expand only the section you need. Switching accounts or disconnecting closes the workspace. Reduced-motion users see a static active icon.

UI gating is not contract authorization. The shared router enforces its roles:

| Operation | Requirement |
| --- | --- |
| Create named allocation | Owner-wallet app gate + router `DEFAULT_ADMIN_ROLE` |
| Deposit USDC | Owner-wallet app gate; active fund, approved token, unpaused router, wallet USDC + Base ETH |
| Pay queued entry | Owner-wallet gate + router `PAYROLL_ROLE`, matching registered recipient and sufficient allocation balance |
| Approve recipient if needed | Router `CONTRIBUTOR_ADMIN_ROLE` |

The workspace intentionally does not offer global role grants, token allowlist changes or router pause controls. Those affect other repositories sharing the router.

### Marketing outlook

Open **Admin trees → Marketing outlook · the first 1,000**. This read-only planner works without a worker, wallet signature or analytics feed. Its one-year target is 1,000 creators each selling three complete 100-copy sets at 10 USDC, not 1,000 registrations. The response selector varies creator retention, sellout, partial demand, buyer conversion and annual purchases per unique buyer. Counts are scenario assumptions, not measured Canopy conversion rates.

The audience estimate includes first-sale purchases of unsuccessful projects, not just the 300,000 winning copies. It rounds required people up. Creators who do not reach three releases are modeled with one; “other sets” use an average fill, not a probability that each set sold out. Changing resale frequency changes the fee and holder-outcome chart, **not** the audience needed for first sales. No Agency mint gift or inventory sales are assumed.

The audience map adds behavioral personas and five candidate outreach regions. These are unvalidated hypotheses, not observed demographics or market sizing: marker sizes are equal, and the planner has no age, income, identity or location analytics. Compare small outreach cohorts using paid conversions, repeat support and completed trades; do not treat listings or wallet connections as demand.

## Allocations and deposits

Configured shared [router on BaseScan](https://basescan.org/address/0x8ecca903e2a6Daa8CCbB933700e4F2C58C44A4B5):
`0x8ecca903e2a6Daa8CCbB933700e4F2C58C44A4B5`.
Base reward assets: USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` (six decimals), native ETH, and shared Ommm v1 `0xD3244Ac3552e983bdf2b9DD5c0FE51410447b778` (18 decimals).

1. Expand **Fund allocations & reward deposits**.
2. Enter a lowercase slug (letters/numbers, single hyphens) and **Inspect allocation**. The ID is `keccak256(UTF-8 slug)`, equivalent to `ethers.id(slug)`. IDs are global on this shared router: inspect before using a name.
3. If missing, provide a public `https://` or `ipfs://` metadata URI and **Create inspected allocation**. Keep sensitive material out of metadata. Creation makes an active named balance; it does not deploy a contract.
4. Inspect again, choose USDC, ETH or Ommm, enter a positive amount at the asset's precision, and **Deposit selected asset**. ETH uses native Base currency; token deposits use their configured token contract.
5. Review the app confirmation and wallet requests. Token deposits request only the exact allowance needed, then recheck the wallet/network and fund before simulating and sending `fundToken`. ETH deposits use `fundNative` and do not request token approval. An asset must already be approved on the shared router.
6. Wait for confirmation and retain the BaseScan links. Inspect again to refresh the balance. Approval alone is not a deposit; if a later step fails, approval may remain. Review its transaction and allowance before retrying.

No direct token-transfer fallback or unlimited approval is used. An existing sufficient allowance is reused, not increased. Funds enter the named allocation, not the router's unallocated balance. This panel does not offer withdrawal or allocation transfers.

## First Project campaign rewards

Open the **admin trees → Payroll → Campaign payouts** for Canopy pinner,
Supporter-referral and First Project claims. Opening the workspace refreshes
the public claim state without asking for a signature. Purple badges lead from
the admin trees through Payroll to the claim needing attention. Campaign editors
remain above Payroll; repository-development rewards remain a separate subsection.

Review the evidence, enter a review note and confirm the participant check, then
**Approve**. Approval only reserves the reward: use **Pay** next, confirm any
recipient enablement and the Base payout, then settle each bonus or Supporter
gift. Pending transfers offer receipt reconciliation and an audited unsent-attempt
release; never send a second payment to clear a pending status. Existing approvals,
work references and transaction journals are reused, not recreated. Busking's
Payroll does not manage these campaigns, even though both apps share a worker.

Canopy's public and admin calendars also display DecentBusking campaigns as
read-only entries, labeled **DecentBusking**. Their links open the originating
app; participation, signatures and payouts stay there. The pinner map lists
open pinning campaigns from both apps. DecentBusking's own calendars remain
DecentBusking-only.

The primary First Project offer remains fixed at twelve reviewed awards of 5 USDC each (60 USDC total). Optional ETH/Ommm bonuses are per participant and reserve the amount multiplied by all twelve possible awards; deposit each asset's full budget into `decentcanopy-promotionals` before publication. Ommm rewards require shared Ommm v1 to be approved on the router. Optional Supporter gifts require twelve available ERC-1155 copies in the admin wallet before publication; delivery remains manual after review. Drafting a campaign neither funds nor publishes it.

### Reviewed reward settlement

In **Steward reviews & settlement**, each claim shows its ETH/Ommm bonuses and Supporter gifts separately from the 5 USDC base payment. The worker must approve the claim and record the awards first; an unavailable award is not a payment promise.

1. Connect the registered owner on Base and refresh the campaign. Review the participant's published project, mint and listing evidence.
2. Pay the base USDC reward and each approved bonus separately. Bonus payments use their own asset balance in `decentcanopy-promotionals`, never a converted USDC amount. Recipient enablement, if needed, is a separate confirmation.
3. **Send gift** transfers one existing ERC-1155 copy from admin inventory. It does not mint, grant creator privileges or use an escrow fallback.
4. Use each reward's **ⓘ receipt/recovery** controls if interrupted. Reconcile the actual Base transaction hash; do not resend or clear browser storage. Only the worker's receipt verification marks it paid/delivered after two confirmations. A verified reverted attempt can be retried after review.
5. Release a preparation only when no transaction hash is recorded locally or by the worker, wallet history confirms no broadcast, and you provide a review reason. A rejected wallet prompt is not an automatic release.

## Pinner and referral campaigns

Use 🗓️ **Admin DCal** to drop 📌 *Canopy pinners* (starts at New York midnight) or 🤝 *Supporter referrals* on a day. For pinners, **Fund & Activate** sets the award cap, qualifying days and gifts and covers any shortfall in `dcanopy-pinners`.

For an existing **Canopy referral**, select **Manage**. Its two prize rows say what the referrer earns and what the new creator earns. A fund deposit alone never changes these terms. Use **Payouts** to see claims and receipts; legacy offers stay on their original rules.

**Review expansion**, when available, only adds slots or extends deadlines. The worker preserves the accepted terms in the expansion history, keeps each recipient's rate, gift and attribution unchanged, and checks the increased commitments. An invite join is not a reserved payout slot.

1. To increase a per-person prize or add a creator gift, choose **New offer · change prizes**. Enter exact ETH amounts for **each** recipient, the number of referrals, the UTC mint window and the claim deadline. Optionally enter the wallets allowed to refer. To let two people invite others in the next campaign, put both on that new offer; each accepts its terms. Do not change old joins or move a claim from one offer to another.
2. The split offer promises one existing [DecentCanopy #79](https://basescan.org/token/0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B?a=79) **to the new creator**, not the referrer. **Check coverage** compares the precise ETH budget and steward-wallet gift inventory with other promises. Units in market custody are not wallet inventory. A price in dollars is not a fixed ETH award.
3. **Save draft** does not publish, fund or pay. If needed, **Top up fund** opens the separate `dcanopy-referral` contribution form. Then review the saved draft and **Sign · publish**. The worker checks coverage again. Until the worker advertises `supporterReferralSplit: canopy-supporter-referral-v2`, this new editor is preview-only. The older `supporterReferral` feature is **not** enough.
4. Share the **new offer’s link**. The invitee joins with their existing wallet and recorded inviter **before** publishing their first signed Canopy profile/project. They then obtain project approval and mint the project's first Supporter series on Base inside the window. A previous Busking promotion is allowed in the split offer, not in the legacy offer. Buying, receiving a gift, creating a local draft, or minting a later series does not substitute for the first mint. If verification is unavailable, wait; do not resubmit from another wallet.
5. Review the signed publication and the canonical project-bound mint. Settle **referrer ETH**, **new creator ETH**, and **new creator #79** separately under **Payouts**. Each has its own receipt and recovery state. “Paid” on the referrer award does not mark the creator paid or the NFT delivered. No payment is automatic.

**🪪 .eth name gifts (optional).** A new offer may tick **Also offer each #79 recipient a .eth name**, with a maximum price per name (default 0.01 ETH). This is locked once the offer is published, and the terms gain the gift sentence. Each #79 recipient then sees a card in their campaign. They can check a name (5+ characters, available, no premium, within the cap), pick it, or say **No thanks**. Declining is final. For a one-off gift on a published, paused or closed **referral** offer, use **Manage → 🪪 Gift a .eth name to**: choose a referrer (🔗) or newcomer (🌱), then either enter a name (it is approved at once) or leave it blank so they pick. There is no need to wait for the offer to end. Until the worker advertises `canopyEnsGift: canopy-ens-gift-v1`, the option is preview-only. Pinner offers do not take .eth gifts.

**Finishing a referral round:** **Close offer** permanently stops new joins and claims, but an existing recipient can still pick their name and the steward can register it. **Do not archive** while a recipient is choosing: archived campaigns no longer accept name choices. A successor offer can run with a different referrer list and slot count; the gift stays with the original campaign.

Under **Payroll → 🪪 .eth name gifts**:
- **Approve · register** (or **Register** / **Finish** for a gift already under way) registers the name on **Ethereum mainnet** from the steward wallet in one press, with no confirm dialog. ENS (now ENSv2) charges USDC, so it takes up to four Ethereum transactions, each labelled “Transaction k of N”: the commit; an ETH → USDC swap on Uniswap when the wallet holds too little USDC (at most 1% over the quote and never above the cap; unused ETH is refunded); an approval for exactly the price; then, about a minute after the commit, the registration. With the worker's `ensGiftProofs`, the plan rides on one free Base signature and the worker verifies each mined receipt on Ethereum itself, so the wallet stays on Ethereum until the name is delivered and then returns to Base. Keep the price (about 8 USDC a year, or its value in ETH) plus about 0.002 ETH for gas per name on mainnet in the steward wallet; the button checks that balance first and signs nothing when it is short.
- **Finish** only works in the browser that started the registration (it holds the registration secret). Elsewhere it says so and signs nothing while that commit is live on Ethereum. Once it expires (24 hours), was never sent, or was made for the retired ENSv1 controller, the same press replaces it with one signature and starts over; only the old commit's gas was spent.
- A tab older than the live .eth gift code reloads itself once before anything is signed and reopens the gifts with the form as typed; press again.
- **↻ Ask for another** sends a pick back with a reason.
- If a step was interrupted, open the ⓘ: paste the commit or register transaction hash to check its receipt, or reset an unsent or expired commit.

**🪪 .eth gifts outside a campaign.** Open the steward ankh → **🪪 .eth gifts** (or the admin workspace section of the same name). Enter their Base wallet or a `name.eth` that points to it, the max price (default 0.01 ETH) and an optional 💌 note. Leave the name blank and press **🎁 Gift** so they pick it in ✨ For You, or type the name and press **🎁 Gift & register**: one press gifts it and registers it on Ethereum (one free Base signature for the gift and its registration plan, then the Ethereum transactions). Before anything is signed it checks the steward's Ethereum balance and shows any top-up needed. Each wallet can hold one open direct gift. The rows below use the same **Approve · register**, **Finish**, **↻ Ask for another** and recovery steps as Payroll. **✕ Cancel gift** withdraws a gift until registration starts. Requires the worker's `canopyDirectEnsGift: canopy-direct-ens-gift-v1`.

**✨ For You.** Recipients find their gifts at the top of the right (creator) ankh menu. A new or changed gift glows the ankh, adds a count and shows a one-time **🎁 A gift is waiting for you ✨** ping. Opening For You marks it seen. The count stays until they pick a name or decline.

The gift card's **ⓘ** opens ENS homepage/dashboard links, two introductory videos and guidance on ownership, primary names and renewal. Videos load only when the information panel is opened; the second starts at 1:05. Each has a YouTube link if the embed is unavailable. Name-length and price checks still apply when choosing a name, without a technical limits line on the unopened card.

The recipient's wallet owns the name. Registration names their wallet as the owner, so there is nothing to transfer from `decentagency.eth`. ENSv2 registers it without an address record: at app.ens.domains they point it to their wallet, set it as their primary name and renew it (there is a 28-day grace period). Payouts stay on Base; mainnet is used only for this gift.

In the admin workspace's **📌 🤝 Pinner & referral campaigns** section, pause, close or archive offers, then review claims with their evidence (verified days, or the referred creator and their Supporter mint). Wallets do not prove unique people, so check that a referral is a genuinely new creator before approving. Payment follows the First Project steps above. Pinner bonuses use the worker's `pinner-bonus` awards. See [IPFS & community pinning](IPFS-and-Pinning.md#-campaigns) for the participant view.

Creator self-minting is separate from campaign rewards. The selected integration uses Market's CreatorSupporterMinter v0.1 sidecar with the existing Base DecentNFT v0.2 collection. The sidecar (`0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD`) and seller listings (`0x77a4D39E1926dB9870De6172aB8079c2CfA68946`) are deployed, verified on BaseScan and configured, and the sidecar holds the reviewed v0.2 grant. If either is redeployed or the configuration is changed, re-run Market's rollout `check` before enabling the flow, verify the sidecar's collection, its `DEFAULT_ADMIN_ROLE` on v0.2, and the listings contract's creator source. That collection role gives the sidecar collection-wide v0.2 authority, including abilities retained by other v0.2 admins; grant it only after the explicit trust-boundary review. A creator still needs separate steward authorization and project approval. This is not a public mint permission or proof of project ownership.

Deploy the compatible campaign worker before enabling campaign controls in the site, with its collection, sidecar and listings addresses matching `community-rewards.json` and Market. Keep campaign publication and transfers subject to explicit approval.

Canopy project Supporter cards use the sidecar for creator/project provenance and the v0.2 collection for balances and ERC-1155 listing custody. They require all three verified Base addresses, with `minter.collection()` and `listings.creatorSource(collection)` matching. A missing or mismatched deployment is unavailable, not an empty project or a successful listing check.

The First Project steward form and creator approval indicator check the configured Base v0.2 collection, minter and listings against the worker. Before each approval transaction Canopy checks the sidecar's collection role and pause state, listings provenance, Base USDC and the Studio's 10%/5% fee terms. If the deployment or reviewed publication changes between signatures, stop and review again: the first authorization can already be confirmed, but does not approve the project. Refresh the journey to recheck current approval; these checks never grant the collection role, mint a token or pay a claim.

Reuse: [settlement code](../scripts/first-project-settlement.mjs) adapts DecentBusking `js/promotions-ui.mjs` gift settlement and `js/supporter-payroll.mjs` direct delivery at commit `3252ee4`, using the existing vendored router payout helper. Canopy retains its own signing application, owner, fund, storage journal and repository metadata. Bonus work references retain the worker's shared gift namespace for receipt compatibility; the base reward retains its once-per-creator Canopy reference. No Busking radio/referral lifecycle or escrow management is imported. Creator-mint configuration follows the v0.2 sidecar integration in [DecentMarket draft PR #93](https://github.com/TheJollyLaMa/DecentMarket/pull/93); `community-rewards.json#firstProject` now carries the verified addresses. Campaign controls still depend on the matching worker setup.

**Routing is separate from creation.** Dev payroll uses `decentcanopy-repo-dev`. Pinner, referral and promotional campaigns pay from `dcanopy-pinners`, `dcanopy-referral` and `decentcanopy-promotionals`; anyone can top these up from **⚸ ✨ Fund Us ✨ ⚸**. Creating an allocation does not route queued payouts to it. Changing routing requires coordinated queue generation, validation, browser payout and settlement configuration/code. Do not change only a fund slug and assume old entries moved. Onboarding airdrops are retired; future incentives need an explicit new policy and implementation.

## Pay, then settle

1. Expand **Payroll**, refresh, and inspect the pending entry and configured allocation balance.
2. **Pay from fund** checks the owner, Base, router role, fund, asset, recipient and global work-reference replay guard.
3. Approve a recipient only when appropriate, then confirm the payout. The panel will not overwrite a different existing identity.
4. After Base confirmation, run [Settle Payroll](https://github.com/TheJollyLaMa/DecentCanopy/actions/workflows/settle-payroll.yml) with the exact contributor, issue reference, role, currency and **payout** transaction hash.
5. Verify the workflow succeeds and the entry moves from pending to settled. It records a verified payment; it does not send another one.

Never supply an approval or deposit hash to settlement. If payment confirmed but ledger update failed, recover with the same payout hash, not another payment. Historical `airdrop`/ART entries remain settleable; new joining rewards are disabled.

## Keep things running

- Approve or suspend pinner nodes in **📡 Pinner Canopy · approvals** with the owner wallet. Check each node's last probe and verified time first. The legacy $0.10 USDC weekly program was removed.
- Keep [Refresh Canopy pin manifest](https://github.com/TheJollyLaMa/DecentCanopy/actions/workflows/canopy-pin-manifest.yml) green; pinners and the verifier read its output. Watch the `dcanopy-pinners` and `dcanopy-referral` balances in **Fund Us**.
- Run IPFS backups, check the manifest's current CID, and maintain your independent copy.
- Review creator publication failures and Pages deployment status via **Operations & playbooks**.
- Keep the Artizen archive frozen. Do not infer or rewrite creators' payout experiences.
- Before pushing: `node --test` and `node scripts/validatePayrollQueue.js`.

See [pinning](IPFS-and-Pinning.md) for qualification limits and [deployment](Deployment.md) for secrets. No allocations or deposits are made by opening this panel.
