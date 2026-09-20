/**
 * DAGLINGS — shared page chrome.
 *
 * The nav and footer are injected rather than duplicated into every HTML file,
 * so there is exactly one copy to change. The site is already JS-rendered (the
 * cards are built in JS), so this adds no new constraint.
 *
 * Each page calls mountChrome("home" | "roster") and gets the current tab
 * highlighted.
 */

const PAGES = [
  { id: "home", label: "Home", href: "index.html" },
  { id: "roster", label: "Roster", href: "roster.html" },
];

const FOOTER_LINKS = [
  { label: "Roster", href: "roster.html" },
  { label: "Rules", href: "docs/DAGLINGS_RULES.md" },
  { label: "Lore", href: "docs/DAGLINGS_LORE.md" },
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** The 1-16 block-width scale that ties level to mining. */
function buildScale(host) {
  for (let n = 1; n <= 16; n++) {
    const bar = el("div");
    bar.style.setProperty("--h", `${18 + (n / 16) * 82}%`);
    bar.dataset.n = String(n);
    bar.title = `Level ${n}`;
    host.append(bar);
  }
}

function buildNav(current) {
  const nav = el("nav", "nav");

  const brand = el("a", "brand");
  brand.href = "index.html";
  brand.append(el("span", "brand__mark"), document.createTextNode("Daglings"));

  const links = el("div", "nav__links");
  for (const page of PAGES) {
    const a = el("a", "nav__link", page.label);
    a.href = page.href;
    if (page.id === current) {
      a.classList.add("is-current");
      a.setAttribute("aria-current", "page");
    }
    links.append(a);
  }

  nav.append(brand, links);
  return nav;
}

function buildFooter() {
  const foot = el("footer", "foot");
  const wrap = el("div", "wrap");

  const head = el("div", "scale__head");
  head.append(
    el("h3", null, "Block width → level"),
    el(
      "p",
      "scale__note",
      "Sixteen is Kaspa's real maximum block parents. High levels are rare " +
        "for the same reason the chain rarely runs 16 wide."
    )
  );

  const scale = el("div", "scale");
  scale.setAttribute("aria-hidden", "true");
  buildScale(scale);

  const bar = el("div", "foot__bar");
  const links = el("div", "foot__links");
  for (const l of FOOTER_LINKS) {
    const a = el("a", null, l.label);
    a.href = l.href;
    links.append(a);
  }
  bar.append(links, el("span", "foot__built", "Built on Kaspa"));

  wrap.append(head, scale, bar);
  foot.append(wrap);
  return foot;
}

/**
 * @param {"home"|"roster"} current
 */
export function mountChrome(current) {
  const navMount = document.getElementById("nav-mount");
  if (navMount) navMount.replaceWith(buildNav(current));

  const footMount = document.getElementById("footer-mount");
  if (footMount) footMount.replaceWith(buildFooter());
}
