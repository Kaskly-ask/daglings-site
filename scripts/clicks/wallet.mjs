/**
 * Wallet connect and disconnect, from the nav, on a real page.
 *
 * The nav's wallet button is built by js/chrome.js and is the one control that
 * appears on every page of the site, so a break here is a break everywhere.
 * It is also the gate on My Deck, the trade picker and the shop's inventory —
 * all of which show "connect first" until this works.
 */
import { open, resetState, until, wait, report } from "./harness.mjs";

export const name = "wallet connect / disconnect";

const walletState = () => ({
  connectBtn: !!document.querySelector(".wallet__btn"),
  connectLabel: document.querySelector(".wallet__btn")?.textContent.trim() ?? null,
  disabled: document.querySelector(".wallet__btn")?.disabled ?? null,
  addr: document.querySelector(".wallet__addr")?.textContent.trim() ?? null,
  addrTitle: document.querySelector(".wallet__addr")?.title ?? null,
  offBtn: !!document.querySelector(".wallet__off"),
});

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await open(page, "index.html");

  // --- starts disconnected -------------------------------------------------
  let s = await page.evaluate(walletState);
  r.expect(s.connectBtn, "a disconnected nav offers a Connect button");
  r.expect(!s.addr, "a disconnected nav shows no address", `showed ${s.addr}`);

  // --- connect -------------------------------------------------------------
  const clicked = await page.evaluate(() => {
    const b = document.querySelector(".wallet__btn");
    if (!b) return false;
    b.click();
    return true;
  });
  r.expect(clicked, "the Connect button exists to be clicked");

  /* The stub takes ~700ms and shows "Connecting…" meanwhile. That interim
     state is part of the contract — a button that looks idle while a wallet
     approval is pending invites a second click. */
  const sawConnecting = await until(
    page,
    () => document.querySelector(".wallet__btn")?.disabled === true,
    { timeout: 900, step: 40 }
  );
  r.expect(!!sawConnecting, "the button disables itself while connecting");

  const connected = await until(page, () => !!document.querySelector(".wallet__addr"), {
    timeout: 6000,
  });
  r.expect(!!connected, "connecting resolves to a connected nav");

  s = await page.evaluate(walletState);
  r.expect(!!s.addr, "the connected nav shows a truncated address", `got ${s.addr}`);
  r.expect(
    (s.addrTitle ?? "").startsWith("kaspa:"),
    "the full address is on the title attribute",
    `got ${s.addrTitle}`
  );
  r.expect(s.offBtn, "the connected nav offers Disconnect");
  r.expect(!s.connectBtn, "the Connect button is gone once connected");

  // --- it survives a page load --------------------------------------------
  // The stub persists the session in localStorage precisely so it does.
  await open(page, "daglabs.html");
  s = await page.evaluate(walletState);
  r.expect(!!s.addr, "the connection survives a navigation", "address went away");

  // --- disconnect ----------------------------------------------------------
  const off = await page.evaluate(() => {
    const b = document.querySelector(".wallet__off");
    if (!b) return false;
    b.click();
    return true;
  });
  r.expect(off, "the Disconnect button exists to be clicked");

  const gone = await until(page, () => !!document.querySelector(".wallet__btn"), {
    timeout: 4000,
  });
  r.expect(!!gone, "disconnecting brings the Connect button back");

  s = await page.evaluate(walletState);
  r.expect(!s.addr, "the address is gone after disconnecting", `still showed ${s.addr}`);

  // --- and the disconnection sticks too ------------------------------------
  await open(page, "index.html");
  s = await page.evaluate(walletState);
  r.expect(!s.addr, "a reload after disconnecting stays disconnected");

  return r;
}
