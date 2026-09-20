/**
 * DAGLINGS — wallet seam.
 *
 * ############################################################################
 * # THIS IS A STUB. There is no chain here.                                  #
 * ############################################################################
 *
 * Everything the site knows about a wallet comes through this module, and
 * nothing outside it may know the implementation is fake. Swapping in a real
 * Kaspa wallet should mean rewriting THIS FILE ONLY — no page, no component
 * and no CSS should need to change.
 *
 * The contract a real implementation must honour:
 *
 *   connect()      -> Promise<string>   resolves the connected address, or
 *                                       rejects if the user declines
 *   disconnect()   -> void              forgets the session
 *   getAddress()   -> string | null     the current address
 *   getHoldings()  -> Promise<Holding[]>  what this address owns
 *   getStatus()    -> "disconnected" | "connecting" | "connected"
 *   subscribe(fn)  -> unsubscribe       fires on every state change, and once
 *                                       immediately with the current state
 *
 * A Holding is one INDIVIDUAL card, not a species:
 *
 *   { speciesId: string,                       -> id in data/daglings.json
 *     roll: { level, atk, def },               -> must satisfy the species
 *                                                 band and atk+def = 2*level
 *     finish: "plain"|"holo"|"red"|"gold",
 *     serial: string }                         -> unique per minted card
 *
 * What the real implementation additionally has to deal with, none of which
 * the stub simulates: a wallet extension that is absent or locked, the user
 * rejecting the approval, network failure while reading holdings, the account
 * changing under us, and holdings arriving paginated rather than all at once.
 * Callers already handle connect() rejecting, so that path is wired.
 */

const STORAGE_KEY = "daglings.wallet.v1";
const FAKE_APPROVAL_MS = 700;

/** Looks like a Kaspa address; is not one. */
const FAKE_ADDRESS =
  "kaspa:qqp8x2k4v9m3n7wqz5r6t8y0u2i4o6p8a1s3d5f7g9h2j4k6x7f";

/**
 * A hand-built sample deck: a couple of plains, a holo and a red, on real
 * species ids. Every roll here is legal — level inside the species band and
 * atk + def = 2 x level — because the card component renders what it is
 * given and will happily print nonsense.
 */
const FAKE_HOLDINGS = [
  // carapip band 1-5
  { speciesId: "carapip", roll: { level: 3, atk: 3, def: 3 }, finish: "plain", serial: "S1-000117" },
  // huskrit band 1-4
  { speciesId: "huskrit", roll: { level: 2, atk: 1, def: 3 }, finish: "plain", serial: "S1-000934" },
  // coaxolotl band 2-6
  { speciesId: "coaxolotl", roll: { level: 5, atk: 7, def: 3 }, finish: "holo", serial: "S1-000042" },
  // carapip again, as a red with a true extreme roll — a different individual
  // of a species already in the deck, which is the point of individuals
  { speciesId: "carapip", roll: { level: 4, atk: 8, def: 0 }, finish: "red", serial: "S1-000008" },
];

let status = "disconnected";
let address = null;
const listeners = new Set();

/* ------------------------------------------------------------- storage --
   Wrapped: storage throws in private windows and when site data is blocked,
   and a wallet that cannot be remembered is not a reason for the page to
   fail to load. */
function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.address === "string" ? parsed.address : null;
  } catch {
    return null;
  }
}

function writeStored(value) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify({ address: value }));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* Session simply will not survive a reload. */
  }
}

/* -------------------------------------------------------------- state -- */

function emit() {
  const snap = getState();
  for (const fn of [...listeners]) fn(snap);
}

/** @returns {{status: string, address: string|null, connected: boolean}} */
export function getState() {
  return { status, address, connected: status === "connected" };
}

export function getStatus() {
  return status;
}

export function getAddress() {
  return address;
}

export function isConnected() {
  return status === "connected";
}

/**
 * @param {(state: ReturnType<typeof getState>) => void} fn
 * @returns {() => void} unsubscribe
 */
export function subscribe(fn) {
  listeners.add(fn);
  fn(getState());
  return () => listeners.delete(fn);
}

/* ------------------------------------------------------------ actions -- */

/**
 * STUB: waits, then succeeds. A real one opens the wallet and can be refused.
 * @returns {Promise<string>} the connected address
 */
export function connect() {
  if (status === "connected") return Promise.resolve(address);
  status = "connecting";
  emit();

  return new Promise((resolve) => {
    setTimeout(() => {
      address = FAKE_ADDRESS;
      status = "connected";
      writeStored(address);
      emit();
      resolve(address);
    }, FAKE_APPROVAL_MS);
  });
}

export function disconnect() {
  address = null;
  status = "disconnected";
  writeStored(null);
  emit();
}

/**
 * STUB: returns the sample deck. A real one reads the chain, can fail, and
 * may need paging — hence the Promise.
 * @returns {Promise<Array<{speciesId: string, roll: object, finish: string, serial: string}>>}
 */
export function getHoldings() {
  if (status !== "connected") return Promise.resolve([]);
  // Copied, so a caller cannot mutate the source of truth.
  return Promise.resolve(FAKE_HOLDINGS.map((h) => ({ ...h, roll: { ...h.roll } })));
}

/** kaspa:qqp8...x7f — for nav and headers. Presentation only. */
export function truncateAddress(addr = address, lead = 8, tail = 3) {
  if (!addr) return "";
  return addr.length <= lead + tail
    ? addr
    : `${addr.slice(0, lead)}…${addr.slice(-tail)}`;
}

/* ---------------------------------------------------------- bootstrap --
   Restore a previous session before anything subscribes, so pages render
   connected on reload rather than flashing the disconnected state. */
const stored = readStored();
if (stored) {
  address = stored;
  status = "connected";
}
