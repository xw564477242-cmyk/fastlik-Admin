// Single read-only diagnostic broker; never imports or sends initialization SQL.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createDiagnosticBase} from './diagnostic-base.mjs'
import {createErrorReceiver,localFailure} from '../error-capture-increment-20261101/receiver.mjs'
const rootDefault=path.dirname(fileURLToPath(import.meta.url)),hash=x=>crypto.createHash('sha256').update(x).digest('hex')
export function createLocal(io=fs,root=rootDefault){
 const file=n=>path.join(root,n),read=n=>io.readFileSync(file(n),'utf8')
 const put=(n,v)=>io.writeFileSync(file(n),JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600})
 const errorSource=()=>read('../error-capture-increment-20261101/receiver.mjs')
 const errorContract=()=>JSON.parse(read('../error-capture-increment-20261101/ERROR-CONTRACT.json'))
 const expected=()=>JSON.parse(read('EXPECTED.json'))
 const api=()=>createErrorReceiver(createDiagnosticBase(expected()),errorContract())
 const verify=()=>{
  const manifest=read('SHA256SUMS'),a=JSON.parse(read('OWNER-FIELD-COMPARE-APPROVAL.json'))
  if(a.explicitOwnerApproval!==true||a.oneReadOnlySelect!==true||a.noInitialization!==true||a.nativeApprovalStillRequired!==true||a.projectId!=='vjauheoyeysgezbxhbcc'||a.manifestSha256!==hash(manifest))throw Error('NO_NEW_EXECUTION_PERMISSION')
  for(const line of manifest.trim().split('\n')){const m=line.match(/^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$/);if(!m||hash(io.readFileSync(file(m[2])))!==m[1])throw Error('INCREMENT_CHANGED')}
  const s=JSON.parse(read('INHERITED-SOURCES.json'))
  for(const [n,want] of [['../hook-guard-continuation-20261101/guard.sql',s.guardSha256],['../hook-guard-continuation-20261101/HOOK-SNAPSHOT.json',s.snapshotSha256],['../dev-merged-candidate-20261101/inputs.json',s.inputsSha256],['../error-capture-increment-20261101/receiver.mjs',s.errorReceiverSha256],['../error-capture-increment-20261101/ERROR-CONTRACT.json',s.errorContractSha256]])if(hash(io.readFileSync(file(n)))!==want)throw Error('INHERITED_BYTES_CHANGED')
 }
 const blob=()=>JSON.stringify({projectId:'vjauheoyeysgezbxhbcc',phase:'READBACK',query:read('COMPARE.sql'),expected:expected(),baseSource:read('diagnostic-base.mjs'),receiver:errorSource(),contract:errorContract()})
 return {
  prepare(){verify();const s=blob(),v={projectId:'vjauheoyeysgezbxhbcc',phase:'READBACK',length:s.length,chunks:Math.ceil(s.length/12000),blobSha256:hash(s)};put('FIELD-COMPARE-INTENT.json',v);return v},
  chunk(n){const m=JSON.parse(read('FIELD-COMPARE-INTENT.json')),s=blob();if(io.existsSync(file('FIELD-COMPARE-SEND-ONCE.json'))||!Number.isInteger(n)||n<0||n>=m.chunks||hash(s)!==m.blobSha256)throw Error('CHUNK_REFUSED');return {index:n,part:s.slice(n*12000,(n+1)*12000)}},
  markSent(){verify();const m=JSON.parse(read('FIELD-COMPARE-INTENT.json'));if(hash(blob())!==m.blobSha256)throw Error('PAYLOAD_CHANGED');put('FIELD-COMPARE-SEND-ONCE.json',{intent:'ONE_READ_ONLY_SELECT_NO_RETRY',blobSha256:m.blobSha256});return {status:'ONE_NEW_NATIVE_INTENT',phase:'READBACK'}},
  persist(e){if(!io.existsSync(file('FIELD-COMPARE-SEND-ONCE.json'))||!api().isSafeEvidence(e)||Buffer.byteLength(JSON.stringify(e))>60000)throw Error('SAFE_CAPTURE_REQUIRED');put('BOUNDED-CAPTURE.json',e);return {status:'BOUNDED_CAPTURE_PERSISTED'}},
  classify(){const e=JSON.parse(read('BOUNDED-CAPTURE.json'));if(!api().isSafeEvidence(e))throw Error('SAVED_CAPTURE_INVALID');const r=api().classifyCapture(e,'READBACK');put('CLASSIFICATION.json',r);return r}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const [command,arg]=process.argv.slice(2),local=createLocal();let r
  if(command==='prepare'&&process.argv.length===3)r=local.prepare()
  else if(command==='chunk'&&/^\d{1,3}$/.test(arg??'')&&process.argv.length===4)r=local.chunk(Number(arg))
  else if(command==='mark-sent'&&process.argv.length===3)r=local.markSent()
  else if(command==='persist'&&Buffer.byteLength(arg??'')<=60000&&process.argv.length===4)r=local.persist(JSON.parse(arg))
  else if(command==='classify'&&process.argv.length===3)r=local.classify()
  else throw Error('FIXED_ARGUMENTS_REQUIRED')
  console.log(JSON.stringify(r))
 }catch(error){console.error(JSON.stringify(localFailure(error,process.argv[2],'READBACK')));process.exitCode=1}
}
