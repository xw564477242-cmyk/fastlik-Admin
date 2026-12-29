import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
const here=path.dirname(fileURLToPath(import.meta.url)),delivery=path.dirname(here),w=path.join(here,'transport')
const report=JSON.parse(await fs.readFile(path.join(delivery,'BUILD-RESULT.json'),'utf8'))
const packageRoot=path.join(w,'ci/admin-revenue-read-b17-startup-fix'),sha=b=>createHash('sha256').update(b).digest('hex')
if(report.identity.snapshot!=='1fb8281dcc52e1e5319547bd282a2cdba238c0d77fcd361dd996a1e1d8253abd'||process.versions.node!=='22.22.1')throw Error('FIXED_INPUT_REQUIRED')
const names=report.moduleFiles.map(f=>f.path).sort()
for(const f of report.moduleFiles){
 const bytes=await fs.readFile(path.join(delivery,'build/modules',f.path));if(sha(bytes)!==f.sha256)throw Error('REVIEWED_MODULE_DRIFT')
 await fs.writeFile(path.join(packageRoot,'frontend',f.path),bytes)
}
// Replace only the old versioned generated JS witness; original Git history is retained.
const oldJs=Object.keys(JSON.parse(await fs.readFile(path.join(packageRoot,'APPROVED-MANIFEST.json'),'utf8')).publicDelta.reduce((r,x)=>(r[x.url]=x,r),{})).find(x=>x.endsWith('.js'))
const nextJs=Object.keys(report.publicAssets).find(x=>x.endsWith('.js'))
if(oldJs!==nextJs)await fs.rename(path.join(packageRoot,'public-delta',oldJs.slice(1)),path.join(packageRoot,'public-delta',nextJs.slice(1)))
const publicDelta=[]
for(const [url,asset] of Object.entries(report.publicAssets)){
 const bytes=await fs.readFile(path.join(delivery,'build/public',url.slice(1)));if(sha(bytes)!==asset.sha256)throw Error('PUBLIC_ASSET_DRIFT')
 const rel='public-delta'+url;await fs.writeFile(path.join(packageRoot,rel),bytes)
 publicDelta.push({path:rel,url,bytes:bytes.length,sha256:sha(bytes),delivery:'IDENTICAL_BYTES_EMBEDDED_IN_ADMIN_INLINE_PUBLIC; NO_SEPARATE_ASSETS_UPLOAD'})
}
const archive=path.join(packageRoot,'ORIGINAL-FIVE-MODULES.tar.gz')
const result=spawnSync('python3',['-c',
 "import io,gzip,tarfile,pathlib,sys\nsrc=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);raw=io.BytesIO()\nwith tarfile.open(fileobj=raw,mode='w') as tf:\n for p in sorted(src.iterdir()):\n  b=p.read_bytes();info=tarfile.TarInfo(p.name);info.size=len(b);info.mtime=0;info.mode=0o600;tf.addfile(info,io.BytesIO(b))\nout.write_bytes(gzip.compress(raw.getvalue(),mtime=0))",
 path.join(delivery,'build/modules'),archive],{stdio:'inherit'})
if(result.status!==0)throw Error('FIVE_MODULE_ARCHIVE_FAILED')
const files=[]
for(const rel of ['ORIGINAL-FIVE-MODULES.tar.gz','wrangler.json',...names.map(n=>'frontend/'+n),...publicDelta.map(p=>p.path)].sort()){
 const bytes=await fs.readFile(path.join(packageRoot,rel));files.push({path:rel,bytes:bytes.length,sha256:sha(bytes)})
}
const original=JSON.parse(await fs.readFile(path.join(packageRoot,'APPROVED-MANIFEST.json'),'utf8'))
const manifest={...original,sourceSnapshot:report.identity.snapshot,originalFiveModuleArchiveSHA256:sha(await fs.readFile(archive)),
 modules:names.map(n=>'frontend/'+n),publicDelta,files}
const raw=JSON.stringify(manifest,null,2)+'\n';await fs.writeFile(path.join(packageRoot,'APPROVED-MANIFEST.json'),raw)
const input={VITE_FASTLINK_API_URL:'/api',VITE_FASTLINK_BUILD_SHA:report.identity.buildSha,VITE_FASTLINK_CANDIDATE_ID:report.identity.candidate,
 VITE_FASTLINK_ENVIRONMENT:'TEST',VITE_FASTLINK_PREVIEW_MODE:'READ_ONLY',VITE_FASTLINK_SOURCE_SNAPSHOT:report.identity.snapshot}
const dependencies=await fs.realpath(path.join(report.maintained,'node_modules'))
const {build}=await import(pathToFileURL(path.join(dependencies,'vite/dist/node/index.js')))
const defines=Object.fromEntries(Object.entries(input).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)]))
const probes={}
for(const [name,missing] of [['config-probe.mjs',null],['negative-probes/missing-environment.mjs','VITE_FASTLINK_ENVIRONMENT'],['negative-probes/missing-api.mjs','VITE_FASTLINK_API_URL']]){
 const define={...defines};if(missing)delete define['import.meta.env.'+missing]
 const built=await build({root:report.source,configFile:false,envDir:false,publicDir:false,define,logLevel:'error',build:{write:false,minify:false,sourcemap:false,lib:{entry:path.join(report.source,'src/runtimeConfig.ts'),formats:['es'],fileName:'config-probe'}}})
 const chunks=(Array.isArray(built)?built:[built]).flatMap(x=>x.output).filter(x=>x.type==='chunk');if(chunks.length!==1)throw Error('PROBE_GRAPH_DRIFT')
 await fs.writeFile(path.join(w,'ci/admin-startup-proof',name),chunks[0].code);probes[name]=sha(chunks[0].code)
}
const proof={publicInput:input,publicAssets:report.publicAssets,configurationProbes:probes,scope:'Only new item3 publication input startup proof; not old business retesting'}
await fs.writeFile(path.join(w,'ci/admin-startup-proof/BUILD-RESULT.json'),JSON.stringify(proof,null,2)+'\n')
await fs.writeFile(path.join(w,'ci/admin-startup-proof/PUBLIC-BUILD-INPUT.json'),JSON.stringify(input,null,2)+'\n')
const seal={sourceSnapshot:report.identity.snapshot,manifestSHA256:sha(raw),originalArchiveSHA256:manifest.originalFiveModuleArchiveSHA256,
 activeVersion:'69220db9-0e34-52fe-85e1-bc941b14b0f5',newPublicJs:nextJs.slice(1),publicInput:input,
 modules:report.moduleFiles,baselineWorker:'af8/fastlink-admin-preview-b13',publishCalls:0}
await fs.writeFile(path.join(here,'INPUT-SEAL.json'),JSON.stringify(seal,null,2)+'\n',{flag:'wx',mode:0o600})
console.log(JSON.stringify(seal))
