/**
 * /dev/intake.html — fill in and promote provisional species.
 *
 * Reads data/daglings.json (every "provisional": true entry) and each one's
 * catalogue entry from data/lore.json (keyed by collection number — the lore
 * doc is the only copy of the lore), draws each entry's card as the site prints it, and writes back
 * through POST /__intake (tools/intake.py). The lint here mirrors the server's
 * so the Promote button can say why it is off; the server's is the one that
 * counts.
 */

import { isDevServer } from "../js/dev.js";
import { loadRoster } from "../js/data.js";
import { createCard } from "../js/card.js";
import { staticScene } from "../js/tilt.js";
import { rollFor } from "../js/roll.js";

const TYPES = ["Heat", "Root", "Ground", "Surge", "Coolant"];
// js/daglabs.js CLASSES — docs/DAGLINGS_TYPES_AND_CLASSES.md.
const CLASSES = ["Beast", "Mythic", "Aquatic", "Insect", "Flora", "Dinosaur", "Humanoid", "Ooze", "Undead", "Tech", "Construct", "Corrupt"];
const PLACEHOLDER_FLAVOR = "Catalogue entry pending.";
const PLACEHOLDER_NAME = /^[A-Z][a-z]+ MK[123]$/;

const FILTERS = {
  all: { label: "All provisional", keep: () => true },
  untyped: { label: "No type", keep: (f) => !f.type },
  ready: { label: "Ready to promote", keep: (f) => lint(f).length === 0 },
  todo: { label: "Not ready", keep: (f) => lint(f).length > 0 },
};

const linesEl = document.getElementById("lines");
const summary = document.getElementById("summary");
let roster = [];
/** Lore text by catalogue id ("036"), from data/lore.json. */
let loreById = {};
let filter = new URLSearchParams(location.search).get("show") ?? "all";

function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((k) => k != null));
  return n;
}

function lint(f) {
  const out = [];
  if (!f.name || PLACEHOLDER_NAME.test(f.name)) out.push("a real name (not the filename placeholder)");
  if (!f.type) out.push("a type");
  if (!f.flavor || f.flavor === PLACEHOLDER_FLAVOR) out.push("flavor");
  if (!f.lore) out.push("lore");
  return out;
}

/** The form's values in the shape POST /__intake takes. */
function read(form, id) {
  const v = (n) => form.elements[n].value.trim();
  return {
    id,
    name: v("name"),
    type: v("type") || null,
    classes: [v("class1"), v("class2")].filter(Boolean),
    band: { min: Number(v("min")), max: Number(v("max")) },
    flavor: v("flavor"),
    lore: v("lore"),
  };
}

function drawCard(slot, sp, f) {
  const shown = { ...sp, name: f.name || sp.name, type: f.type, classes: f.classes, band: f.band, flavor: f.flavor || PLACEHOLDER_FLAVOR };
  const number = roster.indexOf(sp) + 1;
  slot.replaceChildren(staticScene(createCard(shown, rollFor(shown), { finish: "plain", number, animate: false })));
}

