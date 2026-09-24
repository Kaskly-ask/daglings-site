/**
 * DAGLINGS — pagination, shared.
 *
 * A wallet is not a hand of four cards. At a few hundred holdings, rendering
 * everything at once is slow to build, slow to scroll, and — because every
 * full-art card carries an animated foil — expensive forever after, not just
 * once. So the pages that list a wallet's cards render ONE page of them.
 *
 * Two rules this module exists to keep honest:
 *
 *  - **Only the current page is in the DOM.** Not hidden, not `display:none`
 *    — absent. Hiding the other 350 cards would keep every cost that made
 *    this necessary (layout, decode, foil paint) and buy only the scrollbar.
 *
 *  - **The page lives in the URL.** `?page=3` survives a refresh, a shared
 *    link, and the back button. Paging uses `pushState`, so Back steps back
 *    through pages the way a reader expects; a filter change uses
 *    `replaceState`, because landing on page 1 of a new filter is not a place
 *    you were ever at and should not be a stop on the way back.
 *
 * Order is always FILTER, then SORT, then paginate — page 3 has to mean the
 * third page of what you are actually looking at.
 */

/** Cards per page. One number, so every list that pages agrees with the rest. */
export const PER_PAGE = 50;

/** How many numbered buttons to show around the current page before eliding. */
const WINDOW = 2;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/**
 * The page number in the URL, clamped to something sane.
 * Anything unparseable reads as page 1 rather than as an error — a mangled
 * `?page=` in a pasted link should still show the deck.
 */
export function pageFromUrl(param = "page") {
  const raw = new URLSearchParams(location.search).get(param);
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/**
 * Write the page into the URL.
 *
 * @param {number} n
 * @param {{param?: string, replace?: boolean}} [opts]
 *   `replace: true` for a page reset that the user did not navigate to —
 *   a filter change, or clamping an out-of-range `?page=99`.
 */
export function setPageInUrl(n, { param = "page", replace = false } = {}) {
  const url = new URL(location.href);
  if (n <= 1) url.searchParams.delete(param);
  else url.searchParams.set(param, String(n));
  const how = replace ? "replaceState" : "pushState";
  history[how](null, "", url);
}

/**
 * Cut one page out of an already-filtered, already-sorted list.
 *
 * The page is clamped to what exists, so a `?page=99` on a four-card deck
 * shows the four cards rather than an empty grid. `clamped` says whether that
 * happened, so the caller can put the URL right.
 *
 * @returns {{items: Array, page: number, pages: number, total: number,
 *            from: number, to: number, clamped: boolean}}
 */
export function slicePage(items, page, perPage = PER_PAGE) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const clampedPage = Math.min(Math.max(1, page), pages);
  const start = (clampedPage - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    page: clampedPage,
    pages,
    total,
    from: total ? start + 1 : 0,
    to: Math.min(start + perPage, total),
    clamped: clampedPage !== page,
  };
}

/**
 * Which page numbers to draw: always the first and last, always a window
 * around the current one, with gaps marked. Keeps the control a fixed width
 * whether there are 3 pages or 300.
 *
 * @returns {Array<number|"gap">}
 */
function pageList(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out = new Set([1, pages]);
  for (let n = page - WINDOW; n <= page + WINDOW; n++) {
    if (n > 1 && n < pages) out.add(n);
  }
  const sorted = [...out].sort((a, b) => a - b);
  const withGaps = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i && sorted[i] - sorted[i - 1] > 1) withGaps.push("gap");
    withGaps.push(sorted[i]);
  }
  return withGaps;
}

/**
 * Build one pager control.
 *
 * Call it twice — top and bottom — with the same state; each is independent
 * and neither holds any. A single-page list gets `null`, because a pager that
 * can only say "1 of 1" is furniture.
 *
 * @param {object} state  a slicePage() result
 * @param {(n: number) => void} onGo
 * @param {{label?: string, noun?: string}} [opts]
 * @returns {HTMLElement|null}
 */
export function buildPager(state, onGo, { label = "Pages", noun = "cards" } = {}) {
  const { page, pages, total, from, to } = state;
  if (pages <= 1) return null;

  const nav = el("nav", "pager");
  nav.setAttribute("aria-label", label);

  const step = (text, target, disabled, aria) => {
    const b = el("button", "pager__step cut", text);
    b.type = "button";
    b.disabled = disabled;
    b.setAttribute("aria-label", aria);
    if (!disabled) b.addEventListener("click", () => onGo(target));
    return b;
  };

  const nums = el("div", "pager__nums");
  for (const n of pageList(page, pages)) {
    if (n === "gap") {
      const g = el("span", "pager__gap", "…");
      g.setAttribute("aria-hidden", "true");
      nums.append(g);
      continue;
    }
    const b = el("button", "pager__num cut", String(n));
    b.type = "button";
    if (n === page) {
      b.classList.add("is-current");
      b.setAttribute("aria-current", "page");
    }
    b.setAttribute("aria-label", `Page ${n}`);
    b.addEventListener("click", () => onGo(n));
    nums.append(b);
  }

  nav.append(
    step("Prev", page - 1, page <= 1, "Previous page"),
    nums,
    step("Next", page + 1, page >= pages, "Next page"),
    el("span", "pager__count", `${from}–${to} of ${total} ${noun}`)
  );
  return nav;
}
