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
import pathlib
import socketserver
import sys

DEFAULT_PORT = 8731
ROOT = pathlib.Path(__file__).resolve().parent.parent


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    """Serves the site with caching switched off."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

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
        with contextlib.suppress(KeyboardInterrupt):
            httpd.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
