#!/usr/bin/env python3
"""Local preview server for the OpenOOH docs site.

Serves this folder at /, and maps the local repo checkouts so the site can
read them the same way it will read raw.githubusercontent.com in production:

  /src/<repo>/...  ->  ../<local dir>/...

Run:  python3 serve.py        then open http://localhost:8000
"""
import http.server
import posixpath
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

PORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8000
SITE = Path(__file__).resolve().parent
# The folder holding the local repo checkouts (this site sits beside them)
ORG = SITE.parent

# GitHub repo name -> local folder
REPOS = {
    ".github": ORG / "dot.github",
    "signage-properties": ORG / "signage-properties",
    "venue-taxonomy": ORG / "venue-taxonomy",
}


def safe_join(base: Path, rel: str) -> str:
    rel = posixpath.normpath("/" + rel).lstrip("/")
    target = (base / rel).resolve()
    if base.resolve() not in (target, *target.parents):
        return str(SITE / "__forbidden__")
    return str(target)


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = unquote(urlsplit(path).path)
        parts = path.lstrip("/").split("/", 2)
        if parts[0] == "src" and len(parts) == 3 and parts[1] in REPOS:
            return safe_join(REPOS[parts[1]], parts[2])
        return safe_join(SITE, path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    for name, p in REPOS.items():
        print(f"  /src/{name:<20} -> {p}{'' if p.is_dir() else '   (MISSING)'}")
    print(f"\nOpenOOH docs: http://localhost:{PORT}\n")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
