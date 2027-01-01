import http.server, sys, os
OUT = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def _h(s, c=200):
        s.send_response(c); s.send_header('Access-Control-Allow-Origin', 'http://localhost:8804'); s.send_header('Access-Control-Allow-Headers', '*'); s.end_headers()
    def do_OPTIONS(s): s._h()
    def do_POST(s):
        n = os.path.basename(s.path); d = s.rfile.read(int(s.headers['Content-Length'])); open(os.path.join(OUT, n), 'wb').write(d); s._h(); s.wfile.write(b'ok')
    def log_message(s, *a): pass
http.server.HTTPServer(('127.0.0.1', 8871), H).serve_forever()
