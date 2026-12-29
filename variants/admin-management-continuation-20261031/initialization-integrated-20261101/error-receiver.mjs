// Pure incremental error receiver. No I/O, credentials, networking or raw-text persistence.
// The manifest-bound, unchanged receipt receiver is supplied separately in both runtimes.
export const localCodes=['NO_NEW_EXECUTION_PERMISSION','INCREMENT_CHANGED','INHERITED_BYTES_CHANGED','NEW_PHASE_ALLOWANCE_REQUIRED','NEW_APPLY_INTENT_REQUIRED','CHUNK_REFUSED','PAYLOAD_CHANGED','SAFE_CAPTURE_REQUIRED','SAVED_CAPTURE_INVALID','FIXED_ARGUMENTS_REQUIRED','FIXED_PHASE_REQUIRED','LOCAL_RESPONSE_INVALID','EEXIST','ENOENT','EACCES','EPERM','ENOSPC','EIO','EMFILE','EROFS','EFBIG']
export function localFailure(error,command,p){
 const own=(v,k)=>{if(!v||typeof v!=='object')return undefined;const d=Object.getOwnPropertyDescriptor(v,k);return d&&'value' in d?d.value:undefined}
 const message=own(error,'message'),code=own(error,'code')
 let type='LOCAL_ERROR',proto=error
 for(let n=0;n<3&&proto&&typeof proto==='object';n++,proto=Object.getPrototypeOf(proto)){const name=own(proto,'name');if(['Error','TypeError','RangeError','SyntaxError'].includes(name)){type=name;break}}
 return {status:'ERROR_CHAIN_LOCAL_STOP_NO_RETRY',localStage:['prepare','chunk','mark-sent','persist','classify','summary'].includes(command)?command:'UNKNOWN',entrypointPhase:['APPLY','READBACK'].includes(p)?p:'UNKNOWN',reliableCode:localCodes.includes(code)?code:localCodes.includes(message)?message:'UNKNOWN',type}
}
export function createErrorReceiver(base,contract){
 const own=(v,k)=>{if(!v||typeof v!=='object')return undefined;const d=Object.getOwnPropertyDescriptor(v,k);return d&&'value' in d?d.value:undefined}
 const guards=new Set(contract.allowedGuardNames)
 const dbCodes=new Set(['P0001','42501','23505','23503','23514','23502','40001','40P01','55P03','57014','42601','42703','42P01','42883','08001','08006','53300','53400','53100','53200','57P01','57P03','28P01','28000','0LP01','2BP01','25006','25P02','3F000'])
 const transportCodes=new Set(['ECONNRESET','ECONNREFUSED','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','EPIPE','ABORT_ERR','ERR_NETWORK','UND_ERR_CONNECT_TIMEOUT'])
 const isSqlstate=v=>typeof v==='string'&&/^[A-Z0-9]{5}$/.test(v)
 const toolCodes=new Set(['INVALID_ARGUMENT','NOT_FOUND','ALREADY_EXISTS','PERMISSION_DENIED','UNAUTHENTICATED','UNAUTHORIZED','NOT_AUTHORIZED','FORBIDDEN','RESOURCE_EXHAUSTED','FAILED_PRECONDITION','ABORTED','OUT_OF_RANGE','UNIMPLEMENTED','INTERNAL','INTERNAL_ERROR','INTERNAL_SERVER_ERROR','UNAVAILABLE','DEADLINE_EXCEEDED','CANCELLED','NETWORK_ERROR'])
 const isToolCode=v=>toolCodes.has(v)||Number.isSafeInteger(v)&&(v>=100&&v<=599||[-32700,-32600,-32601,-32602,-32603].includes(v))
 const types=new Set(['Error','TypeError','RangeError','SyntaxError','URIError','AbortError','AggregateError','HttpException'])
 const phase=p=>['APPLY','READBACK'].includes(p)?p:'UNKNOWN'
 const canonicalMessage=(code,guard)=>guard?'FROZEN_DATABASE_GUARD_REPORTED':({42501:'DATABASE_PERMISSION_DENIED',23505:'DATABASE_UNIQUE_CONSTRAINT',57014:'DATABASE_STATEMENT_CANCELLED',P0001:'DATABASE_RAISED_EXCEPTION'}[code]??'STRUCTURED_ERROR_REPORTED')
 const typeOf=v=>{
  if(typeof v==='string')return 'TEXT_ERROR'
  if(!v||typeof v!=='object')return 'UNKNOWN_ERROR'
  let p=v
  for(let n=0;n<3&&p;n++,p=Object.getPrototypeOf(p)){const name=own(p,'name');if(types.has(name))return name}
  return 'ERROR_OBJECT'
 }
 function errorCapture(raw,p,channel){
  const wrapper=own(own(raw,'structuredContent'),'error_code')
  const out={version:1,entrypointPhase:phase(p),invocationChannel:channel,toolWrapperCode:isToolCode(wrapper)?wrapper:'UNKNOWN',detected:wrapper!==undefined&&wrapper!==null,records:[],parseFailures:0,limitsReached:false,visited:0,rawStored:false}
  const seen=new WeakSet(),keys=['error','errors','content','structuredContent','result','data','response','output','value','toolResult']
  const thrown=channel!=='RETURNED',topFailure=own(raw,'isError')===true
  const add=(v,hint)=>{
   out.detected=true
   if(out.records.length>=4){out.limitsReached=true;return}
   const m=typeof v==='string'?v:own(v,'message')
   const len=typeof m==='string'?m.length:0
   let prefixCode=null,guard=null,explicitDb=false
   // No input substring is ever saved. Oversize messages are rejected as a whole,
   // not truncated and then copied. Output messages are canonical whitelist labels.
   if(typeof m==='string'&&m.length<=16384){
    const line=m.split('\n',1)[0].trim()
    const match=line.match(/^(?:Failed to run sql query:\s*)?ERROR:\s*([A-Z0-9]{5}):\s*(.*)$/)
    if(match&&isSqlstate(match[1])){prefixCode=match[1];explicitDb=true;if(match[1]==='P0001'&&guards.has(match[2].trim()))guard=match[2].trim()}
   }else if(len>16384)out.limitsReached=true
   const structuredSqlstate=own(v,'sqlstate')??own(v,'sqlState'),reportedCode=own(v,'code')
   const source=own(v,'source')??own(v,'origin')
   if((isSqlstate(structuredSqlstate)||isSqlstate(reportedCode))&&['database','postgres','postgresql'].includes(source))explicitDb=true
   const structured=explicitDb&&(isSqlstate(structuredSqlstate)?structuredSqlstate:isSqlstate(reportedCode)?reportedCode:null)
   const conflict=!!(prefixCode&&structured&&prefixCode!==structured)
   const localCapture=channel==='LOCAL_CAPTURE_FAILURE'
   let code='UNKNOWN',origin=localCapture?'LOCAL_CAPTURE_EXCEPTION':thrown?'THROWN_TOOL_OR_TRANSPORT':'UNKNOWN',codeSource='UNKNOWN'
   if(!thrown&&explicitDb&&!conflict&&(prefixCode||structured)){
    code=prefixCode??structured;origin='DATABASE_REPORTED_SQLSTATE';codeSource=prefixCode?'PREFIXED_DATABASE_ERROR':'STRUCTURED_DATABASE_SQLSTATE'
   }else if(!localCapture&&transportCodes.has(reportedCode)){code=reportedCode;origin=thrown?'THROWN_TOOL_OR_TRANSPORT':'TOOL_REPORTED_TRANSPORT';codeSource='STRUCTURED_TRANSPORT_CODE'}
   else if(!thrown&&(hint||topFailure))origin='TOOL_REPORTED_ERROR_DB_SOURCE_UNKNOWN'
   if(origin!=='DATABASE_REPORTED_SQLSTATE')guard=null
   const contextMatch=origin==='DATABASE_REPORTED_SQLSTATE'&&typeof m==='string'?m.match(/\nCONTEXT:\s+PL\/pgSQL function inline_code_block line ([0-9]{1,4}) at RAISE(?:\n|$)/):null
   const publicContext=contextMatch?{function:'inline_code_block',line:Number(contextMatch[1]),operation:'RAISE'}:null
   const sqlstateCategory=origin==='DATABASE_REPORTED_SQLSTATE'?(dbCodes.has(code)?'KNOWN_INHERITED_SQLSTATE':'UNKNOWN_CATEGORY'):'NOT_DB_REPORTED'
   const record={publicContext,sqlstateCategory,type:typeOf(v),origin,reliableCode:code,codeSource,shortMessage:canonicalMessage(code,guard),entrypointPhase:phase(p),databaseStage:guard?'FROZEN_GUARD':publicContext?'INLINE_BLOCK_RAISE':'UNKNOWN',guardName:guard,messageCharacters:Math.min(len,1000000000),messageOmitted:len>0,codeConflict:conflict}
   out.records.push(record)
  }
  const walk=(v,hint=false,depth=0)=>{
   if(++out.visited>80||depth>8){out.limitsReached=true;return}
   if(typeof v==='string'){
    if(v.length>16384){if(hint||topFailure){out.limitsReached=true;add(v,true)}return}
    const trimmed=v.trim()
    if(trimmed.startsWith('{')||trimmed.startsWith('[')){
     let parsed
     try{parsed=JSON.parse(trimmed)}catch{out.parseFailures++;if(hint||topFailure)add(v,true);return}
     walk(parsed,hint,depth+1)
    }else if(hint||topFailure||/^(?:Failed to run sql query:\s*)?ERROR:|^SQLSTATE\b/.test(trimmed))add(v,true)
    return
   }
   if(!v||typeof v!=='object'){if(hint&&v!==null&&v!==undefined)add(v,true);return}
   if(seen.has(v))return;seen.add(v)
   if(Array.isArray(v)){if(hint&&v.length===0)add(v,true);if(v.length>16)out.limitsReached=true;for(let n=0;n<Math.min(v.length,16);n++)walk(own(v,String(n)),hint,depth+1);return}
   const explicit=hint||own(v,'isError')===true||types.has(typeOf(v))||typeof own(v,'message')==='string'
   if(explicit){
    add(v,true)
    const m=own(v,'message');if(typeof m==='string'&&(m.trim().startsWith('{')||m.trim().startsWith('[')))walk(m,true,depth+1)
   }
   for(const k of keys){
    const descriptor=Object.getOwnPropertyDescriptor(v,k)
    if((k==='error'||k==='errors')&&descriptor&&!('value' in descriptor)){out.parseFailures++;add(null,true);continue}
    const val=own(v,k);if(val!==undefined)walk(val,hint||k==='error'||k==='errors',depth+1)
   }
   if(own(v,'type')==='text'&&typeof own(v,'text')==='string')walk(own(v,'text'),hint||topFailure,depth+1)
  }
  try{walk(raw,thrown)}catch{out.limitsReached=true;out.parseFailures++;out.detected=true}
  if(thrown||topFailure)out.detected=true
  if(out.detected&&out.records.length===0)add(null,true)
  return out
 }
 function capture(raw,p,channel){
  let evidence
  try{evidence=base.captureNative(channel==='RETURNED'?raw:null)}catch(error){return captureCollectorFailure(error,p)}
  evidence.errorCapture=errorCapture(raw,p,channel)
  if(channel!=='RETURNED')evidence.topLevelError=true
  if(evidence.structure.length>48){evidence.omittedStructureNodes=(evidence.omittedStructureNodes??0)+evidence.structure.length-48;evidence.structure=evidence.structure.slice(0,48);evidence.limitsReached=true}
  return evidence
 }
 const captureNative=(raw,p='UNKNOWN')=>capture(raw,p,'RETURNED')
 const captureInvocationFailure=(e,p='UNKNOWN',channel='UNKNOWN_THROW')=>capture(e,p,['SYNC_THROW','PROMISE_REJECTION'].includes(channel)?channel:'UNKNOWN_THROW')
 function captureCollectorFailure(error,p='UNKNOWN'){
  return {phase:'BOUNDED_CAPTURE_BEFORE_CLASSIFICATION',topLevelError:true,structure:[],validReceipts:[],invalidReceiptCount:0,limitsReached:false,rawStored:false,errorCapture:errorCapture(error,p,'LOCAL_CAPTURE_FAILURE')}
 }
 function classifyCapture(evidence,p='UNKNOWN'){
  const x=evidence.errorCapture
  if(!x||x.version!==1)return {status:'ERROR_CAPTURE_CONTRACT_MISSING_STOP',receipt:null}
  // Error wins even when a valid success receipt is also present.
  if(x.detected||evidence.topLevelError){
   if(x.invocationChannel==='LOCAL_CAPTURE_FAILURE')return {status:'LOCAL_CAPTURE_FAILURE_STOP',receipt:null,errorCapture:x,recognizedReceiptCount:evidence.validReceipts?.length??0}
   const db=x.records.some(r=>r.origin==='DATABASE_REPORTED_SQLSTATE')
   const thrown=x.invocationChannel!=='RETURNED'
   return {status:thrown?'TOOL_OR_TRANSPORT_EXCEPTION_CAPTURED_STOP':db?'DATABASE_ERROR_CAPTURED_STOP':'TOOL_ERROR_DATABASE_SOURCE_UNKNOWN_STOP',receipt:null,errorCapture:x,recognizedReceiptCount:evidence.validReceipts?.length??0}
  }
  if(x.limitsReached||x.parseFailures)return {status:'ERROR_CAPTURE_PARSE_OR_LIMIT_STOP',receipt:null,errorCapture:x}
  let r=base.classifyCapture(evidence)
  const expected=p==='APPLY'?'COMMITTED_FIXTURE_ONLY':p==='READBACK'?'OBSERVED_FIXED_ROWS_ONLY':null
  if(!expected||x.entrypointPhase!==p)return {...r,status:'ENTRYPOINT_PHASE_UNKNOWN_STOP',errorCapture:x}
  if(r.receipt&&r.receipt.status!==expected)r={...r,status:'PHASE_MISMATCH_STOP'}
  return {...r,errorCapture:x}
 }
 function isSafeEvidence(e){
  const x=e?.errorCapture
  if(e?.phase!=='BOUNDED_CAPTURE_BEFORE_CLASSIFICATION'||e.rawStored!==false||!x||x.version!==1||x.rawStored!==false||x.records.length>4)return false
  const xKeys=['version','entrypointPhase','invocationChannel','toolWrapperCode','detected','records','parseFailures','limitsReached','visited','rawStored']
  if(Object.keys(x).some(k=>!xKeys.includes(k))||!(x.toolWrapperCode==='UNKNOWN'||isToolCode(x.toolWrapperCode))||!['APPLY','READBACK','UNKNOWN'].includes(x.entrypointPhase)||!['RETURNED','SYNC_THROW','PROMISE_REJECTION','UNKNOWN_THROW','LOCAL_CAPTURE_FAILURE'].includes(x.invocationChannel)||typeof x.detected!=='boolean'||typeof x.limitsReached!=='boolean'||![x.parseFailures,x.visited].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000))return false
  const allowed=new Set(['publicContext','sqlstateCategory','type','origin','reliableCode','codeSource','shortMessage','entrypointPhase','databaseStage','guardName','messageCharacters','messageOmitted','codeConflict'])
  for(const r of x.records){
   if(r.sqlstateCategory!==(r.origin==='DATABASE_REPORTED_SQLSTATE'?(dbCodes.has(r.reliableCode)?'KNOWN_INHERITED_SQLSTATE':'UNKNOWN_CATEGORY'):'NOT_DB_REPORTED'))return false
   if(r.publicContext!==null&&(!r.publicContext||Object.keys(r.publicContext).sort().join(',')!=='function,line,operation'||r.publicContext.function!=='inline_code_block'||r.publicContext.operation!=='RAISE'||!Number.isSafeInteger(r.publicContext.line)||r.publicContext.line<1||r.publicContext.line>9999))return false
   if(Object.keys(r).some(k=>!allowed.has(k))||!(r.reliableCode==='UNKNOWN'||transportCodes.has(r.reliableCode)||r.origin==='DATABASE_REPORTED_SQLSTATE'&&isSqlstate(r.reliableCode))||r.guardName!==null&&!guards.has(r.guardName)||r.shortMessage!==canonicalMessage(r.reliableCode,r.guardName))return false
   if(![...types,'TEXT_ERROR','UNKNOWN_ERROR','ERROR_OBJECT'].includes(r.type)||!['UNKNOWN','THROWN_TOOL_OR_TRANSPORT','LOCAL_CAPTURE_EXCEPTION','DATABASE_REPORTED_SQLSTATE','TOOL_REPORTED_TRANSPORT','TOOL_REPORTED_ERROR_DB_SOURCE_UNKNOWN'].includes(r.origin)||!['UNKNOWN','PREFIXED_DATABASE_ERROR','STRUCTURED_DATABASE_SQLSTATE','STRUCTURED_TRANSPORT_CODE'].includes(r.codeSource)||!['APPLY','READBACK','UNKNOWN'].includes(r.entrypointPhase)||!['UNKNOWN','FROZEN_GUARD','INLINE_BLOCK_RAISE'].includes(r.databaseStage)||!Number.isSafeInteger(r.messageCharacters)||r.messageCharacters<0||r.messageCharacters>1000000000||typeof r.messageOmitted!=='boolean'||typeof r.codeConflict!=='boolean')return false
  }
  return true
 }
 return {captureNative,captureInvocationFailure,captureCollectorFailure,classifyCapture,isSafeEvidence}
}
