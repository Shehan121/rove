"""Serves the site on this computer and tells browsers never to keep old files. Usage: python3 tools/serve.py [port] [folder]"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Fresh(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")  # as on GitHub Pages, so other sites' agents can read Rove's files
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 4330
root = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent
ThreadingHTTPServer(("127.0.0.1", port), partial(Fresh, directory=str(root))).serve_forever()
