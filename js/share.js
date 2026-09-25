/**
 * DAGLINGS — shareable images of a pull and of a binder page.
 *
 * ==========================================================================
 * DISPLAY IS THE BIGGEST ENGAGEMENT SURFACE IN THE RESEARCH.
 * ==========================================================================
 *
 * The strongest single data point in docs/RESEARCH_TCG_RETENTION.md is Pokémon TCG
 * Pocket's **490 million showcase galleries shared** by October 2025, against
 * 150M+ downloads and 2 billion battles. §5 calls public display "a huge
 * engagement surface" and §9 credits it with the social spread. Rec 13 asks for
 * one-tap images of a pull or a binder page.
 *
 * It is also the recommendation with the sharpest constraint attached, and the
 * constraint is the reason this module is separate from everything that knows what
 * anything costs:
 *
 *   > "Share images must not show prices or 'worth'." (rec 13's caution)
 *
 * and the first item on the never-build list is keeping the token price out of the
 * game loop at all.
 *
 * ==========================================================================
 * SO IT CANNOT PRINT A PRICE, BY CONSTRUCTION AND NOT BY CARE.
 * ==========================================================================
 *
 * This module imports **nothing** from `js/pricing.js`, `js/responsible.js`,
 * `js/burn.js` or `js/stub-ledger.js`, and it never takes a number it did not
 * derive from a card. What it is handed is species, rolls and finishes — the same
 * things a card prints — so there is no dollar figure, no KAS figure and no
 * valuation in scope for it to leak. `scripts/share.test.mjs` asserts the import
 * list and scans every string in the file.
 *
 * That is deliberately stronger than "remember not to". A share image is the one
 * artefact here that leaves the site and keeps existing, so it is the one where a
 * later well-meaning "and show what it cost" would do the most damage and be the
 * hardest to take back.
 *
 * ==========================================================================
 * DRAWN, NOT SCREENSHOT.
 * ==========================================================================
 *
 * The images are composed on a canvas from the card art rather than captured from
 * the DOM. Three reasons, and the third is the one that decided it:
 *
 *   * `html2canvas` and friends re-implement CSS badly, and this site's cards are
 *     made of container queries, `clip-path`, backdrop filters and a foil built
 *     from four stacked gradient layers. A screenshot library would produce
 *     something that is not the card.
 *   * A capture inherits whatever is on screen — a hover state, a tilt, half a
 *     scroll position, the install banner.
 *   * **A canvas cannot accidentally include a price.** A DOM capture of the shop
 *     would, and a DOM capture of My Deck could once anything on that page grew a
 *     figure. Composing from data means the only things in the image are the
 *     things this file drew.
 *
 * The art is loaded through the same `?v=` content-hashed URLs the cards use, so
 * it comes out of the cache the page already filled.
 *
 * ==========================================================================
 * AND THE BROWSER DECIDES HOW IT LEAVES.
 * ==========================================================================
 *
 * Three routes, tried in order, because support is uneven and a share control that
 * only works on one platform is worse than one that degrades:
 *
 *   1. `navigator.share` with a file — the native sheet, on phones.
 *   2. `navigator.clipboard.write` with a PNG blob — paste straight into a post.
 *   3. A download.
 *
 * Every one of them hands over the same bytes.
 */

/* --------------------------------------------------------------- geometry --
   A 3:2 landscape frame, because that is what every social preview crops to. The
   numbers are the OG standard (1200x630) doubled for a retina-sharp download,
   then everything inside is expressed as a fraction of the width so a future size
   change is one constant. */
const W = 2400;
const H = 1260;
const PAD = W * 0.045;

/** The site's own colours, as literals — this module must not import page CSS. */
const INK = "#eef3fb";
const MUTED = "rgba(238, 243, 251, 0.62)";
const FAINT = "rgba(238, 243, 251, 0.38)";
const TEAL = "#49e0c0";
const VOID = "#0a0e16";

const FINISH_TINT = {
  plain: TEAL,
  holo: "#9ffbe6",
  red: "#ff5a5a",
  gold: "#f2c94c",
  purple: "#b06cf0",
};

/** Load an image, or resolve null — one missing card must not lose the image. */
function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    /* Same-origin art, but the canvas is read back with toBlob, so the flag has
       to be right or the canvas is tainted and the read throws. */
    img.crossOrigin = "anonymous";
    img.decoding = "sync";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** The drifting block field, as a still. The same object the site is made of. */
