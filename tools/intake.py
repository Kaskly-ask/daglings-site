"""The roster intake's write side: POST /__intake on the dev server only.

/dev/intake.html fills in a PROVISIONAL species (data/daglings.json
"provisional": true — the 2026-09 intake added 87 of them with placeholder
names, guessed types and "Catalogue entry pending.") and either saves it or
promotes it.

  save     writes name / type / classes / band / flavor into the species'
           object in data/daglings.json, and the lore into the lore page's
           source doc as that species' catalogue block (keyed by collection
           number, like 001-035), its id line tagged provisional; then
           rebuilds data/lore.json. The card and the lore page show the new
           values on the next load.
  promote  the same, then — only if the LINT passes — drops "provisional"
           from both the roster entry and the block's id line. Nothing is
           promoted by hand.

THE LINT, which is the point of the page: a species is final only when it
has a NAME that is not the filename placeholder ("Angel MK1"), a TYPE, a
FLAVOR that is not "Catalogue entry pending.", and LORE. Classes and band are
not linted — every species has a band already, and an empty class list is a
legal (if thin) card.

WHY THE LORE IS NOT A ROSTER FIELD. Every word of the lore page lives in
docs/private/story/DAGLINGS_LORE_PAGE.md (CLAUDE.md), a provisional entry's
too, since the lore page shows them tagged. The doc is the only copy — there
is no drafts file to drift from it — and build-lore.mjs does the rest.

Only a provisional species can be written here. A final one is edited the
way it always was: its doc, and data/daglings.json by hand.
"""

from __future__ import annotations

import json
import pathlib
import re
import shutil
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "daglings.json"
LORE_DOC = ROOT / "docs" / "private" / "story" / "DAGLINGS_LORE_PAGE.md"

TYPES = ("Heat", "Root", "Ground", "Surge", "Coolant")
# js/daglabs.js CLASSES, from docs/DAGLINGS_TYPES_AND_CLASSES.md.
CLASSES = ("Beast", "Mythic", "Aquatic", "Insect", "Flora", "Dinosaur",
           "Humanoid", "Ooze", "Undead", "Tech", "Construct", "Corrupt")
PLACEHOLDER_FLAVOR = "Catalogue entry pending."
PLACEHOLDER_NAME = re.compile(r"^[A-Z][a-z]+ MK[123]$")

# Keys that go on the object's first line, band line and text line, in the
# order the file keeps them (see any Season 1 entry).
LINE2 = ("band", "evolves_from", "evolves_to", "art")
LINE3 = ("ability", "flavor")


class IntakeError(ValueError):
    pass


def _str(v, name, limit, allow_empty=True):
    if v is None:
        v = ""
    if not isinstance(v, str):
        raise IntakeError(f"{name} must be text")
    v = v.strip()
    if len(v) > limit:
        raise IntakeError(f"{name} is over {limit} characters")
    if not allow_empty and not v:
        raise IntakeError(f"{name} is empty")
    return v


def normalise(body) -> dict:
    if not isinstance(body, dict):
        raise IntakeError("body must be a JSON object")
    extra = set(body) - {"id", "action", "name", "type", "classes", "band", "flavor", "lore"}
    if extra:
        raise IntakeError(f"unknown keys: {', '.join(sorted(extra))}")
    sid = body.get("id")
    if not isinstance(sid, str) or not re.fullmatch(r"[a-z0-9-]{1,40}", sid):
        raise IntakeError("id must be a species id")
    action = body.get("action")
    if action not in ("save", "promote"):
        raise IntakeError("action must be save or promote")
    t = body.get("type")
    if t in ("", None):
        t = None
    elif t not in TYPES:
        raise IntakeError(f"type must be one of {', '.join(TYPES)}, or blank")
    classes = body.get("classes") or []
    if not isinstance(classes, list) or any(c not in CLASSES for c in classes) or len(classes) > 2:
        raise IntakeError("classes must be up to two of the twelve classes")
    band = body.get("band")
    if not isinstance(band, dict):
        raise IntakeError("band must be {min, max}")
    lo, hi = band.get("min"), band.get("max")
    if not all(isinstance(n, int) and not isinstance(n, bool) and 1 <= n <= 16 for n in (lo, hi)) or lo > hi:
        raise IntakeError("band must be whole widths 1-16, min <= max")
    return {
        "id": sid,
        "action": action,
        "name": _str(body.get("name"), "name", 24, allow_empty=False),
        "type": t,
        "classes": list(dict.fromkeys(classes)),
        "band": {"min": lo, "max": hi},
        "flavor": _str(body.get("flavor"), "flavor", 240),
        "lore": _str(body.get("lore"), "lore", 1500),
    }


def lint(f: dict) -> list[str]:
    """What stands between this entry and final. Empty means it may promote."""
    problems = []
    if PLACEHOLDER_NAME.match(f["name"]):
        problems.append(f'name is still the filename placeholder "{f["name"]}"')
    if f["type"] is None:
        problems.append("type is blank")
    if not f["flavor"] or f["flavor"] == PLACEHOLDER_FLAVOR:
        problems.append("flavor is empty or still the placeholder")
    if not f["lore"]:
        problems.append("lore is empty")
    return problems


