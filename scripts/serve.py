#!/usr/bin/env python3
"""Read-only loopback server with a small explicit allowlist and MP3 range support."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import os
import re
from urllib.parse import unquote,urlsplit

ROOT=Path(__file__).resolve().parents[1]
PORT=int(os.environ.get('PORT','5186'))

def music():
    try:
        local=ROOT/'settings.local.json'
        settings=json.loads(local.read_text(encoding='utf-8')) if local.exists() else {}
        configured=settings.get('musicPath')
        path=Path(configured).expanduser() if configured else ROOT/'app/assets/audio/theme.mp3'
        if not path.is_absolute():path=ROOT/path
        return path if path.is_file() and path.suffix.lower()=='.mp3' else None
    except (OSError,ValueError,TypeError):return None

class Handler(BaseHTTPRequestHandler):
    def log_message(self,format,*args):pass
    def do_HEAD(self):self.respond(head=True)
    def do_GET(self):self.respond()
    def do_POST(self):self.send_error(405)
    def respond(self,head=False):
        if self.headers.get('Host') not in (f'127.0.0.1:{PORT}',f'localhost:{PORT}'):
            self.send_error(403);return
        path=unquote(urlsplit(self.path).path)
        if path=='/api/health':
            body=json.dumps({'app':'judgment-day-wrapped','version':'0.2.0','personalData':(ROOT/'data/report.json').is_file(),'music':music() is not None}).encode()
            self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers()
            if not head:self.wfile.write(body)
            return
        if path in ('/','/app','/app/'):
            file=ROOT/'app/index.html'
        elif path.startswith('/app/'):
            file=(ROOT/path.lstrip('/')).resolve()
            if not file.is_relative_to((ROOT/'app').resolve()) or file.is_symlink():self.send_error(404);return
        elif path in ('/data/report.json','/data/sample.json'):
            file=ROOT/path.lstrip('/')
        elif path=='/audio/theme.mp3':
            file=music()
        else:self.send_error(404);return
        if file is None or not file.is_file():self.send_error(404);return
        total=file.stat().st_size;start=0;end=total-1;partial=False
        range_=self.headers.get('Range','')
        if range_ and path=='/audio/theme.mp3':
            m=re.fullmatch(r'bytes=(\d+)-(\d*)',range_)
            if not m:self.send_error(416);return
            start=int(m[1]);end=min(int(m[2]),end) if m[2] else end;partial=True
            if start>end:self.send_error(416);return
        self.send_response(206 if partial else 200)
        mime=mimetypes.guess_type(str(file))[0] or 'application/octet-stream'
        self.send_header('Content-Type',mime+('; charset=utf-8' if mime in ('text/html','text/css','text/javascript','application/javascript','application/json') else ''))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
        self.send_header('Accept-Ranges','bytes');self.send_header('Content-Length',str(end-start+1))
        if partial:self.send_header('Content-Range',f'bytes {start}-{end}/{total}')
        self.end_headers()
        if not head:
            try:
                with file.open('rb') as f:
                    f.seek(start);remaining=end-start+1
                    while remaining:
                        buf=f.read(min(65536,remaining))
                        if not buf:break
                        self.wfile.write(buf);remaining-=len(buf)
            except (BrokenPipeError,ConnectionResetError):pass

if __name__=='__main__':
    print(f'Judgment Day Wrapped → http://127.0.0.1:{PORT}/app/',flush=True)
    ThreadingHTTPServer(('127.0.0.1',PORT),Handler).serve_forever()
