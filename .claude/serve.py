"""Static server with caching disabled.

The default http.server sends Last-Modified and no Cache-Control, so
browsers apply heuristic freshness to ES modules and keep serving stale
JS after an edit — which silently makes a re-render look like a failed
fix. no-store removes the guesswork.
"""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8129
    ThreadingHTTPServer(('127.0.0.1', port), NoCache).serve_forever()
