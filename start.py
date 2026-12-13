#!/usr/bin/env python3
"""Starts Eurex trader exam and opens it in the browser.

Put the question catalogue (PDF) into the "pdfs" folder first. Needs only Python 3.7 or newer.
The app is served on this computer only. Nothing is uploaded.
"""
import argparse
import json
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
PDFS = ROOT / "pdfs"


def pdf_names():
    if not PDFS.is_dir():
        return []
    return sorted(p.name for p in PDFS.iterdir() if p.is_file() and p.suffix.lower() == ".pdf" and not p.name.startswith("."))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "app"), **kwargs)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/pdfs.json":
            self.reply(json.dumps(pdf_names()).encode(), "application/json")
        elif path.startswith("/pdfs/"):
            name = path[len("/pdfs/"):]
            if name in pdf_names():
                self.reply((PDFS / name).read_bytes(), "application/pdf")
            else:
                self.send_error(404)
        else:
            super().do_GET()

    def reply(self, body, kind):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


def already_running(url):
    try:
        with urlopen(url + "pdfs.json", timeout=2) as reply:
            return isinstance(json.load(reply), list)
    except (OSError, ValueError):
        return False


def main():
    parser = argparse.ArgumentParser(description="Start Eurex trader exam.")
    parser.add_argument("--port", type=int, default=8137, help="port to use (default: 8137). Progress is saved per port.")
    parser.add_argument("--no-browser", action="store_true", help="do not open the browser")
    args = parser.parse_args()
    url = f"http://127.0.0.1:{args.port}/"

    if already_running(url):
        print(f"Already running at {url}")
        if not args.no_browser:
            webbrowser.open(url)
        return
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    except OSError as error:
        sys.exit(f"Port {args.port} cannot be used ({error.strerror}). Try another one: python3 start.py --port 8138")

    names = pdf_names()
    print(f"Eurex trader exam is running at {url}")
    print("Catalogues found: " + ", ".join(names) if names else 'No PDF in the "pdfs" folder yet. The app shows you what to do.')
    print("Press Ctrl+C to stop.", flush=True)
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
