/**
 * DEV ONLY — the composite preview. See dev/composites.html.
 *
 * Gated here rather than trusted to be unlinked: /__assets.json is answered
 * only by tools/serve.py, so on the deployed site this prints one line and
 * never fetches the manifest or a single image.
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
  await render();
}

async function render() {
  const manifest = await fetch("../assets/daglings/composites.json", { cache: "no-store" }).then((r) => r.json());
  const species = manifest.species ?? [];

  const header = el("header");
  header.append(
    el("h1", null, "Composite preview"),
    el(
      "p",
      null,
      "Every species' card art as scripts/composite-cards.mjs writes it, beside what the card showed before " +
        "its first composite. Tune with art_scale / art_offset (and window_scale / window_offset) in " +
        "data/daglings.json, run npm run assets, reload."
    )
  );
  const p = el("p");
  const f = manifest.defaults?.fit?.full;
  p.innerHTML =
    `Defaults: <code>art_scale 1</code>, <code>art_offset [0, 0]</code>; full-art box ` +
    `<code>${f ? `x ${f.left}–${f.right}, y ${f.top}–${f.bottom}` : "?"}</code>, standing on its floor. ` +
    `Guides show the card's 5:7 crop, the name bar and the bottom 30% the chips cover.`;
  header.append(p);

  const controls = el("div", "controls");
  const guides = el("label");
  const guideBox = el("input");
  guideBox.type = "checkbox";
  guideBox.checked = true;
  document.body.classList.add("guides");
  guideBox.addEventListener("change", () => document.body.classList.toggle("guides", guideBox.checked));
  guides.append(guideBox, document.createTextNode("card guides"));

  const filter = el("select");
  for (const [v, label] of [
    ["all", "all species"],
    ["composited", "composited"],
    ["auto-red", "auto-red"],
    ["kept", "hand-made red kept"],
    ["old-art", "old art (no cutout)"],
    ["cut", "figure cut at source edge"],
  ]) {
    const o = el("option", null, label);
    o.value = v;
    filter.append(o);
  }
  const comp = species.filter((s) => s.status === "composited");
  const counts = el(
    "span",
    "counts",
    `${comp.length} composited · ${comp.filter((s) => s.red === "auto-red").length} auto-red · ` +
      `${species.filter((s) => s.status === "old-art").length} old art` +
      (manifest.alphaFailures?.length ? ` · NO ALPHA: ${manifest.alphaFailures.join(", ")}` : "") +
      (manifest.orphans?.length ? ` · orphans: ${manifest.orphans.join(", ")}` : "")
  );
  controls.append(guides, filter, counts);
  header.append(controls);
  root.append(header);

  const main = el("main");
  root.append(main);
  const rows = [];

  /* The grid shows the 400px WebP thumbs make-thumbs.mjs writes — a hundred
     full-size PNGs is ~200MB for a page you reload after every tweak — and
     each image links to its full-size PNG for a closer look. Versioned from
     the art manifest, same as the cards. */
  const art = await fetch("../assets/daglings/manifest.json", { cache: "no-store" })
    .then((r) => r.json())
    .catch(() => ({}));
  const thumb = (p) => {
    const key = p.replace(/^assets\/daglings\//, "");
    const t = `../assets/daglings/thumbs/${key.replace(/\.png$/, ".webp")}`;
    return { src: `${t}?v=${art[key] ?? Date.now()}`, href: `../${p}?v=${art[key] ?? Date.now()}` };
  };

  function shot(src, { square = false, before = false, caption, guides = false } = {}) {
    let href = src;
    if (src && typeof src === "object") ({ src, href } = src);
    const fig = el("figure");
    const box = el("div", `shot ${square ? "shot--square" : "shot--full"}${before ? " shot--before" : ""}`);
    if (src) {
      const img = el("img");
      img.loading = "eager"; // ~100 thumbs of ~30KB: cheaper than lazy-load jank while scrolling to compare
      img.decoding = "async";
      img.alt = "";
      img.src = src;
      img.addEventListener("error", () => {
        box.replaceChildren(el("span", null, "missing"));
        box.classList.add("shot--none");
      });
      const a = el("a");
      a.href = href;
      a.target = "_blank";
      a.append(img);
      box.append(a);
      if (guides && !square) {
        box.append(el("div", "guide guide--card"), el("div", "guide guide--name"), el("div", "guide guide--overlay"));
      }
    } else {
      box.classList.add("shot--none");
      box.append(el("span", null, "none"));
    }
    fig.append(box);
    const cap = el("figcaption");
    cap.innerHTML = caption;
    fig.append(cap);
    return fig;
  }

  for (const s of species) {
    const row = el("section", "row");
    row.dataset.status = s.status;
    row.dataset.red = s.red;
    row.dataset.cut = s.cutSides?.length ? "1" : "";
    const h = el("h2", null, `#${String(s.number).padStart(3, "0")} ${s.name}`);
    const meta = el("div", "meta");
    const tags = [];
    if (s.status === "composited") tags.push(["comp", "composited"]);
    else tags.push(["old", "old art — no cutout yet"]);
    if (s.red === "auto-red") tags.push(["auto", "auto-red"]);
    if (s.red === "kept") tags.push(["kept", "hand-made red kept"]);
    if (s.cutSides?.length) tags.push(["cut", `cut at source: ${s.cutSides.join(", ")}`]);
    for (const [cls, text] of tags) meta.append(el("span", `tag tag--${cls}`, text));
    if (s.placement) {
      const fp = s.placement.full;
      const wp = s.placement.window;
      meta.append(
        document.createTextNode(
          ` full: scale ${fp.scale}, offset [${fp.offset.join(", ")}] · window: scale ${wp.scale}, offset [${wp.offset.join(", ")}]`
        )
      );
    }
    row.append(h, meta);

    const strip = el("div", "strip");
    if (s.status === "composited") {
      const b = s.before ?? {};
      strip.append(
        shot(b.full ? `../${b.full}` : null, { before: true, caption: "<b>before</b> · full art", guides: true }),
        shot(thumb(s.art.full), { caption: "<b>blue</b> · full art (holo)", guides: true }),
        shot(thumb(s.art.red), {
          caption: `<b>red</b> · ${s.red === "auto-red" ? "auto-red from blue" : s.red === "kept" ? "hand-made, kept" : "red cutout"}`,
          guides: true,
        }),
        shot(b.window ? `../${b.window}` : null, { square: true, before: true, caption: "<b>before</b> · window" }),
        shot(thumb(s.art.window), { square: true, caption: "<b>blue</b> · windowed" })
      );
    } else {
      strip.append(
        shot(thumb(s.art.full), { caption: "<b>current</b> · full art", guides: true }),
        shot(s.red === "old-art" ? thumb(s.art.red) : null, { caption: "<b>current</b> · red" })
      );
    }
    row.append(strip);
    main.append(row);
    rows.push(row);
  }

  filter.addEventListener("change", () => {
    const f = filter.value;
    for (const r of rows) {
      r.hidden =
        f === "all"
          ? false
          : f === "cut"
            ? !r.dataset.cut
            : f === "auto-red" || f === "kept"
              ? r.dataset.red !== f
              : r.dataset.status !== f;
    }
  });
}
