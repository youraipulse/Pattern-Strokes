import base64,io,json,threading,unittest,urllib.error,urllib.request
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from PIL import Image
from server import Handler

class ServerTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
  threading.Thread(target=cls.server.serve_forever,daemon=True).start()
  cls.base='http://127.0.0.1:'+str(cls.server.server_port)
 @classmethod
 def tearDownClass(cls):cls.server.shutdown();cls.server.server_close()
 def request(self,path,payload=None,origin=None):
  data=json.dumps(payload).encode() if payload is not None else None
  headers={'Content-Type':'application/json'}
  if origin:headers['Origin']=origin
  request=urllib.request.Request(self.base+path,data=data,headers=headers)
  try:
   with urllib.request.urlopen(request) as response:return response.status,response.read()
  except urllib.error.HTTPError as error:return error.code,error.read()
 def test_static_boundary(self):
  self.assertEqual(self.request('/studio/')[0],200)
  for path in ['/.venv/pyvenv.cfg','/model-manifest.json','/studio/../requirements.txt','/studio/../server.py']:
   self.assertEqual(self.request(path)[0],404,path)
 def test_health(self):self.assertEqual(json.loads(self.request('/api/health')[1])['status'],'ok')
 def test_reject_malformed_and_foreign_origin(self):
  self.assertEqual(self.request('/api/extract',{'image':'not-an-image'})[0],422)
  self.assertEqual(self.request('/api/extract',{'image':'x'},'https://example.com')[0],403)
 def test_image_reaches_extractor_without_network(self):
  stream=io.BytesIO();Image.new('RGB',(32,24),'white').save(stream,format='PNG')
  payload={'image':'data:image/png;base64,'+base64.b64encode(stream.getvalue()).decode()}
  with patch('brand_extractor.extract',return_value={'assets':[],'seconds':0}) as extractor:
   code,body=self.request('/api/extract',payload)
   self.assertEqual(code,200);self.assertEqual(json.loads(body)['assets'],[])
   self.assertEqual(extractor.call_args[0][0].size,(32,24))

if __name__=='__main__':unittest.main()
