from pathlib import Path
import shutil,json,hashlib,subprocess,os
R=Path(__file__).resolve().parent.parent;W=R.parent/'ci-adaptation-worktree';D=R/'ui-final-build'
D.mkdir(exist_ok=False)
for name in ['src','public','scripts']:shutil.copytree(W/name,D/name)
for name in ['package.json','package-lock.json','index.html','tsconfig.json','tsconfig.app.json','tsconfig.node.json','vite.preview.config.mts','vite.preview-worker.config.mts','wrangler.preview.jsonc']:shutil.copyfile(W/name,D/name)
(D/'node_modules').symlink_to('/__FASTLINK_LOCAL_ONLY__/Developer/FastLink/fastlik-Admin/node_modules',target_is_directory=True)
files=sorted((str(p.relative_to(D)),hashlib.sha256(p.read_bytes()).hexdigest()) for p in D.rglob('*') if p.is_file() and not p.is_symlink() and 'node_modules' not in p.parts)
snapshot=hashlib.sha256(json.dumps(files,separators=(',',':')).encode()).hexdigest()
base='a34233ff6f791a05ae34ca0b7435ae134c114d4f';inp={'baseCommit':base,'sourceSnapshot':snapshot,'candidateId':'FL-LAUNCH-B13-20261017','environment':'TEST','apiUrl':'/api'}
(D/'.preview-build').mkdir();(D/'.preview-build/input.json').write_text(json.dumps(inp))
(R/'FINAL-UI-SOURCE.json').write_text(json.dumps({'baseHead':base,'sourceSnapshot':snapshot,'files':files,'newHead':False,'candidateOnly':True},indent=2)+'\n')
env={k:os.environ[k] for k in ['PATH','LANG','LC_ALL','TMPDIR'] if k in os.environ};env.update({'VITE_FASTLINK_API_URL':'/api','VITE_FASTLINK_ENVIRONMENT':'TEST','VITE_FASTLINK_BUILD_SHA':base,'VITE_FASTLINK_SOURCE_SNAPSHOT':snapshot,'VITE_FASTLINK_CANDIDATE_ID':inp['candidateId'],'VITE_FASTLINK_PREVIEW_MODE':'READ_ONLY','WRANGLER_SEND_METRICS':'false','CI':'true'})
commands=[['node','node_modules/typescript/bin/tsc','--project','tsconfig.app.json','--noEmit'],['node','node_modules/vite/bin/vite.js','build','--config','vite.preview.config.mts','--configLoader','runner'],['node','node_modules/vite/bin/vite.js','build','--config','vite.preview-worker.config.mts','--configLoader','runner'],['node','scripts/stage-preview-worker.mjs']]
results=[]
with (R/'FINAL-UI-BUILD.log').open('x') as out:
 for cmd in commands:
  result=subprocess.run(cmd,cwd=D,env=env,stdout=out,stderr=subprocess.STDOUT);results.append({'command':cmd,'exitCode':result.returncode})
  if result.returncode:break
report={'mode':'CACHED_OFFLINE_BUILD_ONLY','status':'PASS' if len(results)==4 and all(x['exitCode']==0 for x in results) else 'FAIL','sourceSnapshot':snapshot,'commands':results,'deployed':False,'resourcesStarted':False,'previousLoaderFailureRetained':'UI-CANDIDATE-BUILD.json/log'}
if report['status']=='PASS':report['artifacts']={str(p.relative_to(D)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted((D/'.preview-build/publish').rglob('*')) if p.is_file()}
(R/'FINAL-UI-BUILD.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({k:v for k,v in report.items() if k!='artifacts'}));raise SystemExit(0 if report['status']=='PASS' else 1)
