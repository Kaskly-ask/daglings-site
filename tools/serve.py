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
import math
import os
import pathlib
import re
import shutil
import socket
import socketserver
import subprocess
import sys
import threading

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import intake  # noqa: E402 - tools/intake.py, beside this file

DEFAULT_PORT = 8731
ROOT = pathlib.Path(__file__).resolve().parent.parent


class ArtStatus:
    """Which generated art is stale -- answered by the pipeline itself.

    The rule is scripts/lib/freshness.mjs (content hashes recorded in a
    sources.json beside every derivative), and this does NOT reimplement it.
    It runs `node scripts/assets.mjs --check --json`, the same code path as
    `npm run assets:check`, so the banner and the check cannot disagree. This
    file used to carry its own Python copy of an mtime rule; mtimes are
    whatever git wrote at checkout, so a fresh clone or worktree lit the banner
    for 100+ files that were current, and the copy had already drifted from
    the scripts (it could not see a placement edit at all).

    A full check takes a few seconds, so the answer is CACHED, and recomputed
    only when something it could depend on has changed. "Changed" is judged by
    a scan of path, size and mtime under assets/, data/ and scripts/ -- that is
    a cache key, deciding WHEN to ask again, never what the answer is.

    If node is missing, or the check fails or times out, the answer is
    "unknown" and the banner stays quiet: a dev tool that cannot tell must not
    raise a false alarm. The startup line says so instead.
    """

    SCAN = ("assets", "data", "scripts")
    WAIT = 20.0  # seconds a request will wait for a check already running
    TIMEOUT = 180

    def __init__(self) -> None:
        self._cond = threading.Condition()
        self._key: tuple | None = None
        self._result: dict | None = None
        self._running = False

    def _scan(self) -> tuple:
        entries = []
        for top in self.SCAN:
            stack = [ROOT / top]
            while stack:
                try:
                    it = os.scandir(stack.pop())
                except OSError:
                    continue
                with it:
                    for e in it:
                        if e.name.endswith(".tmp"):
                            continue
                        if e.is_dir(follow_symlinks=False):
                            stack.append(pathlib.Path(e.path))
                            continue
                        try:
                            st = e.stat(follow_symlinks=False)
                        except OSError:
                            continue
                        entries.append((e.path, st.st_size, st.st_mtime_ns))
        return tuple(sorted(entries))

    @staticmethod
    def _unknown(why: str) -> dict:
        return {"ok": True, "stale": [], "unknown": why}

    def _check(self) -> dict:
        node = shutil.which("node")
        if not node:
            return self._unknown("node is not on PATH")
        try:
            r = subprocess.run([node, "scripts/assets.mjs", "--check", "--json"], cwd=ROOT,
                               capture_output=True, text=True, encoding="utf-8",
                               errors="replace", timeout=self.TIMEOUT)
            out = json.loads(r.stdout.strip().splitlines()[-1])
            if not isinstance(out.get("stale"), list):
                raise ValueError("no stale list")
            return {"ok": not out["stale"], "stale": out["stale"], "ms": out.get("ms")}
        except (OSError, subprocess.SubprocessError, ValueError, IndexError) as e:
            return self._unknown(f"the check did not run: {e}")

    def _run(self, key: tuple) -> None:
        result = self._check()
        with self._cond:
            self._result, self._key, self._running = result, key, False
            self._cond.notify_all()

    def get(self, wait: float | None = None) -> dict:
        """The current answer; starts a check if the tree changed since the last one."""
        key = self._scan()
        with self._cond:
            if self._result is not None and key == self._key:
                return self._result
            if not self._running:
                self._running = True
                threading.Thread(target=self._run, args=(key,), daemon=True).start()
            self._cond.wait_for(lambda: not self._running, self.WAIT if wait is None else wait)
            if self._result is not None:
                return self._result
            return self._unknown("the check is still running")


ART_STATUS = ArtStatus()



# --------------------------------------------------------------------------
# DEV ONLY: the placement tool's Save (dev/composites.html).
#
# Production is static Cloudflare Pages, so this endpoint cannot exist there,
# and it must never be copied anywhere that is not this file. It writes ONE
# species's placement corrections into data/daglings.json and re-composites
# that species, so a value tuned by eye in the preview becomes the real card.
#
# Strict on purpose: the id must be a species in the file, only the correction
# keys are touched, every number is finite and inside the same bounds as
# LIMITS in scripts/lib/placement.mjs, and the file is edited as TEXT, inside
# that species's own object, so its hand-kept formatting and key order
# survive. The edit is then re-parsed and compared with the original: any
# difference outside those keys of that species aborts the write.
# --------------------------------------------------------------------------

