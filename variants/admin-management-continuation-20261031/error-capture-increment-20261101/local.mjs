// New, disabled-by-default broker. Never reads old approval or consumes old send locks.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import * as base from '../hook-guard-continuation-20261101/receiver.mjs'
import {createErrorReceiver,localFailure} from './receiver.mjs'
const rootDefault=path.dirname(fileURLToPath(import.meta.url)),hash=x=>crypto.createHash('sha256').update(x).digest('hex')
export function createLocal(io=fs,root=rootDefault){
 const file=n=>path.join(root,n),read=n=>io.readFileSync(file(n),'utf8')
 const put=(n,v)=>io.writeFileSync(file(n),JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600})
 const valid=p=>{if(!['APPLY','READBACK'].includes(p))throw Error('FIXED_PHASE_REQUIRED')}
 const contract=()=>JSON.parse(read('ERROR-CONTRACT.json'))
 const inherited=()=>JSON.parse(read('INHERITED-SOURCES.json'))
 const source=n=>io.readFileSync(file('../hook-guard-continuation-20261101/'+n),'utf8')
 const verify=()=>{
  const m=read('SHA256SUMS'),a=JSON.parse(read('OWNER-ERROR-CHAIN-EXECUTION-APPROVAL.json'))
  if(a.explicitOwnerApproval!==true||a.allowNativeCalls!==true||a.purpose!=='SEPARATE_FUTURE_EXECUTION_APPROVAL'||a.projectId!=='vjauheoyeysgezbxhbcc'||a.manifestSha256!==hash(m)||a.newAllowanceId==='FL-S3-HOOK-CONTINUATION-20261101'||!/^NEW_[A-Z0-9_]{8,80}$/.test(a.newAllowanceId??''))throw Error('NO_NEW_EXECUTION_PERMISSION')
  for(const line of m.trim().split('\n')){const z=line.match(/^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$/);if(!z||hash(io.readFileSync(file(z[2])))!==z[1])throw Error('INCREMENT_CHANGED')}
  for(const [n,s] of Object.entries(inherited()))if(hash(source(n))!==s)throw Error('INHERITED_BYTES_CHANGED')
  return a
 }
 const blob=p=>JSON.stringify({projectId:'vjauheoyeysgezbxhbcc',phase:p,query:source(p+'.sql'),receiver:read('receiver.mjs'),baseReceiver:source('receiver.mjs'),contract:contract()})
 return {
  prepare(p){valid(p);const a=verify();if(a.phases?.[p]!==1)throw Error('NEW_PHASE_ALLOWANCE_REQUIRED');const s=blob(p),v={projectId:'vjauheoyeysgezbxhbcc',phase:p,length:s.length,chunks:Math.ceil(s.length/12000),blobSha256:hash(s)};put('ERROR-CHAIN-'+p+'-INTENT.json',v);return v},
  chunk(p,n){valid(p);const m=JSON.parse(read('ERROR-CHAIN-'+p+'-INTENT.json')),s=blob(p);if(io.existsSync(file('ERROR-CHAIN-'+p+'-SEND-ONCE.json'))||!Number.isInteger(n)||n<0||n>=m.chunks||hash(s)!==m.blobSha256)throw Error('CHUNK_REFUSED');return {index:n,part:s.slice(n*12000,(n+1)*12000)}},
  markSent(p){valid(p);verify();const m=JSON.parse(read('ERROR-CHAIN-'+p+'-INTENT.json'));if(hash(blob(p))!==m.blobSha256)throw Error('PAYLOAD_CHANGED');put('ERROR-CHAIN-'+p+'-SEND-ONCE.json',{phase:p,intent:'NEW_APPROVAL_REQUIRED_ONE_CALL_NO_RETRY',blobSha256:m.blobSha256});return {status:'ONE_NEW_NATIVE_INTENT',phase:p}},
  persist(p,e){valid(p);const api=createErrorReceiver(base,contract());if(!io.existsSync(file('ERROR-CHAIN-'+p+'-SEND-ONCE.json'))||!api.isSafeEvidence(e)||Buffer.byteLength(JSON.stringify(e))>60000)throw Error('SAFE_CAPTURE_REQUIRED');put('ERROR-CHAIN-'+p+'-BOUNDED-CAPTURE.json',e);return {status:'BOUNDED_CAPTURE_PERSISTED'}},
  classify(p){valid(p);const api=createErrorReceiver(base,contract()),e=JSON.parse(read('ERROR-CHAIN-'+p+'-BOUNDED-CAPTURE.json'));if(!api.isSafeEvidence(e))throw Error('SAVED_CAPTURE_INVALID');const r=api.classifyCapture(e,p);put('ERROR-CHAIN-'+p+'-CLASSIFICATION.json',r);return r}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const [command,p,arg]=process.argv.slice(2),local=createLocal();let r
  if(command==='prepare'&&process.argv.length===4)r=local.prepare(p)
  else if(command==='chunk'&&/^\d{1,3}$/.test(arg??'')&&process.argv.length===5)r=local.chunk(p,Number(arg))
  else if(command==='mark-sent'&&process.argv.length===4)r=local.markSent(p)
  else if(command==='persist'&&Buffer.byteLength(arg??'')<=60000&&process.argv.length===5)r=local.persist(p,JSON.parse(arg))
  else if(command==='classify'&&process.argv.length===4)r=local.classify(p)
  else throw Error('FIXED_ARGUMENTS_REQUIRED')
  console.log(JSON.stringify(r))
 }catch(error){console.error(JSON.stringify(localFailure(error,process.argv[2],process.argv[3])));process.exitCode=1}
}
