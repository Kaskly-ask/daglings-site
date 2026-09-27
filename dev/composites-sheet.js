/**
 * DEV ONLY — the composite contact sheet. See dev/composites-sheet.html.
 * Gated on /__assets.json like the preview: on the deployed site it prints
 * one line and fetches nothing.
 */

const root = document.getElementById("root");

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

const isDev = await fetch("/__assets.json", { cache: "no-store" })
  .then((r) => r.ok)
  .catch(() => false);

if (!isDev) {
  root.append(el("p", "gate", "This page is a dev tool and only runs under tools/serve.py."));
} else {
  const manifest = await fetch("../assets/daglings/composites.json", { cache: "no-store" }).then((r) => r.json());
  const bust = Date.now(); // always the composites on disk right now

  /* THE WINDOW AS THE CARD CROPS IT: WINDOW_BAND, the band of the square the
     card shows (derived from css/card.css in placement.mjs — one copy, the
     one the compositor fits to). Each windowed cell is cropped to it. */
  const { WINDOW_BAND } = await import("../scripts/lib/placement.mjs");
  const bandH = WINDOW_BAND.bottom - WINDOW_BAND.top;
  const toCardY = (y) => (y - WINDOW_BAND.top) / bandH;
  /* THE CHECK, against the trimmed body as measured off each composite's own
     pixels by composite-cards.mjs: its top touches the window's top edge, its
     bottom touches the bottom edge (never below it — that is the text box),
     and the gaps left and right are equal. Each within TOLERANCE of the
     window's size. */
  const TOLERANCE = 0.01;
  const SIDE_TOLERANCE = 0.03;

  /* Three views of the same roster. Full art and red are the 5:7 face the
     card cuts from the 3:4 art; windowed is the square as the window shows it. */
  const VIEWS = {
    full: { label: "Full-art blue", art: (s) => s.art.full, square: false },
    red: { label: "Full-art red", art: (s) => s.art.red, square: false },
    window: { label: "Windowed", art: (s) => s.art.window, square: true, check: true },
  };
  let view = new URLSearchParams(location.search).get("view");
  if (!VIEWS[view]) view = "full";

  const header = el("header");
  const title = el("h1");
  header.append(title);
  const p = el("p");
  p.innerHTML = `${manifest.species.length} species in collection order · tune one at <a href="composites.html">composites.html</a>`;
  const tabs = el("span", "tabs");
  for (const [key, v] of Object.entries(VIEWS)) {
    const b = el("button", "tab", v.label);
    b.dataset.view = key;
    b.addEventListener("click", () => {
      view = key;
      const url = new URL(location.href);
      url.searchParams.set("view", key);
      history.replaceState(null, "", url);
      draw();
    });
    tabs.append(b);
  }
  const guides = el("label");
  const box = el("input");
  box.type = "checkbox";
  box.checked = true;
  document.body.classList.add("guides");
  box.addEventListener("change", () => document.body.classList.toggle("guides", box.checked));
  guides.append(box, document.createTextNode("name bar · chip zone · centre line"));
  header.append(p, tabs, guides);

  const status = el("p", "status");
  const pc = (v) => `${(v * 100).toFixed(1)}%`;
  const sheet = el("main", "sheet");
  root.append(header, status, sheet);

  function draw() {
    const v = VIEWS[view];
    title.textContent = `${v.label}, as the card shows it`;
    status.replaceChildren();
    for (const b of tabs.children) b.setAttribute("aria-pressed", String(b.dataset.view === view));
    sheet.replaceChildren();
    const failed = [];
    let checked = 0;
    for (const s of [...manifest.species].sort((a, b) => a.number - b.number)) {
      const fig = el("figure", `cell${s.status === "composited" ? "" : " old"}`);
      const a = el("a");
      a.href = `composites.html#sp-${s.id}`;
      const card = el("div", `card${v.square ? " card--square" : ""}`);
      const art = v.art(s);
      if (art) {
        const img = el("img");
        img.alt = s.name;
        img.decoding = "async";
        // The 400px thumb make-thumbs writes from the composite: 35 full PNGs is ~70MB a reload.
        const thumb = art.replace(/^assets\/daglings\//, "assets/daglings/thumbs/").replace(/\.png$/, ".webp");
        img.src = `../${thumb}?v=${bust}`;
        card.append(img);
      }
      if (!v.square) card.append(el("div", "zone zone--name"), el("div", "zone zone--chips"));
      card.append(el("div", "centre"));
      const cap = el("figcaption");
      // Old art is not a composite: nothing was measured, nothing to check.
      if (v.check && s.status === "composited") {
        const m = s.measured?.window;
        if (!m) {
          fig.classList.add("fail");
          failed.push(`${s.name} (not measured — run npm run assets)`);
        } else {
          checked++;
          const top = toCardY(m.top);
          const bottom = toCardY(m.bottom);
          const gapL = m.left;
          const gapR = 1 - m.right;
          const faults = [];
          if (Math.abs(top) > TOLERANCE) faults.push(top < 0 ? `top cut off ${pc(-top)}` : `top ${pc(top)} short of the edge`);
          if (bottom > 1 + TOLERANCE) faults.push(`${pc(bottom - 1)} under the text box`);
          else if (bottom < 1 - TOLERANCE) faults.push(`bottom ${pc(1 - bottom)} short of the edge`);
          if (Math.abs(gapL - gapR) > SIDE_TOLERANCE) faults.push(`sides ${pc(gapL)} / ${pc(gapR)}`);
          // The body's measured box, and the window's edges it must meet.
          const body = el("div", "body-box");
          Object.assign(body.style, {
            left: `${m.left * 100}%`,
            right: `${(1 - m.right) * 100}%`,
            top: `${top * 100}%`,
            bottom: `${(1 - bottom) * 100}%`,
          });
          card.append(body, el("div", "edge edge--top"), el("div", "edge edge--bottom"));
          const note = `top ${pc(top)} · bottom ${pc(1 - bottom)} · sides ${pc(gapL)}/${pc(gapR)}`;
          body.title = note;
          cap.dataset.dx = faults.length ? faults.join(", ") : `sides ${pc(gapL)}/${pc(gapR)}`;
          if (faults.length) {
            fig.classList.add("fail");
            failed.push(`${s.name} (${faults.join(", ")})`);
          }
        }
      }
      cap.append(el("b", null, `#${String(s.number).padStart(3, "0")}`), document.createTextNode(` ${s.name}`));
      a.append(card);
      fig.append(a, cap);
      sheet.append(fig);
    }
    if (v.check) {
      status.className = `status ${failed.length ? "status--fail" : "status--pass"}`;
      status.textContent = failed.length
        ? `FAIL — ${failed.join("; ")}`
        : `PASS — all ${checked} windowed cards: body top and bottom touch the window edges (within ${pc(TOLERANCE)}), nothing under the text box, sides even (within ${pc(SIDE_TOLERANCE)}). Red lines: the window's top and bottom edges. Dotted box: the body as measured. Dashed: centre.`;
    }
  }
  draw();
}
