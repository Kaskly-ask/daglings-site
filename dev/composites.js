/**
 * DEV ONLY — the composite preview and placement tool. See dev/composites.html.
 *
 * Gated here rather than trusted to be unlinked: /__assets.json is answered
 * only by tools/serve.py, so on the deployed site this prints one line and
 * never fetches the manifest, the placement module or a single image.
 *
 * THE LIVE PREVIEW CANNOT DRIFT FROM THE REAL OUTPUT because it does not have
 * its own placement math: it imports scripts/lib/placement.mjs, the module
 * scripts/composite-cards.mjs writes the card art with, and feeds it the same
 * inputs — each cutout's trimmed box, cut sides and centre of mass, which the
 * compositor records in assets/daglings/composites.json (`source`). The canvas
 * only draws the numbers `place()` returns.
 *
 * Save POSTs one species's corrections to /__placement — an endpoint that
 * exists only in tools/serve.py — which writes data/daglings.json and re-runs
 * the compositor for that species (--only) and the incremental derivative
 * steps, then this page reloads that species's real composites.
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
  const P = await import("../scripts/lib/placement.mjs");
  const { ART_AREA, FRAME, LIMITS, CORRECTION_KEYS, CUT_FEATHER, correctionFor, place, shadowFor } = P;

  const [manifest, roster, artHashes] = await Promise.all([
    fetch("../assets/daglings/composites.json", { cache: "no-store" }).then((r) => r.json()),
    fetch("../data/daglings.json", { cache: "no-store" }).then((r) => r.json()),
    fetch("../assets/daglings/manifest.json", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => ({})),
  ]);
  const species = manifest.species ?? [];
  const dataById = new Map(roster.map((s) => [s.id, s]));
  const ALL_KEYS = [...CORRECTION_KEYS.full, ...CORRECTION_KEYS.window, ...CORRECTION_KEYS.red];
  const LAYOUT_LABEL = { full: "Full art (blue, holo)", red: "Red", window: "Windowed (blue)" };

  // ------------------------------------------------------------ header --
  const header = el("header");
  header.append(
    el("h1", null, "Composite preview + placement"),
    el(
      "p",
      null,
      "Every species's card art as scripts/composite-cards.mjs writes it. The three live canvases use the " +
        "compositor's own placement module, so what you see while you drag is what Save will write. " +
        "The default is the cutout AS THE GENERATOR FRAMED IT: full art is its canvas edge to edge; windowed " +
        "is the whole trimmed body fitted to the card's window height, centred left-right. Dotted box: the " +
        "mass box. Windowed: red cross is the body's centre, faint cross the window's centre. " +
        "Full art: red cross is the centre of mass, for reference. Everything you set here is a correction on " +
        "top of the default."
    )
  );
  const help = el("p");
  help.innerHTML =
    "Drag a canvas or use the arrows to move; the slider scales. <b>Arrow keys</b> nudge the last canvas you " +
    "touched while its row has focus (Shift = ×4, <b>+</b>/<b>−</b> scale). Windowed and red start as " +
    "their defaults — red <i>same as full art</i>, windowed its own fit — until you change them. <b>Save</b> writes that one " +
    "species to <code>data/daglings.json</code> through the dev server and re-composites it.";
  header.append(help);

  const controls = el("div", "controls");
  const guides = el("label");
  const guideBox = el("input");
  guideBox.type = "checkbox";
  guideBox.checked = true;
  guides.append(guideBox, document.createTextNode("card guides"));

  const search = el("input", "search");
  search.type = "search";
  search.placeholder = "search species";
  search.setAttribute("aria-label", "search species");

  const filter = el("select");
  for (const [v, label] of [
    ["all", "all species"],
    ["composited", "composited"],
    ["auto-red", "auto-red"],
    ["kept", "hand-made red kept"],
    ["old-art", "old art (no cutout)"],
    ["cut", "figure cut at source edge"],
    ["corrected", "has corrections"],
    ["dirty", "unsaved changes"],
  ]) {
    const o = el("option", null, label);
    o.value = v;
    filter.append(o);
  }

  const autoBtn = el("button", "btn", "Auto-centre all (clear x)");
  autoBtn.title =
    "Sets every species's horizontal offset (full, windowed, red) to 0, so the default centre-of-mass centring " +
    "applies. Changes THIS PAGE only — nothing is written until you Save.";
  const saveAllBtn = el("button", "btn btn--save", "Save all unsaved");
  const dirtyCount = el("span", "counts");
  const comp = species.filter((s) => s.status === "composited");
  const counts = el(
    "span",
    "counts",
    `${comp.length} composited · ${comp.filter((s) => s.red === "auto-red").length} auto-red · ` +
      `${species.filter((s) => s.status === "old-art").length} old art` +
      (manifest.alphaFailures?.length ? ` · NO ALPHA: ${manifest.alphaFailures.join(", ")}` : "") +
      (manifest.orphans?.length ? ` · orphans: ${manifest.orphans.join(", ")}` : "")
  );
  controls.append(guides, search, filter, autoBtn, saveAllBtn, dirtyCount, counts);
  const autoNote = el(
    "p",
    "note",
    "Auto-centre all only edits this page: every species it changed is marked unsaved. Review them, then " +
      "Save each one or use Save all unsaved."
  );
  header.append(controls, autoNote);
  root.append(header);

  const main = el("main");
  root.append(main);

  // ---------------------------------------------------------- images --
  const imgCache = new Map();
  const loadImage = (src) => {
    if (!imgCache.has(src)) {
      imgCache.set(
        src,
        new Promise((res, rej) => {
          const i = new Image();
          i.decoding = "async";
          i.onload = () => res(i);
          i.onerror = rej;
          i.src = src;
        })
      );
    }
    return imgCache.get(src);
  };
  const MASTERS = {
    full: "../assets/masterbackgroundimage/cardbackground_3x4_blue.png",
    red: "../assets/masterbackgroundimage/cardbackground_3x4_red.png",
    window: "../assets/masterbackgroundimage/card_background_4x4_blue.png",
  };

  let bust = Date.now();
  const artUrl = (p, thumb = true) => {
    const key = p.replace(/^assets\/daglings\//, "");
    const v = `${artHashes[key] ?? ""}-${bust}`;
    const t = `../assets/daglings/thumbs/${key.replace(/\.png$/, ".webp")}`;
    return thumb ? `${t}?v=${v}` : `../${p}?v=${v}`;
  };

  // ------------------------------------------------------------- rows --
  const rows = [];
  const rowById = new Map();

  function shot(src, { square = false, before = false, caption, href } = {}) {
    const fig = el("figure");
    const box = el("div", `shot ${square ? "shot--square" : "shot--full"}${before ? " shot--before" : ""}`);
    if (src) {
      const img = el("img");
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = "";
      img.src = src;
      img.addEventListener("error", () => {
        box.replaceChildren(el("span", null, "missing"));
        box.classList.add("shot--none");
      });
      const a = el("a");
      a.href = href ?? src;
      a.target = "_blank";
      a.append(img);
      box.append(a);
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

  for (const entry of species) {
    const row = el("section", "row");
    row.dataset.status = entry.status;
    row.dataset.red = entry.red;
    row.dataset.cut = entry.cutSides?.length ? "1" : "";
    row.dataset.search = `${entry.id} ${entry.name}`.toLowerCase();
    row.id = `sp-${entry.id}`;
    const h = el("h2", null, `#${String(entry.number).padStart(3, "0")} ${entry.name}`);
    const meta = el("div", "meta");
    const tags = [];
    if (entry.status === "composited") tags.push(["comp", "composited"]);
    else tags.push(["old", "old art — no cutout yet"]);
    if (entry.red === "auto-red") tags.push(["auto", "auto-red"]);
    if (entry.red === "kept") tags.push(["kept", "hand-made red kept"]);
    if (entry.cutSides?.length) tags.push(["cut", `cut at source: ${entry.cutSides.join(", ")}`]);
    for (const [cls, text] of tags) meta.append(el("span", `tag tag--${cls}`, text));
    row.append(h, meta);

    if (entry.status !== "composited") {
      const strip = el("div", "strip");
      strip.append(
        shot(artUrl(entry.art.full), { caption: "<b>current</b> · full art", href: artUrl(entry.art.full, false) }),
        shot(entry.red === "old-art" ? artUrl(entry.art.red) : null, { caption: "<b>current</b> · red" })
      );
      row.append(strip);
      main.append(row);
      rows.push({ row, entry });
      continue;
    }

    const data = dataById.get(entry.id) ?? { id: entry.id };
    const r = {
      row,
      entry,
      corr: pick(data),
      saved: pick(data),
      active: "full",
      canvases: {},
      readouts: {},
      live: false,
      status: el("span", "status"),
    };
    rows.push(r);
    rowById.set(entry.id, r);

    // Live canvases + their controls.
    const live = el("div", "live");
    for (const layout of ["full", "red", "window"]) {
      if (layout === "red" && entry.red === "kept") continue; // a hand-made red is not placed
      live.append(liveBlock(r, layout));
    }
    row.append(live);

    const actions = el("div", "actions");
    const reset = el("button", "btn", "Reset to default");
    reset.title = "Clear every correction for this species (full, windowed and red). Save to write it.";
    reset.addEventListener("click", () => {
      r.corr = {};
      changed(r);
    });
    const save = el("button", "btn btn--save", "Save");
    save.addEventListener("click", () => saveOne(r));
    r.saveBtn = save;
    r.values = el("code", "values");
    actions.append(reset, save, r.status, r.values);
    row.append(actions);

    // The real composites, and what the card showed before its first one.
    r.strip = el("div", "strip");
    row.append(r.strip);
    drawStrip(r);

    row.tabIndex = 0;
    row.addEventListener("keydown", (e) => onKey(r, e));
    main.append(row);
    changed(r, { silent: true });
  }

  function pick(data) {
    const o = {};
    for (const k of ALL_KEYS) if (data[k] !== undefined) o[k] = structuredClone(data[k]);
    return o;
  }
  function same(a, b) {
    return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
  }
  function sorted(o) {
    return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  }
  function isDirty(r) {
    return !same(r.corr, r.saved);
  }

  function drawStrip(r) {
    const { entry } = r;
    const b = entry.before ?? {};
    r.strip.replaceChildren(
      shot(b.full ? `../${b.full}` : null, { before: true, caption: "<b>before</b> · full art" }),
      shot(artUrl(entry.art.full), { caption: "<b>real</b> · full art", href: artUrl(entry.art.full, false) }),
      shot(artUrl(entry.art.red), {
        caption: `<b>real</b> · red · ${entry.red === "auto-red" ? "auto-red" : entry.red === "kept" ? "hand-made, kept" : "red cutout"}`,
        href: artUrl(entry.art.red, false),
      }),
      shot(b.window ? `../${b.window}` : null, { square: true, before: true, caption: "<b>before</b> · window" }),
      shot(artUrl(entry.art.window), { square: true, caption: "<b>real</b> · windowed", href: artUrl(entry.art.window, false) })
    );
  }

  // ------------------------------------------------------ live blocks --
  function liveBlock(r, layout) {
    const wrap = el("div", `liveblock liveblock--${layout}`);
    const title = el(
      "div",
      "livetitle",
      layout === "red" && r.entry.red === "auto-red"
        ? `${LAYOUT_LABEL[layout]} (auto-red: placement exact, drawn in blue)`
        : LAYOUT_LABEL[layout]
    );
    const [FW, FH] = FRAME[layout === "window" ? "window" : "full"];
    const canvas = el("canvas", "livecanvas");
    const cssW = layout === "window" ? 300 : 240;
    const cssH = Math.round((cssW * FH) / FW);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    r.canvases[layout] = canvas;

    // Drag moves this layout's offset, in frame fractions.
    let drag = null;
    canvas.addEventListener("pointerdown", (e) => {
      r.active = layout;
      const c = effective(r, layout);
      drag = { x: e.clientX, y: e.clientY, off: [...c.offset] };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = (e.clientX - drag.x) / cssW;
      const dy = (e.clientY - drag.y) / cssH;
      setOffset(r, layout, [drag.off[0] + dx, drag.off[1] + dy]);
    });
    const end = () => (drag = null);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    const ctl = el("div", "livectl");
    const scale = el("input");
    scale.type = "range";
    scale.min = "0.5";
    scale.max = "1.6";
    scale.step = "0.005";
    scale.setAttribute("aria-label", `${LAYOUT_LABEL[layout]} scale`);
    scale.addEventListener("input", () => {
      r.active = layout;
      setScale(r, layout, Number(scale.value));
    });
    const readout = el("span", "readout");
    const nudges = el("span", "nudges");
    for (const [label, dx, dy] of [
      ["◀", -1, 0],
      ["▲", 0, -1],
      ["▼", 0, 1],
      ["▶", 1, 0],
    ]) {
      const b = el("button", "nudge", label);
      b.setAttribute("aria-label", `nudge ${label}`);
      b.addEventListener("click", (e) => {
        r.active = layout;
        nudge(r, layout, dx, dy, e.shiftKey ? 4 : 1);
      });
      nudges.append(b);
    }
    const centreX = el("button", "btn btn--small", "Centre horizontally");
    centreX.title = "Zero this layout's x correction, so the default centring applies on that axis.";
    centreX.addEventListener("click", () => {
      r.active = layout;
      const c = effective(r, layout);
      setOffset(r, layout, [0, c.offset[1]]);
    });
    ctl.append(scale, readout, nudges, centreX);
    if (layout !== "full") {
      const follow = el("button", "btn btn--small", layout === "red" ? "Same as full art" : "Default");
      follow.title =
        layout === "red"
          ? `Clear ${CORRECTION_KEYS[layout].join(" / ")} so this layout follows art_scale / art_offset.`
          : `Clear ${CORRECTION_KEYS[layout].join(" / ")}: the window's own fit, uncorrected.`;
      follow.addEventListener("click", () => {
        for (const k of CORRECTION_KEYS[layout]) delete r.corr[k];
        changed(r);
      });
      ctl.append(follow);
    }
    r.readouts[layout] = { scale, readout };
    wrap.append(title, canvas, ctl);
    return wrap;
  }

  /** The correction a layout is using now (fallbacks applied). */
  function effective(r, layout) {
    return correctionFor(r.corr, layout);
  }

  function round3(v) {
    return Math.round(v * 1000) / 1000 || 0;
  }
  function clamp(v, [lo, hi]) {
    return Math.min(hi, Math.max(lo, v));
  }

  /* Editing the windowed or red layout gives it its own values, starting from
     what it was following — so moving the window never moves full art. */
  function own(r, layout) {
    if (layout === "full") return;
    const [sk, ok] = CORRECTION_KEYS[layout];
    const c = effective(r, layout);
    if (r.corr[sk] === undefined) r.corr[sk] = c.scale;
    if (r.corr[ok] === undefined) r.corr[ok] = [...c.offset];
  }
  function setOffset(r, layout, [x, y]) {
    own(r, layout);
    const [, ok] = CORRECTION_KEYS[layout];
    r.corr[ok] = [round3(clamp(x, LIMITS.offset)), round3(clamp(y, LIMITS.offset))];
    changed(r);
  }
  function setScale(r, layout, v) {
    own(r, layout);
    const [sk] = CORRECTION_KEYS[layout];
    r.corr[sk] = round3(clamp(v, LIMITS.scale));
    changed(r);
  }
  function nudge(r, layout, dx, dy, mult) {
    const c = effective(r, layout);
    const step = 0.005 * mult;
    setOffset(r, layout, [c.offset[0] + dx * step, c.offset[1] + dy * step]);
  }

  function onKey(r, e) {
    if (e.target !== r.row) return; // keys inside a slider or button are theirs
    const m = e.shiftKey ? 4 : 1;
    const map = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (map[e.key]) {
      e.preventDefault();
      nudge(r, r.active, ...map[e.key], m);
    } else if (e.key === "+" || e.key === "=" || e.key === "-") {
      e.preventDefault();
      const c = effective(r, r.active);
      setScale(r, r.active, c.scale + (e.key === "-" ? -0.005 : 0.005) * m);
    }
  }

  /** Normalise away values equal to their default, the way the server stores them. */
  function normalised(corr) {
    const o = structuredClone(corr);
    if (o.art_scale === 1) delete o.art_scale;
    if (o.art_offset && o.art_offset[0] === 0 && o.art_offset[1] === 0) delete o.art_offset;
    // Red defaults to whatever full art is; the window defaults to 1, [0, 0].
    const base = correctionFor(o, "full");
    const defaults = { window: { scale: 1, offset: [0, 0] }, red: base };
    for (const layout of ["window", "red"]) {
      const [sk, ok] = CORRECTION_KEYS[layout];
      const d = defaults[layout];
      if (o[sk] !== undefined && o[sk] === d.scale) delete o[sk];
      if (o[ok] !== undefined && o[ok][0] === d.offset[0] && o[ok][1] === d.offset[1]) delete o[ok];
    }
    return o;
  }

  function changed(r, { silent = false } = {}) {
    r.corr = normalised(r.corr);
    for (const layout of Object.keys(r.canvases)) {
      const c = effective(r, layout);
      const own = layout === "full" || CORRECTION_KEYS[layout].some((k) => r.corr[k] !== undefined);
      r.readouts[layout].scale.value = String(c.scale);
      r.readouts[layout].readout.textContent =
        `×${c.scale.toFixed(3)} [${c.offset.map((v) => v.toFixed(3)).join(", ")}]` + (own ? "" : (layout === "red" ? " (same as full)" : " (default)"));
      if (r.live) draw(r, layout);
    }
    const keys = Object.keys(r.corr);
    r.values.textContent = keys.length ? keys.map((k) => `${k} ${JSON.stringify(r.corr[k])}`).join(" · ") : "default";
    const dirty = isDirty(r);
    r.row.classList.toggle("row--dirty", dirty);
    r.row.dataset.dirty = dirty ? "1" : "";
    r.row.dataset.corrected = Object.keys(r.saved).length ? "1" : "";
    if (!silent) r.status.textContent = dirty ? "unsaved" : "";
    updateDirtyCount();
  }

  function updateDirtyCount() {
    const n = [...rowById.values()].filter(isDirty).length;
    dirtyCount.textContent = n ? `${n} unsaved` : "";
    saveAllBtn.disabled = !n;
  }

  // ------------------------------------------------------------ draw --
  function cutOf(list) {
    return Object.fromEntries((list ?? []).map((k) => [k, true]));
  }

  async function ensureLive(r) {
    if (r.live || r.loading) return;
    r.loading = true;
    const e = r.entry;
    await Promise.all([
      loadImage(`../${e.cutouts.blue}`),
      e.cutouts.red ? loadImage(`../${e.cutouts.red}`) : null,
      ...Object.values(MASTERS).map(loadImage),
    ]).catch(() => {});
    r.live = true;
    for (const layout of Object.keys(r.canvases)) draw(r, layout);
  }

  async function draw(r, layout) {
    const e = r.entry;
    const canvas = r.canvases[layout];
    const ctx = canvas.getContext("2d");
    const [FW, FH] = FRAME[layout === "window" ? "window" : "full"];
    const src = layout === "red" ? e.source.red : e.source.blue;
    const redCutout = layout === "red" && e.cutouts.red;
    const [master, cutout] = await Promise.all([
      loadImage(MASTERS[layout]),
      loadImage(`../${redCutout ? e.cutouts.red : e.cutouts.blue}`),
    ]);
    const cut = cutOf(src.cut);
    const corr = effective(r, layout);
    const pos = place(src, cut, layout === "window" ? "window" : "full", corr);
    const k = canvas.width / FW;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(master, 0, 0, canvas.width, canvas.height);
    const sh = shadowFor(pos, cut);
    if (sh) {
      ctx.filter = `blur(${sh.blur * k}px)`;
      ctx.fillStyle = `rgba(0,0,0,${sh.opacity})`;
      ctx.beginPath();
      ctx.ellipse(sh.cx * k, sh.cy * k, sh.rx * k, sh.ry * k, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.filter = "none";
    }
    // An auto-red is drawn from the blue cutout as it is: the placement is
    // exact, the colours are not — the real composite below has the
    // compositor's hue mirror.
    ctx.drawImage(figureLayer(cutout, src.box, pos, k), Math.round(pos.x * k), Math.round(pos.y * k));

    if (guideBox.checked) {
      const W = canvas.width;
      const H = canvas.height;
      if (layout !== "window") {
        const side = W * 0.0238;
        ctx.fillStyle = "rgba(10,14,22,0.45)";
        ctx.fillRect(side, 0, W - 2 * side, H * 0.11);
        ctx.fillStyle = "rgba(10,14,22,0.55)";
        ctx.fillRect(side, H * 0.7, W - 2 * side, H * 0.3);
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(0, 0, side, H);
        ctx.fillRect(W - side, 0, side, H);
        ctx.strokeStyle = "rgba(255,209,102,0.8)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(side, H * 0.7);
        ctx.lineTo(W - side, H * 0.7);
        ctx.stroke();
      }
      // The mass box (dotted); what was aimed (red) and where it was aimed at
      // (faint cross) — for the default fit, the centre of mass in full art
      // and the body's centre in the window. The safe area
      // (dashed) only for a species flagged "art_fit": "mass", which uses it.
      if (corr.fit === "mass") {
        const a = ART_AREA[layout === "window" ? "window" : "full"];
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "rgba(95,242,208,0.55)";
        ctx.lineWidth = 1;
        ctx.strokeRect(a.left * W, a.top * H, (a.right - a.left) * W, (a.bottom - a.top) * H);
      }
      ctx.setLineDash([1, 3]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      const m = pos.mass;
      ctx.strokeRect(m.left * k, m.top * k, (m.right - m.left) * k, (m.bottom - m.top) * k);
      ctx.setLineDash([]);
      cross(ctx, pos.ax * k, pos.ay * k, 9 * (canvas.width / 300), "rgba(255,255,255,0.55)", 1);
      cross(ctx, pos.cx * k, pos.cy * k, 12 * (canvas.width / 300), "#ff3b3b", 2.5);
    }
    ctx.restore();
    canvas.title = pos.feather.length
      ? `cut side faded out: ${pos.feather.join(", ")}`
      : pos.exposed.length
        ? `cut side inside the frame, shows as a line: ${pos.exposed.join(", ")}`
        : "";
  }

  /* The figure at canvas scale, with the same fade the compositor applies to a
     cut side left inside the frame (featherAt's linear ramp, as gradients). */
  function figureLayer(img, box, pos, k) {
    const w = Math.max(1, Math.round(pos.w * k));
    const h = Math.max(1, Math.round(pos.h * k));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.drawImage(img, box.left, box.top, box.width, box.height, 0, 0, w, h);
    g.globalCompositeOperation = "destination-in";
    for (const side of pos.feather) {
      const horiz = side === "left" || side === "right";
      const f = (horiz ? w : h) * CUT_FEATHER;
      const grad =
        side === "left" ? g.createLinearGradient(0, 0, f, 0)
        : side === "right" ? g.createLinearGradient(w, 0, w - f, 0)
        : side === "top" ? g.createLinearGradient(0, 0, 0, f)
        : g.createLinearGradient(0, h, 0, h - f);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,1)");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }
    return c;
  }

  function cross(ctx, x, y, r, color, w) {
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.lineWidth = w + 2;
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }

  const io = new IntersectionObserver(
    (list) => {
      for (const it of list) {
        if (!it.isIntersecting) continue;
        const r = rowById.get(it.target.id.slice(3));
        if (r) ensureLive(r);
      }
    },
    { rootMargin: "600px 0px" }
  );
  for (const r of rowById.values()) io.observe(r.row);

  guideBox.addEventListener("change", () => {
    for (const r of rowById.values()) if (r.live) for (const l of Object.keys(r.canvases)) draw(r, l);
  });

  // ------------------------------------------------------------ save --
  async function saveOne(r) {
    r.saveBtn.disabled = true;
    r.status.textContent = "saving + re-compositing…";
    const body = { id: r.entry.id, ...r.corr };
    let res;
    try {
      res = await fetch("/__placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((x) => x.json());
    } catch (err) {
      res = { ok: false, error: String(err) };
    }
    r.saveBtn.disabled = false;
    if (!res.ok) {
      r.status.textContent = `save failed: ${res.error ?? "see console"}`;
      if (res.log) console.error(res.log);
      return false;
    }
    r.saved = structuredClone(res.stored);
    r.corr = structuredClone(res.stored);
    r.status.textContent = "saved";
    // The manifest changed (new keys) and so did the art hashes.
    const [m, h] = await Promise.all([
      fetch("../assets/daglings/composites.json", { cache: "no-store" }).then((x) => x.json()),
      fetch("../assets/daglings/manifest.json", { cache: "no-store" }).then((x) => x.json()).catch(() => ({})),
    ]);
    Object.assign(artHashes, h);
    const fresh = m.species.find((s) => s.id === r.entry.id);
    if (fresh) r.entry = Object.assign(r.entry, fresh);
    bust = Date.now();
    drawStrip(r);
    changed(r, { silent: true });
    return true;
  }

  saveAllBtn.addEventListener("click", async () => {
    saveAllBtn.disabled = true;
    for (const r of [...rowById.values()].filter(isDirty)) {
      if (!(await saveOne(r))) break;
    }
    updateDirtyCount();
  });

  autoBtn.addEventListener("click", () => {
    for (const r of rowById.values()) {
      for (const layout of ["full", "window", "red"]) {
        const [, ok] = CORRECTION_KEYS[layout];
        if (r.corr[ok]) r.corr[ok] = [0, r.corr[ok][1]];
      }
      changed(r);
    }
    filter.value = "dirty";
    applyFilter();
  });

  // ---------------------------------------------------------- filter --
  function applyFilter() {
    const f = filter.value;
    const q = search.value.trim().toLowerCase();
    for (const { row } of rows) {
      const byFilter =
        f === "all"
          ? true
          : f === "cut"
            ? !!row.dataset.cut
            : f === "auto-red" || f === "kept"
              ? row.dataset.red === f
              : f === "dirty"
                ? !!row.dataset.dirty
                : f === "corrected"
                  ? !!row.dataset.corrected
                  : row.dataset.status === f;
      row.hidden = !byFilter || (q && !row.dataset.search.includes(q));
    }
  }
  filter.addEventListener("change", applyFilter);
  search.addEventListener("input", applyFilter);
  updateDirtyCount();
}
