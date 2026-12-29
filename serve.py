from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import webbrowser

class Local(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip'}
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(Path(__file__).resolve().parent/'web'),**kwargs)
    def list_directory(self,path):
        self.send_error(403)
    def log_message(self,*args):
        pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: https://gvtgdaijmzufpqtlrzjx.supabase.co; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-src blob:; font-src 'self' data: blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
        super().end_headers()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',8765),Local) as server:
        url='http://127.0.0.1:8765/'
        print('Warranted running at',url,'- leave this window open. Ctrl+C stops the server.')
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
