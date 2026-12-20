#!/usr/bin/env python3
"""Film LUT Lab local server.

Serves this folder on http://localhost:5879 (or the next free port) and opens the app.
- /api/files lists every LUT (.cube or .zip) under luts/ and every raw photo under photos/,
  so the app loads them by itself.
- Sends the cross-origin isolation headers that let the raw decoder run in Safari as well as Chrome.
- /api/save writes exported images into exports/ (only from the app's own page).
- Listens on this computer only (127.0.0.1); nothing is reachable from the network.

Run:  python3 serve.py          (or double-click "Start Film LUT Lab.command")
Stop: Ctrl+C, or close the Terminal window.
"""
import http.server
import json
import os
import re
import socket
import subprocess
import sys
import threading
import urllib.parse
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PORT = int(os.environ.get("PORT", "5879"))
LUT_EXT = {".cube", ".zip"}
EXPORTS = ROOT / "exports"
SAVE_EXT = re.compile(r"\.(jpe?g|tiff?)$", re.I)
RAW_EXT = {".arw", ".dng", ".nef", ".nrw", ".cr2", ".cr3", ".raf", ".orf", ".rw2", ".pef",
           ".srw", ".3fr", ".iiq", ".sr2", ".srf", ".erf", ".mef", ".mos", ".kdc", ".x3f"}


def safe_name(s):
    s = os.path.basename(s or "")
    s = re.sub(r"[^A-Za-z0-9._ +-]", "_", s).strip(" .")
    return s[:160]


def listing(sub, exts):
    base = ROOT / sub
    out = []
    if not base.is_dir():
        return out
    for p in sorted(base.rglob("*"), key=lambda q: q.as_posix().lower()):
        rel = p.relative_to(ROOT)
        if any(part.startswith(".") or part == "__MACOSX" for part in rel.parts):
            continue
        if p.is_file() and p.suffix.lower() in exts:
            st = p.stat()
            out.append({"path": rel.as_posix(), "size": st.st_size, "mtime": st.st_mtime})
    return out


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".cube": "text/plain; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if urllib.parse.urlparse(self.path).path == "/api/files":
            body = json.dumps({"luts": listing("luts", LUT_EXT), "photos": listing("photos", RAW_EXT), "save": True, "version": 3}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path != "/api/save":
            self.send_error(404)
            return
        origin = self.headers.get("Origin")
        if self.headers.get("X-Film-LUT-Lab") != "1" or (origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host")):
            self.send_error(403, "Only the Film LUT Lab page can save here")
            return
        q = urllib.parse.parse_qs(u.query)
        folder = safe_name(q.get("dir", ["export"])[0]) or "export"
        name = safe_name(q.get("name", [""])[0])
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if not name or not SAVE_EXT.search(name) or length <= 0 or length > 2_000_000_000:
            self.send_error(400, "Bad file name or size")
            return
        out_dir = EXPORTS / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        path, stem, ext, k = out_dir / name, Path(name).stem, Path(name).suffix, 2
        while path.exists():
            path, k = out_dir / f"{stem}-{k}{ext}", k + 1
        tmp = path.with_name(path.name + ".part")
        left = length
        with open(tmp, "wb") as f:
            while left > 0:
                chunk = self.rfile.read(min(left, 1 << 20))
                if not chunk:
                    break
                f.write(chunk)
                left -= len(chunk)
        if left:
            tmp.unlink(missing_ok=True)
            self.send_error(400, "Upload cut short")
            return
        tmp.rename(path)
        body = json.dumps({"saved": path.relative_to(ROOT).as_posix()}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        pass  # keep the Terminal quiet

    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError):
            pass  # the browser cancelled a download; nothing to do


def open_browser(url):
    chrome = Path("/Applications/Google Chrome.app")
    try:
        if sys.platform == "darwin" and chrome.exists():
            subprocess.run(["open", "-a", str(chrome), url], check=False)
            return
    except Exception:
        pass
    webbrowser.open(url)


def main():
    server = None
    for port in range(PORT, PORT + 20):
        try:
            server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    if server is None:
        sys.exit(f"No free port between {PORT} and {PORT + 19}.")
    url = f"http://localhost:{server.server_address[1]}/"
    n_luts, n_photos = len(listing("luts", LUT_EXT)), len(listing("photos", RAW_EXT))
    print(f"\n  Film LUT Lab is running at {url}")
    print(f"  Folder: {ROOT}")
    print(f"  Found {n_luts} LUT file(s) in luts/ and {n_photos} photo(s) in photos/.")
    print("  Keep this window open while you use the app. Press Ctrl+C to stop.\n")
    if os.environ.get("NO_BROWSER") != "1":
        threading.Timer(0.6, open_browser, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")


if __name__ == "__main__":
    main()
