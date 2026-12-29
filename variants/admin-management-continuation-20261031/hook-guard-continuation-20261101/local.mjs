// Local broker for the NEW candidate only. No network/database client or credentials.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {classifyCapture} from './receiver.mjs'
const defaultRoot=path.dirname(fileURLToPath(import.meta.url))
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
export function createLocal(io=fs,root=defaultRoot){
 const file=n=>path.join(root,n),read=n=>io.readFileSync(file(n),'utf8')
 const put=(n,v)=>io.writeFileSync(file(n),JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600})
 const phase=p=>{if(!['APPLY','READBACK'].includes(p))throw Error('FIXED_PHASE_REQUIRED');return p}
 const verify=()=>{
  const manifest=read('SHA256SUMS'),a=JSON.parse(read('OWNER-CONTINUATION-APPROVAL.json'))
  if(a.explicitOwnerApproval!==true||a.manifestSha256!==hash(manifest)||a.projectId!=='vjauheoyeysgezbxhbcc'||a.newApplyOnce!==true||a.newReadbackOnce!==true||a.temporaryTwoSetEdgesAndFiveExactPolicies!==true||a.synthetic115Retained!==true||a.nativeApprovalStillRequired!==true)throw Error('NEW_COMPLETE_OWNER_PERMISSION_REQUIRED')
  for(const line of manifest.trim().split('\n')){const m=line.match(/^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$/);if(!m||hash(io.readFileSync(file(m[2])))!==m[1])throw Error('NEW_PACKAGE_CHANGED')}
 }
 const blob=p=>JSON.stringify({projectId:'vjauheoyeysgezbxhbcc',phase:p,query:read(p+'.sql'),receiver:read('receiver.mjs')})
 return {
  prepare(p){phase(p);verify();if(p==='READBACK'&&!io.existsSync(file('APPLY-SEND-ONCE.json')))throw Error('NEW_APPLY_INTENT_REQUIRED');const s=blob(p),v={projectId:'vjauheoyeysgezbxhbcc',phase:p,length:s.length,chunks:Math.ceil(s.length/12000),blobSha256:hash(s)};put(p+'-INTENT.json',v);return v},
  chunk(p,n){phase(p);const m=JSON.parse(read(p+'-INTENT.json')),s=blob(p);if(io.existsSync(file(p+'-SEND-ONCE.json'))||!Number.isInteger(n)||n<0||n>=m.chunks||hash(s)!==m.blobSha256)throw Error('CHUNK_REFUSED');return {index:n,part:s.slice(n*12000,(n+1)*12000)}},
  markSent(p){phase(p);verify();const m=JSON.parse(read(p+'-INTENT.json'));if(hash(blob(p))!==m.blobSha256)throw Error('PAYLOAD_CHANGED');put(p+'-SEND-ONCE.json',{phase:p,intent:'ONE_NATIVE_CALL_NO_RETRY',blobSha256:m.blobSha256});return {status:'ONE_NEW_NATIVE_INTENT',phase:p}},
  persist(p,e){phase(p);if(!io.existsSync(file(p+'-SEND-ONCE.json'))||e.phase!=='BOUNDED_CAPTURE_BEFORE_CLASSIFICATION'||e.rawStored!==false||Buffer.byteLength(JSON.stringify(e))>60000)throw Error('CAPTURE_REFUSED');put(p+'-BOUNDED-CAPTURE.json',e);return {status:'BOUNDED_CAPTURE_PERSISTED'}},
  classify(p){phase(p);const e=JSON.parse(read(p+'-BOUNDED-CAPTURE.json'));let result=classifyCapture(e)
   const expected=p==='APPLY'?'COMMITTED_FIXTURE_ONLY':'OBSERVED_FIXED_ROWS_ONLY'
   if(result.receipt&&result.receipt.status!==expected)result={...result,status:'PHASE_MISMATCH_STOP',phase:p,expectedReceiptStatus:expected}
   put(p+'-CLASSIFICATION.json',result);return result}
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
 }catch{console.error(JSON.stringify({status:'NEW_LOCAL_STOP_NO_RETRY'}));process.exitCode=1}
}