def _fmt_obj(obj: dict) -> str:
    """One species object in the file's own three-line layout."""
    def kv(k):
        v = obj[k]
        if k == "band":
            return f'"band": {{ "min": {v["min"]}, "max": {v["max"]} }}'
        return f'"{k}": {json.dumps(v, ensure_ascii=False)}'
    first = [k for k in obj if k not in LINE2 and k not in LINE3]
    second = [k for k in LINE2 if k in obj]
    third = [k for k in LINE3 if k in obj]
    lines = ["{ " + ", ".join(kv(k) for k in first) + ","]
    if second:
        lines.append("    " + ", ".join(kv(k) for k in second) + ("," if third else ""))
    if third:
        lines.append("    " + ", ".join(kv(k) for k in third) + " }")
    else:
        lines[-1] = lines[-1].rstrip(",") + " }"
    return "\r\n".join(lines) if "\r\n" in DATA.read_bytes().decode("utf-8") else "\n".join(lines)


def _object_span(raw: str, sid: str) -> tuple[int, int]:
    opens = [m.start() for m in re.finditer(r'\{\s*"id":\s*"' + re.escape(sid) + r'"', raw)]
    if len(opens) != 1:
        raise IntakeError(f"cannot find {sid!r}'s object uniquely in the file")
    start, depth, i, in_str = opens[0], 0, opens[0], False
    while i < len(raw):
        c = raw[i]
        if in_str:
            if c == "\\":
                i += 1
            elif c == '"':
                in_str = False
        elif c == '"':
            in_str = True
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return start, i + 1
        i += 1
    raise IntakeError("unterminated species object")


def write_species(f: dict, final: bool) -> int:
    """Rewrite one object in place; return its collection number."""
    raw = DATA.read_bytes().decode("utf-8")
    roster = json.loads(raw)
    idx = [i for i, s in enumerate(roster) if s.get("id") == f["id"]]
    if len(idx) != 1:
        raise IntakeError(f"no species {f['id']!r} in data/daglings.json")
    sp = dict(roster[idx[0]])
    if not sp.get("provisional"):
        raise IntakeError(f"{f['id']} is not provisional — edit a final species in its doc and the data file")
    for k in ("name", "type", "classes", "band", "flavor"):
        sp[k] = f[k]
    if final:
        sp.pop("provisional", None)
    start, end = _object_span(raw, f["id"])
    out = raw[:start] + _fmt_obj(sp) + raw[end:]
    # Prove the edit touched nothing else before writing a byte.
    after = json.loads(out)
    before = roster[: idx[0]] + [sp] + roster[idx[0] + 1:]
    if after != before:
        raise IntakeError("refusing to write: the edit would change another entry")
    DATA.write_bytes(out.encode("utf-8"))
    return idx[0] + 1


def upsert_lore_block(number: int, name: str, text: str, provisional: bool) -> None:
    """Write `### NNN · Name` into section III, in collection-number order.

    Replaces the number's block if it has one (the heading follows a rename)
    and inserts it if not. A provisional block's id line says so
    (`` `id: 036 · provisional` ``); promotion drops the word. An empty text
    removes a provisional block and never touches a final one — the lint
    refuses to promote without lore. The doc's own line endings are kept.
    """
    raw = LORE_DOC.read_bytes().decode("utf-8")
    crlf = "\r\n" in raw
    md = raw.replace("\r\n", "\n")
    nnn = f"{number:03d}"
    sec = md.index("## III. THE CATALOGUE")
    nxt = md.index("\n## ", sec + 1)
    tag = " · provisional" if provisional else ""
    block = f"### {nnn} · {name}\n`id: {nnn}{tag}`\n{text}\n\n" if text else ""
    head = re.compile(rf"^### {nnn} · [^\n]*\n`id: {nnn}(?: · provisional)?`\n", re.M)
    m = head.search(md, sec, nxt)
    if m:
        if not text and "· provisional`" not in m.group(0):
            return
        stop = re.compile(r"^(?:### \d{3} · |---)", re.M).search(md, m.end(), nxt)
        end = stop.start() if stop else nxt + 1
        md = md[: m.start()] + block + md[end:]
    elif text:
        heads = [(int(h.group(1)), h.start()) for h in re.finditer(r"^### (\d{3}) · ", md[sec:nxt], re.M)]
        later = [pos for n, pos in heads if n > number]
        if later:
            at = sec + later[0]
        else:
            # After the last block: before the section's closing rule, if it has one.
            tail = md.rfind("\n---", sec, nxt)
            at = (tail + 1) if tail != -1 else nxt + 1
        md = md[:at] + block + md[at:]
    else:
        return
    if crlf:
        md = md.replace("\n", "\r\n")
    LORE_DOC.write_bytes(md.encode("utf-8"))


def _node(*args) -> tuple[bool, str]:
    node = shutil.which("node")
    if not node:
        return False, "node is not on PATH"
    r = subprocess.run([node, *args], cwd=ROOT, capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=600)
    return r.returncode == 0, f"$ node {' '.join(args)}\n{r.stdout}{r.stderr}"


def handle(body) -> tuple[int, dict]:
    f = normalise(body)
    problems = lint(f)
    if f["action"] == "promote" and problems:
        return 422, {"ok": False, "error": "not ready to promote", "lint": problems}
    final = f["action"] == "promote"
    number = write_species(f, final=final)
    upsert_lore_block(number, f["name"], f["lore"], provisional=not final)
    log = []
    ok, out = _node("scripts/build-lore.mjs")
    log.append(out)
    if not ok:
        return 500, {"ok": False, "error": "build-lore failed", "log": "\n".join(log)}
    # A share card prints name/type/class/band; the roster export prints all of it.
    for args in (("scripts/make-og.mjs",), ("scripts/build-roster-export.mjs",)):
        ok, out = _node(*args)
        log.append(out)
    return 200, {"ok": True, "id": f["id"], "number": number, "promoted": f["action"] == "promote",
                 "lint": problems, "log": "\n".join(log)}
