import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Offline source compilation only. Does not run an entrypoint, Prisma engine,
// database query, container, package installer, network client or deployment.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const args=process.argv.slice(2)
if(process.versions.node!=='22.22.1'||args.length!==2||args[0]!=='--out')throw Error('FIXED_NODE_AND_NEW_OUTPUT_REQUIRED')
const out=path.resolve(args[1])
if(out===root||out.startsWith(path.join(root,'src')+path.sep))throw Error('SOURCE_OUTPUT_REFUSED')
await fs.mkdir(out,{recursive:false,mode:0o700}) // Never deletes or replaces previous evidence.
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const git=(...a)=>{const p=spawnSync('git',a,{cwd:root,encoding:'utf8'});if(p.status!==0)throw Error('LOCAL_GIT_METADATA_UNAVAILABLE');return p.stdout.trim()}
const head=git('rev-parse','HEAD')
const changed=[...new Set([...git('diff','--name-only','HEAD','--','src','tsconfig.preview.json','scripts/build-admin-read-source.mjs').split('\n'),...git('ls-files','--others','--exclude-standard','--','src','scripts/build-admin-read-source.mjs').split('\n')].filter(Boolean))].sort()
const env={}
for(const k of ['PATH','LANG','LC_ALL','TMPDIR'])if(process.env[k])env[k]=process.env[k]
const p=spawnSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'--project','tsconfig.preview.json','--outDir',out,'--pretty','false'],{cwd:root,env,encoding:'utf8'})
await fs.writeFile(path.join(out,'typescript.log'),(p.stdout||'')+(p.stderr||''),{mode:0o600})
if(p.status!==0){await fs.writeFile(path.join(out,'BUILD-STOP.json'),JSON.stringify({status:'TYPECHECK_FAILED',head,resourcesStarted:false}),{mode:0o600});process.exit(p.status??78)}
await fs.copyFile(path.join(root,'src/launch/preview-private-bootstrap.cjs'),path.join(out,'src/launch/preview-private-bootstrap.cjs'))
const mappings=[]
for(const file of changed){
 const source=await fs.readFile(path.join(root,file));const compiled=file.startsWith('src/')&&file.endsWith('.ts')&&!file.endsWith('.spec.ts')?file.replace(/\.ts$/,'.js'):file==='src/launch/preview-private-bootstrap.cjs'?file:null
 mappings.push({source:file,sourceSHA256:hash(source),compiled,compiledSHA256:compiled?hash(await fs.readFile(path.join(out,compiled))):null})
}
await fs.writeFile(path.join(out,'SOURCE-BUILD-MANIFEST.json'),JSON.stringify({status:'SOURCE_COMPILED_NOT_RUNTIME_STARTED',head,dirtyCandidate:git('status','--porcelain')!=='',mappings,engineExecuted:false,sqlExecuted:false,network:false,resourcesStarted:false,packageIdentity:'Requires the existing approved nonsecret recovery-package-identity.json and original private injection; no invented identity or secret'},null,2),{mode:0o600})
console.log(JSON.stringify({status:'SOURCE_COMPILED_NOT_RUNTIME_STARTED',head,mappedFiles:mappings.length,out}))
