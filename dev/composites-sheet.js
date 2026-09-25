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

  /* Three views of the same roster. Full art and red are the 5:7 face the
     card cuts from the 3:4 art; windowed is the square as the window shows it. */
  const VIEWS = {
    full: { label: "Full-art blue", art: (s) => s.art.full, square: false },
    red: { label: "Full-art red", art: (s) => s.art.red, square: false },
    window: { label: "Windowed", art: (s) => s.art.window, square: true },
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

  const sheet = el("main", "sheet");
  root.append(header, sheet);

  function draw() {
    const v = VIEWS[view];
    title.textContent = `${v.label}, as the card shows it`;
    for (const b of tabs.children) b.setAttribute("aria-pressed", String(b.dataset.view === view));
    sheet.replaceChildren();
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
      cap.append(el("b", null, `#${String(s.number).padStart(3, "0")}`), document.createTextNode(` ${s.name}`));
      a.append(card);
      fig.append(a, cap);
      sheet.append(fig);
    }
  }
  draw();
}
