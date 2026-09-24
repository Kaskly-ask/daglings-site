/**
 * DAGLINGS — the Kaspa mark, with a line of text beside it.
 *
 * Pulled out of js/chrome.js so the booster pack can print the same lockup the
 * nav footer does. It could not simply import chrome.js: chrome.js imports
 * js/wallet.js, and a printed object on a shop page has no business depending
 * on the wallet. This module depends on nothing.
 *
 * THE LOGO IS USED AS SUPPLIED. `assets/brand/Kaspa-logo.svg` is the icon mark
 * on its own — no wordmark — and it carries its own two colours inside the file
 * (#6fc7ba ring, #1a1a1a core). It is never recoloured, never redrawn and never
 * scaled non-uniformly. Because it ships without a word, every placement has to
 * supply one; that is why this builds a mark AND a label and never a bare mark.
 *
 * CLEAR SPACE is `.kaspamark`'s `gap` in css/site.css, expressed in `em` so it
 * scales with whatever text it is set beside. It is not optional furniture —
 * it is the reason the mark never butts up against the word.
 *
 * WORDING. Kaspa is a community project with no company behind it, so the only
 * claim the site may make is that it is BUILT ON Kaspa. Never "official", never
 * "partnered", never anything that implies an endorsement that cannot exist.
 * Same applies to "Minted on Kaspa" in the hero and "Kaspa L1" on the pack: a
 * statement about where the tokens live, not about a relationship.
 */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/**
 * @param {string} cls          extra class on the wrapper
 * @param {string} text         the word this placement supplies
 * @param {object} [opts]
 * @param {boolean} [opts.asLink]  wrap in a link out to kaspa.org
 * @param {boolean} [opts.lazy]    defer the image (default true). Pass false
 *   above the fold — the nav's mark is on every page and must not pop in.
 * @returns {HTMLElement}
 */
export function buildKaspaMark(cls, text, { asLink = false, lazy = true } = {}) {
  const img = Object.assign(document.createElement("img"), {
    className: "kaspamark__logo",
    src: "assets/brand/Kaspa-logo.svg",
    alt: "",
    /* Nominal only — the stylesheet sizes the box. These keep the intrinsic
       ratio square so nothing jumps if the CSS is slow. */
    width: 16,
    height: 16,
    decoding: "async",
  });
  if (lazy) img.loading = "lazy";

  const inner = [img, el("span", null, text)];

  if (!asLink) {
    const span = el("span", `kaspamark ${cls}`);
    span.append(...inner);
    return span;
  }
  const a = el("a", `kaspamark ${cls}`);
  a.href = "https://kaspa.org";
  a.target = "_blank";
  // noopener for the security of the opener; noreferrer is deliberate too —
  // an outbound link from here should not leak the page it came from.
  a.rel = "noopener noreferrer";
  a.append(...inner);
  return a;
}
