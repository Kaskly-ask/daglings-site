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

  const header = el("header");
  header.append(el("h1", null, "Full-art blues, as the card crops them"));
  const p = el("p");
  p.innerHTML = `${manifest.species.length} species in collection order · tune one at <a href="composites.html">composites.html</a>`;
  const guides = el("label");
  const box = el("input");
  box.type = "checkbox";
  box.checked = true;
  document.body.classList.add("guides");
  box.addEventListener("change", () => document.body.classList.toggle("guides", box.checked));
  guides.append(box, document.createTextNode("name bar · chip zone · centre line"));
  header.append(p, guides);

  const sheet = el("main", "sheet");
  for (const s of [...manifest.species].sort((a, b) => a.number - b.number)) {
    const fig = el("figure", `cell${s.status === "composited" ? "" : " old"}`);
    const a = el("a");
    a.href = `composites.html#sp-${s.id}`;
    const card = el("div", "card");
    const img = el("img");
    img.alt = s.name;
    img.decoding = "async";
    // The 400px thumb make-thumbs writes from the composite: 35 full PNGs is ~70MB a reload.
    const thumb = s.art.full.replace(/^assets\/daglings\//, "assets/daglings/thumbs/").replace(/\.png$/, ".webp");
    img.src = `../${thumb}?v=${bust}`;
    card.append(img, el("div", "zone zone--name"), el("div", "zone zone--chips"), el("div", "centre"));
    const cap = el("figcaption");
    cap.append(el("b", null, `#${String(s.number).padStart(3, "0")}`), document.createTextNode(` ${s.name}`));
    a.append(card);
    fig.append(a, cap);
    sheet.append(fig);
  }
  root.append(header, sheet);
}