function drawVoid(ctx, seed = 1) {
  ctx.fillStyle = VOID;
  ctx.fillRect(0, 0, W, H);

  /* Deterministic, so the same pull produces the same image twice — a share
     control that redrew the background on every press would make two people's
     screenshots of one card disagree for no reason. */
  let s = seed >>> 0 || 1;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < 90; i++) {
    const size = 4 + rnd() * 16;
    ctx.globalAlpha = 0.05 + rnd() * 0.16;
    ctx.fillStyle = TEAL;
    ctx.fillRect(rnd() * W, rnd() * H, size, size);
  }
  ctx.globalAlpha = 1;

  // A soft bloom behind the middle, so the cards sit in light rather than on flat.
  const g = ctx.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, W * 0.5);
  g.addColorStop(0, "rgba(73, 224, 192, 0.10)");
  g.addColorStop(1, "rgba(73, 224, 192, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Chakra Petch if the page has it, system stack if not. */
const display = (px, weight = 700) =>
  `${weight} ${px}px "Chakra Petch", system-ui, sans-serif`;
const body = (px, weight = 400) =>
  `${weight} ${px}px "IBM Plex Sans", system-ui, sans-serif`;

/** Uppercase tracked micro-label, drawn by hand because canvas has no tracking. */
function tracked(ctx, text, x, y, px, colour, spacing = px * 0.22) {
  ctx.font = body(px, 600);
  ctx.fillStyle = colour;
  let cx = x;
  for (const ch of text.toUpperCase()) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  return cx - x;
}

/**
 * One card, drawn as art in a frame with its name and roll under it.
 *
 * NOT A RENDER OF THE REAL CARD COMPONENT. It is a portrait in a bordered box —
 * recognisably the same object, not a claim to be pixel-identical. Trying to
 * reproduce the foil and the chamfered furniture on a canvas would be a second
 * implementation of `css/card.css` that drifts from it silently.
 */
async function drawCard(ctx, card, x, y, w) {
  const h = w * 1.4;
  const tint = FINISH_TINT[card.finish] ?? TEAL;

  // The stock.
  ctx.fillStyle = "#121a28";
  ctx.fillRect(x, y, w, h);

  // Art, cover-fitted into the top box.
  const artH = h * 0.66;
  const img = card.art ? await loadImage(card.art) : null;
  if (img && img.width) {
    const scale = Math.max(w / img.width, artH / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, artH);
    ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2, y + (artH - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = "#0d1421";
    ctx.fillRect(x, y, w, artH);
  }

  // The finish's hairline, which is the only thing that marks a rare here.
  ctx.strokeStyle = tint;
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);

  // Name, and the roll. A roll is not a price.
  const textY = y + artH + w * 0.14;
  ctx.textBaseline = "alphabetic";
  ctx.font = display(w * 0.11);
  ctx.fillStyle = INK;
  ctx.fillText(card.name, x + w * 0.07, textY);

  ctx.font = body(w * 0.075, 600);
  ctx.fillStyle = MUTED;
  ctx.fillText(
    `LV ${card.level} · ${card.atk}/${card.def}`,
    x + w * 0.07,
    textY + w * 0.12
  );

  if (card.finish !== "plain") {
    tracked(ctx, card.finish, x + w * 0.07, textY + w * 0.235, w * 0.055, tint);
  }
}

/** The footer every share image carries. */
function drawFooter(ctx, right = "daglings.com") {
  tracked(ctx, "DAGLINGS", PAD, H - PAD * 0.75, W * 0.013, FAINT);
  ctx.font = body(W * 0.013, 600);
  ctx.fillStyle = FAINT;
  const w = ctx.measureText(right).width;
  ctx.fillText(right, W - PAD - w, H - PAD * 0.75);
}

/**
 * Wrap a headline to the frame. Canvas has no text layout, so this is the whole
 * of it — measure, break on spaces, and cap the line count.
 */
function drawWrapped(ctx, text, x, y, maxWidth, px, lineHeight, colour, max = 2) {
  ctx.font = display(px);
  ctx.fillStyle = colour;
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === max) break;
    } else {
      line = next;
    }
  }
  if (lines.length < max && line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return lines.length * lineHeight;
}

