# Project artwork

## Reusable art and style libraries

DVert Studio can read the project's ENS avatar/header and a portable library from
the **`eth.decentagency.assets`** text record. Its value is an immutable
`ipfs://CID` (or IPFS JSON path), not a comma-separated list of image hashes.
The `decent-project-art` version-1 manifest holds project identity, an optional
release label, style guidance and individually credited image URIs. Source images
may include IPFS directory paths. An ENS name or manifest is not a copyright license.

Build the library in Busking's **Project art & style** panel: load ENS art or choose
a local art folder, review selected files and credits, then pin the library publicly.
Follow **Review ENS art record in Canopy** to inspect and approve only the text-record
change. The manifest must be readable, nonempty, credited and associated with this
project (or generic). Other project records and payment addresses are preserved.

After a confirmed Supporter re-version mint, **Review project ENS & version
children** preloads the current art pointer. Replace it with the new library CID if
the artwork changed. The existing reviewed resolver transaction updates the project,
current role and new version child together; previous version children retain their
old art pointers. Base minting and Ethereum ENS updates are separate approvals.
Nothing is published automatically or claimed synchronized in the background.

The schema is vendored unchanged from DecentBusking `js/project-art.mjs` into
`scripts/vendor/busking/project-art.mjs`. Reuse is through the existing
`editionRequests` / `prepareTreeStep` flow, including live authority and confirmed
Base mint checks. Run both repositories' affected artwork/ENS tests when changing it.

The project avatar, wide banner, creator's portrait and collectible are different images. An Office entry can have editorial artwork, but it is not a creator publication, mint authorization or evidence of ownership.

**Start from ENS:** enter the project's `.eth` name in **Project ENS**, or the
artist's name in **Creator ENS**. Canopy reads each name separately without
connecting to a wallet or uploading files. Available avatar, header, website,
display name and description fill empty fields. A manual entry takes priority.
If there is no public HTTPS website record but a supported IPFS contenthash is
present, the website opens through the name's `.limo` gateway. Missing records
can be supplied manually. Review the result and sign the normal publication.

The signed revision saves the reviewed links, not copies of external images.
Its project cover can prefill the first Supporter edition. A linked Base contract
with one associated project can show that project's declared ENS identity (or
its creator's declared identity if the project has none). A shared contract
keeps its neutral mark. These are project associations, not proof of contract
ownership, and no wallet, receiving address or ENS record is changed.

**Panel contract:** provide `<img data-project-avatar hidden>`, `<img data-project-banner hidden>` and, for a project with a creator record, `<img data-project-creator-avatar hidden>` in their visual containers, **without initial `src`**. A list thumbnail is `img[data-project-avatar][data-art-for="<exact project node id>"]`. `CanopyProjectArt.mount(container, node)` supplies `src`, `hidden`, `data-art-source` and the avatar's wayfinding initials; `spiral.js` already calls it after inserting the panel. `CanopyProjectArt.get(node)` is the same cached state the canvas draws. Do not substitute a project image for a creator portrait or vice versa. `scripts/project-art.js` is registered as a classic script between `project-ens.js` and `graph-identity.js`. The signer-only button uses `data-creator-project-edit="<project key>"`, `data-creator-wallet="<signing wallet>"`, and optionally `data-edit-project-art` to focus the avatar field. There is no editor key for an unsigned Office entry.

**Publication:** the avatar uses the original `projects[].image`. The optional banner uses one existing, signed, project-scoped `progress` link (`key: banner-v1-<UUID>`, `note: Updated the project banner.`, HTTPS image in `evidence`). This is intentionally not a new JSON property. The relay, publisher, Market Studio and Busking campaign verifier reserialize records and compare exact bytes. Adding an optional field would break those pinned readers on new signatures. They can instead verify and display this ordinary update unchanged. `DecentCreatorRecords.projectBanner` reads it; changing it replaces that one entry, clearing it removes it. Other projects, updates, older signatures and drafts aren't migrated. No second signature or local-only art preference is needed. Existing publication limits, including the 40 journey entries and 16 KB signed profile limit, still apply.

**Selection:** valid explicit project artwork wins per slot. For a known catalog product, a reviewed tree emblem (or the Agency's pyramid) is preferred to automatic art. Three exact historic Jolly avatar URLs have newer reviewed marks for map use; this is a display choice, not a rewrite of an old publication. Other signed URLs are not matched by name or repository. Without explicit or curated art, the exact project's ENS records are resolved read-only (`avatar`, and `header`/`banner`/`com.twitter.header`). A repo-specific donor is shown while ENS is loading or unavailable, with source labels distinguishing a site preview from a logo. Unsourced projects use deterministic colored initials and no banner; no GitHub owner, Discord profile, parent's ENS, guessed name or shared-repository sibling supplies identity.

**Sources:** the 13 reviewed editions use [`canopy-emblems.mjs`](../scripts/canopy-emblems.mjs) and its [art credits](../assets/creator-canopy/logos/art-credits.txt). Large DecentBusking and small DBuskRadio intentionally share the approved DBusker face. Only the radio widget has a small lower-corner signal badge, taken from its own site. Other small donor images have immutable source revisions and upstream notices in [`assets/project-art/SOURCES.txt`](../assets/project-art/SOURCES.txt). The qArt-code favicon/header use its pinned upstream URLs. Office projects only inherit reviewed product-specific ENS names from `data/agency-map.json` or that product's release evidence. The `banner` and `com.twitter.header` conventions are in `data/ens-project-deployments.json`; no read of a wallet's primary name runs for projects.

**Rehearsal:** with the local site at `127.0.0.1:41873/DecentCanopy/`, run `PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node test/browser/project-artwork.mjs`. Set `CANOPY_DOWNLEVEL_VALIDATORS` to comma-separated absolute paths to the pinned Market and Busking `creator-records.js` files to verify the mock publication with those exact consumers. This does not contact a live wallet, IPFS service or relay.
