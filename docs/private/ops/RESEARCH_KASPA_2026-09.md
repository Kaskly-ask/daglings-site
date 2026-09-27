# Kaspa in September 2026: ZK, Based Rollups, Covenants, Tokens and Tooling, and What It Means for Daglings

Kaspa's programmability is now live on L1. The Toccata hard fork activated on mainnet on June 30, 2026 (DAA score 474,165,565, about 16:15 UTC). It added covenants, covenant IDs, native Groth16 and RISC Zero proof verification, and partitioned sequencing commitments for "based" ZK apps. Daglings can build its mint server, burn-split purchases, commit–reveal packs and covenant-held wager escrow on L1 today. It should hold off on relying on ZK-verified match replays, a finalized covenant NFT standard, and DAGKnight.

## TL;DR

- **Protocol status:** Crescendo (10 BPS, May 5, 2025) and Toccata (covenants plus ZK opcodes, June 30, 2026) are both live on mainnet. rusty-kaspa v2.1.0 (September 2026) is the current mandatory node release. DAGKnight, 100 BPS and full vProgs have not shipped; press coverage puts them in 2026–2027 and 2027, and their dates have slipped more than once.
- **Tokens and NFTs:** KRC-20 and KRC-721 are still indexer-interpreted inscriptions. The Kasplex KRC-20 indexer exploit on September 20, 2026 showed that "the indexer decides what it means," with pool losses of 94–99.6%. The ecosystem is moving to covenant-native, consensus-enforced tokens (KCC-20). The covenant NFT convention (KCC-721) is still a draft, demoed only on testnet-10.
- **Recommendation for Daglings:** build now on L1, with a server-built two-output purchase transaction, a txid-seeded roll, a covenant commit–reveal pack, and covenant escrow settled by a server-signed verdict. Mint cards as KRC-721 for marketplace reach, but design for migration to KCC-721. Treat ZK-verified replays and based-rollup escrow as a 2027 upgrade path, not a launch dependency.

## Key Findings

1. **Toccata changed what "a contract on Kaspa" means.** Before June 30, 2026, anything programmable on Kaspa ran either in an off-chain indexer (KRC-20/721) or on an EVM L2 (Kasplex, Igra). Consensus now enforces state transitions directly on UTXOs. The Kaspa docs describe the pattern as "a UTXO that requires its spend to create a valid successor". Script can also verify Groth16 and RISC Zero Succinct proofs.
2. **"Based" means L1 does the ordering.** Kaspa core defines a based app as "an off-chain app state machine whose user operations are ordered on Kaspa L1 and whose state transitions settle through a covenant proof." KIP-21's per-app "lanes" mean an app only has to prove its own activity, not the whole DAG.
3. **The L2s are live but not ZK-secured.** Igra (mainnet March 19, 2026) and Kasplex L2 are EVM based rollups: Kaspa orders their transactions and holds the data. Kasplex's mainnet was announced for August 31, 2025, delayed, and confirmed in a late-September 2025 Kasplex post saying it "has officially launched its zkEVM Layer-2 mainnet". Neither has shown validity proofs settling on L1, despite the "zkEVM" and "first based ZK rollup" branding. Their bridges rely on multisig, attestation and manual trust. The September 2026 exploit ran through both.
4. **Indexer-based NFTs carry a real correctness risk.** A KRC-721 card is valid only because indexers agree to interpret it. Because block bodies are pruned after about 30 hours, provenance depends on indexers and archival operators keeping the history.
5. **Everything Daglings needs for lore is exposed by RPC.** That includes parents (block width, up to 16), merge-set blues and reds, chain-block status, and a new `GetBlockRewardInfo` RPC that returns `blockColor` (BLUE/RED/UNKNOWN).

## 1. Protocol State (as of September 27, 2026)

### Crescendo (May 5, 2025)
- KIP-14 moved mainnet from 1 to 10 blocks per second. Activation was at DAA score 110,165,000, projected for May 5, 2025 around 15:00 UTC, with the rusty-kaspa v1.0.0 release dated March 31, 2025.
- Key parameters from KIP-14: max 16 parents; K=124; mergeset limit 248; finality depth of 12 hours (432,000 blocks); merge depth bound of 36,000 blocks. The pruning depth was rounded up to about 30 hours (down from about 51 hours at 1 BPS).
- Crescendo also brought transaction introspection opcodes (the first covenant primitives) and the storage-mass rules (KIP-9). It closed KIP-1, the Rust rewrite.