DATA = ROOT / "data" / "daglings.json"
SCALE_KEYS = ("art_scale", "window_scale", "red_scale")
OFFSET_KEYS = ("art_offset", "window_offset", "red_offset")
PLACEMENT_KEYS = ("art_scale", "art_offset", "window_scale", "window_offset", "red_scale", "red_offset")
SCALE_LIMITS = (0.3, 3.0)  # = LIMITS.scale in scripts/lib/placement.mjs
OFFSET_LIMITS = (-1.0, 1.0)  # = LIMITS.offset
SAVE_LOCK = threading.Lock()


class PlacementError(ValueError):
    pass


def _number(v, lo, hi, what):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        raise PlacementError(f"{what} must be a finite number")
    if not lo <= v <= hi:
        raise PlacementError(f"{what} must be between {lo} and {hi}")
    v = round(float(v), 3)
    return 0.0 if v == 0 else v  # never "-0"


def _fmt(v) -> str:
    if isinstance(v, list):
        return "[" + ", ".join(_fmt(n) for n in v) + "]"
    text = f"{v:.3f}".rstrip("0").rstrip(".")
    return "0" if text in ("", "-0") else text


def normalise_placement(body) -> tuple[str, dict]:
    """Validate a Save request; return (id, the keys to STORE)."""
    if not isinstance(body, dict):
        raise PlacementError("body must be a JSON object")
    extra = set(body) - {"id", *PLACEMENT_KEYS}
    if extra:
        raise PlacementError(f"unknown keys: {', '.join(sorted(extra))}")
    sid = body.get("id")
    if not isinstance(sid, str) or not re.fullmatch(r"[a-z0-9-]{1,40}", sid):
        raise PlacementError("id must be a species id")

    vals = {}
    for k in SCALE_KEYS:
        if body.get(k) is not None:
            vals[k] = _number(body[k], *SCALE_LIMITS, k)
    for k in OFFSET_KEYS:
        v = body.get(k)
        if v is None:
            continue
        if not isinstance(v, list) or len(v) != 2:
            raise PlacementError(f"{k} must be [x, y]")
        vals[k] = [_number(n, *OFFSET_LIMITS, k) for n in v]

    # Only what differs from the default is stored. art_* and window_* default
    # to 1 and [0, 0]; red_* default to whatever art_* are (placement.mjs
    # correctionFor is the rule — the window's fit is its own).
    art_scale = vals.get("art_scale", 1.0)
    art_offset = vals.get("art_offset", [0.0, 0.0])
    store = {}
    if art_scale != 1.0:
        store["art_scale"] = art_scale
    if art_offset != [0.0, 0.0]:
        store["art_offset"] = art_offset
    for prefix, d_scale, d_offset in (("window", 1.0, [0.0, 0.0]), ("red", art_scale, art_offset)):
        if vals.get(f"{prefix}_scale", d_scale) != d_scale:
            store[f"{prefix}_scale"] = vals[f"{prefix}_scale"]
        if vals.get(f"{prefix}_offset", d_offset) != d_offset:
            store[f"{prefix}_offset"] = vals[f"{prefix}_offset"]
    return sid, store


def _object_end(text: str, start: int) -> int:
    """Index just past the JSON object that opens at text[start] == '{'."""
    depth = 0
    i = start
    in_str = False
    while i < len(text):
        c = text[i]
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
                return i + 1
        i += 1
    raise PlacementError("unterminated species object")


_VALUE = r"(?:-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|\[[^\]\[]*\])"
_KEYS = "|".join(PLACEMENT_KEYS)


def write_placement(sid: str, store: dict) -> None:
    raw = DATA.read_bytes().decode("utf-8")
    original = json.loads(raw)
    if [s.get("id") for s in original].count(sid) != 1:
        raise PlacementError(f"no species {sid!r} in data/daglings.json")

    opens = [m.start() for m in re.finditer(r'\{\s*"id":\s*"' + re.escape(sid) + r'"', raw)]
    if len(opens) != 1:
        raise PlacementError(f"cannot find {sid!r}'s object uniquely in the file")
    start = opens[0]
    end = _object_end(raw, start)
    obj = raw[start:end]

    # Remove every existing correction key, wherever it sits in the object.
    obj = re.sub(r'"(?:' + _KEYS + r')":\s*' + _VALUE + r",\s*", "", obj)
    obj = re.sub(r',\s*"(?:' + _KEYS + r')":\s*' + _VALUE + r"(?=\s*\})", "", obj)
    # Insert the new ones straight after the id, where the file keeps them.
    id_m = re.match(r'\{\s*"id":\s*"' + re.escape(sid) + r'",', obj)
    if not id_m:
        raise PlacementError(f"{sid!r}'s object does not start with its id")
    inserted = "".join(f' "{k}": {_fmt(store[k])},' for k in PLACEMENT_KEYS if k in store)
    obj = obj[: id_m.end()] + inserted + obj[id_m.end():]
    out = raw[:start] + obj + raw[end:]

    # Prove the edit touched nothing else before writing a byte.
    expected = json.loads(raw)
    for s in expected:
        if s.get("id") == sid:
            for k in PLACEMENT_KEYS:
                s.pop(k, None)
            s.update(store)
    if json.loads(out) != expected:
        raise PlacementError("refusing to write: the edit would change more than this species's placement")
    DATA.write_bytes(out.encode("utf-8"))


