// Offline assembly only. Does not prepare a real broker, create approval or invoke tools.
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {makeSql,hash} from './sql-generator.mjs'
const root=new URL('.',import.meta.url).pathname.replace(/\/$/,''),read=n=>fs.readFileSync(new URL(n,import.meta.url),'utf8')
const put=(n,s)=>fs.writeFileSync(new URL(n,import.meta.url),s,{flag:'wx',mode:0o600})
export function entry(phase){
 const common=`const root=${JSON.stringify(root)};
const quote=s=>"'"+s.replaceAll("'","'\\\\''")+"'";
const codes=['NO_NEW_EXECUTION_PERMISSION','INCREMENT_CHANGED','INHERITED_BYTES_CHANGED','NEW_PHASE_ALLOWANCE_REQUIRED','NEW_APPLY_INTENT_REQUIRED','CHUNK_REFUSED','PAYLOAD_CHANGED','SAFE_CAPTURE_REQUIRED','SAVED_CAPTURE_INVALID','FIXED_ARGUMENTS_REQUIRED','EEXIST','ENOENT','EACCES','EPERM','ENOSPC','EIO','EMFILE','EROFS','EFBIG'];
const local=async(command,phase,arg='')=>{
 let r;try{r=await tools.exec_command({cmd:\`/opt/homebrew/bin/node driver.mjs \${command} \${phase}\${arg?' '+arg:''}\`,workdir:root,max_output_tokens:15000})}
 catch(error){text({status:'INTEGRATED_LOCAL_STOP',stage:command,phase,code:'UNKNOWN'});throw Error('INTEGRATED_LOCAL_STOP')}
 if(r.exit_code!==0||r.session_id){let v;try{v=JSON.parse(r.output)}catch{v=null}text({status:'INTEGRATED_LOCAL_STOP',stage:command,phase,code:codes.includes(v?.reliableCode)?v.reliableCode:'UNKNOWN',type:['Error','TypeError','RangeError','SyntaxError','LOCAL_ERROR'].includes(v?.type)?v.type:'LOCAL_ERROR'});throw Error('INTEGRATED_LOCAL_STOP')}
 try{return JSON.parse(r.output)}catch(error){text({status:'INTEGRATED_LOCAL_STOP',stage:command,phase,code:'LOCAL_RESPONSE_INVALID'});throw Error('INTEGRATED_LOCAL_STOP')}
};
const dispatch=async phase=>{
 const meta=await local('prepare',phase);if(meta.projectId!=='vjauheoyeysgezbxhbcc'||meta.phase!==phase||!Number.isInteger(meta.chunks)||meta.chunks<1||meta.chunks>50)throw Error('FIXED_TARGET_PHASE_OR_BOUNDS_REQUIRED');
 const parts=[];for(let n=0;n<meta.chunks;n++){const x=await local('chunk',phase,String(n));if(x.index!==n)throw Error('CHUNK_ORDER_REFUSED');parts.push(x.part)}
 const joined=parts.join('');if(joined.length!==meta.length)throw Error('PAYLOAD_INCOMPLETE');
 const payload=JSON.parse(joined);if(payload.projectId!==meta.projectId||payload.phase!==phase)throw Error('TARGET_OR_PHASE_REFUSED');
 const base=new Function(payload.baseReceiver.replace(/^export /gm,'')+';return {captureNative,classifyCapture};')();
 const factory=new Function(payload.errorReceiver.replace(/^export /gm,'')+';return createErrorReceiver;')();
 const api=factory(base,payload.errorContract);
 const sent=await local('mark-sent',phase);if(sent.status!=='ONE_INTEGRATED_NATIVE_INTENT'||sent.phase!==phase)throw Error('DISPATCH_REFUSED');
 let pending,raw,evidence;
 try{pending=tools.mcp__codex_apps__supabase_execute_sql({project_id:payload.projectId,query:payload.query})}
 catch(error){evidence=api.captureInvocationFailure(error,phase,'SYNC_THROW')}
 if(!evidence){try{raw=await pending}catch(error){evidence=api.captureInvocationFailure(error,phase,'PROMISE_REJECTION')}
  if(!evidence){try{evidence=api.captureNative(raw,phase)}catch(error){evidence=api.captureCollectorFailure(error,phase)}}}
 const saved=await local('persist',phase,quote(JSON.stringify(evidence)));if(saved.status!=='BOUNDED_CAPTURE_PERSISTED')throw Error('CAPTURE_NOT_SAVED_STOP');
 return await local('classify',phase);
};
`
 if(phase==='RUN')return '// NEW PACKAGE ONLY: requires direct owner approval of final SHA; no page requests.\n'+common+`await dispatch('APPLY');\nawait dispatch('READBACK');\ntext(await local('summary','READBACK'));\n// Local/integrity/capture failure stops dispatch; classified native failure may use the approved fixed readback once.\n`
 if(!['APPLY','READBACK'].includes(phase))throw Error('FIXED_ENTRY_PHASE_REQUIRED')
 return '// NEW PACKAGE ONLY. Old approval/locks cannot authorize this entry.\n'+common+'text(await dispatch('+JSON.stringify(phase)+'));\n'
}
export function makeErrorReceiver(oldError){
 if(hash(oldError)!=='3b0586ffdba6275e3a99150bc8133d70b3cf18d5a47b4a74f8f4d548020790b5')throw Error('REVIEWED_ERROR_SOURCE_CHANGED')
 // Preserve a strictly recognized public inline RAISE context, never arbitrary stacks.
 let error=oldError.replace('const record={type:typeOf(v)',`const contextMatch=origin==='DATABASE_REPORTED_SQLSTATE'&&typeof m==='string'?m.match(/\\nCONTEXT:\\s+PL\\/pgSQL function inline_code_block line ([0-9]{1,4}) at RAISE(?:\\n|$)/):null
   const publicContext=contextMatch?{function:'inline_code_block',line:Number(contextMatch[1]),operation:'RAISE'}:null
   const record={publicContext,type:typeOf(v)`)
 error=error.replace("new Set(['type','origin'","new Set(['publicContext','type','origin'")
 error=error.replace('for(const r of x.records){',`for(const r of x.records){
   if(r.publicContext!==null&&(!r.publicContext||Object.keys(r.publicContext).sort().join(',')!=='function,line,operation'||r.publicContext.function!=='inline_code_block'||r.publicContext.operation!=='RAISE'||!Number.isSafeInteger(r.publicContext.line)||r.publicContext.line<1||r.publicContext.line>9999))return false`)
 if(error===oldError||!error.includes('const publicContext='))throw Error('PUBLIC_CONTEXT_OVERLAY_FAILED')
 error=error.replace("'NEW_PHASE_ALLOWANCE_REQUIRED','CHUNK_REFUSED'","'NEW_PHASE_ALLOWANCE_REQUIRED','NEW_APPLY_INTENT_REQUIRED','CHUNK_REFUSED'").replace("['prepare','chunk','mark-sent','persist','classify'].includes(command)","['prepare','chunk','mark-sent','persist','classify','summary'].includes(command)")
 error=error.replace("databaseStage:guard?'FROZEN_GUARD':'UNKNOWN'","databaseStage:guard?'FROZEN_GUARD':publicContext?'INLINE_BLOCK_RAISE':'UNKNOWN'").replace("['UNKNOWN','FROZEN_GUARD'].includes(r.databaseStage)","['UNKNOWN','FROZEN_GUARD','INLINE_BLOCK_RAISE'].includes(r.databaseStage)")
 error=error.replace(' const types=new Set',` const isSqlstate=v=>typeof v==='string'&&/^[A-Z0-9]{5}$/.test(v)
 const toolCodes=new Set(['INVALID_ARGUMENT','NOT_FOUND','ALREADY_EXISTS','PERMISSION_DENIED','UNAUTHENTICATED','UNAUTHORIZED','NOT_AUTHORIZED','FORBIDDEN','RESOURCE_EXHAUSTED','FAILED_PRECONDITION','ABORTED','OUT_OF_RANGE','UNIMPLEMENTED','INTERNAL','INTERNAL_ERROR','INTERNAL_SERVER_ERROR','UNAVAILABLE','DEADLINE_EXCEEDED','CANCELLED','NETWORK_ERROR'])
 const isToolCode=v=>toolCodes.has(v)||Number.isSafeInteger(v)&&(v>=100&&v<=599||[-32700,-32600,-32601,-32602,-32603].includes(v))
 const types=new Set`)
 error=error.replaceAll('dbCodes.has(match[1])','isSqlstate(match[1])').replaceAll('dbCodes.has(structuredSqlstate)','isSqlstate(structuredSqlstate)').replaceAll('dbCodes.has(reportedCode)','isSqlstate(reportedCode)')
 error=error.replace("if(isSqlstate(structuredSqlstate)&&['database','postgres','postgresql'].includes(source))","if((isSqlstate(structuredSqlstate)||isSqlstate(reportedCode))&&['database','postgres','postgresql'].includes(source))")
 error=error.replace("wrapper==='INVALID_ARGUMENT'?'INVALID_ARGUMENT':'UNKNOWN'","isToolCode(wrapper)?wrapper:'UNKNOWN'").replace("detected:wrapper==='INVALID_ARGUMENT'","detected:wrapper!==undefined&&wrapper!==null")
 error=error.replace('const record={publicContext,type:typeOf(v)',"const sqlstateCategory=origin==='DATABASE_REPORTED_SQLSTATE'?(dbCodes.has(code)?'KNOWN_INHERITED_SQLSTATE':'UNKNOWN_CATEGORY'):'NOT_DB_REPORTED'\n   const record={publicContext,sqlstateCategory,type:typeOf(v)")
 error=error.replace("new Set(['publicContext','type'","new Set(['publicContext','sqlstateCategory','type'")
 error=error.replace("!['UNKNOWN','INVALID_ARGUMENT'].includes(x.toolWrapperCode)","!(x.toolWrapperCode==='UNKNOWN'||isToolCode(x.toolWrapperCode))")
 error=error.replace("!['UNKNOWN',...dbCodes,...transportCodes].includes(r.reliableCode)","!(r.reliableCode==='UNKNOWN'||transportCodes.has(r.reliableCode)||r.origin==='DATABASE_REPORTED_SQLSTATE'&&isSqlstate(r.reliableCode))")
 error=error.replace('for(const r of x.records){',"for(const r of x.records){\n   if(r.sqlstateCategory!==(r.origin==='DATABASE_REPORTED_SQLSTATE'?(dbCodes.has(r.reliableCode)?'KNOWN_INHERITED_SQLSTATE':'UNKNOWN_CATEGORY'):'NOT_DB_REPORTED'))return false")
 return error
}
export function assemble(){
 const observed=JSON.parse(read('../hook-field-compare-20261101/CLASSIFICATION.json'))
 if(observed.status!=='ONLY_OID_JSON_REPRESENTATION_DIFFERENCE'||observed.patchAllowed!==true)throw Error('ACTUAL_CAST_PRECONDITION_MISSING')
 const sql=makeSql(),inputs=JSON.parse(read('../dev-merged-candidate-20261101/inputs.json'))
 put('APPLY.sql',sql.apply);put('READBACK.sql',sql.readback);put('guard.sql',sql.guard)
 const receipt=read('../hook-guard-continuation-20261101/receiver.mjs'),oldError=read('../error-capture-increment-20261101/receiver.mjs')
 if(hash(receipt)!=='774e3ac44a793f69bd6dd641001594ee0ca67ec183e2f98c921b0cfb1b77f145')throw Error('REVIEWED_RECEIVER_CHANGED')
 put('receipt-receiver.mjs',receipt)
 const error=makeErrorReceiver(oldError)
 put('error-receiver.mjs',error);put('ERROR-CONTRACT.json',read('../error-capture-increment-20261101/ERROR-CONTRACT.json'))
 const input={...inputs,batchId:'FL_S3_INITIALIZATION_OID_ERROR_INTEGRATED_20261101',classification:'OFFLINE_PACKAGE_NOT_AUTHORIZED_TO_EXECUTE',ownerApprovalFile:'OWNER-INTEGRATED-APPROVAL.json',localIntent:'INTEGRATED-APPLY-INTENT.json',nativeBudget:{APPLY:1,READBACK:1},sqlSha256:{APPLY:hash(sql.apply),READBACK:hash(sql.readback)},receiptSourceSha256:hash(receipt),reviewedErrorSourceSha256:hash(oldError),runtimeErrorSourceSha256:hash(error),localIdentityDistinctFromOldCalls:true,strongShaAndConfig:'UNCHANGED_INSIDE_APPLY_BEFORE_TEMPORARY_GRANTS_AND_LOCKS',pageGate:'AFTER_BOTH_NEW_PHASES_VERIFIED_CONTINUE_SAME_APPROVED_ADMIN_READONLY_FLOWS'}
 put('input.json',JSON.stringify(input,null,2)+'\n')
 const names=['../hook-guard-continuation-20261101/SHA256SUMS','../hook-guard-continuation-20261101/APPLY.sql','../hook-guard-continuation-20261101/READBACK.sql','../hook-guard-continuation-20261101/guard.sql','../hook-guard-continuation-20261101/receiver.mjs','../dev-merged-candidate-20261101/inputs.json','../offline-data-20261101/data.json','../error-capture-increment-20261101/SHA256SUMS','../error-capture-increment-20261101/receiver.mjs','../hook-field-compare-20261101/OID-CAST.patch','../hook-field-compare-20261101/CLASSIFICATION.json']
 put('INHERITED-SOURCES.json',JSON.stringify(Object.fromEntries(names.map(n=>[n,hash(read(n))])),null,2)+'\n')
 for(const p of ['APPLY','READBACK','RUN'])put(p.toLowerCase()+'.exec.js',entry(p))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)assemble()
