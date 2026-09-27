/**
 * DAGLINGS — every write that creates or consumes an owned thing outside a
 * trade: paying for a product, holding and opening sealed packs, and minting
 * cards (a pack's contents, a Story reward).
 *
 * Today these are the stub ledger's (js/stub-ledger.js), re-exported so that
 * pages depend on THIS seam and never on the fake chain. When purchase and mint
 * go to a server, this file changes and js/shop-page.js and js/story.js do not
 * — the same promise js/wallet.js makes for reads and js/trade.js for swaps.
 * The contracts a real implementation must keep are HANDOFF §20 (the quote)
 * and §22e (the purchase).
 */
export { packsOf, addHeld, heldOf, takePack, mint, payForProduct } from "./stub-ledger.js";
