#!/usr/bin/env python3
"""Minimal movie upload API for Oracle Cloud VM. Stdlib only."""
from __future__ import annotations

import cgi
import json
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(os.environ.get("D4_MOVIE_ROOT", "/var/www/d4movies/movies")).resolve()
HOST = os.environ.get("D4_UPLOAD_HOST", "0.0.0.0")
PORT = int(os.environ.get("D4_UPLOAD_PORT", "3099"))
MAX_BYTES = int(os.environ.get("D4_MAX_UPLOAD_BYTES", str(2 * 1024 * 1024 * 1024)))  # 2GB


def safe_segment(value: str) -> str:
    value = unquote(value or "").strip().replace("\\", "/")
    value = value.lstrip("/")
    parts = [re.sub(r"[^\w.\-]+", "_", p) for p in value.split("/") if p not in ("", ".", "..")]
    return "/".join(parts) or "file"


class Handler(BaseHTTPRequestHandler):
    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS, GET")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self) -> None:
        if self.path in ("/", "/health"):
            body = json.dumps({"ok": True, "root": str(ROOT)}).encode()
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self) -> None:
        if self.path.rstrip("/") != "/upload":
            self.send_response(404)
            self.end_headers()
            return
        try:
            ctype, _ = cgi.parse_header(self.headers.get("Content-Type", ""))
            if ctype != "multipart/form-data":
                raise ValueError("Content-Type must be multipart/form-data")
            length = int(self.headers.get("Content-Length", "0"))
            if length > MAX_BYTES:
                raise ValueError("File too large")
            form = cgi.FieldStorage(
                fp=self.rfile,
                headers=self.headers,
                environ={
                    "REQUEST_METHOD": "POST",
                    "CONTENT_TYPE": self.headers.get("Content-Type", ""),
                },
            )
            if "file" not in form:
                raise ValueError("Missing file field")
            file_item = form["file"]
            if not getattr(file_item, "file", None):
                raise ValueError("Invalid file")
            user_id = safe_segment(form.getvalue("userId", "anon"))
            kind = safe_segment(form.getvalue("kind", "video"))
            rel = safe_segment(form.getvalue("path", f"{user_id}/{kind}/{getattr(file_item, 'filename', None) or 'movie.bin'}"))
            dest = (ROOT / rel).resolve()
            if not str(dest).startswith(str(ROOT)):
                raise ValueError("Invalid path")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with open(dest, "wb") as out:
                while True:
                    chunk = file_item.file.read(1024 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)
            body = json.dumps({"ok": True, "path": rel, "url": f"/files/{rel}"}).encode()
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as exc:  # noqa: BLE001
            body = json.dumps({"ok": False, "error": str(exc)}).encode()
            self.send_response(400)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    def log_message(self, fmt: str, *args) -> None:
        print("[%s] %s" % (self.log_date_time_string(), fmt % args))


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"D4Movies upload server on http://{HOST}:{PORT}  root={ROOT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