### 2026 releases of rusty-kaspa
| Release | Date | What matters |
|---|---|---|
| v1.1.0 | March 2026 | VSPC API v2 (`GetVirtualChainFromBlockV2`), which returns virtual-chain updates plus per-chain-block accepted transactions "in a single flow". Also a RocksDB preset system for HDD archive nodes, an in-house Stratum bridge (beta), and DB schema v6. |
| v1.3.0-toc.5 | June 3, 2026 | Mainnet pre-activation sanity pre-release for Toccata. |
| v2.0.0 | June 5, 2026 | Toccata mainnet release (KIP-16, 17, 20, 21). P2P protocol v10 was enforced from 24 hours before activation. |
| v2.0.1 | June 15, 2026 | RPC for seq-commit state and lane proofs, Wasm SMT sync notifications, covenant-binding fixes. |
| v2.1.0 | ~September 22, 2026 | P2P protocol v11 with chunked IBD (20 MiB chunks), max P2P message size cut from 1 GB to 256 MB, 2 MB wire block limit, Stratum bridge hardening, standalone ZK SDK crate (`kaspa-txscript-zk-sdk`). Press describes it as mandatory. |

### Toccata (activated June 30, 2026)
- The date slipped from May 5, 2026, then from a June 5–20 window, to June 30. Michael Sutton explained why on April 3, 2026: "Once zk circuits and runtimes bind to a sequencing commitment hashing structure, later structural changes become breaking changes."
- **Fee market change:** the minimum relay fee rate went from 1 to 100 sompi per gram. The node policy is `100 sompi * max(compute grams, 2 * transaction bytes)`. This is mempool policy, not consensus, and wallets using the RPC fee estimator needed no change. The transaction `mass` field was renamed `storageMass`.
- **Node hardware (Toccata guide):** minimum 8 cores, 16 GB RAM, 640 GB SSD, about 80 Mbit/s. Specs went up partly because of "the doubling of the transient mass limit to allow ZK-STARK proofs."

### DAGKnight and beyond
- DAGKnight is a parameterless, adaptive successor to GHOSTDAG. Sutton's July 2025 plan was to bundle it with the ZK L1↔L2 bridge. Toccata took the ZK half, and DAGKnight has not shipped. On August 22, 2026, a GitHub issue against kaspa.org noted that the site still called Toccata "next" and that "DAGKnight is next."
- Cointribune (September 24, 2026) reports that DAGKnight was "once floated for the third quarter of 2026" and is "now more often mentioned for 2026-2027." It puts a stepped climb to 25, 40 and then 100 BPS at a 2027 hard fork. These are indicative dates, not commitments.
- **Throughput and confirmations:** the network runs at 10 BPS. Confirmations take seconds and are dominated by network latency. The nearest usage datapoint I found is a @KaspaBuilders snapshot from January 11, 2026 (via kaspa.news) showing "roughly 10 TPS average" — far below capacity; I found no authoritative September 2026 figure for TPS or fees.

### Pruning and archival
- A default pruned node keeps about 30 hours of block bodies and transaction payloads. The v1.0.0 release notes say "the pruning period has shortened from approximately 50 hours to 30 hours". `--retention-period-days` (minimum 2) extends it. Headers, the UTXO set and proofs of work are kept.
- Archival nodes (`--archival`) are volunteer-run. The Kaspa Wiki cited 1.9 TB in February 2025, and new archival nodes must be seeded from existing operators. A kaspa.news report of January 12, 2026, citing core developer @coderofstuff_, said "archival node storage from May 2024–Nov 2025 dropping from 3.6TB to 1.4TB after compaction." No official registry of archival operators exists.

## 2. Smart Contracts and L2: The Official Programmability Roadmap

### The "dual landscape" (Michael Sutton, April 3, 2026)
1. **Native L1 covenant programming**, for peer-to-peer apps "including surprisingly complex stateful multi-contract flows," written in **Silverscript**. Silverscript was started by Ori Newman, Michael Sutton, IzioDev and Manyfest.
2. **Based ZK applications**, using ZK verification opcodes, sequencing-commitment access and KIP-21 partitioned sequencing commitments. Proof-of-concept work by Maxim Biryukov includes "inline zk covenants and based zk covenants with a KAS canonical bridge."

