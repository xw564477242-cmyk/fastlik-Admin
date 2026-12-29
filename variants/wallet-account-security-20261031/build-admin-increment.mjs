// Offline packaging of the approved Admin source increment. No env files or network.
import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
const manifest=JSON.parse(await fs.readFile(path.join(root,'CHANGE-MANIFEST.json'),'utf8'))
const source=manifest.roots.admin
const base=path.join(path.dirname(path.dirname(source)),'management-flow-20261030/subsystem-map-20261031/build/modules')
const out=path.join(root,'admin-release-candidate')
const sha=b=>createHash('sha256').update(b).digest('hex')
if(process.versions.node!=='22.22.1')throw Error('FIXED_NODE_REQUIRED')
const dependencies=await fs.realpath(path.join(source,'node_modules'))
for(const [name,version] of [['vite','8.1.6'],['@vitejs/plugin-react','6.0.4']]){
 const pkg=JSON.parse(await fs.readFile(path.join(dependencies,name,'package.json'),'utf8'))
 if(pkg.version!==version)throw Error('FIXED_DEPENDENCY_MISMATCH')
}
const increment=manifest.files.filter(f=>f.repository==='admin')
const identity={buildSha:manifest.inheritedHeads.admin,
 baseHeadKind:'UNCHANGED_GIT_HEAD_WITH_UNCOMMITTED_REVIEWED_INCREMENT',
 snapshot:sha(JSON.stringify({base:manifest.sealedAdminBaseSnapshot,files:increment})),
 candidate:'FL-LAUNCH-B17-20261031-account-security'}
if(!/^[0-9a-f]{40}$/.test(identity.buildSha))throw Error('BOUND_HEAD_MISSING')
await fs.mkdir(out,{mode:0o700})
const {build}=await import(pathToFileURL(path.join(dependencies,'vite/dist/node/index.js')))
const react=(await import(pathToFileURL(path.join(dependencies,'@vitejs/plugin-react/dist/index.js')))).default
const ts=(await import(pathToFileURL(path.join(dependencies,'typescript/lib/typescript.js')))).default
const {createInlineAssetModule}=await import(pathToFileURL(path.join(source,'scripts/admin-inline-assets.mjs')))
const input={VITE_FASTLINK_API_URL:'/api',VITE_FASTLINK_BUILD_SHA:identity.buildSha,
 VITE_FASTLINK_CANDIDATE_ID:identity.candidate,VITE_FASTLINK_ENVIRONMENT:'TEST',
 VITE_FASTLINK_PREVIEW_MODE:'READ_ONLY',VITE_FASTLINK_SOURCE_SNAPSHOT:identity.snapshot}
await build({root:source,configFile:false,envFile:false,envDir:false,publicDir:false,
 cacheDir:path.join(out,'cache'),base:'/',plugins:[react()],
 define:Object.fromEntries(Object.entries(input).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)])),
 build:{outDir:path.join(out,'public'),emptyOutDir:false,sourcemap:false,manifest:false}})
const inline=await createInlineAssetModule(path.join(out,'public'))
const modules=path.join(out,'modules');await fs.mkdir(modules,{mode:0o700})
const files=[]
for(const name of ['worker.js','safe-preview-diagnostics.mjs']){
 const bytes=await fs.readFile(path.join(base,name))
 await fs.writeFile(path.join(modules,name),bytes,{flag:'wx',mode:0o600})
 files.push({name,sha256:sha(bytes),bytes:bytes.length,kind:'UNCHANGED_APPROVED_MODULE'})
}
const routing=ts.transpileModule(await fs.readFile(path.join(source,'src/launch/admin-restored-read-routing.ts'),'utf8'),
 {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},reportDiagnostics:true})
if(routing.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error('ROUTING_COMPILE_FAILED')
for(const [name,text] of [
 ['admin-restored-read-routing.mjs',routing.outputText],
 ['admin-inline-public.mjs',inline.source],
 ['admin-release-identity.mjs','export const adminReleaseIdentity = Object.freeze('+JSON.stringify(identity)+');\n'],
]){
 const bytes=Buffer.from(text);await fs.writeFile(path.join(modules,name),bytes,{flag:'wx',mode:0o600})
 files.push({name,sha256:sha(bytes),bytes:bytes.length,kind:'APPROVED_INCREMENT_BUILD'})
}
const result={status:'OFFLINE_COMPLETE_FIVE_MODULE_CANDIDATE_NOT_DEPLOYED',source,base,
 identity,identityBasis:'Reviewed existing Admin manifest subset + inherited base; not a new Git commit or deployed assertion',
 buildInput:input,files,publicAssets:inline.manifest,networkRequests:0,backendRequests:0,
 secretOrEnvFilesRead:0,oldWorkerAndDiagnosticsUnchanged:true,
 bindingRemaining:'Actual target/complete payload/current connection ownership must be confirmed before release'}
await fs.writeFile(path.join(out,'BUILD-RESULT.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600})
console.log(JSON.stringify({status:result.status,identity,files,publicAssets:Object.keys(inline.manifest).length}))
