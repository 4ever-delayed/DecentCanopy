# Creators & the frozen archive

[Wiki home](Home.md)

## Explore

Use the **Map** dropdown: DecentAgency is first, then **Whole Canopy · Decent Creators**, Green Tea and the Artizen archive last. Whole Canopy and Decent Creators are one map; `/` and older `?canopy=creators` links show the same creator records, without duplicate historical Artizen blips. Browser-local creator cards remain available. The archive and Green Tea cluster retain their separate scopes. Explicit historical references in creator cards remain available without adding archive nodes. Scroll to zoom, drag to pan, search by name, and click a blip for its card. Historical source pages and images may disappear. The data-notes tab explains the snapshot, and the Tour can be replayed from the toolbar.

The small radio under the header subtitle starts on WQXR classical at 8% volume. Browsers may block autoplay; use **Play** when the status says to tap it. Use the station button to hear **DecentBusking** live JukeLoop instead, or switch back to classical. The slider changes volume and Play/Pause stops or resumes audio. JukeLoop follows the same IPFS tracks and live position as the Rabbit Hole radio, polling every eight seconds. Station choice resets to classical on a new page load; audio stays local to your browser and requires the external radio services to be reachable.

The archived project and fund dataset is frozen by [the archive manifest](../data/artizen-archive.json). It retains Seasons 4-7; it is not a Season 6-only dataset. Submitted, curated and funded links mean different things. A submission does not establish fund membership. Neither a relationship nor an archived amount establishes that a payout was actually received. The refresh script refuses to overwrite the frozen snapshot.

## Add your Decent Creator

**Start a project** in the Canopy menu, or choose **Start my project** after joining through a referral. Name it, describe it, preview it and review the native creator editor. A name, artwork, or purchase does not create a public project. Your panel uses the same signed creator records and sidepanel as other creators; it grants no administrative permissions.

The illustrated canopy’s project emblems open the DecentMarket buyer *without* leaving your draft; inspecting an edition doesn’t request a signature. Your image stays separate from the tree. Artwork may be a public HTTPS URL, or a locally prepared PNG/JPEG/WebP. **Pin publicly with my IPFS Desktop** explicitly sends the prepared bytes to your own loopback Kubo API, checks the pin, and checks that the public gateway returns those exact bytes. This requires a reachable, origin-authorized node. If unavailable, download and host the prepared image, paste your public HTTPS URL, or explicitly continue without it. Local files are not uploaded when selected and aren’t silently included in the public record. Pinning is separate from signing.

After confirmed signed publication, **Open my creator panel** loads the native map sidepanel (the public index may take time to refresh). Use **Add a project** there to append another without replacing earlier projects or publishing unrelated draft changes. The mint button opens Canopy cards for that exact signing wallet and stable project key; use it for the first or a later series. A local draft offers publication, never a mint shortcut. Steward authorization and Base mint confirmation happen separately.

1. Connect an EVM wallet in the header and select **My creator**.
2. Add your name, bio, HTTPS website/avatar and optional city/country label. Add your projects and their planning/active/paused/completed status.
3. Add funding sources with exploring/applied/pledged/received/ended stages. Optional amounts require a currency; no receipt is inferred. If the source is a **Decent fund** on the canopy, choose it to draw a line to that fund's blip. Add the payment chain and transaction hash to let anyone check the payment on the public ledger.
4. Link **related Decent projects**, whether yours or another wallet's, to connect your project to theirs.
5. Add a progress update or milestone. Legacy historical references are preserved when revising older signatures but aren’t offered as active project data.
6. Consent to local storage and **Save draft & preview my blip**, or consent to public publication and **Sign & publish to the canopy**.

Drafts are browser-local, unsigned and wallet-specific. Public publication requires a readable signature, not gas or payment. It needs an operational relay and community pinning service. The editor reports pending, published or failed rather than treating submission as publication.

Publishing opens a glowing, rotating icon-ring modal adapted from DecentJukebox, with a connected forest, drifting critters, and shimmering letters that grow into a canopy arch. It shows the wallet-signature, relay submission, and verification/IPFS-pinning stages; editing and dismissal are paused until the operation finishes. Approve the signature in your wallet when prompted, then keep the tab open. The result stays visible until you choose **Back to editor**, and the same status appears beside **Sign & publish to the canopy**. Errors or a confirmation timeout unlock the editor without claiming publication succeeded; check the public profile before resubmitting a pending request. Decorative animations pause when the modal closes or publication finishes; reduced-motion settings disable them entirely.

Only your wallet can revise its signed record. Referencing an archived project does not transfer ownership or edit the historical graph. A new funding source is a reported connection, not automatic fund membership.

**Decent Project** opens an artwork-first sidepanel. A published project's signer sees **Mint a new Supporter series** at the top; a visitor sees its editions, not mint authority. **☿🔊** describes the planned DReach connection and sends nothing. The **Project canopy** includes the public A Decent Agency planning catalog as well as signed projects, including those with no mint. Opening an ordinary project never plays the verified mint-arrival animation. An eligible Office entry can be added to the signer’s profile; a public planning entry alone cannot mint. Archived financial reports are available in the Artizen map, not active project panels.

The **Decent Creator** panel opens with the signed portrait and profile banner, primary ENS artwork (if available), name and bio. A published profile banner does not require an ENS name; a live ENS header can fill an empty banner. Upload authorization stores the image on IPFS; **Sign & publish** includes its URL in your signed profile. The wallet icon distinguishes your current account from the profile signer. Choosing another account in your wallet does not grant it edit rights. The file cabinet opens this exact revision on IPFS; the share icon copies a link to the selected blip and panel. The Rabbit Hole’s copy button shares a room invite instead. A private, unlisted room is not advertised to visitors.

Every visitor can search the creator’s projects. Expand one for its site, repositories and **Open project blip**. The signer can edit a published project, start a series or open the illustrated **Add a project** tile. Its leaves sway three times, then on hover or keyboard focus; this is not the mint-gated entrance animation.

**Jolly’s Planning Office** opens from the tour preview above **Projects**. The signer’s animated **Add a project** tile leads the searchable list. The Office adds public planning entries to that same list and map. The planning umbrella, **A Decent Agency**, is not a claim of legal ownership. cadCAD is an external reference. Two products can share one repository: neither the independent Settlements Router nor the BabelBet prototype inherits the other product’s work. All thirteen curated emblems identify specific Base collection/token/metadata triples, not approval to mint, proof of inventory or a price. An unsigned row has no mint button. **Add to my signed projects…** opens an editable draft for the connected signer; only a separate, explicit publication can append it to their signed record.