### Definitions as core uses them
- **Based rollup / based app:** user operations are ordinary v1 L1 transactions in an app-specific *user lane*, with the operation in the payload. The app state machine runs off-chain, and a settlement covenant verifies a proof that the executor consumed the right lane activity and moved from the old state commitment to the new one. "Based" means the system "fully follow[s] L1 sequencing and cannot add or drop transactions."
- **Based ZK rollup:** the same, with a validity proof (Groth16 or RISC Zero) checked by the L1 covenant. That makes canonical, trust-minimized bridging possible. Background is in the research posts "On the design of based ZK rollups over Kaspa's UTXO-based DAG consensus" and "L1-L2 canonical bridge entry/exit mechanism."
- **vProgs (verifiable programs):** the long-term goal of *synchronously composable* verifiable programs, as in the vProgs yellow paper. Sutton is explicit: "We are not there yet." Today's target is standalone based ZK apps that talk to each other through L1 proof-based bridging. The `vprogs` repo (mainly Hans Moog) is a Rust runtime for based computation and RISC Zero proving, "a source of patterns, not yet a stable external developer API." A first vProg demo (tic-tac-toe, "proofs settling on Kaspa") was reported on testnet around September 26, 2026.
- **Logical zones and atomic composability** are vProgs-era concepts in the yellow paper. None of them is live.

