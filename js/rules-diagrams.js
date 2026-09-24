/**
 * DAGLINGS — rules diagrams.
 *
 * Two figures that explain a rule without any prose: the TYPE WHEEL and the
 * TURN-ORDER STRIP. They live in their own module, and their styles live in
 * css/site.css rather than css/rules.css, for one reason:
 *
 *   THE BATTLE TAB IS THE SECOND CONSUMER. An in-game help sheet wants the
 *   same wheel and the same strip the rules page prints — a player who learned
 *   the cycle from one diagram should meet that same diagram mid-game, not a
 *   redrawn cousin of it. So neither of these may reach for anything that only
 *   rules.html loads, and neither may assume where on the page it sits. They
 *   take a size, they return an element, and they touch nothing else.
 *
 * Both draw with the site's own tokens (--t-heat and friends from card.css,
 * --ink/--muted/--line from site.css), so a palette change lands here without
 * this file being edited.
 *
 * SVG, not canvas: these are static, they have to scale to whatever box they
 * are given, and their labels have to be real text for a screen reader and for
 * find-on-page. A canvas would be a picture of some words.
 */

const SVGNS = "http://www.w3.org/2000/svg";

const svgEl = (tag, attrs = {}) => {
  const node = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

/** The cycle, in order. Each type beats the next one and loses to the one
    before it; the other two are neutral. Same order as OPPOSITE_TYPE in
    js/card.js and BEATS in js/battle-engine.js — five entries, one ring. */
export const WHEEL = [
  { type: "Heat", verb: "burns", color: "var(--t-heat)" },
  { type: "Root", verb: "cracks", color: "var(--t-root)" },
  { type: "Ground", verb: "grounds", color: "var(--t-ground)" },
  { type: "Surge", verb: "shocks", color: "var(--t-surge)" },
  { type: "Coolant", verb: "cools", color: "var(--t-coolant)" },
];

/**
 * THE TYPE WHEEL.
 *
 * Five types on a circle IN CYCLE ORDER, so "beats" is always the next one
 * clockwise and every arrow is a short hop to its neighbour. Laying them out
 * in any other order turns the five arrows into a pentagram, which is a
 * prettier figure and a worse diagram: the reader then has to trace a line
 * across the middle to find out what Heat beats.
 *
 * The arrows are drawn on an arc INSIDE the ring of labels, curving with the
 * wheel, so the whole thing reads as one rotation rather than as five separate
 * claims.
 *
 * @param {object} [opts]
 * @param {number} [opts.size]       viewBox side; the element scales to its box
 * @param {string} [opts.highlight]  one type name, drawn lit with the rest dimmed
 * @returns {SVGSVGElement}
 */
export function typeWheel({ size = 340, highlight = null } = {}) {
  const c = size / 2;
  const labelR = c * 0.78; // where the type chips sit
  const arcR = c * 0.5; // where the arrows run
  const n = WHEEL.length;

  const svg = svgEl("svg", {
    class: "diag diag--wheel",
    viewBox: `0 0 ${size} ${size}`,
    role: "img",
    "aria-label":
      "The type wheel. " +
      WHEEL.map((w, i) => `${w.type} ${w.verb} ${WHEEL[(i + 1) % n].type}`).join(". ") +
      ". Everything else is neutral.",
  });

  const defs = svgEl("defs");
  /* One marker per type, because a marker cannot inherit the stroke colour of
     the path it is on — `context-stroke` is not safe to rely on, so each arrow
     brings its own head in its own colour. */
  for (const w of WHEEL) {
    const marker = svgEl("marker", {
      id: `diag-arrow-${w.type.toLowerCase()}`,
      viewBox: "0 0 10 10",
      refX: 8,
      refY: 5,
      markerWidth: 5,
      markerHeight: 5,
      orient: "auto-start-reverse",
    });
    marker.append(svgEl("path", { d: "M 0 1 L 9 5 L 0 9 z", fill: w.color }));
    defs.append(marker);
  }
  svg.append(defs);

  // Start at twelve o'clock and go clockwise, which is the direction the
  // arrows run, so the reading order and the cycle agree.
  const at = (i, r) => {
    const a = (-90 + (360 / n) * i) * (Math.PI / 180);
    return [c + r * Math.cos(a), c + r * Math.sin(a)];
  };

  // Arrows first, so a label chip always sits on top of its own arrowhead.
  const arcs = svgEl("g", { class: "diag__arcs" });
  for (let i = 0; i < n; i++) {
    const w = WHEEL[i];
    const next = (i + 1) % n;
    /* Short of the full hop at both ends: the arc has to start clear of the
       chip it leaves and stop clear of the chip it points at, or the head is
       buried under the label and the arrow reads as a plain line. */
    const [x1, y1] = at(i + 0.18, arcR);
    const [x2, y2] = at(next - 0.18, arcR);
    const dim = highlight && highlight !== w.type;
    arcs.append(
      svgEl("path", {
        // One arc segment of the wheel. sweep-flag 1 = clockwise, which is the
        // way the cycle runs.
        d: `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${arcR} ${arcR} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
        fill: "none",
        stroke: w.color,
        "stroke-width": 2,
        "stroke-linecap": "round",
        opacity: dim ? 0.22 : 0.85,
        "marker-end": `url(#diag-arrow-${w.type.toLowerCase()})`,
      })
    );
  }
  svg.append(arcs);

  const labels = svgEl("g", { class: "diag__labels" });
  for (let i = 0; i < n; i++) {
    const w = WHEEL[i];
    const [x, y] = at(i, labelR);
    const dim = highlight && highlight !== w.type;
    const g = svgEl("g", {
      class: "diag__node",
      opacity: dim ? 0.34 : 1,
      "data-type": w.type,
    });
    const boxW = 84;
    const boxH = 30;
    /* Chamfered, not rounded: this is interface, and the site's interface is
       cut at the corners. Cards are the only rounded things here. */
    const cut = 7;
    const l = x - boxW / 2;
    const t = y - boxH / 2;
    g.append(
      svgEl("polygon", {
        points: [
          `${l + cut},${t}`,
          `${l + boxW},${t}`,
          `${l + boxW},${t + boxH - cut}`,
          `${l + boxW - cut},${t + boxH}`,
          `${l},${t + boxH}`,
          `${l},${t + cut}`,
        ].join(" "),
        fill: "rgba(10, 15, 25, 0.9)",
        stroke: w.color,
        "stroke-width": 1.25,
      })
    );
    const text = svgEl("text", {
      x: x.toFixed(2),
      y: (y + 0.5).toFixed(2),
      fill: w.color,
      "text-anchor": "middle",
      "dominant-baseline": "middle",
      class: "diag__label",
    });
    text.textContent = w.type.toUpperCase();
    g.append(text);
    labels.append(g);
  }
  svg.append(labels);

  // The rule itself, in the hole in the middle — the one place on the figure
  // where nothing else wants to be.
  const mid = svgEl("text", {
    x: c,
    y: c - 7,
    "text-anchor": "middle",
    class: "diag__mid",
  });
  mid.textContent = "±33%";
  const mid2 = svgEl("text", {
    x: c,
    y: c + 12,
    "text-anchor": "middle",
    class: "diag__mid diag__mid--sub",
  });
  mid2.textContent = "of attack";
  svg.append(mid, mid2);

  return svg;
}

/** One turn, in order. `note` is the thing about that step a player gets wrong. */
export const TURN_STEPS = [
  { n: 1, label: "Draw", note: "Tap your deck. One card and 2 blocks, together." },
  { n: 2, label: "Play", note: "Pay the level from your bank. Attack, defense, or face-down." },
  { n: 3, label: "Turn face-up", note: "Your own set cards, if you want. Not a reveal." },
  { n: 4, label: "Change mode", note: "Once per card. Not the turn it was played." },
  { n: 5, label: "Attack", note: "Attack-mode Daglings only. Never the turn they arrive." },
  { n: 6, label: "Pass", note: "The other player takes their whole turn." },
];

/**
 * THE TURN-ORDER STRIP.
 *
 * Six steps in a row, each with the thing about it that gets got wrong. The
 * order is the rule — there are no interrupts in this game, so a strip that
 * reads left to right IS the turn structure, not a summary of it.
 *
 * Built from DOM rather than SVG because the notes are real sentences that
 * have to wrap, and it stacks to a column on a narrow screen. Same reason the
 * wheel is not canvas: text that reflows has to be text.
 *
 * @param {object} [opts]
 * @param {boolean} [opts.notes]  include the per-step note (default true).
 *   The battle tab's help sheet will want `false` for a compact reminder.
 * @returns {HTMLElement}
 */
export function turnOrderStrip({ notes = true } = {}) {
  const strip = el("ol", `diag-strip${notes ? "" : " diag-strip--bare"}`);
  strip.setAttribute("aria-label", "The order of one turn");
  for (const step of TURN_STEPS) {
    const li = el("li", "diag-strip__step");
    const head = el("div", "diag-strip__head");
    head.append(
      el("span", "diag-strip__n", String(step.n)),
      el("span", "diag-strip__label", step.label)
    );
    li.append(head);
    if (notes) li.append(el("p", "diag-strip__note", step.note));
    strip.append(li);
  }
  return strip;
}
