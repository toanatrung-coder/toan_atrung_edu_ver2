"""Máy chủ tĩnh để chạy thử trên máy: python serve.py"""
import functools
import http.server
import os
import webbrowser

PORT = 5173


class Handler(http.server.SimpleHTTPRequestHandler):
    # Ép đúng kiểu MIME (một số máy Windows trả sai cho .js khiến trang trắng).
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    root = os.path.dirname(os.path.abspath(__file__))
    handler = functools.partial(Handler, directory=root)
    url = f"http://localhost:{PORT}"
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as server:
        print(f"QUANG TRUNG EDUCATION: {url}  (Ctrl+C de dung)")
        if not os.environ.get("NO_BROWSER"):
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
