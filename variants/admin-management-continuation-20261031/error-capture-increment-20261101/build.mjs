// Offline-only generation. Does not call broker.prepare, mark-sent or any native tool.
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {localCodes} from './receiver.mjs'
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const source=n=>fs.readFileSync(new URL('../hook-guard-continuation-20261101/'+n,import.meta.url),'utf8')
const put=(n,s)=>fs.writeFileSync(new URL(n,import.meta.url),s,{flag:'wx',mode:0o600})
const sql=source('APPLY.sql'),guardNames=[...new Set([...sql.matchAll(/RAISE EXCEPTION '([A-Za-z0-9_]{1,160})'/g)].map(x=>x[1]))]
const root=new URL('.',import.meta.url).pathname.replace(/\/$/,'')
export function entry(phase){return `// OFFLINE INCREMENT ONLY. Old approval and allowances DO NOT authorize this entry.
const root=${JSON.stringify(root)},phase=${JSON.stringify(phase)};
const quote=s=>"'"+s.replaceAll("'","'\\\\''")+"'";
const localCodes=${JSON.stringify(localCodes)};
const local=async(command,arg='')=>{
 let r;try{r=await tools.exec_command({cmd:\`/opt/homebrew/bin/node local.mjs \${command} \${phase}\${arg?' '+arg:''}\`,workdir:root,max_output_tokens:10000})}
 catch(error){text({status:'ERROR_CHAIN_LOCAL_STOP_NO_RETRY',localStage:command,entrypointPhase:phase,reliableCode:'UNKNOWN',type:'LOCAL_ERROR'});throw Error('LOCAL_ERROR_CHAIN_STOP_NO_RETRY')}
 if(r.exit_code!==0||r.session_id){
  let v;try{v=JSON.parse(r.output)}catch{v=null}
  const safe={status:'ERROR_CHAIN_LOCAL_STOP_NO_RETRY',localStage:command,entrypointPhase:phase,reliableCode:localCodes.includes(v?.reliableCode)?v.reliableCode:'UNKNOWN',type:['Error','TypeError','RangeError','SyntaxError','LOCAL_ERROR'].includes(v?.type)?v.type:'LOCAL_ERROR'};
  text(safe);throw Error('LOCAL_ERROR_CHAIN_STOP_NO_RETRY');
 }try{return JSON.parse(r.output)}catch(error){text({status:'ERROR_CHAIN_LOCAL_STOP_NO_RETRY',localStage:command,entrypointPhase:phase,reliableCode:'LOCAL_RESPONSE_INVALID',type:'SyntaxError'});throw Error('LOCAL_ERROR_CHAIN_STOP_NO_RETRY')}
};
const meta=await local('prepare');
if(meta.projectId!=='vjauheoyeysgezbxhbcc'||meta.phase!==phase||!Number.isInteger(meta.chunks)||meta.chunks<1||meta.chunks>50)throw Error('FIXED_TARGET_OR_BOUNDS_REFUSED');
const parts=[];for(let n=0;n<meta.chunks;n++){const p=await local('chunk',String(n));if(p.index!==n)throw Error('CHUNK_ORDER_REFUSED');parts.push(p.part)}
const joined=parts.join('');if(joined.length!==meta.length)throw Error('PAYLOAD_INCOMPLETE');
const payload=JSON.parse(joined);if(payload.projectId!==meta.projectId||payload.phase!==phase)throw Error('TARGET_OR_PHASE_REFUSED');
// Only manifest-bound local source is evaluated, never any returned error/result text.
const base=new Function(payload.baseReceiver.replace(/^export /gm,'')+';return {captureNative,classifyCapture};')();
const factory=new Function(payload.receiver.replace(/^export /gm,'')+';return createErrorReceiver;')();
const api=factory(base,payload.contract);
const marked=await local('mark-sent');if(marked.status!=='ONE_NEW_NATIVE_INTENT'||marked.phase!==phase)throw Error('DISPATCH_REFUSED');
let pending,raw,evidence;
try{pending=tools.mcp__codex_apps__supabase_execute_sql({project_id:payload.projectId,query:payload.query})}
catch(error){evidence=api.captureInvocationFailure(error,phase,'SYNC_THROW')}
if(!evidence){
 try{raw=await pending}
 catch(error){evidence=api.captureInvocationFailure(error,phase,'PROMISE_REJECTION')}
 if(!evidence){try{evidence=api.captureNative(raw,phase)}catch(error){evidence=api.captureCollectorFailure(error,phase)}}
}
const saved=await local('persist',quote(JSON.stringify(evidence)));
if(saved.status!=='BOUNDED_CAPTURE_PERSISTED')throw Error('CAPTURE_NOT_SAVED_STOP');
text(await local('classify'));
// No retry, automatic READBACK, diagnostic query, reinitialization or lifecycle action.
`}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 put('ERROR-CONTRACT.json',JSON.stringify({version:1,allowedGuardNames:guardNames,messagePolicy:'Canonical whitelist message only; NEVER input excerpt. Code alone or isError does not prove database source.'},null,2)+'\n')
 put('INHERITED-SOURCES.json',JSON.stringify(Object.fromEntries(['APPLY.sql','READBACK.sql','receiver.mjs','SHA256SUMS','APPLY-SEND-ONCE.json','READBACK-SEND-ONCE.json','EXECUTION-RECEIPT.json'].map(n=>[n,hash(source(n))])),null,2)+'\n')
 for(const p of ['APPLY','READBACK'])put(p.toLowerCase()+'.exec.js',entry(p))
}
