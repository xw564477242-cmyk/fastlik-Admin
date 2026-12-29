// Item 3 only: frozen published Admin + four management-flow source overlays.
// Paused account-security/profile/mail candidates are deliberately excluded.
import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
const root=path.dirname(fileURLToPath(import.meta.url))
const prior=JSON.parse(await fs.readFile(path.join(root,'../wallet-account-security-20261031/CHANGE-MANIFEST.json'),'utf8'))
const maintained=prior.roots.admin
const base=path.join(path.dirname(path.dirname(maintained)),'management-flow-20261030/subsystem-map-20261031')
const source=path.join(root,'source'),out=path.join(root,'build')
const dependencies=await fs.realpath(path.join(maintained,'node_modules'))
const overlays=['src/LedgerWorkspace.tsx','src/ledgerReadDetail.ts','src/SupportCasePanel.tsx','src/SupportReadWorkspace.tsx']
const sha=b=>createHash('sha256').update(b).digest('hex')
if(process.versions.node!=='22.22.1')throw Error('FIXED_NODE_REQUIRED')
await fs.mkdir(source,{mode:0o700});await fs.mkdir(out,{mode:0o700})
await fs.cp(path.join(base,'source/src'),path.join(source,'src'),{recursive:true,errorOnExist:true,force:false})
for(const file of ['index.html','package.json','package-lock.json'])
 await fs.copyFile(path.join(base,'source',file),path.join(source,file),fs.constants.COPYFILE_EXCL)
for(const file of ['tsconfig.app.json','tsconfig.node.json'])
 await fs.copyFile(path.join(maintained,file),path.join(source,file),fs.constants.COPYFILE_EXCL)
await fs.symlink(dependencies,path.join(source,'node_modules'),'dir')
const changes=[]
for(const relative of overlays){
 const bytes=await fs.readFile(path.join(maintained,relative))
 let before=null;try{before=sha(await fs.readFile(path.join(base,'source',relative)))}catch(error){if(error.code!=='ENOENT')throw error}
 await fs.writeFile(path.join(source,relative),bytes,{mode:0o600})
 changes.push({path:relative,beforeSha256:before,sha256:sha(bytes),bytes:bytes.length})
}
for(const file of ['src/UserAccountSecurityReadPanel.tsx','src/adminUserSecurityContract.ts'])
 try{await fs.access(path.join(source,file));throw Error('PAUSED_FEATURE_PRESENT')}catch(error){if(error.code!=='ENOENT')throw error}
const sourceFiles=[]
async function inventory(dir,relative='src'){
 for(const entry of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const rel=path.posix.join(relative,entry.name),p=path.join(dir,entry.name)
  if(entry.isDirectory())await inventory(p,rel)
  else if(entry.isFile()){const b=await fs.readFile(p);sourceFiles.push({path:rel,sha256:sha(b)})}
  else throw Error('SOURCE_LINK_OR_DEVICE_REFUSED')
 }
}
await inventory(path.join(source,'src'))
sourceFiles.push({path:'index.html',sha256:sha(await fs.readFile(path.join(source,'index.html')))})
sourceFiles.sort((a,b)=>a.path.localeCompare(b.path))
const identity={buildSha:'3542b9c65f4fbdab1a979538dd1313c7cdc80f9c',baseHeadKind:'UNCHANGED_HEAD_WITH_ITEM3_SOURCE_INCREMENT',
 snapshot:sha(JSON.stringify(sourceFiles)),candidate:'FL-LAUNCH-B17-20261031-management-continuation'}
const checked=spawnSync(process.execPath,[path.join(dependencies,'typescript/bin/tsc'),'--project','tsconfig.app.json','--noEmit'],{cwd:source,stdio:'inherit'})
if(checked.status!==0)throw Error('STAGED_SOURCE_TYPECHECK_FAILED')
const {build}=await import(pathToFileURL(path.join(dependencies,'vite/dist/node/index.js')))
const react=(await import(pathToFileURL(path.join(dependencies,'@vitejs/plugin-react/dist/index.js')))).default
const {createInlineAssetModule}=await import(pathToFileURL(path.join(maintained,'scripts/admin-inline-assets.mjs')))
const input={VITE_FASTLINK_API_URL:'/api',VITE_FASTLINK_BUILD_SHA:identity.buildSha,VITE_FASTLINK_CANDIDATE_ID:identity.candidate,
 VITE_FASTLINK_ENVIRONMENT:'TEST',VITE_FASTLINK_PREVIEW_MODE:'READ_ONLY',VITE_FASTLINK_SOURCE_SNAPSHOT:identity.snapshot}
await build({root:source,configFile:false,envDir:false,publicDir:false,cacheDir:path.join(out,'cache'),base:'/',plugins:[react()],
 define:Object.fromEntries(Object.entries(input).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)])),
 build:{outDir:path.join(out,'public'),emptyOutDir:false,sourcemap:false,manifest:false}})
const inline=await createInlineAssetModule(path.join(out,'public')),modules=path.join(out,'modules');await fs.mkdir(modules,{mode:0o700})
for(const name of ['worker.js','safe-preview-diagnostics.mjs','admin-restored-read-routing.mjs'])
 await fs.copyFile(path.join(base,'build/modules',name),path.join(modules,name),fs.constants.COPYFILE_EXCL)
await fs.writeFile(path.join(modules,'admin-inline-public.mjs'),inline.source,{flag:'wx',mode:0o600})
await fs.writeFile(path.join(modules,'admin-release-identity.mjs'),'export const adminReleaseIdentity=Object.freeze('+JSON.stringify(identity)+');\n',{flag:'wx',mode:0o600})
const moduleFiles=[]
for(const name of (await fs.readdir(modules)).sort()){
 const bytes=await fs.readFile(path.join(modules,name));moduleFiles.push({path:name,sha256:sha(bytes),bytes:bytes.length})
}
const report={status:'ITEM3_OFFLINE_CANDIDATE_NOT_PUBLISHED',base,maintained,source,identity,changes,sourceFiles,moduleFiles,
 tools:{node:process.versions.node,vite:'8.1.6'},typecheck:'PASS',publicAssets:inline.manifest,
 pausedFeaturesIncluded:false,sqlCalls:0,dependencyInstalls:0,backendChanges:0,networkCalls:0}
await fs.writeFile(path.join(root,'BUILD-RESULT.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600})
console.log(JSON.stringify({status:report.status,identity,changes,moduleFiles,typecheck:report.typecheck}))
