// Fixed local file/native-tool bridge. It never sends a network request itself.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { root, inputs, hash, assertApproval } from './plan.mjs'
import { nativeInvocation, verifySeal, normalizeNative, correctReceipt } from './driver.mjs'
const chunkSize=12000
const file=name=>path.join(root,name)
const put=(name,value)=>fs.writeFileSync(file(name),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600})
const get=name=>JSON.parse(fs.readFileSync(file(name),'utf8'))
const approval=()=>get('OWNER-APPROVAL.json')
const spec = mode => mode==='apply'
 ? {query:'APPLY.sql',intent:inputs.localIntent,sent:'NATIVE-SEND-ONCE.json',result:'BRIDGE-RESULT.json'}
 : mode==='readback'
 ? {query:'READBACK.sql',intent:'READBACK-ONCE-INTENT.json',sent:'READBACK-SEND-ONCE.json',result:'READBACK-OBSERVATION.json'}
 : (()=>{throw Error('FIXED_MODE_REQUIRED')})()
function authorizeReadback() {
 const approved=approval();assertApproval(approved,verifySeal())
 if(approved.allowOneUnknownReadback!==true || !fs.existsSync(file(inputs.localIntent)) || !fs.existsSync(file('NATIVE-SEND-ONCE.json')) || !fs.existsSync(file('STOP-UNKNOWN.json')) || fs.existsSync(file('COMMIT-CONFIRMED.json'))) throw Error('UNKNOWN_READBACK_NOT_AUTHORIZED_OR_NOT_NEEDED')
}
export function prepare(mode) {
 const s=spec(mode)
 const invocation=mode==='apply'?nativeInvocation(approval()):(authorizeReadback(),{project_id:inputs.target.projectId,query:fs.readFileSync(file(s.query),'utf8')})
 const meta={batchId:inputs.batchId,projectId:invocation.project_id,sourceDataSha256:inputs.dataSha256,mode,sqlSha256:hash(invocation.query),length:invocation.query.length,chunks:Math.ceil(invocation.query.length/chunkSize),chunkSize,replayForbidden:true}
 put(s.intent,{...meta,phase:'PREPARED_NO_NATIVE_CALL_YET'})
 return meta
}
export function chunk(mode,index) {
 const s=spec(mode),meta=get(s.intent)
 if(fs.existsSync(file(s.sent)) || !Number.isInteger(index) || index<0 || index>=meta.chunks) throw Error('CHUNK_OR_PHASE_REFUSED')
 const query=fs.readFileSync(file(s.query),'utf8')
 if(hash(query)!==meta.sqlSha256 || query.length!==meta.length) throw Error('PREPARED_SQL_CHANGED')
 return {mode,index,part:query.slice(index*chunkSize,(index+1)*chunkSize)}
}
export function markSent(mode) {
 const s=spec(mode),meta=get(s.intent)
 assertApproval(approval(),verifySeal())
 if(hash(fs.readFileSync(file(s.query)))!==meta.sqlSha256 || fs.existsSync(file(s.result))) throw Error('PREPARED_SQL_OR_PHASE_CHANGED')
 put(s.sent,{batchId:inputs.batchId,mode,phase:'DO_NOT_REPEAT_NATIVE_CALL',sqlSha256:meta.sqlSha256})
 return {status:'ONE_NATIVE_DISPATCH_INTENT',mode,projectId:inputs.target.projectId,sqlSha256:meta.sqlSha256}
}
export function finish(mode,raw) {
 const s=spec(mode)
 if(!fs.existsSync(file(s.sent)) || fs.existsSync(file(s.result))) throw Error('RESULT_PHASE_REFUSED')
 // O_EXCL final claim prevents a second finish from classifying the same dispatch differently.
 put(s.result,{status:'RESULT_RECEPTION_CLAIMED',mode})
 try {
  const row=normalizeNative(raw)
  if(mode==='apply') {
   if(!correctReceipt(row,'COMMITTED_FIXTURE_ONLY')) throw Error('UNKNOWN_COMMIT')
   put('COMMIT-CONFIRMED.json',{status:'COMMIT_CONFIRMED_FIXTURE_NOT_BUSINESS_RECEIPT',receipt:row})
   return {status:'COMMIT_CONFIRMED_FIXTURE_ONLY',counts:row.counts}
  }
  const status=correctReceipt(row,'OBSERVED_FIXED_ROWS_ONLY')?'OBSERVED_ALL_FIXED_ROWS_NOT_REPLAY_PERMISSION':'UNRESOLVED_STOP'
  put('READBACK-CLASSIFIED.json',{status,receipt:row})
  return {status}
 } catch {
  const status=mode==='apply'?'STOP_COMMIT_UNKNOWN_NO_REPLAY':'UNRESOLVED_READBACK_STOP'
  put(mode==='apply'?'STOP-UNKNOWN.json':'READBACK-STOP.json',{status,mode})
  return {status}
 }
}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
 try {
  const [command,mode,arg]=process.argv.slice(2)
  let result
  if(command==='prepare' && process.argv.length===4) result=prepare(mode)
  else if(command==='chunk' && /^\d{1,4}$/.test(arg??'') && process.argv.length===5) result=chunk(mode,Number(arg))
  else if(command==='mark-sent' && process.argv.length===4) result=markSent(mode)
  else if(command==='finish' && arg?.length<=65536 && process.argv.length===5) result=finish(mode,JSON.parse(arg))
  else throw Error('FIXED_BRIDGE_ARGUMENTS_REQUIRED')
  console.log(JSON.stringify(result))
 } catch(error) {
  console.error(JSON.stringify({status:'STOP',reason:error instanceof Error?error.message:'UNKNOWN'}));process.exitCode=1
 }
}
