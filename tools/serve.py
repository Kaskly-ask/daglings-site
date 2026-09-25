#!/usr/bin/env python3
"""Local dev server for the Daglings site.

Same as `python -m http.server`, except it tells the browser never to cache
anything.

Why this exists: plain http.server sends no Cache-Control header. Browsers
then apply *heuristic* freshness and can keep serving an old image after the
file on disk has changed -- a normal refresh reloads the HTML but not
necessarily the art it references. That looks exactly like "my art update
didn't work", when disk, server and page are all fine.

Usage:
    python tools/serve.py [port]

Serves the repo root (this script's parent directory) on 127.0.0.1, so the
site is reachable from this machine only.
"""

from __future__ import annotations

import contextlib
import http.server
import json
import pathlib
import socketserver
import sys

DEFAULT_PORT = 8731
ROOT = pathlib.Path(__file__).resolve().parent.parent
ART = ROOT / "assets" / "daglings"
PACK = ROOT / "assets" / "pack"
BRAND = ROOT / "assets" / "brand"


def stale_derivatives() -> list[str]:
    """Art whose generated derivatives are older than their source.

    Mirrors the rule in scripts/make-*.mjs: a derivative is stale when its
    source has been modified more recently. Kept here in Python so the dev
    server can answer without shelling out to node on every request.

    The authority is `npm run assets:check`; this exists to SURFACE the
    problem at the moment you would otherwise be staring at old art and
    wondering why.
    """
    stale: list[str] = []

    def check(source: pathlib.Path, *outputs: pathlib.Path) -> None:
        mtime = source.stat().st_mtime
        for out in outputs:
            if not out.exists() or out.stat().st_mtime < mtime:
                stale.append(f"{source.name} -> {out.relative_to(ROOT).as_posix()}")

    # The pack wrapper. Its derivatives come from scripts/cut-pack.mjs rather
    # than the make-* pair, but the freshness rule is the same one, and a
    # half-cut pack is exactly as confusing as half-updated art.
    pack_src = PACK / "pack-body-source.png"
    if pack_src.exists():
        check(pack_src, PACK / "pack-body.png", PACK / "pack-body.webp")

    # The deck stack, cut by scripts/cut-deck.mjs from the same kind of render
    # and with the same freshness rule. A stale one is the shop and the battle
    # board both picturing a deck that no longer matches the card back.
    deck_src = BRAND / "deck-stack-source.png"
    if deck_src.exists():
        check(deck_src, BRAND / "deck-stack.png", BRAND / "deck-stack.webp")

    # The card backs. A SET that grows, so this globs rather than naming them:
    # the count lives nowhere, here or anywhere else. data/cardbacks.json is a
    # derivative too -- a back added and not cut leaves the site rendering a
    # list that does not mention it.
    for back_src in sorted(BRAND.glob("cardback-*.png")):
        out = BRAND / "cardbacks"
        check(back_src, out / f"{back_src.stem}.png", out / f"{back_src.stem}.webp",
              ROOT / "data" / "cardbacks.json")

    # Story Mode's scene art (scripts/cut-scene-cutouts.mjs). Every slot folder
    # is a set that grows, so each is globbed; data/scene.json is a derivative
    # of all of them, the way data/cardbacks.json is of the backs.
    scene = ROOT / "assets" / "scene"
    for kind, folder, sizes in (
        ("creatures", ROOT / "assets" / "Daglings_NoBackground", (400, 800)),
        ("poses", ROOT / "assets" / "scene-src" / "poses", (400, 800)),
        ("expressions", ROOT / "assets" / "scene-src" / "expressions", (720,)),
        ("stills", ROOT / "assets" / "scene-src" / "stills", (1600,)),
        ("voids", ROOT / "assets" / "masterbackgroundimage", (1080,)),
    ):
        # Only names the script would cut (`<key>_<variant>.png`, or any name
        # for a still), so a stray file is not reported stale for ever.
        pattern = "*.png" if kind == "stills" else "*_*.png"
        for src in sorted(folder.glob(pattern)) if folder.is_dir() else []:
            check(src, *(scene / kind / f"{src.stem}-{n}.webp" for n in sizes),
                  ROOT / "data" / "scene.json")

    # Composited card art (scripts/composite-cards.mjs). The cutouts are the
    # source of truth for any species that has one, so a cutout or master newer
    # than its composite -- or a cutout that has never been composited -- is
    # stale art. The per-species PLACEMENT key (art_scale / art_offset in
    # data/daglings.json) is checked by `npm run assets:check`, not here: it
    # needs the same hash the script computes, and this is a surfacer.
    cutouts = ROOT / "assets" / "Daglings_NoBackground"
    masters = ROOT / "assets" / "masterbackgroundimage"
    if cutouts.is_dir():
        try:
            composites = json.loads((ART / "composites.json").read_text("utf-8"))
        except (OSError, ValueError):
            composites = {"species": []}
        done = {e["id"]: e for e in composites.get("species", []) if e.get("status") == "composited"}
        try:
            known = {s["id"] for s in json.loads((ROOT / "data" / "daglings.json").read_text("utf-8"))}
        except (OSError, ValueError, TypeError, KeyError):
            known = set()
        for cut in sorted(cutouts.glob("*_blue.png")):
            sid = cut.name[: -len("_blue.png")]
            if sid not in known:
                continue  # an orphan; the script warns about it
            entry = done.get(sid)
            if not entry:
                stale.append(f"{cut.name} -> not composited yet")
                continue
            red_cut = cutouts / f"{sid}_red.png"
            layouts = {
                "full": (cut, masters / "cardbackground_3x4_blue.png"),
                "window": (cut, masters / "card_background_4x4_blue.png"),
                "red": (red_cut if red_cut.exists() else cut, masters / "cardbackground_3x4_red.png"),
            }
            for layout, sources in layouts.items():
                out = entry.get("art", {}).get(layout)
                if not out or (layout == "red" and entry.get("red") == "kept"):
                    continue
                for src in sources:
                    if src.exists():
                        check(src, ROOT / out)

    if not ART.is_dir():
        return stale

    for src in sorted(ART.glob("*_[br][le][ud]*.png")):
        webp = src.stem + ".webp"
        # The portrait drives the sq/ crop and both their thumbs.
        check(src, ART / "sq" / src.name, ART / "thumbs" / webp)
        crop = ART / "sq" / src.name
        if crop.exists():
            check(crop, ART / "thumbs" / "sq" / webp)

    # A natively generated square is optional; when present it drives its own thumb.
    for native in sorted((ART / "square").glob("*.png")) if (ART / "square").is_dir() else []:
        check(native, ART / "thumbs" / "square" / (native.stem + ".webp"))

    return stale


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    """Serves the site with caching switched off."""

    # Every text file in this repo is UTF-8. Say so, on every one of them.
    #
    # SimpleHTTPRequestHandler guesses a type from the extension and attaches
    # NO charset, so a browser falls back to its locale default -- windows-1252
    # here -- and every em dash in docs/*.md arrived as "a EUR ..." mojibake.
    # The file on disk was never wrong; nobody was telling the browser how to
    # read it. Cloudflare Pages needed the same thing said to it, which is what
    # the _headers file at the repo root is for. Fix one without the other and
    # it comes back in the environment you did not test.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".md": "text/markdown; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".htm": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".svg": "image/svg+xml; charset=utf-8",
        ".txt": "text/plain; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):  # noqa: N802 - http.server's naming
        if self.path.split("?")[0] == "/__assets.json":
            return self.send_asset_status()
        return super().do_GET()

    def send_asset_status(self):
        """Dev-only: lets a page warn that it is showing stale art.

        Absent in production, where the fetch simply fails and the banner
        never appears.
        """
        stale = stale_derivatives()
        body = json.dumps({"stale": stale, "ok": not stale}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        # no-store beats no-cache here: it stops the browser keeping a copy at
        # all, rather than keeping one and revalidating it.
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Quieter than the default: skip the 200s, keep anything that failed.
        status = args[1] if len(args) > 1 else ""
        if not str(status).startswith("2"):
            super().log_message(fmt, *args)


class Server(socketserver.ThreadingTCPServer):
    # Without this a restart on the same port fails with "address already in
    # use" while the old socket sits in TIME_WAIT.
    allow_reuse_address = True
    daemon_threads = True
    # socketserver's default listen backlog is 5. A page that imports a dozen ES
    # modules opens more connections than that at once, and on Windows the
    # overflow is refused outright — which surfaced as click flows failing at
    # random with "Failed to fetch dynamically imported module", a different
    # flow each run.
    request_queue_size = 128


def main() -> int:
    port = DEFAULT_PORT
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            print(f"bad port: {sys.argv[1]!r}", file=sys.stderr)
            return 2

    with Server(("127.0.0.1", port), NoCacheHandler) as httpd:
        print(f"Daglings dev server  http://localhost:{port}/")
        print(f"  root      {ROOT}")
        print("  caching   disabled (Cache-Control: no-store)")
        print("  stop      Ctrl+C")
        stale = stale_derivatives()
        if stale:
            print()
            print(f"  !! {len(stale)} STALE DERIVATIVE(S) — pages will show old art:")
            for line in stale[:6]:
                print(f"       {line}")
            if len(stale) > 6:
                print(f"       ... and {len(stale) - 6} more")
            print("     Fix with:  npm run assets")
        with contextlib.suppress(KeyboardInterrupt):
            httpd.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
