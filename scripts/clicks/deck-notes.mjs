/**
 * NAMING A CARD, AND THE PRICE THAT CANNOT GO IN THE NAME.
 *
 * `scripts/notes.test.mjs` proves the filter and the per-owner keying. This drives
 * the surface:
 *
 *   1. My Deck offers a way to name a card, and naming one shows the nickname
 *      WITH the serial still under it — the serial is what the ledger, the trade
 *      page and the decklists use, so it cannot disappear behind a pet name.
 *   2. A note shows on the cell.
 *   3. TYPING A PRICE IS REFUSED AND SAID SO. The dialogue stays open with the
 *      cleaned text in it rather than silently editing somebody's words. This is
 *      the assertion the feature exists to be safe under: a note is the one text
 *      on this site the site does not write, and a trade listing is where it gets
 *      published.
 *   4. It survives a reload, because it is a record rather than a session.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "my deck: nicknames and field notes, with no price in them";

const readCell = (page) =>
  page.evaluate(() => {
    const cell = document.querySelector(".deck-cell");
    if (!cell) return null;
    return {
      nick: cell.querySelector(".deck-cell__nick")?.textContent.trim() ?? null,
      id: cell.querySelector(".deck-cell__id")?.textContent.trim() ?? null,
      serialLine: cell.querySelector(".deck-cell__serial")?.textContent.trim() ?? null,
      note: cell.querySelector(".deck-cell__note")?.textContent.trim() ?? null,
      button: cell.querySelector(".deck-cell__name")?.textContent.trim() ?? null,
    };
  });

export async function run(page) {
  const r = report(name);
  await resetState(page);

  await open(page, "deck.html?demo=8");
  r.expect(!!(await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 10000 })), "?demo= connects a wallet");
  await until(page, () => !!document.querySelector(".deck-cell"), { timeout: 10000 });

  /* --- (1) before: a serial and an offer ---------------------------------- */
  let cell = await readCell(page);
  r.expect(!!cell, "My cards renders a card");
  if (!cell) return r;
  r.eq(cell.nick, null, "no nickname to start with");
  r.expect(/^S1-/.test(cell.serialLine ?? ""), "just the serial", `read: ${cell.serialLine}`);
  r.eq(cell.button, "Name it", "and an offer to name it");

  const serial = cell.serialLine;

  /* --- (3) a price is refused, out loud ----------------------------------- */
  await page.evaluate(() => document.querySelector(".deck-cell__name")?.click());
  const dialog = await until(
    page,
    () => {
      const d = document.querySelector(".noteedit");
      return d
        ? {
            rule: d.querySelector(".noteedit__rule")?.textContent.trim() ?? null,
            fields: d.querySelectorAll("input, textarea").length,
          }
        : null;
    },
    { timeout: 8000 }
  );
  r.expect(!!dialog, "the editor opens");
  /* THE RULE IS STATED BEFORE ANYTHING IS TYPED, not sprung afterwards. */
  r.expect(
    /prices are taken out/i.test(dialog?.rule ?? ""),
    "and says up front that prices are taken out",
    `read: ${dialog?.rule}`
  );
  r.eq(dialog?.fields, 2, "a nickname and a note");

  await page.evaluate(() => {
    const d = document.querySelector(".noteedit");
    d.querySelector("input").value = "Pip worth 40 KAS";
    d.querySelector("textarea").value = "Selling for 200 kas, chews wires";
    d.querySelector("form").requestSubmit();
  });
  await until(page, () => !!document.querySelector(".noteedit__said")?.textContent.trim() || !document.querySelector(".noteedit"), { timeout: 4000 });

  const refused = await page.evaluate(() => {
    const d = document.querySelector(".noteedit");
    return d
      ? {
          said: d.querySelector(".noteedit__said")?.textContent.trim() ?? null,
          nick: d.querySelector("input")?.value ?? null,
          note: d.querySelector("textarea")?.value ?? null,
        }
      : null;
  });
  r.expect(!!refused, "the dialogue STAYS OPEN rather than saving quietly");
  r.expect(
    /price was taken out/i.test(refused?.said ?? ""),
    "and says a price was taken out",
    `read: ${refused?.said}`
  );
  /* The cleaned text is put back in the fields, so the writer sees what happened
     and decides — rather than finding out later on a trade listing. */
  r.expect(
    !/KAS|40|200|worth|selling/i.test(refused?.nick ?? ""),
    "the nickname comes back without the price",
    `read: ${refused?.nick}`
  );
  r.expect(
    !/KAS|200|selling/i.test(refused?.note ?? ""),
    "and so does the note",
    `read: ${refused?.note}`
  );
  r.note(`cleaned to: "${refused?.nick}" / "${refused?.note}"`);

  /* --- (1, 2) saving a clean one ------------------------------------------ */
  await page.evaluate(() => {
    const d = document.querySelector(".noteedit");
    d.querySelector("input").value = "Pip";
    d.querySelector("textarea").value = "My first ever";
    d.querySelector("form").requestSubmit();
  });
  await until(page, () => !document.querySelector(".noteedit"), { timeout: 8000 });
  await until(page, () => document.querySelector(".deck-cell .deck-cell__nick")?.textContent.trim() === "Pip" || null, { timeout: 4000 });

  cell = await readCell(page);
  r.eq(cell.nick, "Pip", "the nickname is on the card");
  /* THE SERIAL STAYS. It is what the ledger, the trade page and the decklists
     use — a card hidden behind a pet name is hard to identify at the moment
     somebody most needs to. */
  r.eq(cell.id, serial, "and the serial is still there under it");
  r.eq(cell.note, "My first ever", "the field note shows on the cell");
  r.eq(cell.button, "Edit note", "and the control now offers to edit");

  /* --- (4) it survives a reload ------------------------------------------- */
  await open(page, "deck.html");
  r.expect(
    !!(await until(page, () => !!document.querySelector(".deck-cell"), { timeout: 10000 })),
    "My cards re-renders after a reload"
  );
  cell = await readCell(page);
  r.eq(cell.nick, "Pip", "the name is still there after a reload");
  r.eq(cell.note, "My first ever", "and so is the note");

  /* --- and clearing it puts the serial back ------------------------------- */
  await page.evaluate(() => document.querySelector(".deck-cell__name")?.click());
  await until(page, () => !!document.querySelector(".noteedit"), { timeout: 8000 });
  await page.evaluate(() => {
    const d = document.querySelector(".noteedit");
    d.querySelector("input").value = "";
    d.querySelector("textarea").value = "";
    d.querySelector("form").requestSubmit();
  });
  await until(page, () => !document.querySelector(".noteedit"), { timeout: 8000 });
  await until(page, () => !document.querySelector(".deck-cell .deck-cell__nick") || null, { timeout: 4000 });

  cell = await readCell(page);
  r.eq(cell.nick, null, "clearing the name puts the card back to its serial");
  r.eq(cell.note, null, "and takes the note with it");
  r.eq(cell.button, "Name it", "and the offer comes back");

  return r;
}