function entry(sp) {
  const d = { lore: loreById[String(roster.indexOf(sp) + 1).padStart(3, "0")] ?? "" };
  const classes = sp.classes ?? [];
  const opts = (list, sel, blank) => [h("option", { value: "" }, blank), ...list.map((x) => h("option", { value: x, selected: x === sel }, x))];
  const cardSlot = h("div", { class: "entry__card" });
  const lintEl = h("ul", { class: "lint" });
  const status = h("span", { class: "status" });
  const promote = h("button", { type: "button", class: "act act--promote" }, "Promote");
  const save = h("button", { type: "button", class: "act" }, "Save");
  const flavorCount = h("span", { class: "count" });

  const form = h("form", { autocomplete: "off" },
    h("label", {}, "Name", h("input", { name: "name", value: sp.name, maxLength: 24 })),
    h("label", {}, "Type", h("select", { name: "type" }, opts(TYPES, sp.type, "— none yet —"))),
    h("label", {}, "Class", h("select", { name: "class1" }, opts(CLASSES, classes[0], "— none —"))),
    h("label", {}, "Second class", h("select", { name: "class2" }, opts(CLASSES, classes[1], "— none —"))),
    h("label", {}, "Block width",
      h("span", { class: "band" },
        h("input", { name: "min", type: "number", min: 1, max: 16, value: sp.band.min }),
        h("input", { name: "max", type: "number", min: 1, max: 16, value: sp.band.max }))),
    h("label", { class: "wide" }, "Flavor (printed on the card; the type as temperament, never named — DAGLINGS_LORE.md §5)",
      h("textarea", { name: "flavor", maxLength: 240, value: sp.flavor }), flavorCount),
    h("label", { class: "wide" }, "Lore (the lore page's catalogue entry; kept as a private draft until promoted)",
      h("textarea", { name: "lore", maxLength: 1500, value: d.lore ?? "" })),
    lintEl,
    h("div", { class: "actions" }, save, promote, status)
  );

  const refresh = () => {
    const f = read(form, sp.id);
    const missing = lint(f);
    lintEl.replaceChildren(
      missing.length
        ? h("li", {}, `To promote, still needs: ${missing.join(", ")}.`)
        : h("li", { class: "ok" }, "Ready to promote.")
    );
    promote.disabled = missing.length > 0;
    flavorCount.textContent = `${f.flavor.length}/240`;
    drawCard(cardSlot, sp, f);
  };
  form.addEventListener("input", refresh);

  const send = async (action) => {
    save.disabled = promote.disabled = true;
    status.className = "status";
    status.textContent = action === "promote" ? "Promoting…" : "Saving…";
    try {
      const res = await fetch("/__intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...read(form, sp.id), action }),
      });
      const reply = await res.json();
      if (!reply.ok) throw new Error(reply.lint ? `${reply.error}: ${reply.lint.join("; ")}` : reply.error);
      status.textContent = reply.promoted
        ? `Promoted as #${String(reply.number).padStart(3, "0")}. Reload to drop it from this list.`
        : "Saved.";
    } catch (e) {
      status.className = "status bad";
      status.textContent = `Not saved: ${e.message}`;
    } finally {
      save.disabled = false;
      refresh();
    }
  };
  save.addEventListener("click", () => send("save"));
  promote.addEventListener("click", () => send("promote"));

  const row = h("section", { class: "entry", id: sp.id }, cardSlot, form);
  row.dataset.state = JSON.stringify(read(form, sp.id));
  refresh();
  return { row, form };
}

function render() {
  const pending = roster.filter((s) => s.provisional);
  const lines = new Map();
  for (const sp of pending) {
    let root = sp;
    while (root.evolves_from && roster.find((r) => r.id === root.evolves_from)?.provisional) {
      root = roster.find((r) => r.id === root.evolves_from);
    }
    if (!lines.has(root.id)) lines.set(root.id, []);
    lines.get(root.id).push(sp);
  }
  linesEl.replaceChildren();
  let shown = 0;
  for (const [, members] of lines) {
    const built = members.map(entry).filter(({ form }, i) => FILTERS[filter].keep({ ...read(form, members[i].id) }));
    if (!built.length) continue;
    shown += built.length;
    const name = members[0].id.replace(/mk\d$/, "");
    linesEl.append(h("section", { class: "line" }, h("h2", {}, `${name} line`), built.map((b) => b.row)));
  }
  summary.textContent = `${shown} shown · ${pending.length} provisional · ${roster.length - pending.length} final`;
}

function tabs() {
  const bar = document.getElementById("filters");
  for (const [key, f] of Object.entries(FILTERS)) {
    const b = h("button", { type: "button", class: "tab", "aria-pressed": String(key === filter) }, f.label);
    b.addEventListener("click", () => {
      filter = key;
      history.replaceState(null, "", `?show=${key}`);
      for (const x of bar.children) x.setAttribute("aria-pressed", String(x === b));
      render();
    });
    bar.append(b);
  }
}

if (!(await isDevServer())) {
  document.body.replaceChildren(h("p", { class: "gate" }, "Roster intake runs on the dev server only (python tools/serve.py)."));
} else {
  ({ species: roster } = await loadRoster());
  loreById = await fetch("data/lore.json", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { blocks: [] }))
    .then((l) => Object.fromEntries(l.blocks.map((b) => [b.id, b.text])))
    .catch(() => ({}));
  tabs();
  render();
}