The [deployed Office loader](https://a-decent-agency.github.io/js/main.js) reads `data/project.json` (v1 board), `data/project-recall.json` (v2 recent/open source work), and `data/progress.json` (v2 repository checks). The [site and card URL model](https://a-decent-agency.github.io/js/site-links.js) uses public `?site=…&card=…` addresses. Canopy reads only these three anonymous JSON exports for Office updates; private/restricted cards and raw card bodies are not stored. Dated source reports mean neither verified delivery nor deployment. For example the bundled board export is **2026-11-06**, but recall on **2026-12-05** includes [Busking #604](https://github.com/TheJollyLaMa/DecentBusking/pull/604), [Canopy #94](https://github.com/TheJollyLaMa/DecentCanopy/pull/94) and [Market #93](https://github.com/TheJollyLaMa/DecentMarket/pull/93).

If the public feeds fail, the map labels its last successful or [bundled snapshot](../data/office-public-cache.json) as cached and retains the **source** dates, never the fallback time. If both fail it shows only the local public catalog, edition references and verified creator records. `node scripts/build-office-public-cache.mjs` refreshes the reduced bundle without a GitHub token or private source access. The frozen Artizen archive does not feed the active project list, and planning annotations are never written back into signed profiles.

**Panel contract:** read `node.officeProject` on a `kind: 'project'` node for `id`, `name`, `summary`, `url` (public Office destination, or empty), `repoURL`, `sourceURL`, `updatedAt`, `tasks: [{title, url, status, updatedAt, source}]`, optional `image` and `edition`, `role`, `external` and `adoptable`. Planning node IDs start `office-project:`; merged signed nodes keep their existing `decent-project:<wallet>:<key>` and signed content. Do not derive edit, issuance, or purchase authority from any planning field. Use `data-office-adopt="<node.id>"` only for the connected, published Jolly account’s adoptable planning-only node.

Both the creator and project panels take one third of a desktop viewport and keep the full-width bottom sheet on phones. The creator’s signing portrait and ENS avatar overlap in the lower-left corner of the banner. **☿🔊** opens the same DReach preview in either toolbar; it does not publish or send anything.

Use the **share icon in the upper-right of edition art** to copy a link straight to that Base edition’s map panel. Sharing an offer also selects its exact market and listing ID. If it sells out or is delisted, the link never substitutes another seller’s offer. Opening a link is read-only; buying or listing still requires the visitor’s own wallet.

The **ⓘ in the lower-right of edition art** opens interactive Supporter economics, including on owned/issued shelves and unlisted edition panels. A fresh, verified seller-listing quote shows the exact one-copy split; missing or expired quotes stay explicitly unavailable. The separate illustrative market charts compare sell-through, optional Agency mint gifts and a 10% markup versus a 10% after-fee gain. They are not valuations or forecasts. Opening them never connects a wallet or signs a transaction, and sale credits are distinguished from subsequent wallet delivery.

Below **Owned editions**, **Buys, sales & transfers** links each verified movement to its Base receipt. Select **Sales** or **Buys** for prices actually paid; an asking price, gift or transfer into escrow is not a sale. **Load more receipts** checks additional candidates, the public explorer, and earlier blocks without requiring a wallet connection. Coverage is limited to the Base Supporter collection, the two known Market contracts, [release windows](../data/creator-transfer-checkpoint.json), and bounded recent reads. An empty result is not a lifetime trading history.

**Trade copies.** Under the artwork in **Owned editions** or the edition panel, choose a quantity and **Buy**, or choose **List for sale** to set a quantity and a USDC price per copy. One buy takes the selected copies from one exact offer in one purchase (plus one exact token approval if needed). Listing puts that quantity into escrow, not the whole edition. The price need not match the purchase price. Fees round on the total sold in each purchase. Match the seller, offer number and price before buying a holder resale. **Delist** returns that seller's remaining inventory. The corner count measures copies in the connected wallet, excluding escrow, not lifetime purchases.

**Where the money goes.** On the seller-scoped Market, sale receipts record credits, not transfers to the recipients' wallets. **For You** shows recent verified sales and still-withdrawable USDC or ETH. One **Withdraw** releases the wallet's whole outstanding balance in that asset. The seller, artist and Agency can be different recipients. Their actual credited split is in **Buys, sales & transfers**; a later `Withdrawn` receipt is proof of delivery.

**Agency-sponsored delivery (operations).** [The Canopy preview](../scripts/deliver-sale-proceeds.mjs) is read-only. There is no Canopy signer or payout Action. **Admin Community Calendar → Worker gas** reads the actual Base DJuke `gasWorker()` and lets the Canopy admin top up that wallet with ETH; it does not switch on automation. Deploy the shared Busking worker with `CANOPY_SALE_PAYOUTS_ENABLED` off first. Verify the worker identity and reserve, then explicitly enable that setting on the single Busking service. The worker releases only recorded Market credit in its original asset, targeting a 15-minute interval with a five-delivery limit. Credits below 0.01 USDC or 0.00001 ETH accumulate; low gas, chain errors or a recipient refusing payment delay delivery. Manual **Withdraw** remains available regardless of worker status.

With the owning wallet connected, **Edit project** (or **Edit this project** on its blip) opens only that project's fields, publishing consent, and a single **Sign & publish** action. Draft/preview and signed-download tools remain in **My creator**, not the focused project editor. The project keeps its key and creator connection; your signature still authorizes a complete updated creator record, not an independent unsigned project. Other published profile fields, projects, funds, funding sources and journey entries are preserved. A saved draft for the selected project is restored, but unrelated browser-local draft edits are not published by this action and remain saved. Use **My creator** for whole-profile edits, adding/removing projects, funds and journey updates.

In **My creator**, each saved project starts as a collapsed editor card showing its name,
progress, declared ENS name and repository count. Expand a card to edit identity, website/artwork,
GitHub repositories, or progress/connections in spaced groups. New projects and focused project
edits start open. Collapsing a card does not remove its fields from drafts or publication.
Names, progress and repository counts update as you edit. Browser-invalid fields reopen
their project card so they can be corrected.

**Project avatar** and **Project banner** accept public HTTPS image URLs. Use the pencil
on your project, edit either field and sign/publish. Leaving a field blank restores
automatic project-specific artwork. The canvas, panel and portfolio thumbnails use the
same [project artwork resolver](Project-artwork.md); no GitHub owner portrait is substituted.

To remove a published project or fund, open **My creator**, choose **Remove entry** on that row, and sign/publish the updated profile. Before removing a project, retarget or clear any journey, funding, related-project, or fund-support links that refer to it; before removing a fund, clear or retarget funding-source links to it. The updated profile removes those items from current discovery, but earlier signed exports and IPFS revisions remain public. This is not deletion of the frozen Artizen archive or a way to erase prior public copies.

## Publish a Decent fund

Anyone who runs or organizes a fund can publish it as its own blip. Open **My creator** and choose **Add a Decent fund**. Enter the fund's name, purpose, website, status (open, invite only, paused, closed), an optional treasury (chain + address), and the Decent projects it supports. The fund is signed by your wallet, which becomes its steward (shown by a steward line from your creator blip).

Supported chains: Base, Ethereum and Optimism. Use your signing wallet as the treasury if you want payments to be ledger-verifiable. Any other address is shown as **declared, not the signing wallet**.

## Public GitHub repository links

The public-only [GitHub connector #11](https://github.com/TheJollyLaMa/DecentCanopy/issues/11)
supports optional GitHub sign-in for repository browsing. Public repository activity is refreshed separately as described below.

1. Open **My creator**, add/edit a project, or use **Edit this project / link repositories** on your own project blip.
2. In the **Connect your code** section, choose **Sign in with GitHub / choose repositories**
   (the button with the GitHub logo), authorize on GitHub, and select
   public repositories from the populated multi-select dropdown. **Load more repositories**
   fetches the next page without losing your selection. Choose **Add selected repository links**
   to copy those choices into the draft. Nothing is published by sign-in or selection.
   Alternatively enter public `https://github.com/owner/repository` URLs, one per line.
   There is no fixed repository-count cap; the existing 16 KB whole-profile budget still applies.
   Do not enter tokens, private repository names, source contents, or personal health data.
   Repository subpages, credentials, queries, fragments, and duplicate links are rejected.
3. Optionally choose **Preview public GitHub metadata**. This explicitly contacts
   `api.github.com` from your browser without authentication, cookies, or a referrer.
   GitHub can observe that request's network information. The preview shows the public
   owner, repository name, URL, visibility, and check time. It requests neither
   repository contents nor issue data. Metadata is transient, not added to the signed record.
4. Review the selected URLs, consent to publication, and sign the existing creator update.
   URLs become public in the creator index and portable signed IPFS record. Local preview
   still requires separate browser-local storage consent.
5. The creator/whole canopy shows distinct repository blips with dashed, self-declared
   project connections. Cards link to GitHub and back to the linked projects. Multiple
   projects can share a repository node, without upgrading its ownership or verification.

**Least-privilege choice:** OAuth requests an empty scope list: public information only,
no private-repository, write, admin or email permissions. Over-scoped token responses are
rejected. GitHub tokens stay in relay memory for at most ten minutes; only an ephemeral
relay session capability stays in browser memory, never local storage, signed records,
URLs, or the public index. Closing the editor or changing wallets disconnects; explicit
**Disconnect GitHub** also revokes the session token. If revocation fails, the UI reports
it; revoke the app in GitHub Settings -> Applications. Timeout cleanup attempts revocation
and reports failures in relay logs. Restarting the relay loses all sessions; GitHub Settings
is the durable revocation path. Disconnecting does not erase selected public URLs.

Sign-in authenticates a GitHub account for the browsing session only. It does not publish
a durable wallet/GitHub identity proof, establish repository ownership, or upgrade a
self-declared project association to verified. Private access remains unsupported.
The manual URL/anonymous preview path works without sign-in or OAuth configuration.
See [maintainer setup](Deployment.md#github-sign-in-setup).

Unavailable GitHub, rate limits, timeouts, private/inaccessible repositories, and renamed or
inconsistent identities produce an explicit preview error. No unavailable metadata is
presented as success. You can still choose a self-declared public URL without a successful
preview; Canopy does not certify its current visibility. Check it yourself before publishing.
Repository metadata/visibility can change after checking. The editor preview is not live polling; the separately published activity snapshot does not verify account ownership.

### Public build activity and release freshness

**About → Map key & display settings** opens the heat legend, snapshot status, refresh button,
heat overlay toggle and animation toggle. The collector reads public repositories already
listed in the curated Agency map, public project catalog or published creator records.
Unpublished browser drafts do not enroll repositories. An unresolved repository identity
stays unresolved; the collector does not guess a replacement. The frozen Artizen archive
does not acquire a live heat overlay.

The [activity workflow](../.github/workflows/repository-activity.yml) is scheduled every
15 minutes and after successful creator publication. GitHub scheduling and Pages deployment
may delay updates; this is **near-live polling, not a real-time webhook service**.
Visible browser tabs check the published snapshot every minute without GitHub credentials.
**Check latest snapshot** fetches the deployed snapshot; it does not start a server collector.
Reload the map to discover graph nodes added by other creators since the page was opened;
activity polling updates observations, not the separately loaded signed profile graph.

Each public repository reports its latest sampled default-branch commit, latest published
GitHub release, and combined open issue/pull-request count. Heat counts commits whose
committer timestamps fall in the last seven days from a sample of at most 100 commits.
A full 100-entry sample is labeled capped, not an exhaustive total. Merge commits are
included; timestamps can be authored or rewritten. This is not effort, impact or readiness.
Zero sampled commits differs from unknown, partial, unavailable or stale. Failed checks
and observations older than one hour get gray/unknown heat, never zero-activity success.

Project heat aggregates its explicitly linked repositories, deduplicated; any missing or
unknown repository makes aggregate heat unknown. Paired connection accents indicate
activity at both endpoints only. They do not establish shared commits, integration,
collaboration, funding or ownership, and do not upgrade the line's evidence color/dashes.
Animation is optional, pauses in hidden tabs and is disabled for reduced motion.
Ambient heat and traveling lights update at at most 12 frames per second, while
camera movements and direct interactions retain display-rate updates. Repository
heat is cached for at most one second between source updates rather than recomputed
for every node and connection on every frame.

#### Traveling community lights

The collector additionally looks for explicit `owner/repository` or
`https://github.com/owner/repository` references to other enrolled public repositories in:

- the same bounded 100-commit sample (commit messages);
- the latest release body, when published in the last seven days;
- up to 30 issues/PRs updated in the last seven days (titles and bodies, all states).

Only the reference's source link, kind, timestamp, target repository and a short ID label
are stored, not raw messages/bodies. Name-only guesses, shared stewards, simultaneous
activity, issue comments, code diffs, private repositories and unlinked projects do not
generate events. An issue/PR's update timestamp may change for reasons other than the
reference itself being added. Capped and partial coverage is visible, never a complete
community ledger. Source failure/staleness stops the corresponding traveling lights.

On first load, observations establish a **baseline**, not a burst of purported new events.
Later unseen source/target/kind/URL/timestamp identities are newly observed updates in
that tab. Yellow lights travel **from the referencing entity toward the referenced entity**
on one existing visible connection's exact curve. No new relationship is invented.
Where several lines match, a deterministic project-to-project route is preferred. The
existing trust state, direction label, color and dashes remain unchanged: a reference
does not prove an integration, collaboration, transfer, endorsement or reciprocal claim.

**Replay sampled references (history)** plays up to 24 recent observations in lavender,
explicitly labeled historical, not live. Automatic batches also cap animation at 24;
evidence remains in the latest-20 accessible list and up to 10 relevant references on each
entity card. An unmatched reference remains listed without a line animation. Newly observed
updates are deduplicated for the current tab only; reloading establishes a new baseline.
Turning motion/heat off, hiding the tab or requesting reduced motion clears pending lights;
reenabling does not fabricate missed activity. Evidence remains readable without motion.

Capabilities, offers/needs and proposed crossovers remain a separate human-reviewed layer:
a commit or a release title cannot automatically establish what the community can safely
reuse. Latest release and commit links expose new work without fabricating capability claims.
The collector uses GitHub Actions' repository token for public reads only; the browser
receives no token, private metadata or source contents. This does not install a GitHub App,
authenticate a GitHub account, or request access to private repositories.

### Supporter editions

Creators can start a project from their own sidepanel and publish a signed profile
revision. [Start from ENS](Project-artwork.md) to fill in artwork and a website
without an upload. **Mint a new Supporter series** opens cards in Canopy for exactly that
wallet and project key; newcomers use the same cards. The creator portrait and
project banner are not token art. The signed project cover prefills the front:
keep it without uploading it twice, choose a different file with **Upload front
artwork**, or paste a public link. An optional back uses the same controls.
A file upload puts art on public IPFS; in the editor, **Sign & publish** attaches
it to the profile, while a mint-card upload changes only this edition draft.
Giving copies away is paused: **Divide the editions** has only the total and
the number for sale; the rest stay in your wallet. A series saved earlier with
reserved gifts can still finish them after the mint and any listing: enter
wallet addresses and quantities, then confirm each transfer in your wallet.
The Agency gift is a separate optional checkbox.

On **Review & mint**, check front/back, title, description, quantities, price
and royalty (0.00–5.00% in 0.01% steps; blank keeps 5.00%). The royalty is your
cut when collectors resell on Decent Market, not on your own sales. Choose **Save &
continue**. Canopy verifies your published project and steward approvals, saves
the public edition, and compares the retrieved file against your review. A
community save asks for one free signature, not a transaction. No provider
choice, download or file ID is needed. A failed save does not enable minting.

On the **same card**, read the Base fee and choose **Confirm mint in wallet**
only when ready. If fee lookup fails, retry the estimate; don't start over.
Listing remains separate: approving the Market covers the whole collection,
and listing moves only the reviewed quantity into escrow.

**See your project enter the canopy** unlocks on mint, before optional distribution.
Reopen the same project on this browser and origin to resume a series. A saved,
unminted edition reopens even if the public gateway is slow; **Get gas estimate**
checks the saved copy first, so an unreachable file is never minted. If that check
fails, retry later or choose **Change this unminted draft**. An unknown
submission stays pending; reconcile its wallet hash instead of sending again.
The entrance independently checks the canonical Base receipt (two confirmations),
the minter's project/creator/edition events, the collection's registration and
ERC-1155 delivery, and the current signed project before animating its artwork.
**Project canopy** and the project's series section read the sidecar's immutable
project bindings in pages, independently of sale status. The creator sale orbit
is deliberately separate: the ring shows the creator's own mints listed by that creator. Their active resales of other creators' editions appear in a horizontal row below. A legacy escrow listing without proof of its listing author stays out of the ring. Hover or focus to shade the rest of the map; historical connections can still meet the issuer when an edition has no sale coin. A seller's
approval and listing each require explicit wallet action; minting is not a sale.
The creator and project blips themselves still come from signed publications.

**Returning to a Supporter referral:** Open the original campaign with the same
Base wallet. An existing join and signed first project count; don't start over.
You may edit the same project's images, but don't replace it or move it from
first place. Ask the steward to approve that project. Mint its first Supporter
series **before the campaign's mint cutoff**; a listing is not required.
After two Base confirmations, you or your recorded referrer can submit the mint
transaction in the campaign before its separate claim deadline. The steward
reviews the claim and settles each offered reward; submitting is not payment.

Supporter discovery refreshes separately, approximately every six hours, using public
registry/escrow reads on Base and Optimism. Snapshot prices and stock are dated observations,
not live offers. Supported Base listings open a wallet checkout inside Canopy that
rechecks the offer before asking the buyer to confirm. Other inventory may link
to its exact buyer page. Reading a listing does not send a transaction.

When an official latest release includes consistent Supporter manifest, metadata and mint
evidence, the activity collector records its front/back artwork asset links and caches
bounded PNG previews (up to 5 MiB and 4096 pixels per dimension) in the public site. This
avoids depending on GitHub's attachment responses as hotlinked images. Original release
asset links and provenance remain visible. Cards use this
explicitly labeled **GitHub release artwork mirror** only when chain, NFT contract, token ID
and declared on-chain metadata URI match the ledger snapshot. This is not a successful IPFS
retrieval or a new stock check. Failed artwork remains labeled unavailable, with source links.
Older editions remain discoverable; no existing token is reminted. Head v2.0.0 is Base token
70/listing 0, Market v0.3.1 is token 71/listing 1; Canopy minting remains deferred.

Edit/remove individual lines or choose **Unlink all repositories**, then sign and publish a
new revision. A remaining link from another project keeps its shared repo node visible.
Closing the editor without saving/publishing does not publish an edit. There is no GitHub
authorization to revoke in this slice. Unlinking updates the current profile; it cannot
delete old public IPFS records or copies others retain.

### Signed record compatibility

Version 2 project records optionally contain `repositories`, an array of
canonical lowercase HTTPS GitHub repository URLs. Empty arrays are omitted so existing
version 1/2 canonical messages and signatures remain byte-identical. Version 1 records
cannot carry repository links; editing upgrades through the existing version 2 flow.
No GitHub metadata or verification claims are added to signed records.
Repository node IDs are `github-repo:owner/repository`; project-to-repository edges
remain `claimed` regardless of how many creators link the same repo.
The curated DecentAgency inventory is separate and is not rewritten by creator edits.

## How lines earn trust

| Line | Meaning |
| --- | --- |
| Dashed amber | **Claimed by one side.** One wallet says the relationship exists; the other hasn't confirmed. |
| Solid blue | **Confirmed by both sides.** The fund lists the project *and* the project lists the fund, or two projects list each other. Same-wallet links count as confirmed. |
| Glowing green | **Ledger-verified.** A project's funding entry names a transaction, and the public chain shows it succeeded and moved native coin or ERC-20 tokens from the fund's treasury to the recipient. The treasury must be the steward's signing wallet, and the recipient must be the creator's signing wallet. |

Recipient wallet = the project's receiving wallet, or your signing wallet if left blank. The browser checks transactions directly against public RPCs (Base `mainnet.base.org`, Ethereum `ethereum-rpc.publicnode.com`, Optimism `mainnet.optimism.io`). Verified proofs are cached in your browser, and each card links to the explorer, so anyone can check them again. If a transfer matches but either address is only declared, the card says so, and the line is not upgraded. This matters because a declared address could belong to someone else. Multisig treasuries are therefore shown as "transfer found" but not glowing, for now.

Unresolved references (to a fund or project not on the canopy) are kept in your record, but no line is drawn. Unlinked funding sources still appear as private funding-source blips.

### Why two creator trees connect

In **Whole Canopy**, supporter lines land on the exact edition in its issuing creator’s ring. A short spoke joins the edition to the issuer. A separate line connects the supporter directly to the identified project, once per project even if they received several editions. Without a verified project attribution, there is no project line. Open a published creator and expand **Connections to other creators** for the evidence behind each route. Other shared connections can still draw a dotted shortcut between signers. The arrows do not indicate who paid whom.

| Reason | Evidence required |
| --- | --- |
| Explicit project association | One signed project references another by its exact publisher and key, both reference each other, or both explicitly reference the same published project. One-sided claims are labeled. Matching project names never suffice. |
| Same repository or Base contract | The projects link the exact `owner/repo` in their signed records, or have project-specific signed or documented links to the same Base address. Follow each source separately. Planning Office membership, a repo merely documenting another project's deployment, a common currency or the shared NFT collection do not connect signers. |
| Confirmed edition purchase | The existing Base purchase reader matched a sale and delivery to the buyer's signing wallet and identified the issuer. A project hop is shown only when attributable. The purchase is historical, not a balance, membership or proof the issuer received the money. |
| Received an edition | The indexed Base transfer history records the published creator’s wallet receiving this exact edition. Reviewed Agency edition mappings can identify a project, including OutReach sessions #83 and #84. No ENS signature or open creator panel is required. A receipt is not a purchase or a current balance. |
| Observed edition holding | A positive, block-dated balance in the supported Base collection **and** an identified edition origin. The map reuses the opened signer's existing shelf read, not the visitor's wallet. Separate matched purchase or gift receipts are labeled; an ordinary transfer cannot identify a gift, purchase or issuer. Editions are interchangeable: those receipts don't identify which copy is still held. |
| Project-attributed receipt | The receipt weave matched this exact signing wallet and attributed the log to a specific signed project. Contract-only claims, permissions, and other projects using the same router do not gain a payment path. GitHub is not required. |

Evidence is partial. Opening a creator panel checks that signer's known editions; it does **not** check every other creator or search wallet activity for more paths. Holding paths expire 90 seconds after their observed Base block. Reopen the holder's panel to check again. If a purchase check fails or ages out of the tree view, use **Refresh supporter connections**; previously checked purchase history is separate. Missing profiles, unknown edition origins and unavailable receipt data do not create paths. Shared resources never establish co-ownership or code contribution.

### Project ledgers and creator payments

**A newcomer brings their project receipts with them.** On the six-hour Supporter refresh, Canopy matches signed, published creator wallets against DecentBusking's public payroll ledger and paid bookings from the preceding 62 days. It verifies successful, confirmed Base logs before publishing a historical line. Click the Settlements Router or the recipient's **Project ledger connections** for the exact fund, amount and receipt. Several payouts from one contract share a line; the original performer escrow has its own line. A fund deposit, booking invitation, approval or payout by another project's router fund is not a Busking payment.

The same refresh checks mint receipts for the Agency's share. Its source is the **decentagency.eth pyramid** and its endpoint is the edition in the issuing creator's ring. Open the edition, pyramid or supported project for the amount and Base receipt. This is the rounded-down mint allocation, not a purchase, an ENS SupporterList entry, or a claim that the Agency still holds the editions.

**Open the pyramid → Agency connections** to follow a gold dotted line. The Agency passport keeps three things separate: the `decentagency.eth` identity, its current steward’s published creator profile, and the projects and Supporter editions in the Agency catalog. “Received at mint” is a separate shelf. The curated `stewardWallet` field connects a published manager to the pyramid; changing it does not change the ENS wallet, transfer custody, or give the manager permission to sign as the Agency.

A creator can have one Agency line with several explanations: for example, **Agency → DecentBusking → Settlements Router → Withinthevacuum** and **Agency → #85 → W8W → Withinthevacuum**. Open the creator in the Agency panel to see the individual sources. Signed project links, specific edition evidence, project-attributed receipts, linked repositories and non-currency Base contracts can qualify. A repository reference is a dated GitHub observation, not a personal contribution. Registration alone, shared currency, an external planning reference, or being connected to someone who knows the steward is not enough. Independent creators are matched against one another by the same public evidence; no Agency leg is necessary. Coverage is limited to the public sources Canopy already reads, not a general wallet scan.

Verified history stays visible after reloads and live-reader outages. It does not pulse as a new payment. New profiles are matched on a later refresh; each pass checks at most 128 new hinted blocks/candidates. Missing or unsupported evidence draws no new line, and a failed refresh retains the last published checkpoint. This is a project-side receipt index, **not** a scan of everyone's wallet or the creator-paid archive lookup proposed in #103.

**Follow a documented connection:** choose **View → Base contracts**, or open **BigNuten → Project ledgers & receipts**. The shared Settlements Router lists separate BigNuten purposes for repo development, data sharing, and node rewards. The replaced streak escrow has its own blip and replacement date. From a repository, open **Documented Base contracts → sources & dates** to see the project a source is about: for example, DecentMarket records the deployment of Busking's tip router. Neither the directory containing the manifest nor the catalog signature makes Market the payer. A Supporter edition links its project to the collection it used; that doesn't mean the app deployed the collection.

**Follow a payment:** open **DecentBusking → Project ledgers & receipts → Settlements Router**. The router panel lists the projects that use it. When the reader has matched a payout, its row shows the purpose, amount, recipient, **Base receipt** and **How identified**. Select the recipient to open their creator panel; **Project ledger connections** shows the paths involving that wallet. No code contribution is needed. A shared contract does not mean every linked project paid that person.

**Link your own ledger:** connect the wallet that signed your published project and open **Project ledgers & receipts → Link or edit Base contracts**. Enter one `address | role` per line (up to eight distinct, nonzero Base addresses). Remove a line to unlink it from just this project. Review, sign, and publish the new revision. Visitors can explore but cannot edit. A contract address is a declaration, not proof of control or a request to watch its entire history. An unsupported address gets a blip with **no receipt reader**. A published configuration can remain linked even if you remove your own declaration.

| What you see | What it establishes |
| --- | --- |
| Diamond repository blip | A signed project or public Planning Office entry links that repository. Two projects sharing a repo remain two projects. A repo-to-repo reference links the specific public GitHub item, not a presumed collaboration. |
| Breathing ETH/ENS mark | A linked **Base contract**, not an ENS name or a creator wallet. **View → Base contracts** keeps the linked projects and observed payees in context. Reduced motion uses a still mark. |
| Mint-green light | A checked `PayrollPaid` from a recognized Settlements Router fund, or `PerformancePaid` on the [original performer escrow](https://github.com/TheJollyLaMa/DecentMarket/blob/a617442380f7b8f19ac6f8b6ac8e0890c41c9935/deployments/live-performance-escrow-base.json). Busking pinning, playback and live-performer payroll have different labels. A claimed booking fee can be partial. Neither a claim nor payroll proves that a show aired. |
| Pink light | `ContributorApprovalUpdated`: a router permission was granted or revoked **at that time**. Not a payment, GitHub membership, or proof the permission remains current. |
| Violet light | A deliberate **Replay checked history** in **About → Map key & display settings**. Opening the map or returning after an outage does not animate old receipts as new. |

Zoom in with connections on to see traveling lights. The [fund and deployment rules](../scripts/ledger-weave.js) attribute a project leg only for a recognized fund, or for the identified Busking pilot booking matching its performer, terms and documented fee cap. Other legitimate escrow claims remain **contract → creator**. Unsupported contracts, unrelated wallet activity, unregistered payout addresses and off-chain work are outside the reader. If it is unavailable, declarations still show and payment activity is **unknown**, not zero.

Ledger links use the existing project-scoped signed journey grammar (`ledger-v1-<UUID>`, typed note and canonical BaseScan address URL), not a new field in the project JSON. Market and Busking can still verify the same bytes. The 40-entry journey and 16 KB whole-record limits still apply. For the public feed, credentials, checkpoint and coverage limits, see [relay setup](../README.md#base-receipt-reader-for-whole-canopy).

## ENS project profiles and website updates

Project editors accept an optional ASCII `.eth` name, including subnames. It is included in the wallet-signed record only when filled in; existing signed records remain unchanged. ENS names can also be inferred from a project's `.eth.limo` website. DecentCanopy, The Green Tea Party, and DecentBusking's existing projects have explicitly scoped public ENS associations (not rewrites of their signed records): `decentcanopy.eth`, `thegreenteaparty.thejollylama.eth`, and `decentbusking.decentagency.eth`. An explicit signed ENS field overrides these defaults. The Busking display association was updated at the steward's request; this does not rename, transfer, delete or update any ENS record or historical alias.

**🪪 ENS homes.** Creators can give a new project a subname under their own creator `.eth` name as the last step of the new-project flow, and the 🪪 buttons on the creator panel, project panel and editor open the same popup later. **💾 Save changes** compares the signed Canopy record with live ENS records (description, website `url`, avatar, banner `header`, Ethereum address and, when the website is an IPFS gateway link such as `https://ipfs.io/ipfs/<CID>` or `https://<CID>.ipfs.dweb.link`, the `contenthash` that makes `name.eth.limo` serve that IPFS site). Ticked changes are saved in one Ethereum transaction signed and paid by the creator. Empty Canopy fields never clear ENS values, and DecentCanopy never holds the name.

**🔑 Shared editing.** When a project's name is owned by another wallet (for example an agency name under `decentagency.eth` managed from a personal wallet), the popup shows it as 🔒 and offers **🔗 Copy approval link**. Opening that link with the owner wallet lists the names; ticking them and saving sends one Ethereum transaction to the resolver's per-name `approve(node, delegate, true)`. The delegate can then save records from Canopy, but cannot transfer, renew or make subnames. Untick and save to remove access. Ownership never moves.

**Project and contract trees.** Both toolbar ENS buttons offer **Finish ENS setup · projects & contracts**.
The Creator profile editor also has **Finish ENS setup · all my projects** beside Creator ENS.
It reviews published projects; publish a new project before opening this creator-wide view.
The creator view groups all its known project names and their children; a project view is restricted
to that project's names and descendants. Exact published Agency project associations are included,
not inferred from similar titles. Catalog entries are proposals, never registration proof.
Select a name to read current ownership, Base address and identity records. Add/find a child,
or edit an existing contract's readable name, artwork and source records. Use a stable role such as
`requests.djuke.decentagency.eth`, then a child such as `v2.requests.djuke.decentagency.eth`.
No historical names are renamed or deleted automatically.

Known names and locally added hints work without an indexer. **Find other children** accepts an
HTTPS ENS subgraph endpoint (including the user's own Graph key); it is stored only in this tab's
session storage and queried directly from the browser. No credential is sent through Canopy.
Discovery is paginated, per parent, with explicit index-block and unavailable states. Expand each
branch to discover deeper children. Unknown label hashes stay visible and read-only. This is not
complete enumeration of offchain names or ENSv2. Live Ethereum ownership and record checks,
not indexer claims, authorize every proposed transaction.

After a **confirmed Base mint**, the mint card offers **Review project ENS & version children**.
Choose an explicit version: `v0.2.0` proposes `v0-2-0.supporter.<project>.eth` beneath the stable
`supporter.<project>.eth` role. The version references the existing collection and token ID; a
Supporter mint is not a new contract deployment. The role's current-version text and the project,
role and version edition lists are reviewed together; older edition IDs are preserved.
The panel also accepts a project-scoped handoff from a versioned release kit after mint verification.
These public links require twelve Base confirmations and matching onchain metadata.
The matching DecentHead kit change is prepared separately; existing pinned callers have not adopted it.

**Checkbox batches.** Tick individual prepared identities, a project's checkbox for its prepared
children, or **Select all prepared identities** in the scoped tree. Approved catalog identities are
ready to select; custom contract edits use **Add contract edits to batch**. A reviewed release/art
plan can instead be added in full, retaining its mint proof and project-art checks. Unknown labels
and names without prepared edits stay read-only until their edits are prepared. Selections are
saved locally per wallet and view; checking a box never signs or sends anything.

**Review selected batch** shows every proposed owner/address/text change, including required
missing parents. Creation is ordered parent-first, followed by resolver multicalls; stale resolver
storage is read before creating a name so existing edition lists are still preserved. Only the
selected identities get record writes. The approved Agency directory cannot be mixed into a batch:
its pinned bytes and all live identities must still verify in the separate final publication step.

Canopy uses EIP-5792 `wallet_sendCalls` with `atomicRequired: true` only when the connected account
reports Ethereum `atomic.status: supported`. **`ready` means an upgrade still needs user approval**,
not that batching is enabled; Canopy stops with setup instructions and does not request an upgrade,
deploy a helper, transfer existing names, or grant operator approvals. If the selection is already
one resolver transaction, an ordinary wallet transaction works without batch support.
There is one Canopy wallet request per approved batch, not a promise that every wallet uses exactly
one confirmation screen or one onchain transaction. Wallet-native batches get their final gas/fee
quote in the wallet; the app does not invent a maximum fee from independent call estimates.
Ethereum's per-transaction gas cap is 16,777,216. An explicit wallet "bundle too large" rejection asks
the user to untick identities and review a smaller batch, never silently splitting or resending it.

Batch journals are written before submission, with an app-generated ID for response-loss recovery.
Account-wide and overlapping project locks prevent competing batch submissions; project markers also
block the older single-step flow. Rechecking uses the saved batch ID. Confirmation requires matching
Ethereum receipts and ENS events for every reviewed change, rather than assuming an ERC-4337
transaction's outer sender/target is the name owner/resolver. Non-atomic, partial, mismatched and
unknown outcomes remain pending. Confirmed batches re-read the live state; nothing else is signed
automatically. Keep the same browser/storage and wallet available until recovery is complete.

The batch planner adapts this repository's `prepareTreeStep`, `subnameTransaction`, strict record
reads, and existing receipt journal. Searches of the local Head, Market and Busking source/worktrees
found no reusable EIP-5792 client; Market's NFT-admin batch cannot preserve ENS parent/resolver
authority. The receiving-app model and browser fixtures cover checkbox scope, ordered creation,
edition preservation, capability gates, oversized rejection, response-loss recovery and exact event
verification. These are offline acceptance fixtures, not proof of an actual wallet's UI or a live
ENS registration.

**Single-step alternative.** Creating missing children needs their parent owner; a resolver delegate can only save existing
records. **Choose ENS wallet** can connect or switch to that owner without changing the creator
or project scope being reviewed. Creation steps precede grouped resolver saves. Every step shows exact old/new values and
a capped Ethereum fee quote, rechecks authority and records before signing, and retains unknown
wallet outcomes for receipt recovery instead of resending. Base contract bytecode is checked.
This tree does not write project payment addresses or website contenthashes.
Contract address changes can affect transfers addressed to that contract name.

Agency project roots offer **Review known identities step by step** to load a project's approved
catalog records together, rather than retyping each contract. Each name creation remains a separate
owner-confirmed Ethereum transaction; record saves are grouped by resolver. After a receipt confirms,
the next required step gets a fresh review, never an automatic signature. The fee is a maximum for
that next transaction, not a whole-plan gas budget. **Resume remaining steps** restores the reviewed
plan after closing or reloading; unknown outcomes must be reconciled first.

In the creator-wide Agency tree, **Agency directory · finish last** publishes the existing byte-verified
IPFS snapshot to `eth.decentagency.directory` on `decentagency.eth`. It requires all listed contract
names, Base addresses and identity texts to match, rechecks them immediately before signing, and
never includes private or locally added branches. The frozen URI and SHA-256 are in
[`REVIEWED_DIRECTORY`](../scripts/agency-ens-directory.mjs); a changed catalog must be pinned and
byte-verified before updating that reference. This root text update does not move the website.

Reuse: the tree adapts Canopy's existing ENS ownership/subname helpers, Base reader and edition-list
format; versioned release handoffs adapt DecentHead's existing prepare/verify flow. The directory
is a scoped source of proposed names, not an onchain index or a source of payment authority.

**Agency supporter records.** [Review the Agency batch](https://thejollylama.github.io/DecentCanopy/?ens-supporters=agency) with the name owner or an approved resolver delegate. It proposes only `SupporterTokenEditions` and `SupporterList` for the published Agency project names, their catalogued aliases and the Agency parent. The two OutReach session releases (#83 and #84) belong to DecentOutReach, not the DReach widget. W8W #85 belongs to its own creator. This batch never changes an address, avatar, website, token URI or name owner.

The six-hour Base index tracks positive ERC-1155 receipts, not payments. Gifts count, past holders stay, and creator/platform wallets are excluded. The panel also checks recent blocks when the Base reader is available. The resolver does **not** receive a transaction on every sale: reopen the review and save accumulated changes on Ethereum (one transaction per resolver). A missing BaseScan image is separate: check the token's `uri(id)` and its metadata's `image`; if both retrieve the right bytes, sign into BaseScan and use **⋯ → Refresh Metadata** on that token. No remint or ENS update is needed to refresh a thumbnail.

### Project artwork on map blips and cards

Signed artwork, curated project marks and exact project ENS records are resolved separately for
avatar and banner. The Secret Pyramid marks A Decent Agency only. Project-specific repository art
and finally colored initials are available when ENS is absent or unavailable. A creator or repository
owner's portrait is not a project logo. See [Project artwork](Project-artwork.md) for precedence,
provenance, historic display aliases and the signature-compatible banner representation.
Public image requests use no-referrer; ENS reads use the existing Ethereum public RPC.
Four node identity jobs run at once, shared image requests deduplicate, and ENS artwork is cached
for five minutes per tab. Map artwork reads do not depend on a website contenthash being set.
Visible active project blips retain their artwork at overview zoom. Tiny archive blips
retain their shapes until their displayed radius reaches 10 pixels, or they are hovered or selected. This avoids downloading
the entire historical artwork archive just to show an overview. Opening a card still
loads its identity artwork regardless of zoom.

Cards feature the ENS `header` banner and avatar with source attribution. Long review notes,
offers/needs, source evidence and connection details remain available in keyboard-accessible
disclosures rather than filling the initial card. Creator website/ENS management controls and saved
artwork remain accessible separately. Opening ENS Manager does not write a record.

### Connection-aware Agency layout

The Agency map clusters by recorded graph connections, **not** commit count, token value, funding,
popularity or verified impact. Duplicate edges between the same pair do not multiply attraction.
Umbrella membership has weak attraction so it does not erase smaller communities. Broad Head
foundational offerings have lower attraction than specific recorded project connections.

`foundationalProvider` in the curated map declares the steward's internal web3 foundation. It adds
reported offering links from DecentHead to internal projects that lack an existing outgoing Head
relationship; self, umbrella and external projects are excluded. Existing source-observed/proposed
relationships and their evidence states are preserved. An offering does **not** assert adoption,
compatibility or deployment. New internal projects receive the same explicitly scoped offering.
All links remain drawable in the whole-ecosystem view; filters, focus and the connection toggle still
intentionally limit what is displayed. Every relationship can be inspected through the node index/card.

The visible Agency tab checks its deployed curated map once per minute and on returning to the tab.
A validated changed graph updates shared selectors, index and layout together; failure keeps the last
validated graph with a visible status. This is not GitHub account authorization or instant graph
inference from activity. Creator graph publication still follows its signed-record/reload flow.
Layout solves deterministically on a bounded iteration count, preserving previous positions as soft
anchors. Changed links settle over 1.2 seconds; reduced motion places nodes directly without animation.
Search, lens and viewport changes reuse the same global coordinates instead of reshuffling survivors.
No ENS transaction, treasury action, Supporter mint or Busking source change occurs.

The Green Tea Party's ENS family lists `green-tea-party-kiln-001.thegreenteaparty.thejollylama.eth` (Mama's project) and `green-tea-hut-001.thegreenteaparty.thejollylama.eth`. Until a corresponding signed project exists, its link opens ENS Manager rather than inventing a creator blip. When signed project blips declare direct parent/child ENS names, the graph adds labeled namespace `parent-child` links and the family buttons open those blips. Duplicate ENS associations are ambiguous and do not produce graph links. These relationships describe associated names, not verified ownership or a transfer of the Kiln to TheJollyLaMa; different creators remain separate.

The favicon and Apple touch icon use a bundled 180px PNG derived from the `decentcanopy.eth` avatar record (`https://euc.li/decentcanopy.eth`), captured on October 9, 2026. The original JPEG is bundled alongside it. This keeps the icon available in Pages and immutable IPFS snapshots without an ENS/RPC request on every load; later ENS avatar changes require refreshing the bundled icon. Existing signed artwork and the Rabbit Hole favicon remain unchanged.

Project cards read the ENS resolver on Ethereum for the address, avatar, `header` banner, and website contenthash. Artwork appears alongside the saved project artwork and is labeled as a live ENS profile. Matching address records are not proof of name ownership. HTTPS-hosted artwork remains dependent on its host; using IPFS artwork in ENS is more portable. RPC or image failures are shown explicitly.

When viewing your own project, enter a pinned root CID and choose **Copy CID & open ENS**. This copies an `ipfs://CID` value and opens ENS Manager; paste it into Website / Contenthash and approve with the ENS owner wallet. **This button does not submit an ENS transaction.** DecentCanopy pre-fills its latest Pinata site manifest, not the signed creator-profile CID. Other projects require their own website CID. **Remind me next week** snoozes the on-card weekly review prompt in this browser; reminders appear when you revisit the card, not as background notifications. Opening the manager or snoozing does not claim that ENS was updated.

Canopy already pins successful Pages deployments and performs a scheduled daily check. Immutable IPFS snapshots do not automatically move an ENS pointer. Fully automatic alternatives include:

- Set ENS contenthash once to an **IPNS** name, then automate publishing that signed IPNS pointer. Keep both site pins and the IPNS key/record available and regularly republish the record. Test gateway support and caching before switching.
- Authorize a dedicated publisher through a compatible resolver's per-name approval. It still signs transactions and pays Ethereum gas. Standard per-name resolver delegation can change other records on that name, not just contenthash; use a carefully designed restricted controller for contenthash-only authority.
- A keeper/relayer can execute updates, but it needs permission, gas funding, and an authenticated source of new CIDs. ENS renewal automation is separate from website publishing; neither Alchemix nor Gelato removes those requirements.

No resolver delegation, contract deployment, private-key storage, IPNS pointer change, or ENS transaction is performed by these controls.

### Recognizable Base contracts

Open **Map key → Contract threads · Base → Agency contract names**. The [catalog](../data/agency-contract-names.json)
contains candidates, not 49 completed registrations. **Check name on ENS** checks Ethereum mainnet name control, the
Base address record (coin type 2147492101), and contract code on Base. Creation and setting the Base record are separate,
owner-reviewed mainnet wallet actions. The project steward retains the name. The tool will not replace a conflicting
address. It does not set a reverse name or control what BaseScan displays.

The Agency wallet and Canopy steward also see current contract work on the **creator panel → 🪪 ENS home → Finish ENS setup**. The
[Agency ENS tree](https://thejollylama.github.io/DecentCanopy/?ens-tree=agency) groups current candidates by project; unavailable reads are not counted as missing. Legacy proposals remain in the map key.
Use **Set up project ENS home** for a project without a linked name, with the wallet that owns `decentagency.eth` to create a project parent. The root owner's project-name picker
also offers `decentagency.eth` even if it is not their personal primary. If a different wallet signs the creator project, enter the new ENS name in its
project editor and sign the Canopy update with that creator wallet. Neither a catalog entry nor a steward badge delegates ENS ownership.

Contract panels show a hexagon and the linked projects' portraits. A verified contract subname can supply its **own**
avatar and banner. A missing banner leaves the contract pattern in place; project portraits identify connections,
not owners, verified transfers, or a substitute contract identity. Ledger links and receipt routes keep the
existing description unless the Base record matches.

**Portable Agency directory.** The Ethereum ENS text record `eth.decentagency.directory` on `decentagency.eth`
points to a version-1 `decent-ens-directory` JSON document on IPFS, independently of the root website's `contenthash`.
The [directory builder](../scripts/build-agency-ens-directory.mjs) reuses the existing public project publication,
current contract catalog and deployment/reference inventory. Its [generated directory](../data/agency-ens-directory.json)
includes canonical parents, project aliases, contract roles, approved project artwork, repositories and source-backed
cross-project references. The watch-party contract has a DMTv parent and a Busking connection; these are distinct.
`node scripts/build-agency-ens-directory.mjs` prepares a new snapshot only: it neither pins nor signs.
The existing Pages/IPFS publication pipeline includes it; the ENS pointer can use
`ipfs://<verified-site-CID>/data/agency-ens-directory.json` after a byte-checked readback.
The directory distinguishes the immediate ENS `parent` from its owning `project`, so a deeper contract/version
child can preserve both relationships. Historical and future children are not created by generating the file.

Contract passports read that root record, validate the document, and match the contract name and Base address against
the existing app catalog before displaying directory links. Missing publication, gateway failure and mismatched
addresses remain explicit. The bounded reader caches for three minutes. Other dapps can use the same document, but
they must implement a reader; this is not whole-ecosystem automatic synchronization. No directory value changes a
checkout destination, transaction approval, contract admin role, signed creator record or payment evidence.

An approved registration operation can set `display`, `description`, `avatar`, `header`, `url`, `com.github` and the
Base address on each contract name, then publish the directory pointer last. Project artwork is explicitly reused,
not inherited by ENS. Existing project records, website contenthashes, aliases and name ownership remain unchanged.
No Ethereum payment address, reverse record, operator approval, wrapping or fuse lock is added by this operation.
Deeper descendants remain possible under the same parent-control rules; root renewal still matters.
Future revisions should retain historical deployment references and use explicit versioned children for replacement
contracts. An updated directory is discovery metadata, not permission to silently retarget an app's contract.

The [watch-party escrow panel](https://thejollylama.github.io/DecentCanopy/?canopy=creators&view=1&entity=evm-contract%3A8453%3A0xb3dcff996eb00e0b59b05d9748e75a7b6cd4b90e&focus=1&details=1)
connects the Busking DMTv scheduler and DecentBusking to their shared escrow. Its preferred name is `watch-party-escrow.dmtv.decentagency.eth`.
Until that name verifies, Canopy may display the former [Busking alias](https://etherscan.io/tx/0x0e0add3dadb40cc55e71284e9174ed05711e3a69115aca38ae59fe0cd684958c)
if it still resolves to the [replacement](https://basescan.org/address/0xB3dcFF996EB00E0b59b05D9748e75A7B6CD4B90e#code). No old record is cleared.
The [old escrow](https://basescan.org/address/0x0B8D553157cCe9cCc596f9433d72Eb09C23F092A) is historical only and excluded from registration.

References: [ENS decentralized websites](https://docs.ens.domains/dweb/intro), [resolver writes](https://docs.ens.domains/resolvers/writing), [Public Resolver](https://docs.ens.domains/resolvers/public), and [community Alchemix/Gelato renewal example](https://github.com/The-Wary-One/self-repaying-ens).

## Rabbit Hole meeting rooms

Every creator wallet has its own small video, voice and chat room.

1. **Open it:** connect your wallet, open your creator blip and choose **🕳️🐇** (hover for the room description). Enter a name and sign one message. Signing is free and needs no gas. The room stays open while that tab is open.
2. **Share it:** use **📋 Copy invite link** on your blip or the **Copy** button inside the room. The link looks like `…/rabbit-hole/?host=<your wallet>&room=lounge`. **🔐 New private room** opens a second room with a random name that only people holding that link can find.
3. **List it (optional):** in **My creator**, tick **Show a "Knock on my Rabbit Hole" button** and publish. Visitors then see **Knock on <name>'s Rabbit Hole** on your blip. This is the signed `rabbitHole: true` field. It is omitted when off, so older signed records don't change.
4. **Knock:** guests connect their wallet and sign too. Before knocking, the guest's browser checks that the room is really held by the host wallet in the link. The host sees each knocker's verified wallet, then chooses **Buzz In** or **Decline**.

How it works and what to expect:
- Video, audio, chat, reactions and files (up to 5 MB) go directly between browsers over encrypted WebRTC. Every guest connects to every other guest. Nothing is recorded or stored; chat disappears when you leave.
- Wallet proofs last 12 hours per tab. Each guest's proof is tied to their own connection, so a copied proof can't be reused by someone else. A signature proves wallet control, not real-world identity.
- Anyone who knows a room link can try to take that room's address before you open it. Guests will refuse to join, because the wallet check fails, but the room is blocked until it's free again. If that happens, open a **New private room**.
- Practical limit: about 6 people with video; the hard cap is 12 guests.
- Introductions between browsers use the free public PeerJS service, and there is no TURN relay server. Some strict corporate or mobile-carrier networks can block direct connections.
- [`rabbit-hole/index.html`](../rabbit-hole/index.html) is one standalone file, so it can be pinned to IPFS and opened from any gateway.
- **Radio:** 🎵 plays and pauses; the station button switches between **🎼 WQXR** classical and **🎸 DecentBusking**. DecentBusking plays its live [JukeLoop radio](https://thejollylama.github.io/DecentBusking/) track by track from IPFS, kept in step with the broadcast and showing the current song. Each person's radio is local to their own browser and isn't sent to other people in the room.

## Creator sale orbits

Hover over a signed creator’s blip to spread its verified sale tokens. Choose a
token for its terms, or tab/tap **Editions** for the full selectable list. The
ring shows up to 16 sale offers; the list includes every verified result.
An edition connection uses its matching offer when visible. Otherwise the ring shows an edition-details button, not a buy button. It remains available when inventory is unverified; it makes no claim that the edition is for sale.
The space between the creator and the emblems is part of the hover area.
Click an emblem to keep its edition card open. Its **collectible front** and
**Buy** button both start the same one-edition checkout at the displayed price.
An authorized MetaMask account on Base can proceed directly to the wallet
after the checks. A separate token approval may be needed; gas is extra.
The card tells the story of this release, with its website, repository, tagged
release notes and links to public creator profiles. A shared repository or
declared project link is labeled as such, not evidence of authorship. Browsing does not
connect a wallet. **Editions** alone does **not** mean anything is for sale.

Two Base sources qualify: the existing sidecar-aware project sales reader for
the current signed profile, and known official v0.2 collection releases for
which `creatorOf` matches that wallet. The latter also verifies the IPFS URI,
mint count, active USDC terms and actual escrow balance against **all** active
reservations for that token. The scheduled inventory supplies candidate IDs,
never live stock. A GitHub name, project association, balance or local draft is
not attribution. This is not a resale index, nor a list of all minted series.
The ring and card header use the curated project emblem or the signed project
image. The separate collectible front must match the edition's on-chain URI;
missing fronts are labeled unavailable, not substituted with project art.
Project sidepanels use the same card for project-bound listings and official
editions matching a unique signed repository association for that creator.

At most one visible creator is checked automatically per map visit. Other
checks require interaction; there is no polling. Legacy escrow discovery uses
read-only batches of 32 calls at a fixed block and stops above 128 listings;
the project reader stops above 100 seller listing IDs. Observations expire 90
seconds after the block timestamp. Expiry disables buying without dismissing
the selected card. **Recheck availability** updates it in place; a vanished
listing is never silently replaced by a different purchase.

Checkout reuse: the official lane matches the emblem manifest’s token, CID and
exact listing URL, then calls Canopy’s `openEmblemOffer`. The project lane
uses DecentMarket’s `SupporterPurchase` (`js/supporter-purchase.mjs`, `a617442`)
with Canopy’s ethers runtime and the published collection/minter/listings triple.
For creator listings, **Buy** starts one purchase of the displayed edition. A
progress screen blocks other Canopy actions while MetaMask requests an exact
USDC approval (only when needed) and then purchase confirmation. There is no
second Canopy confirmation between wallet prompts. Final project success
requires a matching `Purchased` event and two canonical confirmations. Canopy
returns to the edition with a receipt, rechecks stock and reads the buyer's
ERC-1155 balance at the purchase block. The brief notification links to BaseScan;
explorer indexing can lag. Unknown balances are not shown as zero. A pending local journal permits receipt-only
recovery from **Editions**, including after sellout. Do not resend an uncertain
transaction or clear browser storage until it is reconciled.

**Supporter connections.** On the Creators map a turquoise line means a
published creator's wallet bought that specific edition, not that they still
hold it. Open the edition to follow it to its project (or its issuer if no
unique project is linked). A project's existing fund connections remain
separate; support does not enroll a buyer in a school or pool.

Coverage begins at Base block **66,548,000**, not contract deployment. The
six-hour inventory job indexes `Purchased` log candidates from both Market
contracts. The browser rechecks matching public wallets' canonical receipts,
listing-to-token identity at the purchase block and actual ERC-1155 delivery.
An approval, gift, mint or balance alone cannot draw a line. Historical checks
need an RPC that serves the relevant blocks; failed reads are not zero sales.
The map checks on open and after a local purchase, without connecting a wallet.
**Refresh supporter connections** in Data notes checks again. A browser check
adds up to 80,000 blocks beyond the bundled index; the status reports coverage.

## Keep your record

**Sign & download portable record** exports signed JSON. Import it again using the same wallet, or pin it independently. Every update has a revision and previous CID; stale/conflicting edits must reload the latest version before signing again.

Limits: 20 projects, 10 Decent funds (30 supported projects each), 10 related projects per project, 30 funding sources, 40 journey updates and 16 KB per canonical profile. New records use format version 2. Version 1 records remain valid and verifiable. Public discovery currently uses a GitHub index and relay; it is not fully decentralized or guaranteed permanent.

Publish only information you mean to make public. Wallets, links, signatures and public history can be copied permanently. Clearing a local draft cannot remove IPFS copies. There is no signing-key recovery or public removal flow yet.

Signed image URLs stay unchanged. The canopy can serve a bundled copy of a known IPFS image when its bytes have been verified against its CID; this avoids public-gateway rate limits and includes the image in the whole-site IPFS pin. Currently TheJollyLaMa's avatar is bundled this way. Other images still load from their declared URLs; a failed image shows **Artwork unavailable** rather than a broken-image icon.

Local card edits and participation imports are a separate prototype: browser-only, explicitly unverified and not publication. Location consent does not cause the app to invent coordinates from city names.
