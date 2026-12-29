// One local offline packaging of the accepted P1 source. No platform/Git calls.
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath,pathToFileURL } from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
const accepted='/__FASTLINK_LOCAL_ONLY__/Documents/ChatGPT/SaaS金融平台/p1-access-auth-401-candidate-20261102'
const prior='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/35cc/fastlink-prime-wallet-dev-release/deliveries/admin-management-continuation-20261031'
const deps='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/35cc/fastlink-prime-wallet-dev-release/deliveries/FL-LAUNCH-B17-20261018/admin-default-readonly-fix-20261025/full-admin-completion-20261026/execution/dependency-fix-20261027/project/node_modules'
const maintained='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/35cc/fastlink-prime-wallet-dev-release/deliveries/FL-LAUNCH-B17-20261018/admin-default-readonly-fix-20261025/full-admin-completion-20261026/execution/combined-continuation-20261027/diagnosis-recovery/admin-inline-final/readiness-final/wallet-transaction-record-20261029/revenue-read-package/ci-delivery/worktree'
const out=path.join(root,'build'),source=path.join(root,'source')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const write=(file,bytes)=>fs.writeFile(file,bytes,{flag:'wx',mode:0o600})
try{
 if(process.versions.node!=='24.22.1')throw Error('CURRENT_FIXED_RUNTIME_MISMATCH')
 const resultBytes=await fs.readFile(path.join(accepted,'LOCAL-RESULT.json'))
 if(sha(resultBytes)!=='52c1703376de518c0ee03ed5a782d30dc9b7b7b9fb5e84546e112e4b2126f23a')throw Error('ACCEPTED_RESULT_DRIFT')
 const result=JSON.parse(resultBytes)
 for(const [relative,record]of Object.entries(result.artifacts)){
  if(!relative.startsWith('src/')&&!relative.startsWith('tests/'))continue
  const bytes=await fs.readFile(path.join(accepted,relative))
  if(sha(bytes)!==record.sha256||bytes.length!==record.bytes)throw Error('ACCEPTED_FILE_DRIFT')
 }
 for(const [name,expected]of [['vite','8.1.6'],['@vitejs/plugin-react','6.0.4']]){
  const pkg=JSON.parse(await fs.readFile(path.join(deps,name,'package.json')))
  if(pkg.version!==expected||pkg.engines.node!=='^20.19.0 || >=22.12.0')throw Error('FIXED_COMPATIBLE_TOOL_REQUIRED')
 }
 await fs.mkdir(source,{mode:0o700});await fs.mkdir(out,{mode:0o700})
 await fs.cp(path.join(accepted,'src'),path.join(source,'src'),{recursive:true,errorOnExist:true,force:false,dereference:false})
 for(const name of ['index.html','package.json','package-lock.json','tsconfig.app.json','tsconfig.node.json'])await fs.copyFile(path.join(accepted,name),path.join(source,name),fs.constants.COPYFILE_EXCL)
 await fs.symlink(deps,path.join(source,'node_modules'),'dir')
 const sourceFiles=[]
 async function inventory(dir,relative='src'){
  for(const entry of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
   const rel=path.posix.join(relative,entry.name),file=path.join(dir,entry.name)
   if(entry.isDirectory())await inventory(file,rel)
   else if(entry.isFile()){
    const bytes=await fs.readFile(file)
    if(!bytes.equals(await fs.readFile(path.join(accepted,rel))))throw Error('STAGED_SOURCE_DRIFT')
    sourceFiles.push({path:rel,sha256:sha(bytes),bytes:bytes.length})
   }else throw Error('SOURCE_LINK_OR_DEVICE_REFUSED')
  }
 }
 await inventory(path.join(source,'src'))
 const index=await fs.readFile(path.join(source,'index.html'))
 sourceFiles.push({path:'index.html',sha256:sha(index),bytes:index.length});sourceFiles.sort((a,b)=>a.path.localeCompare(b.path))
 const buildInputs=[]
 for(const name of ['package.json','package-lock.json','tsconfig.app.json','tsconfig.node.json']){
  const bytes=await fs.readFile(path.join(source,name));buildInputs.push({path:name,sha256:sha(bytes),bytes:bytes.length})
 }
 const identity={buildSha:'3542b9c65f4fbdab1a979538dd1313c7cdc80f9c',baseHeadKind:'HISTORICAL_BUSINESS_BASE_WITH_REVIEWED_P1_SOURCE_SNAPSHOT',snapshot:sha(JSON.stringify({sourceFiles,buildInputs})),candidate:'FL-LAUNCH-B17-20261103-access-auth401'}
 if(identity.snapshot==='d78cdcdb7776bd91841d7eb5b981f9f6ca4bb50c2c638e3f2f0f8ca79a041ebc')throw Error('OLD_SNAPSHOT_REUSED')
 const publicInputs={VITE_FASTLINK_API_URL:'/api',VITE_FASTLINK_ENVIRONMENT:'TEST',VITE_FASTLINK_PREVIEW_MODE:'READ_ONLY',VITE_FASTLINK_BUILD_SHA:identity.buildSha,VITE_FASTLINK_CANDIDATE_ID:identity.candidate,VITE_FASTLINK_SOURCE_SNAPSHOT:identity.snapshot}
 const {build}=await import(pathToFileURL(path.join(deps,'vite/dist/node/index.js')))
 const react=(await import(pathToFileURL(path.join(deps,'@vitejs/plugin-react/dist/index.js')))).default
 const helper=path.join(maintained,'scripts/admin-inline-assets.mjs')
 if(sha(await fs.readFile(helper))!=='fc76d81e2f80c7b112ebd7d178ac480066e94f45e88b1147c6236910750186e1')throw Error('INLINE_HELPER_DRIFT')
 const {createInlineAssetModule}=await import(pathToFileURL(helper))
 await build({root:source,configFile:false,envDir:false,envPrefix:[],publicDir:false,cacheDir:path.join(out,'cache'),base:'/',plugins:[react()],define:Object.fromEntries(Object.entries(publicInputs).map(([key,value])=>['import.meta.env.'+key,JSON.stringify(value)])),build:{outDir:path.join(out,'public'),emptyOutDir:false,sourcemap:false,manifest:false}})
 const inline=await createInlineAssetModule(path.join(out,'public'))
 const modules=path.join(out,'modules');await fs.mkdir(modules,{mode:0o700})
 const expected={'worker.js':'40b78eeb19b5ddcb16bc3618d670a3e30971c2ec0a275843145b559f49c52b5d','safe-preview-diagnostics.mjs':'9e13c721c008c10807108054d1abbb72b1987870dd822bb0d9e534434a00e40f','admin-restored-read-routing.mjs':'314d3bfc7af405afa41aa516d61a437268c26776c03c65bffa7160390eb42e95'}
 for(const [name,expectedSha]of Object.entries(expected)){
  const bytes=await fs.readFile(path.join(prior,'followup-build/modules',name))
  if(sha(bytes)!==expectedSha)throw Error('INHERITED_WORKER_MODULE_DRIFT')
  await write(path.join(modules,name),bytes)
 }
 await write(path.join(modules,'admin-inline-public.mjs'),inline.source)
 await write(path.join(modules,'admin-release-identity.mjs'),'export const adminReleaseIdentity=Object.freeze('+JSON.stringify(identity)+');\n')
 const moduleFiles=[]
 const names=(await fs.readdir(modules)).sort()
 for(const name of names){
  const bytes=await fs.readFile(path.join(modules,name));moduleFiles.push({path:name,bytes:bytes.length,sha256:sha(bytes)})
  for(const [,relative]of bytes.toString().matchAll(/(?:from\s*|import\s*)['"](\.\/[^'"]+)['"]/g))if(!names.includes(relative.slice(2)))throw Error('MODULE_GRAPH_INCOMPLETE')
 }
 const {fetchInlineAsset}=await import(pathToFileURL(path.join(modules,'admin-inline-public.mjs')))
 let script=''
 for(const [asset,record]of Object.entries(inline.manifest)){
  const response=fetchInlineAsset(new Request('https://offline.invalid'+asset))
  const bytes=new Uint8Array(await response.arrayBuffer())
  if(response.status!==200||sha(bytes)!==record.sha256||bytes.length!==record.bytes||response.headers.get('content-type')!==record.mime)throw Error('INLINE_ASSET_MISMATCH')
  if(asset.endsWith('.js'))script+=new TextDecoder().decode(bytes)
 }
 for(const marker of [identity.snapshot,identity.candidate,'CF-Access-Authenticate-Method','XMLHttpRequest','需要恢复Access验证','AuthBoundaryError','ResponseContractError'])if(!script.includes(marker))throw Error('BUILT_P1_MARKER_MISSING')
 const report={status:'NEW_P1_PREVIEW_BUILT_NOT_PUBLISHED',source,out,acceptedResultSHA256:sha(resultBytes),identity,publicInputs,sourceFiles,buildInputs,moduleFiles,publicAssets:inline.manifest,unchangedModules:Object.keys(expected),tools:{node:process.versions.node,vite:'8.1.6',reactPlugin:'6.0.4',priorNode:'22.22.1',runtimeChange:'Existing Codex Node24.22.1 satisfies both installed packages declared >=22.12.0; no download/install',inlineHelperSha256:sha(await fs.readFile(helper))},inheritedTests:{newMockPassed:16,existingPassed:10,focusedTypecheckErrors:0,rerun:false},packagingChecks:'PASS',envFilesLoaded:false,processPublicEnvironmentImported:false,networkCalls:0,platformCalls:0,gitOperations:0,backendChanges:0,sqlCalls:0,dependencyInstalls:0,deployments:0}
 await write(path.join(out,'BUILD-RESULT.json'),JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify({status:report.status,identity,moduleFiles,packagingChecks:report.packagingChecks}))
}catch(error){
 await write(path.join(root,'BUILD-STOP.json'),JSON.stringify({status:'STOP',error:error instanceof Error?error.message:String(error),automaticRetries:0},null,2)+'\n')
 throw error
}
