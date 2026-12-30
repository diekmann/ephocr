from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial

# TODO: likely unneeded
import mimetypes
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("application/wasm", ".wasm")

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; "
            "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; "
            "style-src 'self'; "
            "img-src 'self'; "
            "connect-src 'self' data:; "
            "worker-src 'self'; "
            "font-src 'none'; "
            "object-src 'none'; "
            "base-uri 'none'; "
            "form-action 'none'; "
            "frame-ancestors 'none'; "
            "media-src 'none'; "
            "sandbox allow-scripts allow-same-origin"
        )
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), display-capture=(), clipboard-read=(), payment=()")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-DNS-Prefetch-Control", "off")
        super().end_headers()

if __name__ == "__main__":
    server = ThreadingHTTPServer(
        ("localhost", 8081),
        partial(Handler, directory="dist")
    )
    print(f"Serving dist/ at http://{server.server_address[0]}:{server.server_address[1]}/")
    server.serve_forever()