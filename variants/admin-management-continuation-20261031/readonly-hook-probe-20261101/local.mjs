// Fixed local-only capture broker. No database/network client or credential handling.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {classifyCapture} from './receiver.mjs'
const defaultRoot=path.dirname(fileURLToPath(import.meta.url))
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
export function createLocal(io=fs,root=defaultRoot){
 const file=n=>path.join(root,n)
 const read=n=>io.readFileSync(file(n),'utf8')
 const put=(n,value)=>io.writeFileSync(file(n),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600})
 const verify=()=>{
  const manifest=read('SHA256SUMS-r2'),a=JSON.parse(read('OWNER-READONLY-APPROVAL.json'))
  if(a.explicitOwnerApproval!==true||a.projectId!=='vjauheoyeysgezbxhbcc'||a.manifestSha256!==hash(manifest)||a.oneSelectOnly!==true||a.nativeApprovalStillRequired!==true)throw Error('NEW_OWNER_READONLY_PERMISSION_REQUIRED')
  for(const line of manifest.trim().split('\n')){const m=line.match(/^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$/);if(!m||hash(io.readFileSync(file(m[2])))!==m[1])throw Error('READONLY_PACKAGE_CHANGED')}
 }
 const blob=()=>JSON.stringify({projectId:'vjauheoyeysgezbxhbcc',query:read('probe.sql'),receiver:read('receiver.mjs')})
 return {
  prepare(){verify();const text=blob();const v={projectId:'vjauheoyeysgezbxhbcc',length:text.length,chunks:Math.ceil(text.length/12000),blobSha256:hash(text),phase:'PREPARED_NO_NATIVE_CALL'};put('READONLY-INTENT.json',v);return v},
  chunk(index){const m=JSON.parse(read('READONLY-INTENT.json')),text=blob();if(io.existsSync(file('READONLY-SEND-ONCE.json'))||!Number.isInteger(index)||index<0||index>=m.chunks||hash(text)!==m.blobSha256)throw Error('READONLY_CHUNK_PHASE_REFUSED');return {index,part:text.slice(index*12000,(index+1)*12000)}},
  markSent(){verify();const m=JSON.parse(read('READONLY-INTENT.json'));if(hash(blob())!==m.blobSha256)throw Error('READONLY_PAYLOAD_CHANGED');put('READONLY-SEND-ONCE.json',{phase:'ONE_NATIVE_SELECT_INTENT_NO_RETRY',blobSha256:m.blobSha256});return {status:'ONE_NATIVE_SELECT_INTENT'}},
  persist(evidence){if(!io.existsSync(file('READONLY-SEND-ONCE.json'))||evidence.phase!=='BOUNDED_CAPTURE_BEFORE_CLASSIFICATION'||evidence.rawStored!==false||Buffer.byteLength(JSON.stringify(evidence))>60000)throw Error('BOUNDED_CAPTURE_OR_PHASE_REFUSED');put('BOUNDED-CAPTURE.json',evidence);return {status:'BOUNDED_CAPTURE_PERSISTED'}},
  classify(){const evidence=JSON.parse(read('BOUNDED-CAPTURE.json'));const result=classifyCapture(evidence);put('CLASSIFICATION.json',result);return result},
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const [command,arg]=process.argv.slice(2),local=createLocal();let result
  if(command==='prepare'&&process.argv.length===3)result=local.prepare()
  else if(command==='chunk'&&/^\d{1,3}$/.test(arg??'')&&process.argv.length===4)result=local.chunk(Number(arg))
  else if(command==='mark-sent'&&process.argv.length===3)result=local.markSent()
  else if(command==='persist'&&Buffer.byteLength(arg??'')<=60000&&process.argv.length===4)result=local.persist(JSON.parse(arg))
  else if(command==='classify'&&process.argv.length===3)result=local.classify()
  else throw Error('FIXED_LOCAL_ARGUMENTS_REQUIRED')
  console.log(JSON.stringify(result))
 }catch{console.error(JSON.stringify({status:'LOCAL_STOP_NO_RETRY'}));process.exitCode=1}
}