def recomposite(sid: str) -> tuple[bool, str]:
    """The targeted composite, then the incremental derivative steps. Each skips
    what is current by content (scripts/lib/freshness.mjs), so only this
    species's composites, crops, thumbs and manifest hashes move."""
    node = shutil.which("node")
    if not node:
        return False, "node is not on PATH"
    log = []
    for args in (
        ["scripts/composite-cards.mjs", "--only", sid],
        ["scripts/make-square.mjs"],
        ["scripts/make-thumbs.mjs"],
        # A share card prints the species' art, so a new composite restales
        # that one card; leaving it for later fails assets:check.
        ["scripts/make-og.mjs"],
    ):
        r = subprocess.run([node, *args], cwd=ROOT, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=600)
        log.append(f"$ node {' '.join(args)}\n{r.stdout}{r.stderr}")
        if r.returncode != 0:
            return False, "\n".join(log)
    return True, "\n".join(log)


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
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
    }

    # KEEP-ALIVE. BaseHTTPRequestHandler speaks HTTP/1.0 by default and closes
    # the socket after every response, so a page that imports forty ES modules
    # opened forty TCP connections, each leaving a TIME_WAIT socket behind for
    # two minutes. Under a busy click suite that is thousands of connects a
    # minute: every one a chance to hit a full accept backlog, and enough of
    # them to run Windows out of socket buffers (ERR_NO_BUFFER_SPACE, seen once
    # on a module import mid-suite). HTTP/1.1 lets the browser reuse its six
    # connections instead. Every response here carries a Content-Length, which
    # is what keep-alive needs; `send_json` closes the connection on an error,
    # because some of those paths answer without reading a POST's body.
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):  # noqa: N802 - http.server's naming
        if self.path.split("?")[0] == "/__assets.json":
            return self.send_asset_status()
        if self.headers.get("Range") and self.send_range():
            return None
        return super().do_GET()

    # RANGE. SimpleHTTPRequestHandler ignores Range and answers 200 with the
    # whole file, and Chromium treats a medium served that way as unseekable.
    # So does CLOUDFLARE PAGES -- which is why js/music.js plays every track
    # from a blob and never streams one. This is here so that any other media
    # element behaves locally as it would on a server that does answer 206;
    # scripts/clicks/music.mjs puts Cloudflare's 200 back for its own check.
    def send_range(self) -> bool:
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", "").strip())
        path = pathlib.Path(self.translate_path(self.path))
        if not m or not path.is_file() or m.group(1) == m.group(2) == "":
            return False
        size = path.stat().st_size
        if m.group(1) == "":
            start, end = max(0, size - int(m.group(2))), size - 1
        else:
            start = int(m.group(1))
            end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
        if start >= size or start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return True
        with open(path, "rb") as f:
            f.seek(start)
            body = f.read(end - start + 1)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        return True

    def do_POST(self):  # noqa: N802 - http.server's naming
        route = self.path.split("?")[0]
        if route not in ("/__placement", "/__intake"):
            return self.send_json(404, {"ok": False, "error": "not found"})
        # Any page in the browser can POST to localhost. It cannot send
        # application/json cross-origin without a CORS preflight this server
        # never answers, and a browser always sends Origin on a POST — so
        # require both, and require the Origin to be this server.
        origin = self.headers.get("Origin", "")
        if origin != f"http://{self.headers.get('Host', '')}":
            return self.send_json(403, {"ok": False, "error": "cross-origin request refused"})
        if not self.headers.get("Content-Type", "").startswith("application/json"):
            return self.send_json(415, {"ok": False, "error": "application/json only"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = -1
        if length <= 0:
            return self.send_json(413, {"ok": False, "error": "bad length"})
        if route == "/__intake":
            # tools/intake.py: provisional species only, and the promote lint.
            if not 0 < length <= 16384:
                return self.send_json(413, {"ok": False, "error": "bad length"})
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                with SAVE_LOCK:
                    status, reply = intake.handle(body)
            except (ValueError, UnicodeDecodeError) as e:
                return self.send_json(400, {"ok": False, "error": str(e)})
            return self.send_json(status, reply)
        if not length <= 4096:
            return self.send_json(413, {"ok": False, "error": "bad length"})
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            sid, store = normalise_placement(body)
        except (ValueError, UnicodeDecodeError) as e:
            return self.send_json(400, {"ok": False, "error": str(e)})
        with SAVE_LOCK:
            try:
                write_placement(sid, store)
            except PlacementError as e:
                return self.send_json(400, {"ok": False, "error": str(e)})
            ok, log = recomposite(sid)
        return self.send_json(200 if ok else 500, {"ok": ok, "id": sid, "stored": store, "log": log})

    def send_json(self, status, obj):
        if status >= 400:
            self.close_connection = True
        body = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_asset_status(self):
        """Dev-only: lets a page warn that it is showing stale art.

        Absent in production, where the fetch simply fails and the banner
        never appears.

        ANSWERS AT ONCE. It used to wait for the full content-hash art check,
        which on a fresh server takes 3-17 s under load — and every dev
        affordance (isDevServer(), the banner, the trade toggle, Story's dev
        tools) waits on this response, so click flows timed out on a cold
        server. Now a check still running answers {pending: true} and the
        banner asks again; the answer itself is unchanged.
        """
        status = ART_STATUS.get(wait=0)
        pending = status.get("unknown") == "the check is still running"
        body = json.dumps({"stale": status["stale"], "ok": status["ok"],
                           **({"pending": True} if pending else {}),
                           **({"unknown": status["unknown"]} if "unknown" in status and not pending else {})}).encode("utf-8")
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
    # ONE SERVER PER PORT, OR THE BIND FAILS LOUDLY.
    #
    # allow_reuse_address means SO_REUSEADDR, and that word means two different
    # things. On Linux/macOS it only lets a restart bind while the old socket
    # sits in TIME_WAIT, which is what we want. On WINDOWS it lets a second
    # process bind a port that is already LISTENING — silently — and the OLDEST
    # listener keeps getting the connections. That is how `npm test` spent weeks
    # talking to a three-day-old orphan still running the backlog-5 code below
    # (HANDOFF §27): "restart the server" added a new one beside the old one and
    # changed nothing, and click flows failed at random under load.
    #
    # So on Windows: no SO_REUSEADDR, and SO_EXCLUSIVEADDRUSE, which also stops
    # anyone ELSE co-binding onto us. A second serve.py on the same port now dies
    # with "address already in use" (WinError 10048). Windows does not need
    # SO_REUSEADDR for a quick restart — a port in TIME_WAIT can be re-bound.
    allow_reuse_address = sys.platform != "win32"
    daemon_threads = True
    # socketserver's default listen backlog is 5. A page that imports a dozen ES
    # modules opens more connections than that at once, and on Windows the
    # overflow is refused outright — which surfaced as click flows failing at
    # random with "Failed to fetch dynamically imported module", a different
    # flow each run.
    request_queue_size = 128

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def warn_if_stale() -> None:
    status = ART_STATUS.get(wait=ArtStatus.TIMEOUT)
    stale = status["stale"]
    if "unknown" in status:
        print(f"  art check  unknown ({status['unknown']}); the stale-art banner is off", flush=True)
    elif stale:
        print(flush=True)
        print(f"  !! {len(stale)} STALE DERIVATIVE(S) — pages will show old art:")
        for line in stale[:6]:
            print(f"       {line}")
        if len(stale) > 6:
            print(f"       ... and {len(stale) - 6} more")
        print("     Fix with:  npm run assets", flush=True)
    else:
        print(f"  art       every derivative current ({status.get('ms', '?')}ms check)", flush=True)


def main() -> int:
    port = DEFAULT_PORT
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            print(f"bad port: {sys.argv[1]!r}", file=sys.stderr)
            return 2

    try:
        httpd = Server(("127.0.0.1", port), NoCacheHandler)
    except OSError as e:
        print(f"serve.py: cannot listen on 127.0.0.1:{port}: {e}", file=sys.stderr)
        print("  Another server already owns that port. Stop it, or pass another port.", file=sys.stderr)
        return 1
    # Port 0 asks the OS for a free port; print the one actually bound, so a
    # caller (scripts/clicks/harness.mjs) can read it back.
    port = httpd.server_address[1]
    with httpd:
        print(f"Daglings dev server  http://localhost:{port}/", flush=True)
        print(f"  root      {ROOT}")
        print("  caching   disabled (Cache-Control: no-store)")
        print("  stop      Ctrl+C")
        # The art check takes a few seconds, so it runs beside the server rather
        # than in front of it: pages are served at once, and the warning (if
        # any) prints when the check lands. The first /__assets.json waits for
        # that same run rather than starting a second.
        threading.Thread(target=warn_if_stale, daemon=True).start()
        with contextlib.suppress(KeyboardInterrupt):
            httpd.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
