/**
 * DAGLINGS — the sticky table of contents.
 *
 * One <details> serving as two controls: a sticky rail above the breakpoint
 * and a collapsible bar below it. <details> is doing the work because it is a
 * real disclosure control with keyboard behaviour and an announced state
 * already in it.
 *
 * `open` is set from the BREAKPOINT rather than left to the reader above it: a
 * desktop TOC that could be collapsed is a sticky rail that can be emptied by
 * a stray click, and there is nothing to gain from it in a column that already
 * has the room.
 *
 * Lifted out of js/rules.js when lore.html wanted the same rail. It was the
 * second page to want it and the behaviour is the fiddly half — the scrollspy
 * margins below are the part that is easy to get subtly wrong — so it moved
 * here rather than being copied. `.toc*` styling is in css/site.css for the
 * same reason.
 *
 * @param {object} [opts]
 * @param {string} [opts.toc]       id of the <details>
 * @param {string} [opts.here]      id of the "you are here" label in the summary
 * @param {string} [opts.sections]  selector for the sections to watch
 * @param {number} [opts.wide]      px at or above which the rail is static
 */
export function mountToc({
  toc = "toc",
  here = "toc-here",
  sections = "[data-toc-section][id]",
  wide = 901,
} = {}) {
  const root = document.getElementById(toc);
  const label = document.getElementById(here);
  if (!root) return;

  const mq = matchMedia(`(min-width: ${wide}px)`);
  const sync = () => {
    root.open = mq.matches;
    root.classList.toggle("toc--static", mq.matches);
  };
  sync();
  mq.addEventListener("change", sync);

  const links = [...root.querySelectorAll("a[href^='#']")];
  const byHash = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const watched = [...document.querySelectorAll(sections)];

  // Tapping a destination closes the panel on a phone, the same way the nav
  // menu does — a TOC still covering the heading it just scrolled you to is
  // the classic version of this bug.
  root.querySelector(".toc__nav")?.addEventListener("click", (e) => {
    if (e.target.closest("a") && !mq.matches) root.open = false;
  });

  /* Scrollspy. The top band only: `-45% 0px -50%` leaves a sliver across the
     upper middle of the viewport, so exactly one section is ever current and
     it changes when that section's body crosses the reading line — not when
     its last pixel leaves the screen, which is what a plain observer does and
     which marks the section you have just finished. */
  let current = null;
  const spy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        if (current) byHash.get(current)?.classList.remove("is-here");
        current = e.target.id;
        const link = byHash.get(current);
        link?.classList.add("is-here");
        if (label) label.textContent = link ? link.textContent : "";
      }
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  for (const s of watched) spy.observe(s);
}
