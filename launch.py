"""One-command bootstrap. Uses only Python's standard library until venv installation."""
import argparse,hashlib,json,os,socket,subprocess,sys,time,urllib.request,venv
from pathlib import Path

ROOT=Path(__file__).resolve().parent
def run(command):
 print('+ '+' '.join(map(str,command)),flush=True)
 subprocess.run(list(map(str,command)),cwd=ROOT,check=True)
def digest(path):
 with path.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
def prepare_environment():
 if not (3,11)<=sys.version_info[:2]<(3,14):raise RuntimeError('Install Python 3.11, 3.12 or 3.13, then run python launch.py again.')
 folder=ROOT/'.venv';python=folder/('Scripts/python.exe' if os.name=='nt' else 'bin/python')
 if not python.exists():
  print('Creating isolated Python environment...',flush=True);venv.EnvBuilder(with_pip=True).create(folder)
 requirement_hash=digest(ROOT/'requirements.txt')+digest(ROOT/'requirements-lock.txt')
 marker=folder/'.requirements-sha256'
 check="import torch,transformers,numpy,PIL;from transformers import Florence2ForConditionalGeneration,Florence2Processor"
 healthy=marker.exists() and marker.read_text().strip()==requirement_hash
 if healthy:healthy=subprocess.run([str(python),'-c',check],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0
 if not healthy:
  print('Installing pinned dependencies. The first run downloads PyTorch; this can take several minutes.',flush=True)
  run([python,'-m','pip','install','--disable-pip-version-check','--retries','5','-r',ROOT/'requirements.txt'])
  run([python,'-c',check]);marker.write_text(requirement_hash)
 return python
def prepare_model():
 manifest=json.loads((ROOT/'model-manifest.json').read_text())
 folder=ROOT/'models/florence-2-base-ft';folder.mkdir(parents=True,exist_ok=True)
 verified=folder/'.verified-manifest';manifest_hash=digest(ROOT/'model-manifest.json')
 stats={item['name']:item['size'] for item in manifest['files']}
 if verified.exists():
  try:
   cached=json.loads(verified.read_text())
   if cached.get('manifest')==manifest_hash and all((folder/n).is_file() and (folder/n).stat().st_size==size and (folder/n).stat().st_mtime_ns==cached['mtime'].get(n) for n,size in stats.items()):return folder
  except (ValueError,OSError,KeyError):pass
 for item in manifest['files']:
  target=folder/item['name']
  if target.is_file() and target.stat().st_size==item['size'] and digest(target)==item['sha256']:continue
  url=f"https://huggingface.co/{manifest['repository']}/resolve/{manifest['revision']}/{item['name']}"
  partial=target.with_suffix(target.suffix+'.part')
  for attempt in range(3):
   try:
    print(f"Downloading {item['name']} ({item['size']/1e6:.1f} MB)...",flush=True)
    request=urllib.request.Request(url,headers={'User-Agent':'PatternStrokes/1.0'})
    with urllib.request.urlopen(request,timeout=120) as response,partial.open('wb') as output:
     while chunk:=response.read(1024*1024):output.write(chunk)
    if partial.stat().st_size!=item['size'] or digest(partial)!=item['sha256']:raise RuntimeError('Downloaded model file failed SHA-256 verification: '+item['name'])
    partial.replace(target);break
   except Exception:
    partial.unlink(missing_ok=True)
    if attempt==2:raise
    time.sleep(2*(attempt+1))
 verified.write_text(json.dumps({'manifest':manifest_hash,'mtime':{n:(folder/n).stat().st_mtime_ns for n in stats}}))
 return folder
def main():
 parser=argparse.ArgumentParser(description='Install dependencies, download the local model and open Pattern strokes.')
 parser.add_argument('--port',type=int,help='Choose a port; default uses the first free port from 8875 to 8894.')
 parser.add_argument('--no-browser',action='store_true');parser.add_argument('--setup-only',action='store_true')
 args=parser.parse_args()
 if not args.setup_only:
  port=None
  for candidate in ([args.port] if args.port is not None else range(8875,8895)):
   if not 1<=candidate<=65535:raise RuntimeError('Port must be between 1 and 65535.')
   try:
    with socket.socket() as sock:sock.bind(('127.0.0.1',candidate))
    port=candidate;break
   except OSError:continue
  if port is None:raise RuntimeError('Studio port is busy. Try python launch.py --port 8895')
 python=prepare_environment();folder=prepare_model()
 if args.setup_only:print('Setup complete. Dependencies and model are ready.',flush=True);return
 command=[str(python),str(ROOT/'server.py'),'--port',str(port)]
 if args.no_browser:command.append('--no-browser')
 env=os.environ.copy();env['PATTERN_STROKES_MODEL_DIR']=str(folder);env['HF_HUB_OFFLINE']='1'
 subprocess.run(command,cwd=ROOT,env=env,check=True)
if __name__=='__main__':
 try:main()
 except KeyboardInterrupt:print('\nStudio stopped.')
 except Exception as error:print('\nStartup failed: '+str(error),file=sys.stderr);sys.exit(1)
