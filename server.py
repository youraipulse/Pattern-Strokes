"""Local-only studio server. Serves public studio files, never models or the venv."""
import argparse,base64,io,json,logging,threading,webbrowser
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from PIL import Image,UnidentifiedImageError

STUDIO=Path(__file__).resolve().parent/'studio'
Image.MAX_IMAGE_PIXELS=4_000_000
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(STUDIO),**kwargs)
 def send_json(self,status,payload):
  data=json.dumps(payload).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(data)
 def do_GET(self):
  if self.path=='/api/health':self.send_json(200,{'status':'ok','app':'pattern-strokes'});return
  if self.path=='/':self.send_response(302);self.send_header('Location','/studio/');self.end_headers();return
  if not self.path.startswith('/studio/'):self.send_error(404);return
  self.path=self.path[len('/studio'):];super().do_GET()
 def list_directory(self,path):self.send_error(404);return None
 def do_POST(self):
  if self.path!='/api/extract':self.send_error(404);return
  port=self.server.server_port
  if self.headers.get('Origin') not in (None,f'http://127.0.0.1:{port}',f'http://localhost:{port}'):
   self.send_json(403,{'error':'Origin is not allowed.'});return
  try:
   size=int(self.headers.get('Content-Length','0'))
   if not 0<size<=16_000_000:raise ValueError('Image exceeds the 16 MB analysis limit.')
   payload=json.loads(self.rfile.read(size));uri=payload.get('image','')
   if not isinstance(uri,str) or not uri.startswith('data:image/') or ';base64,' not in uri:raise ValueError('Expected a base64 image.')
   image=Image.open(io.BytesIO(base64.b64decode(uri.split(',',1)[1],validate=True)))
   if image.width*image.height>4_000_000:raise ValueError('Image exceeds the 4-megapixel analysis limit.')
   image.load()
  except (ValueError,TypeError,AttributeError,UnidentifiedImageError,OSError,Image.DecompressionBombError) as error:
   self.send_json(422,{'error':str(error)});return
  try:
   from brand_extractor import extract
   self.send_json(200,extract(image))
  except Exception:
   logging.exception('Artwork extraction failed')
   self.send_json(500,{'error':'Local extraction failed. See the terminal for details.'})
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8875);parser.add_argument('--no-browser',action='store_true');args=parser.parse_args()
 server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler);server.daemon_threads=True
 url=f'http://127.0.0.1:{server.server_port}/studio/'
 print(f'Pattern strokes: {url}\nKeep this terminal open. Press Ctrl+C to stop.',flush=True)
 if not args.no_browser:threading.Timer(.7,lambda:webbrowser.open(url)).start()
 try:server.serve_forever()
 except KeyboardInterrupt:pass
 finally:server.server_close()
if __name__=='__main__':main()