### KIP status
| KIP | Title | Authors | Status (September 2026) |
|---|---|---|---|
| KIP-9 | Storage mass (UTXO bloat control) | — | Live (Crescendo) |
| KIP-10 | Transaction introspection opcodes | — | Live (Crescendo) |
| KIP-14 | Crescendo hard fork (10 BPS) | Michael Sutton | Active, live May 5, 2025 |
| KIP-15 | Canonical transaction ordering and sequencing commitments | Mike Zak, Ro Ma | Active |
| KIP-16 | ZK precompile opcode (Groth16 + RISC Zero STARK) | Alexander Safstrom | Live (Toccata); merged February 5, 2026 (PR #775) |
| KIP-17 | Covenants and improved scripting | Ori Newman | Live (Toccata) |
| KIP-20 | Covenant IDs | Michael Sutton | Live (Toccata) |
| KIP-21 | Partitioned sequencing commitment with O(activity) proving | Sutton, Biryukov, Moog | Live (Toccata) |
| — | Script-engine pricing policy | core | Implemented at Toccata; KIP was "pending" in April 2026 |
| — | DAGKnight | Sutton, Sompolinsky | Research/implementation; not scheduled |

**KCCs (Kaspa Calls for Conventions)** are a new, non-consensus standards track at `kaspanet/kccs`. Per third-party tracking, KCC-0 (the process document) reached Final on September 21, 2026. KCC-1, KCC-2 and KCC-20 (the fungible covenant token convention) remain Draft. KCC-0021 (covenant token metadata, PR #6, July 23, 2026) is already running in production readers. The KCC-0402 payment channels proposal has a reference implementation "proven on Kaspa mainnet."

### Kaspa Research Fund / KII
I found no 2026 primary source on specific Kaspa Research Fund or Kaspa Industrial Initiative grants to ZK work. The core ZK work (KIP-16, KIP-21, vprogs) is attributed to named core contributors. The Kaspa Ecosystem Foundation (KEF) co-launched and funds Kasplex. The one 2026 community-funding datapoint I found is a community vote approving $25,000 in KAS to sponsor Imperial College London's AI Agent Hackathon (June 2026).

### Live vs testnet vs proposal (September 27, 2026)
| Item | Status | Notes |
|---|---|---|
| 10 BPS GHOSTDAG (Crescendo) | **Mainnet** (May 5, 2025) | |
| Covenants, covenant IDs, tx v1, script pricing (Toccata) | **Mainnet** (June 30, 2026) | Consensus features |
| ZK verify: Groth16 + RISC Zero Succinct | **Mainnet** (June 30, 2026) | Sutton's April post said the RISC Zero STARK mainnet activation was still an open decision; the docs now list both as mainnet |
| KIP-21 lanes / seqcommit opcode | **Mainnet** (June 30, 2026) | |
| Silverscript compiler | **Mainnet-usable, pre-1.0** | Docs: "release and audit status still need attention" |
| Argent (actor-style multi-contract frontend) | Experimental | |
| vprogs runtime | Experimental; first demo on testnet (~Sept 2026) | Not a stable API |
| KCC-20 covenant tokens | **Mainnet (draft convention)** | 127 tokens per KasStacker; Kron DEX live since July 25, 2026 |
| KCC-721 covenant NFTs | **Draft / testnet-10 demos only** | No KCC-721 file in kaspanet/kccs |
| KRC-20 / KRC-721 (indexer) | **Mainnet** | Off-chain interpretation |
| Igra EVM based rollup | **Mainnet** (March 19, 2026) | Not ZK-proven |
| Kasplex L2 EVM | **Mainnet** (late Sept 2025, after a delayed Aug 31 target) | Not ZK-proven despite "zkEVM" name |
| DAGKnight | Proposal/R&D | Press: 2026–2027 |
| 25→100 BPS | Proposal | Press: 2027 |
| Full vProgs (synchronous composability) | Research | Press: 2027+ |
| Sparkle (Aspect's 2024 ZK L1.5 design) | No evidence of shipment | In practice superseded by Toccata/vProgs |

## 3. L2 and Application Projects

**Igra Network (Igra Labs, Zug)**
- **What:** an EVM-compatible based rollup. Kaspa miners sequence Igra transactions, which is claimed to give MEV resistance "without a centralized sequencer."
- **Mainnet:** public mainnet March 19, 2026, after a testnet that processed "over 730,000 transactions across 21 million blocks with zero state divergence." Audited by Sigma Prime. Launch partners included Kaskad (Aave-style lending), ZealousSwap, Hyperlane (USDC.e), and KAT Bridge (KRC-20/721 bridging).
- **Token:** the IGRA public auction (March 28 to April 3, 2026) cleared at 0.1652 iKAS per IGRA, with 49.36M tokens sold to 528 bidders.
- **Security model:** state consistency is checked by an "attestation system," not validity proofs. KAS wraps 1:1 to iKAS through a bridge described as "trust-minimized." During the September 2026 exploit, ChainCatcher and KuCoin reported that "Igra has suspended iKAS withdrawals to Kaspa L1 and Hyperlane transfers," and Igra held the exploiter's exit requests. So exits are currently permissioned. Performance claims of "3,000+ TPS, sub-second finality" come from the press release, and ZK proving is only an aim ("We aim to be the first based ZK rollup on Kaspa"). Block-STM parallel execution is planned for H2 2026.

**Kasplex (KRC-20/KRC-721 indexer + Kasplex L2)**
- **What:** the original KRC-20 inscription protocol and indexer, plus an EVM L2 branded "Kasplex zkEVM" and built with KEF.
- **Architecture:** a based rollup that uses Kaspa's `ordered_history_merkle_root` for ordering. "Sequencing and data availability are managed by Kaspa's Layer 1, eliminating centralized sequencers." Bridged KAS is the only gas token (18 decimals). The EVM version is Shanghai and the base fee is 2000 gwei. RPC is `evmrpc.kasplex.org`.
- **Mainnet:** a Barchart release (August 6, 2025) announced the "zkEVM mainnet going live on August 31," but KasMedia (September 2, 2025) reported a delay "not because of bugs or technical blockers," and Kasplex confirmed in a late-September 2025 X post that it "has officially launched its zkEVM Layer-2 mainnet." I found no public evidence of ZK proofs; "zkEVM" should be treated as branding.
- **Bridges:** the KAS bridge is run by the Kaspa Foundation. The KRC-20 bridge (with KAT and Zealous) uses 3-of-5 relayer multisig. Gate integrated Kasplex L2 deposits and withdrawals. USDT and USDC were bridged in from BNB Chain around April 2026.
- **Activity:** Kasplex's own monthly report shows about 35,379 transactions and about 1,141 per day. That is modest. Kasplex also has a DefiLlama page.

**Covenant-native L1 projects (post-Toccata)**
- **Kron:** a DEX and launchpad fully on L1 covenants, launched July 25, 2026. A Hashlock audit (September 2026) rated its four covenants "Secure," with 1 medium and 13 low findings. It demoed a covenant NFT marketplace on testnet-10.
- **Others, per KasStacker's verified list:** DAGmate (chess for KAS stakes), Koracle (oracle), Kaspire (covenant-ready wallet) and Warda. KasStacker's covenant census found about 188k covenant instances, mostly KasWare vaults (185,001, 0 live), plus 127 KCC-20 tokens with 3,184 live states.

**Sparkle:** a 2024 proposal by Aspect (Anton Yemelyanov) for ZK proof verification and zk-rollups as a "Layer 1.5." I found no evidence that it shipped. Its goals are now covered by Toccata's KIP-16 and KIP-21.

## 4. Native Tokens and NFTs

**What a Kaspa NFT is today (KRC-721):**
- A JSON inscription (`{"p":"krc-721","op":"deploy"|"mint"|...}`) goes into a P2SH commit–reveal transaction pair. Kaspa validates only the transaction; indexers (the Kasplex/KaspaCom `krc721d`, public at `mainnet.krc721.stream`) decide what it means.
- **Fees:** deploy is 1000 KAS. The per-token pre-mint or mint "security budget" is 10 KAS, as implied by the docs' example of "1050 KAS (1000 KAS for the deployment + 50 KAS for the pre-mint)". Optional royalties range from 0.1 KAS to 10,000,000 KAS and are paid in the mint transaction's first output. Mint order is randomized.
- **Metadata:** must be `ipfs://`; the indexer "will accept any URL during deployment without validation, only tokens with IPFS-compliant URLs will be processed." The art therefore lives on IPFS, not on Kaspa.
- **Marketplaces:** KaspaCom (KRC-20, KRC-721 and KNS; about 200 NFT collections at the time of an earlier interview; trades use a "Third Party Escrow service"). Wallet support includes KasWare, Kasperia and Kaspire. The KaspaCom `krc721` repo is now labelled "an archive repository created for public access."

**The September 20, 2026 exploit shows the model's weakness.** An attacker used empty signatures and a script tweak (OP_NOT after OP_ENDIF) that Kaspa accepted as valid and the Kasplex indexer read as a real transfer. They moved 186,425,259 ZEAL and 54,397,983,246 NACHO out of a bridge custody address, recycled them through the Igra and Kasplex L2s, and drained Zealous Swap pools by 94–99.6%. Kaspa L1 and native KAS were unaffected. The fix requires patching and *reindexing history*. The NACHO community said it will move to KCC-20.

**Covenant-native alternatives:**
- **KCC-20** puts transfer rules in the covenant itself, so "a token can only move by satisfying conditions that Kaspa nodes check as part of consensus." It is live on mainnet as a draft convention, with independent indexers (kcc20.info, kascov, and KaspaCom's covenant explorer).
- **KCC721** (a KaspaHUB21 proposal, not yet in kaspanet/kccs) represents "collections, mint commitments, and individual NFTs as covenant UTXOs." Ownership is "the owner key committed to the current unspent NFT covenant state." It is experimental.
- **KCC-0021 metadata** fixes an image hash in the genesis payload "so the art cannot be swapped after launch." It was designed so "a future covenant NFT can reuse the name/image/image_hash shape."

**Permanence:** after about 30 hours, a pruned node no longer holds the inscription payload. Only archival nodes and indexers keep the full history. A covenant NFT does better here: its current state lives in the UTXO set, which every node keeps indefinitely. Its history still needs archival data, and its art still needs IPFS or a hash-pinned URL.

## 5. Developer Tooling

- **Nodes and RPC:** rusty-kaspa v2.1.0 offers gRPC and wRPC (Borsh/JSON). `kaspad --utxoindex` is needed for address and UTXO queries. The Public Node Network (PNN) is reachable through the "resolver" (the Aspectron PNN was updated to v2.1.0).
- **Key RPCs for Daglings:** `GetBlock` (header parents, verbose `mergeSetBluesHashes`/`mergeSetRedsHashes`, `isChainBlock`, `selectedParentHash`); `GetVirtualChainFromBlockV2` (accepted transactions per chain block, with `minConfirmationCount`); `GetBlockRewardInfo` (new: `blockColor` BLUE/RED/UNKNOWN, `confirmationCount`, `mergingChainBlockHash`); the fee estimate RPC; and Toccata seq-commit and lane-proof RPCs.
- **WASM/TypeScript SDK:** part of rusty-kaspa. It builds, signs and submits transactions from a browser or Node, including multi-output transactions and payloads. v2.0.1 added Wasm notifications and covenant-binding fixes. JavaScript code should use `storageMass`, not `mass`. A Python SDK is "in beta and nearly complete" (kaspa.org/build).
- **REST:** `api.kaspa.org` (kaspa-rest-server, running on simply-kaspa-indexer) offers `/blocks/{hash}`, transaction search, address UTXOs and `/info/*`. The maintainers warn that "any third party integrator which depends on the api should make sure to run their own instance." Alternatives include kas.fyi's developer API, NOWNodes and CryptoAPIs.
- **Explorers and indexers:** explorer.kaspa.org, kas.fyi, Dagscan (Igra), `krc721.stream`, Kasplex API, kcc20.info, KaspaCom Covenant Explorer.
- **Covenant tooling:** Silverscript (pre-1.0; "SilverScript Studio" by Kaspero Labs on mainnet), Argent (experimental), `kaspa-txscript-zk-sdk` (v2.1.0), and the docs.kaspa.org Toccata guide with its "Agent Brief" for coding agents.
- **Wallets:** Kaspa NG (reference), KasWare (browser; KRC-20/721; vaults), Kasperia, Kastle, Kaspium (mobile), Tangem (hardware card), and Kaspire (claims support for "KAS, KRC20, KRC721, KNS, KCC20, and Kasplex/Igra L2 assets"). Browser-mint flows should expect KasWare or Kasperia injection. Covenant signing support varies from wallet to wallet.

## 6. Economics and Network

- **Price and supply:** KuCoin's price page listed KAS at "$0.03487" with a market cap of "975.95M USD" and "27.69B KAS in circulation" out of 28.7B max (as of September 8, 2026); Bybit showed "$0.03973927" and a "total market cap of $1.10B" with 27.72B of 28.70B circulating on September 24, 2026. Emission follows a monthly smooth decay and is near the end of its curve. Around Toccata, AMBCrypto reported that KAS "rallied 20.38%, from a low of $0.0266 on Thursday, June 25, to $0.032," then "shed 7.8% within 10 hours"; CoinAlertNews (June 30, 2026) described a move of "almost 10%" from around $0.028 toward $0.037.
- **Mining:** it is ASIC-dominated kHeavyHash proof of work. The most recent hashrate figure I found is "around 483.6 PH/s" (with "250 recently active miners" and "688 public nodes") in a @KaspaBuilders snapshot of January 11, 2026, via kaspa.news. KuCoin's KuMining added KAS "in August 2026," per a CoinMarketCap AI summary, which says the platform "has served over 200,000 users and recorded more than $25 million in total sales."
- **Burn address:** Kaspa has no protocol burn. The "burn address" is a community-recognized unspendable address, and coins sent there leave circulation because no key can spend them. Daglings should verify the exact address string against at least two independent sources before hard-coding it.
- **Institutional:** I found no verified Kaspa ETF approval or listing in my 2026 sources. Treat any ETF claims as unconfirmed.
- **Governance:** there is no on-chain governance. KIPs are merged by core, and hard forks require node operators and miners to upgrade. KCCs are the new convention track. Community treasury votes exist. Ecosystem entities include KEF (Kasplex funding), KAT (the transparency alliance behind the KRC-20 bridge), and the Igra Association (a Swiss DAO).

## 7. Risks and Open Questions

- **Governance and trust friction:** Shai Wyborski (co-author of PHANTOM/GHOSTDAG) has publicly criticized rivalry between Kasplex, Igra and vProgs, alleged hidden Kasplex protocol details and fees, and called KEF "reckless" after the exploit. These are his opinions, but they show real disagreement among the people building the application layer.
- **L2 centralization:** neither EVM L2 has shown L1-verified validity proofs. Exits depend on operators, as Igra's manual iKAS exit shows, and bridges depend on multisig relayers. Igra's "trust-minimized" label is a marketing claim.
- **Based-ZK maturity:** the primitives are on mainnet, but no production based ZK rollup with a canonical bridge was found as of September 2026. Silverscript is pre-1.0, and Kron's audit notes that "no static analysis or fuzzing tools existed for the language at the time."
- **Permanence:** pruning keeps about 30 hours of payloads, and archival coverage is volunteer-run. NFT history lives with indexers and archivists; art lives on IPFS, which needs pinning.
- **Regulatory:** wagered duels paid in KAS may count as gambling in many places, even as skill games (compare Kaspa Games' "not a gambling casino" positioning). Selling random packs has loot-box implications. Get legal advice before launching wagers.

## Applied Section: Daglings

### (a) Where to mint cards

| Option | Permanence | Cost per mint (approx.) | Decentralization | Marketplace/wallet support | Anchor to a real block |
|---|---|---|---|---|---|
| **KRC-721 (indexer)** | Indexer + archival + IPFS | Collection deploy 1000 KAS once; ~10 KAS security budget per mint plus a small network fee | Weakest: meaning set by off-chain indexer (see Sept 20 exploit) | **Best today**: KaspaCom, KasWare, Kasperia, Kaspire | Yes: mint/reveal tx lands in real blocks |
| **KCC-721-style covenant NFT (L1)** | Current owner in the UTXO set (every node); history archival; art hash-pinned | Network fee only (≈0.002 KAS at the 100 sompi/gram floor for a ~2,000-gram tx, my estimate) plus the UTXO's locked KAS | **Strongest**: ownership rules enforced by consensus | Emerging: draft standard; Kron marketplace on testnet only; Kaspire/kascov readers | Yes: genesis tx is in a real block and covenant ID is permanent |
| **Igra / Kasplex L2 (ERC-721)** | L2 node state; data posted to L1 | Low gas (Kasplex base fee 2000 gwei in bridged KAS) | Middle: based ordering, but bridges and exits are operator-trusted | EVM tooling; thin Kaspa-native NFT marketplace support | Indirect: an L2 tx maps to an L1 carrier tx |

**Verdict:** launch on **KRC-721** for liquidity and wallet display. The ~10 KAS per mint (about $0.35 at $0.035/KAS) is acceptable per pack. Build the card identity so it can migrate: canonical card ID = the purchase txid plus an index. Keep art in IPFS, with a sha256 hash inside the metadata. When KCC-721 or an equivalent covenant NFT convention is finalized and KaspaCom lists it, likely 2027, offer a one-way "reforge" into covenant NFTs through a snapshot-claim covenant. That pattern was already shown for KRC-20 to KCC-20 on testnet-10. Avoid the EVM L2s for the canonical card; their bridge trust model is the weakest link for a one-of-one asset.

### (b) Mint server and the two-output purchase

- **Transaction:** build a standard transaction with the SDK: inputs from the buyer; output 0 = treasury (50%); output 1 = burn address (50%); plus change. Put a Daglings payload in the transaction, such as `{"app":"dgl","v":1,"species":...,"order":...}`. Payloads are allowed, and KIP-21 lanes are optional. Have the buyer's wallet sign it (KasWare or Kasperia `signPsbt`-style flows), or have the buyer pay an invoice address and let the server sweep. Signing by the buyer gives better provenance.
- **Fees:** use the RPC fee estimator; never hard-code, because the floor rose 100× at Toccata. At the 100 sompi/gram floor, a simple 1-input, 3-output transfer costs in the thousandths of a KAS (my estimate), a negligible fraction of a cent. **Storage mass (KIP-9):** small outputs raise mass sharply. By my own reading of the KIP-9 formula, outputs below about 0.1 KAS can fail on mass, so keep both the burn and treasury outputs well above dust. Test on testnet-10.
- **USD pricing:** quote in USD, convert to KAS at order time with a short-lived quote (60–120 seconds), and check the outputs against the quote when the transaction is accepted.
- **Verifiable seeding:** do not seed from the txid alone, because the buyer controls the transaction and can grind txids to get a good roll. Use `seed = H(txid ‖ serverSeed_revealed ‖ acceptingChainBlockHash)`. `acceptingChainBlockHash` comes from `GetVirtualChainFromBlockV2`. Publish `H(serverSeed)` before sale. Anyone can then recompute `rollFor(species, seed)` from public data.
- **Commit–reveal pack on L1 (possible now):**
  1. Before a drop, the server publishes a commitment `C = H(serverSeed)` in a transaction payload, or better, as state in a Silverscript covenant UTXO.
  2. The purchase transaction references C.
  3. The reveal transaction spends the covenant. The script requires a preimage whose hash equals C, and the next state records the revealed seed.
  4. Anyone recomputes the cards.
  This needs no L2. With Toccata covenants, consensus can *enforce* the reveal: for example, a timeout path refunds the buyer if the server never reveals. Without covenants, you could only publish the commitment and ask players to check it.

### (c) Verifiable matches and escrowed wagers

- **Available now (L1 covenants):** a Silverscript escrow covenant holding both stakes, with three exits:
  - release to the winner on a **server-signed verdict**, where the verdict is the hash of the signed action log plus the winner;
  - a mutual-agreement path signed by both players;
  - a timeout refund.
  This is trust-minimized custody but trusted adjudication. DAGmate already runs chess for KAS stakes on covenants, which shows the pattern works.
- **Available in principle now, not yet practical:** *inline ZK*. Prove `replay(actionLog) → winner` in RISC Zero, and have the escrow covenant verify the proof with the KIP-16 precompile (RISC Zero Succinct or Groth16-wrapped). This removes the trusted server. What blocks it: proving cost and latency per match, pre-1.0 Silverscript, script-unit pricing for verification, and no audited reference pattern yet. It fits high-stakes tournaments better than casual duels.
- **Later (based ZK app / vProgs):** put matches in a Daglings user lane and settle batches by proof. That becomes attractive once vprogs is stable and canonical-bridge patterns are audited. Press timelines suggest 2027.
- **Timeline:**
  - Q4 2026: covenant escrow with a signed verdict, on testnet-10 first.
  - H1 2027: a RISC Zero prover for the battle engine, with optional ZK settlement for ranked or high-stakes games.
  - 2027+: a based app or vProg once vprogs stabilizes.
  The deterministic, pure-function battle engine is the right base for all three. Keep it zkVM-friendly: integer maths only, no floats, and bounded loops.

### (d) Reading chain data for gameplay and lore

- **Block width:** the number of direct parents in the block header (`parents` at level 0, capped at 16 by KIP-14). The mergeset size (blues plus reds) is an alternative "width." Get either from `GetBlock` or `api.kaspa.org/blocks/{hash}`.
- **Tie a card to a block:** a transaction can appear in several DAG blocks. Use the **accepting chain block** from `GetVirtualChainFromBlockV2` as the canonical anchor, and record the block that contains the transaction as "birth block." Wait for `minConfirmationCount` (for example 10–100 at 10 BPS) before finalizing.
- **Red variants:** use `GetBlockRewardInfo(blockHash)` → `blockColor` = RED. Or check whether the block appears in its merging chain block's `mergeSetRedsHashes`. Colour is only known after a chain block merges it, so wait. The ~30-hour pruning window means the server must record block data promptly (or run its own archival or retention node).
- **Daily "chain events":** run your own node (with `--retention-period-days` of at least 2) plus a small indexer. Every day, scan chain blocks for things like maximum parent count ("the chain ran 16 wide"), red-block share and blue-score milestones. Publish a signed daily digest so the lore can be checked independently. Do not rely on the free `api.kaspa.org` for production.

### (e) Recommended path

| Horizon | Build | Depends on |
|---|---|---|
| **Now (Q4 2026)** | Own rusty-kaspa v2.1.0 node + indexer; WASM SDK mint server; two-output burn-split purchase with payload; txid+serverSeed+chain-block seeding; covenant commit–reveal packs; KRC-721 card mints; block-width/colour lore capture; burn counter via UTXO index on the burn address | Live mainnet features only |
| **Next (Q1–Q2 2027)** | Covenant wager escrow (signed verdict + timeout); Silverscript audit; RISC Zero prover for the battle engine; migration design to covenant NFTs | Silverscript 1.0; KCC-721 convergence; wallet covenant-signing support |
| **Later (2027+)** | ZK-verified match settlement on L1; optional based "Daglings lane" for batched matches; covenant-NFT reforge | vprogs stability, audited based-ZK patterns, KaspaCom support for covenant NFTs |
| **Wait / avoid** | Canonical cards on EVM L2s; any dependency on DAGKnight or 100 BPS; ZK marketing claims without on-chain proofs | — |

**Bottom line:** go ahead. Everything in Daglings' current design can ship on Kaspa L1 now. Only the trustless adjudication of wagers should wait for ZK tooling to mature.

## Caveats

- Several 2026 datapoints come from secondary crypto press (CoinMarketCap AI summaries, KuCoin reposts, Cointribune, KasMedia, TheCryptoUpdates). Primary sources were used for Toccata, releases, fees and KIPs. The KRC-721 fee figures come from indexer documentation excerpts; the 10 KAS per-mint figure is inferred from a worked example, not stated outright.
- Kasplex L2's mainnet date: a Barchart release (August 6, 2025) targeted August 31, KasMedia (September 2, 2025) reported a delay, and Kasplex's own X post confirmed the launch in late September 2025.
- There is an unresolved inconsistency about the RISC Zero STARK verifier: Sutton said in April 2026 that its mainnet activation was undecided, while the docs now list RISC Zero Succinct verification as mainnet.
- The latest hashrate and TPS figures I found (about 483.6 PH/s and roughly 10 TPS average) come from a January 11, 2026 @KaspaBuilders snapshot via kaspa.news, not from September 2026. I did not obtain verified figures for typical fees, Kaspa Research Fund grants, or ETF status. Fee and storage-mass numbers in the applied section are my estimates from the published formulas and should be checked on testnet-10.
- Timelines for DAGKnight, 100 BPS and vProgs are press-reported and have slipped before.