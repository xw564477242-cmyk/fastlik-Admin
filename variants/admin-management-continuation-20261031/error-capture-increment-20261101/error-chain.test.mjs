// New error-chain tests only. Every native call is a local in-memory stub.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import vm from 'node:vm'
import * as base from '../hook-guard-continuation-20261101/receiver.mjs'
import {createErrorReceiver,localFailure} from './receiver.mjs'
import {createLocal} from './local.mjs'
const read=n=>fs.readFileSync(new URL(n,import.meta.url),'utf8')
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const contract=JSON.parse(read('ERROR-CONTRACT.json'))
const api=createErrorReceiver(base,contract)
const guard='EVENT_HOOK_SET_METADATA_OWNER_DRIFT'
const secrets=['postgres://private-user:CANARY_PASSWORD@private.invalid/db','Bearer CANARY_TOKEN','Cookie: CANARY_COOKIE','-----BEGIN PRIVATE KEY-----CANARY_PRIVATE','SELECT CANARY_SQL FROM private_table','eyJhbGciOiJIUzI1NiJ9.CANARY_PAYLOAD.CANARY_SIGNATURE']
const full=p=>({continuationId:'FL-S3-HOOK-CONTINUATION-20261101',batchId:'FL-S3-FINANCIAL-FIXTURE-20261101',status:p==='APPLY'?'COMMITTED_FIXTURE_ONLY':'OBSERVED_FIXED_ROWS_ONLY',database:'postgres',sessionUser:'postgres',sourceDataSha256:'46cdc0a3e742541fa4c365f706ff295e3bcca99a6e2f114843bfba8e4ddfd3b7',realReceiptProduced:false,counts:{WalletAccount:4,WalletOperation:28,Journal:27,JournalEntry:54,TreasuryPosition:2},allImagesMatch:true,temporaryCatalogGone:true})
function memory(){
 const root='/memory-error-chain',files=new Map(),events=[]
 for(const n of ['receiver.mjs','ERROR-CONTRACT.json'])files.set(n,read(n))
 const inherited=JSON.parse(read('INHERITED-SOURCES.json'));files.set('INHERITED-SOURCES.json',JSON.stringify(inherited))
 for(const n of Object.keys(inherited))files.set('../hook-guard-continuation-20261101/'+n,read('../hook-guard-continuation-20261101/'+n))
 const manifest=['receiver.mjs','ERROR-CONTRACT.json','INHERITED-SOURCES.json'].map(n=>hash(files.get(n))+'  '+n).join('\n')+'\n';files.set('SHA256SUMS',manifest)
 files.set('OWNER-ERROR-CHAIN-EXECUTION-APPROVAL.json',JSON.stringify({explicitOwnerApproval:true,allowNativeCalls:true,purpose:'SEPARATE_FUTURE_EXECUTION_APPROVAL',projectId:'vjauheoyeysgezbxhbcc',manifestSha256:hash(manifest),newAllowanceId:'NEW_MEMORY_TEST_ONLY',phases:{APPLY:1,READBACK:1}}))
 let failPersist=false
 const key=p=>path.relative(root,p)
 const io={readFileSync(p,enc){if(!files.has(key(p)))throw Error('MOCK_MISSING');const v=files.get(key(p));return enc?v:Buffer.from(v)},existsSync:p=>files.has(key(p)),writeFileSync(p,s,o){assert.equal(o.mode,0o600);assert.equal(o.flag,'wx');const n=key(p);if(failPersist&&n.endsWith('-BOUNDED-CAPTURE.json'))throw Object.assign(new Error('MOCK_SAVE_FAILED'),{code:'ENOSPC'});if(files.has(n))throw Error('MOCK_EEXIST');files.set(n,s);events.push({file:n,bytes:s})}}
 return {local:createLocal(io,root),files,events,setFailPersist(){failPersist=true}}
}
async function execute(p,spec){
 const m=memory(),outputs=[],commands=[];let calls=0,context
 if(spec.collectorFails){
  m.files.set('receiver.mjs',m.files.get('receiver.mjs')+'\nconst originalFactory=createErrorReceiver;createErrorReceiver=(...args)=>({...originalFactory(...args),captureNative(){throw new TypeError("CANARY_COLLECTOR_FAILURE")}});\n')
  const manifest=['receiver.mjs','ERROR-CONTRACT.json','INHERITED-SOURCES.json'].map(n=>hash(m.files.get(n))+'  '+n).join('\n')+'\n';m.files.set('SHA256SUMS',manifest);const approval=JSON.parse(m.files.get('OWNER-ERROR-CHAIN-EXECUTION-APPROVAL.json'));approval.manifestSha256=hash(manifest);m.files.set('OWNER-ERROR-CHAIN-EXECUTION-APPROVAL.json',JSON.stringify(approval))
 }
 if(spec.saveFails)m.setFailPersist()
 const tools={exec_command:async({cmd})=>{
  const prefix='/opt/homebrew/bin/node local.mjs ';assert.ok(cmd.startsWith(prefix));const rest=cmd.slice(prefix.length),[c,phase]=rest.split(' ');assert.equal(phase,p);commands.push(c)
  if(c===spec.failCommand)return {exit_code:1,output:JSON.stringify(localFailure(new TypeError('NO_NEW_EXECUTION_PERMISSION'),c,p))}
  let arg=rest.slice(c.length+phase.length+2);if(c==='persist'){assert.ok(arg.startsWith("'")&&arg.endsWith("'"));arg=arg.slice(1,-1).replaceAll("'\\''","'")}
  try{let r;if(c==='prepare')r=m.local.prepare(phase);else if(c==='chunk')r=m.local.chunk(phase,Number(arg));else if(c==='mark-sent')r=m.local.markSent(phase);else if(c==='persist')r=m.local.persist(phase,JSON.parse(arg));else if(c==='classify')r=m.local.classify(phase);else throw Error('UNEXPECTED_COMMAND');return {exit_code:0,output:JSON.stringify(r)}}
  catch(error){return {exit_code:1,output:JSON.stringify(localFailure(error,c,p))}}
 },mcp__codex_apps__supabase_execute_sql(args){
  calls++;assert.equal(args.project_id,'vjauheoyeysgezbxhbcc');assert.equal(hash(args.query),hash(read('../hook-guard-continuation-20261101/'+p+'.sql')))
  const materialize=()=>spec.expression?vm.runInContext(spec.expression(p),context):vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(spec.value(p)))+')',context)
  if(spec.mode==='throw')throw materialize()
  if(spec.mode==='reject')return Promise.reject(materialize())
  return Promise.resolve(materialize())
 }}
 context=vm.createContext({tools,text:r=>outputs.push(r)})
 const run=new vm.Script('(async()=>{'+read(p.toLowerCase()+'.exec.js')+'})()').runInContext(context)
 if(spec.saveFails||spec.failCommand){await assert.rejects(run,/LOCAL_ERROR_CHAIN_STOP_NO_RETRY/);assert.equal(commands.includes('classify'),false);assert.equal(outputs.length,1);assert.equal(outputs[0].status,'ERROR_CHAIN_LOCAL_STOP_NO_RETRY')}
 else await run
 assert.equal(calls,spec.failCommand==='prepare'?0:1);assert.equal(commands.filter(c=>c==='mark-sent').length,spec.failCommand==='prepare'?0:1)
 const saved=m.events.findIndex(e=>e.file.endsWith('-BOUNDED-CAPTURE.json')),classified=m.events.findIndex(e=>e.file.endsWith('-CLASSIFICATION.json'))
 if(!spec.saveFails&&!spec.failCommand){assert.ok(saved>=0&&classified>saved);const evidence=JSON.parse(m.events[saved].bytes);assert.equal(evidence.rawStored,false);assert.equal(evidence.errorCapture.rawStored,false);assert.equal(api.isSafeEvidence(evidence),true);assert.ok(Buffer.byteLength(m.events[saved].bytes)<=60000)}
 const allWrites=m.events.map(e=>e.bytes).join('\n')
 for(const s of secrets)assert.equal(allWrites.includes(s),false)
 assert.equal(/CANARY_[A-Z_]+/.test(allWrites),false)
 assert.equal(/CANARY_[A-Z_]+/.test(JSON.stringify(outputs)),false)
 assert.equal([...m.files.keys()].some(n=>n==='APPLY-SEND-ONCE.json'||n==='READBACK-SEND-ONCE.json'),false)
 return {result:outputs[0],m,calls}
}
const both=async(spec,check)=>{for(const p of ['APPLY','READBACK']){const r=await execute(p,spec);if(check)check(r.result,p)}}
const stop=r=>{assert.ok(r.status.endsWith('_STOP'));assert.equal(r.receipt,null)}
test('E01 returned Error without code captured by both actual entrypoints',()=>both({expression:()=>"new Error('boom')"},r=>{stop(r);assert.equal(r.errorCapture.records[0].type,'Error');assert.equal(r.errorCapture.records[0].reliableCode,'UNKNOWN')}))
test('E02 ordinary error object does not imply DB source from five-character code alone',()=>both({value:()=>({error:{code:'42501',message:'denied'}})},r=>{stop(r);assert.ok(r.errorCapture.records.every(x=>x.origin!=='DATABASE_REPORTED_SQLSTATE'))}))
test('E03 JSON error text retains only reliable prefixed SQLSTATE and frozen guard',()=>both({value:()=>({isError:true,content:[{type:'text',text:JSON.stringify({error:{message:'Failed to run sql query: ERROR: P0001: '+guard}})}]})},r=>{stop(r);assert.equal(r.status,'DATABASE_ERROR_CAPTURED_STOP');assert.ok(r.errorCapture.records.some(x=>x.reliableCode==='P0001'&&x.guardName===guard&&x.databaseStage==='FROZEN_GUARD'))}))
test('E04 synchronous tool throw captured as invocation exception, not DB evidence',()=>both({mode:'throw',expression:()=>"Object.assign(new TypeError('boom'),{code:'ECONNRESET'})"},r=>{stop(r);assert.equal(r.errorCapture.invocationChannel,'SYNC_THROW');assert.ok(r.errorCapture.records.every(x=>x.databaseStage==='UNKNOWN'))}))
test('E05 rejected tool promise captured without empty catch or retry',()=>both({mode:'reject',expression:()=>"new Error('ERROR: 42501: denied')"},r=>{stop(r);assert.equal(r.errorCapture.invocationChannel,'PROMISE_REJECTION');assert.ok(r.errorCapture.records.every(x=>x.origin!=='DATABASE_REPORTED_SQLSTATE'))}))
test('E06 malformed JSON failure preserves parse failure, never body',()=>both({value:()=>({isError:true,content:[{type:'text',text:'{"error":BROKEN'}]})},r=>{stop(r);assert.ok(r.errorCapture.parseFailures>0)}))
test('E07 oversize failure records omission and truncation rather than a raw prefix',()=>both({value:()=>({error:{message:secrets.join('\n')+'x'.repeat(17000)}})},r=>{stop(r);assert.equal(r.errorCapture.limitsReached,true)}))
test('E08 secrets red team across error fields and multiline DB detail is never persisted',()=>both({value:()=>({isError:true,error:{code:'42501',message:'ERROR: 42501: '+secrets.join('\n'),detail:secrets.join('\n'),stack:secrets.join('\n'),token:secrets[1],cookie:secrets[2],sql:secrets[4]}})},r=>{stop(r);assert.ok(r.errorCapture.records.some(x=>x.reliableCode==='42501'))}))
test('E09 valid success plus message-less error code stops in both entrypoints',()=>both({value:p=>({result:[{fl_s3_result:full(p)}],error:{code:'42501'}})},r=>{stop(r);assert.equal(r.recognizedReceiptCount,1)}))
test('E10 valid success plus empty nonnull error container stops',()=>both({value:p=>({result:[{fl_s3_result:full(p)}],error:{}})},r=>{stop(r);assert.equal(r.recognizedReceiptCount,1)}))
test('E11 valid success plus returned native Error without code stops',()=>both({expression:p=>'({result:[{fl_s3_result:'+JSON.stringify(full(p))+'}],error:new Error("boom")})'},r=>{stop(r);assert.equal(r.recognizedReceiptCount,1)}))
test('E12 ERROR text without isError flag cannot mask failure beside success',()=>both({value:p=>({result:[{fl_s3_result:full(p)}],content:[{type:'text',text:'ERROR: 42501: denied'}]})},r=>{stop(r);assert.equal(r.status,'DATABASE_ERROR_CAPTURED_STOP')}))
test('E13 unknown entry/database stage is explicit rather than guessed',()=>{
 const e=api.captureInvocationFailure(new Error('unknown'),undefined,'unconfirmed');assert.equal(e.errorCapture.entrypointPhase,'UNKNOWN');assert.equal(e.errorCapture.invocationChannel,'UNKNOWN_THROW');assert.ok(e.errorCapture.records.every(r=>r.databaseStage==='UNKNOWN'));assert.equal(api.isSafeEvidence(e),true)
})
test('E14 success and null error retain receipt behavior and phase binding',()=>both({value:p=>({result:[{fl_s3_result:full(p)}],error:null})},r=>{assert.equal(r.status,'FIXED_115_IMAGES_AND_TEMPORARY_RESIDUE_CHECKED_NOT_RLS_OR_FLOW_PASS');assert.equal(r.errorCapture.detected,false)}))
test('E15 save failure prevents classification and second call in both actual entrypoints',()=>both({value:()=>({error:{message:'ERROR: 42501: denied'}}),saveFails:true}))
test('E16 contradictory prefixed and structured DB codes remain UNKNOWN',()=>both({value:()=>({error:{source:'database',sqlstate:'23505',message:'ERROR: 42501: denied'}})},r=>{stop(r);assert.ok(r.errorCapture.records.some(x=>x.codeConflict&&x.reliableCode==='UNKNOWN'))}))
test('E17 accessors are not invoked and explicit unknown error still stops',()=>both({expression:()=>"({error:Object.defineProperty({},'message',{get(){throw Error('CANARY_GETTER')}})})"},r=>{stop(r);assert.equal(r.errorCapture.detected,true)}))
test('E18 explicit structured database sqlstate supported without leaking its message',()=>both({value:()=>({error:{source:'postgresql',sqlstate:'23505',message:secrets[0]}})},r=>{stop(r);assert.ok(r.errorCapture.records.some(x=>x.reliableCode==='23505'&&x.codeSource==='STRUCTURED_DATABASE_SQLSTATE'))}))
test('E19 parse/limit without error hint cannot turn a success mixture into success',()=>both({value:p=>({result:[{fl_s3_result:full(p)}],content:[{type:'text',text:'{"unclosed":'}]})},r=>{stop(r);assert.equal(r.status,'ERROR_CAPTURE_PARSE_OR_LIMIT_STOP')}))
test('E20 new helper provenance and disabled default are actually enforced',()=>{
 const m=memory();m.files.delete('OWNER-ERROR-CHAIN-EXECUTION-APPROVAL.json');assert.throws(()=>m.local.prepare('APPLY'));assert.equal(m.events.length,0)
 const bad=api.captureInvocationFailure(new Error('boom'),'APPLY','SYNC_THROW');bad.errorCapture.records[0].shortMessage='CANARY_FORGED_TEXT';assert.equal(api.isSafeEvidence(bad),false)
 for(const p of ['APPLY','READBACK']){const s=read(p.toLowerCase()+'.exec.js');assert.ok(s.includes('payload.receiver.replace'));assert.ok(s.includes('api.captureInvocationFailure(error,phase'));assert.ok(s.includes('const saved=await local(\'persist\''));assert.ok(!s.includes('catch{raw='))}
})
test('E21 unreadable error accessor mixed with success is UNKNOWN STOP without invoking getter',()=>both({expression:p=>'Object.defineProperty({result:[{fl_s3_result:'+JSON.stringify(full(p))+'}]},"error",{get(){throw Error("CANARY_OUTER_GETTER")}})'},r=>{stop(r);assert.equal(r.recognizedReceiptCount,1);assert.ok(r.errorCapture.parseFailures>0)}))
test('E22 local prepare/persist rejection keeps safe stage/code; collector throw is not tool rejection',async()=>{
 for(const p of ['APPLY','READBACK']){
  const a=await execute(p,{failCommand:'prepare'});assert.equal(a.result.localStage,'prepare');assert.equal(a.result.reliableCode,'NO_NEW_EXECUTION_PERMISSION');assert.equal(a.result.type,'TypeError');assert.equal(a.calls,0)
  const b=await execute(p,{value:()=>({error:{message:'ERROR: 42501: denied'}}),saveFails:true});assert.equal(b.result.localStage,'persist');assert.equal(b.result.reliableCode,'ENOSPC');assert.equal(b.result.type,'Error')
  const c=await execute(p,{value:q=>({result:[{fl_s3_result:full(q)}]}),collectorFails:true});assert.equal(c.result.status,'LOCAL_CAPTURE_FAILURE_STOP');assert.equal(c.result.errorCapture.invocationChannel,'LOCAL_CAPTURE_FAILURE');assert.ok(c.result.errorCapture.records.every(r=>r.origin==='LOCAL_CAPTURE_EXCEPTION'&&r.databaseStage==='UNKNOWN'))
 }
})
test('E23 exact recovered HttpException envelope separates INVALID_ARGUMENT wrapper from P0001 guard',async()=>{
 const recovered=JSON.parse(read('RECOVERED-NATIVE-ERROR.json')),nativeText=JSON.stringify(recovered.nativeErrorObject)
 assert.equal(nativeText.length,188);assert.equal(hash(nativeText),recovered.nativeTextSha256)
 await both({value:()=>({isError:true,content:[{type:'text',text:nativeText}],structuredContent:{error_code:'INVALID_ARGUMENT'}})},r=>{
  assert.equal(r.status,'DATABASE_ERROR_CAPTURED_STOP');assert.equal(r.receipt,null)
  assert.equal(r.errorCapture.toolWrapperCode,'INVALID_ARGUMENT')
  const db=r.errorCapture.records.find(x=>x.type==='HttpException'&&x.origin==='DATABASE_REPORTED_SQLSTATE')
  assert.ok(db);assert.equal(db.reliableCode,'P0001');assert.equal(db.guardName,'EVENT_HOOK_SET_METADATA_OWNER_DRIFT');assert.equal(db.databaseStage,'FROZEN_GUARD')
  assert.ok(r.errorCapture.records.every(x=>x.reliableCode!=='INVALID_ARGUMENT'))
 })
 await both({value:p=>({result:[{fl_s3_result:full(p)}],structuredContent:{error_code:'INVALID_ARGUMENT'}})},r=>{
  assert.equal(r.status,'TOOL_ERROR_DATABASE_SOURCE_UNKNOWN_STOP');assert.equal(r.receipt,null);assert.equal(r.errorCapture.toolWrapperCode,'INVALID_ARGUMENT');assert.ok(r.errorCapture.records.every(x=>x.reliableCode==='UNKNOWN'))
 })
})
