"""Serve dist/ locally with the same extensionless URLs as GitHub Pages."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class PreviewHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        filename = super().translate_path(path)
        if not Path(filename).exists() and Path(filename + ".html").is_file():
            return filename + ".html"
        return filename


if __name__ == "__main__":
    root = Path(__file__).resolve().parent / "dist"
    handler = partial(PreviewHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 8128), handler) as server:
        print("Preview at http://127.0.0.1:8128/")
        server.serve_forever()