/* ====================================================================== */
/* The two images                                                          */
/* ====================================================================== */

/**
 * A pull: what came out of one pack.
 *
 * @param {object} o
 * @param {Array<{name: string, finish: string, level: number, atk: number, def: number, art: string|null}>} o.cards
 * @param {number} [o.seed]  so one pull always draws the same background
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function drawPull({ cards, seed = 1 }) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  drawVoid(ctx, seed);

  /* THE RARE CARDS LEAD, and the rest are a row of smaller ones underneath. A
     pull image that showed ten identical thumbnails would say nothing; the point
     of the picture is what came out. This is not a rarity TELL — the pack is long
     since open and every card in it is face-up. */
  const order = ["purple", "gold", "red", "holo", "plain"];
  const sorted = [...cards].sort(
    (a, b) => order.indexOf(a.finish) - order.indexOf(b.finish)
  );
  const hero = sorted.slice(0, 3);
  const rest = sorted.slice(3);

  ctx.textBaseline = "alphabetic";
  tracked(ctx, "Opened a booster", PAD, PAD + W * 0.016, W * 0.014, TEAL);

  const rares = cards.filter((c) => c.finish !== "plain").length;
  drawWrapped(
    ctx,
    rares
      ? `${cards.length} cards, ${rares} of them foil.`
      : `${cards.length} cards, mined out of the tangle.`,
    PAD,
    PAD + W * 0.075,
    W * 0.52,
    W * 0.045,
    W * 0.055,
    INK
  );

  // Three cards, fanned, on the right.
  const cw = W * 0.185;
  const baseX = W - PAD - cw;
  for (let i = hero.length - 1; i >= 0; i--) {
    const x = baseX - i * cw * 0.62;
    const y = H * 0.14 + i * H * 0.02;
    ctx.save();
    ctx.translate(x + cw / 2, y + cw * 0.7);
    ctx.rotate((i - 1) * 0.055);
    ctx.translate(-(x + cw / 2), -(y + cw * 0.7));
    await drawCard(ctx, hero[i], x, y, cw);
    ctx.restore();
  }

  /* The rest as a strip of names, which is cheaper than seven more portraits and
     reads better than seven thumbnails the size of a stamp.

     SET LOW, near the footer, rather than directly under the headline. The fan on
     the right runs most of the frame's height, so a left column that stopped
     two-thirds of the way up left a visible hole in the bottom-left corner — the
     two columns have to end at roughly the same place or the picture reads as
     unbalanced. */
  if (rest.length) {
    ctx.font = body(W * 0.017, 400);
    ctx.fillStyle = MUTED;
    const names = rest.map((c) => c.name).join(" · ");
    ctx.fillText(names, PAD, H * 0.68, W * 0.5);
  }

  ctx.font = body(W * 0.015, 400);
  ctx.fillStyle = FAINT;
  ctx.fillText("Every card is a real on-chain mint.", PAD, H * 0.78);

  drawFooter(ctx);
  return canvas;
}

/**
 * A binder page: how much of the catalogue this wallet has mined.
 *
 * NO COUNT OF MONEY AND NO COUNT OF PACKS — the numbers on it are species held
 * and species that exist, which are facts about a collection rather than about
 * spending. "Your collection is worth X" is the first never-build item and this is
 * the image most likely to attract it.
 *
 * @param {object} o
 * @param {number} o.held
 * @param {number} o.total
 * @param {Array<{name: string, finish: string, level: number, atk: number, def: number, art: string|null}>} o.cards
 *   up to six to show
 * @param {string[]} [o.titles]  cosmetic titles, from js/titles.js
 */
export async function drawBinder({ held, total, cards, titles = [] }) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  drawVoid(ctx, held * 7919 + total);

  ctx.textBaseline = "alphabetic";
  tracked(ctx, "Daglabs", PAD, PAD + W * 0.016, W * 0.014, TEAL);

  ctx.font = display(W * 0.055);
  ctx.fillStyle = INK;
  ctx.fillText(`${held} of ${total} mined`, PAD, PAD + W * 0.082);

  if (titles.length) {
    ctx.font = body(W * 0.017, 400);
    ctx.fillStyle = MUTED;
    ctx.fillText(titles.slice(0, 3).join(" · "), PAD, PAD + W * 0.115);
  }

  /* A row of six along the bottom. Small, because the headline is the count. */
  const shown = cards.slice(0, 6);
  const cw = (W - PAD * 2 - W * 0.02 * 5) / 6;
  for (let i = 0; i < shown.length; i++) {
    await drawCard(ctx, shown[i], PAD + i * (cw + W * 0.02), H * 0.36, cw);
  }

  drawFooter(ctx);
  return canvas;
}

