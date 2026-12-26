"""Built files, startup and default routes using only a clean local env."""
import subprocess,os,urllib.request,hashlib,time,json,re,pathlib,sys
from urllib.error import HTTPError
root=pathlib.Path('dist')
demo=[('unit-sentinel-'+p['id']+'-offline').encode() for p in json.loads(pathlib.Path('qa/routes.json').read_text())]
demo+=[b'offline-sessionoffline-session',b'sk-or-offline-fixture-not-valid',b'test-bridge-secret-only-',b'not_a_real_api_key']
def check(payload):
 assert not any(secret in payload for secret in demo)
for file in root.rglob('*'):
 if file.is_file():check(file.read_bytes())
print('U09 · no fixture credentials in',sum(f.is_file() for f in root.rglob('*')),'dist files.')
for name in sys.argv[1:]:
 check(pathlib.Path(name).read_bytes())
 print('U09 · no fixture credentials in',pathlib.Path(name).name)
base='http://127.0.0.1:4401'
env={k:os.environ[k] for k in ('PATH','HOME','LANG','LD_LIBRARY_PATH') if k in os.environ}
env.update(HOST='127.0.0.1',PORT='4401',XOAN_LOCAL_GUEST='1')
proc=subprocess.Popen(['npm','start'],env=env,start_new_session=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
try:
 for i in range(100):
  try:
   r=urllib.request.urlopen(base+'/healthz',timeout=1)
   assert r.status==200 and r.read()==b'ok'
   break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('start failed')
 print('npm start · /healthz · HTTP 200 ok')
 for path in ['/','/?provider=fosta','/?free=1','/?council=1','/?team=1']:
  r=urllib.request.urlopen(base+path)
  assert r.status==200 and r.read()==(root/'index.html').read_bytes()
  print(path,'HTTP 200 · index matches dist')
 for f in (root/'assets').iterdir():
  if f.suffix not in ['.js','.css','.svg','.woff2']:continue
  r=urllib.request.urlopen(base+'/'+f.relative_to(root).as_posix())
  assert r.read()==f.read_bytes()
 print('All JS, CSS, SVG and WOFF2 assets matched dist byte for byte.')
 try:urllib.request.urlopen(base+'/owner/start')
 except HTTPError as e:assert e.code==403;print('/owner/start · expected 403 without production bridge')
 else:raise AssertionError('owner route accepted')
 for path in ['/api/xoan','/api/work']:
  try:urllib.request.urlopen(urllib.request.Request(base+path,b'{}',headers={'Content-Type':'application/json'}))
  except HTTPError as e:assert e.code==403
  else:raise AssertionError('Missing client header was accepted')
 print('Both POST routes rejected missing client marker.')
finally:
 import signal
 os.killpg(proc.pid,signal.SIGTERM);proc.wait(timeout=5)