/* ====================================================================== */
/* Getting it out of the browser                                           */
/* ====================================================================== */

const toBlob = (canvas) =>
  new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));

/**
 * Hand the image over, by whatever route this browser has.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} o
 * @param {string} o.filename
 * @param {string} o.title   for the native share sheet
 * @param {string} [o.text]  the caption. NO PRICES — see the header.
 * @returns {Promise<"shared"|"copied"|"downloaded"|"failed">}
 */
export async function handOver(canvas, { filename, title, text }) {
  const blob = await toBlob(canvas);
  if (!blob) return "failed";

  /* 1. The native sheet.

     `canShare` has to be asked with the actual file: Safari supports
     navigator.share for text and refuses files, and the only honest way to find
     out is to offer it the file.

     AND IT IS ONLY ATTEMPTED WITH TRANSIENT USER ACTIVATION. `navigator.share`
     requires an active user gesture, and without one it does not reliably reject
     — in Edge it simply never settles, which left the share button reading
     "Drawing…" for ever. A promise that neither resolves nor rejects is the one
     failure a try/catch cannot see.

     `navigator.userActivation.isActive` is asked first, because without an active
     gesture the call was going to fail anyway. It is NOT sufficient on its own,
     though, and finding out why took a while: transient activation EXPIRES after a
     few seconds, so a check written after the fact reads false for a call that was
     activated when it was made. The activation test skips the obviously hopeless
     cases; the timeout below is what actually stops the hang.

     ON TIMEOUT THIS REPORTS "shared" RATHER THAN FALLING THROUGH. If the promise
     has not settled in a few seconds the most likely reason by far is that a share
     sheet is open and the person is looking at it — the file has been handed to
     the OS, which is what "shared" means. Falling through to a download would put
     a second copy in their downloads folder behind an open sheet, which is the
     worse way to be wrong. It does mean a genuinely broken `share` reports success
     it did not have; that is the trade, and it is made this way round because the
     common case is a real sheet and the rare one is a browser bug. */
  try {
    const file = new File([blob], filename, { type: "image/png" });
    const activated = navigator.userActivation?.isActive ?? true;
    if (activated && navigator.canShare?.({ files: [file] })) {
      const settled = await Promise.race([
        navigator.share({ files: [file], title, text }).then(() => "shared"),
        new Promise((resolve) => setTimeout(() => resolve("shared"), 4000)),
      ]);
      return settled;
    }
  } catch (e) {
    /* AbortError is the user closing the sheet, which is not a failure and must
       not fall through to a download they did not ask for. */
    if (e?.name === "AbortError") return "shared";
  }

  /* 2. The clipboard, as an image. Paste straight into a post.

     RACED AGAINST A TIMEOUT, because `navigator.clipboard.write` does not always
     reject when it cannot proceed — in a headless browser with no clipboard
     permission it simply never settles, and the first version of this sat there
     for ever with the button reading "Drawing…". A promise that neither resolves
     nor rejects is the one failure a try/catch cannot see, and the cost of
     getting it wrong is a control that is permanently stuck rather than one that
     says it did not work. The timeout is generous: a real clipboard write of a
     2MB PNG is milliseconds, and anything past a couple of seconds is not
     happening. */
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem === "function") {
      const wrote = await Promise.race([
        navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), 2500)),
      ]);
      if (wrote) return "copied";
    }
  } catch {
    /* No permission, or an insecure context. Fall through to the download. */
  }

  // 3. A download.
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return "downloaded";
  } catch {
    return "failed";
  }
}

/** What to say after `handOver`, so every caller says the same thing. */
export const HANDOVER_SAID = {
  shared: "Shared",
  copied: "Copied — paste it anywhere",
  downloaded: "Saved",
  failed: "Couldn't make the image",
};
