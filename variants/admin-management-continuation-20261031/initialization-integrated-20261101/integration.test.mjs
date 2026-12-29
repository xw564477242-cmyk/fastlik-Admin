// Only new assembly/driver/context/page-gate integration. Native tools are memory stubs.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import vm from 'node:vm'
import {makeSql} from './sql-generator.mjs'
import {entry} from './assemble.mjs'
import {createDriver} from './driver.mjs'
import * as base from './receipt-receiver.mjs'
import {createErrorReceiver,localFailure} from './error-receiver.mjs'
const read=n=>fs.readFileSync(new URL(n,import.meta.url),'utf8'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),input=JSON.parse(read('input.json'))
const contract=JSON.parse(read('ERROR-CONTRACT.json')),api=createErrorReceiver(base,contract)
const full=p=>({continuationId:'FL-S3-HOOK-CONTINUATION-20261101',batchId:'FL-S3-FINANCIAL-FIXTURE-20261101',status:p==='APPLY'?'COMMITTED_FIXTURE_ONLY':'OBSERVED_FIXED_ROWS_ONLY',database:'postgres',sessionUser:'postgres',sourceDataSha256:input.dataSha256,realReceiptProduced:false,counts:{WalletAccount:4,WalletOperation:28,Journal:27,JournalEntry:54,TreasuryPosition:2},allImagesMatch:true,temporaryCatalogGone:true})
const envelope=r=>({content:[{type:'text',text:JSON.stringify({result:'Do not trust <untrusted-data-i> prose\n<untrusted-data-i>\n'+JSON.stringify([{fl_s3_result:r}])+'\n</untrusted-data-i>'})}]})
const zero=()=>{const r=full('READBACK');r.counts=Object.fromEntries(Object.keys(r.counts).map(k=>[k,0]));r.allImagesMatch=false;return r}
const dbError=()=>({isError:true,content:[{type:'text',text:JSON.stringify({error:{name:'HttpException',message:'Failed to run sql query: ERROR:  P0001: EVENT_HOOK_SET_METADATA_OWNER_DRIFT\nCONTEXT:  PL/pgSQL function inline_code_block line 16 at RAISE\n'}})}],structuredContent:{error_code:'INVALID_ARGUMENT'}})
function memory(){
 const root='/memory-integrated',files=new Map(),events=[]
 for(const n of ['input.json','APPLY.sql','READBACK.sql','receipt-receiver.mjs','error-receiver.mjs','ERROR-CONTRACT.json'])files.set(n,read(n))
 const manifest=[...files].map(([n,s])=>hash(s)+'  '+n).join('\n')+'\n';files.set('SHA256SUMS',manifest)
 files.set('OWNER-INTEGRATED-APPROVAL.json',JSON.stringify({explicitOwnerApproval:true,newInitializationAndFixedReadback:true,acceptTemporaryTwoSetAndFivePolicies:true,acceptSynthetic277AndRetention:true,nativeApprovalStillRequired:true,manifestSha256:hash(manifest),batchId:input.batchId,projectId:'vjauheoyeysgezbxhbcc',tenantId:'b9_tenant_A_20261016',environment:'TEST',phases:{APPLY:1,READBACK:1}}))
 let failPersist=false;const key=p=>path.relative(root,p)
 const io={readFileSync(p,enc){const s=files.get(key(p));if(s===undefined)throw Object.assign(new Error('MISSING'),{code:'ENOENT'});return enc?s:Buffer.from(s)},existsSync:p=>files.has(key(p)),writeFileSync(p,s,o){assert.equal(o.flag,'wx');assert.equal(o.mode,0o600);const n=key(p);if(failPersist&&n.endsWith('-BOUNDED-CAPTURE.json'))throw Object.assign(new Error('CANARY_PATH_SECRET'),{code:'ENOSPC'});if(files.has(n))throw Object.assign(new Error('EXISTS'),{code:'EEXIST'});files.set(n,s);events.push(n)}}
 return {driver:createDriver(io,root),files,events,failPersist(){failPersist=true}}
}
async function run(spec={},name='run.exec.js',existing){
 const m=existing??memory(),outputs=[],calls=[],commands=[];let context
 if(spec.failPersist)m.failPersist()
 const tools={exec_command:async({cmd})=>{
  const prefix='/opt/homebrew/bin/node driver.mjs ';assert.ok(cmd.startsWith(prefix));const rest=cmd.slice(prefix.length),[c,p]=rest.split(' ');let arg=rest.slice(c.length+p.length+2);commands.push({c,p})
  if(c==='persist')arg=arg.slice(1,-1).replaceAll("'\\''","'")
  try{let v;if(c==='prepare')v=m.driver.prepare(p);else if(c==='chunk')v=m.driver.chunk(p,Number(arg));else if(c==='mark-sent')v=m.driver.markSent(p);else if(c==='persist')v=m.driver.persist(p,JSON.parse(arg));else if(c==='classify')v=m.driver.classify(p);else if(c==='summary')v=m.driver.summary();else throw Error('UNEXPECTED_COMMAND');return {exit_code:0,output:JSON.stringify(v)}}
  catch(error){return {exit_code:1,output:JSON.stringify(localFailure(error,c,p))}}
 },mcp__codex_apps__supabase_execute_sql({project_id,query}){
  assert.equal(project_id,'vjauheoyeysgezbxhbcc');const p=hash(query)===input.sqlSha256.APPLY?'APPLY':'READBACK';assert.equal(hash(query),input.sqlSha256[p]);calls.push(p)
  if(spec.rejectApply&&p==='APPLY')return Promise.reject(vm.runInContext('new Error("CANARY_REJECT_SECRET")',context))
  const raw=spec.value?spec.value(p):envelope(full(p));return Promise.resolve(vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(raw))+')',context))
 }}
 context=vm.createContext({tools,text:x=>outputs.push(x)})
 const promise=new vm.Script('(async()=>{'+read(name)+'})()').runInContext(context)
 if(spec.expectLocalStop)await assert.rejects(promise,/INTEGRATED_LOCAL_STOP/);else await promise
 assert.equal(m.events.map(n=>m.files.get(n)).join('\n').includes('CANARY_'),false);assert.equal(JSON.stringify(outputs).includes('CANARY_'),false)
 for(const p of ['APPLY','READBACK']){const save=m.events.indexOf('INTEGRATED-'+p+'-BOUNDED-CAPTURE.json'),classification=m.events.indexOf('INTEGRATED-'+p+'-CLASSIFICATION.json');if(classification>=0)assert.ok(save>=0&&save<classification)}
 return {m,outputs,calls,commands}
}
test('J01 exact OID-only SQL overlay preserves every other byte and guards before writes',()=>{
 const sql=makeSql();assert.equal(hash(sql.apply),input.sqlSha256.APPLY);assert.equal(sql.apply,read('APPLY.sql'));assert.equal(sql.guard,read('guard.sql'));assert.equal(sql.readback,read('READBACK.sql'))
 assert.equal(sql.apply.replace("'functionOid',p.oid::bigint,'functionSchema'","'functionOid',p.oid,'functionSchema'"),read('../hook-guard-continuation-20261101/APPLY.sql'))
 assert.ok(sql.apply.indexOf('WATCHER_SHA256_CONFIG_UNAPPROVED_pgrst_drop_watch')<sql.apply.indexOf('GRANT b6_business_owner'))
 assert.ok(sql.apply.indexOf('OLD_ACCOUNT_BALANCE_VERSION_CHANGED')>sql.apply.indexOf('BUSINESS_INSERT_PHASE'))
 for(const p of ['APPLY','READBACK','RUN'])assert.equal(entry(p),read(p.toLowerCase()+'.exec.js'))
 assert.equal(hash(read('error-receiver.mjs')),input.runtimeErrorSourceSha256);assert.equal(hash(read('receipt-receiver.mjs')),input.receiptSourceSha256)
})
test('J02 complete continuous two-call driver keeps page acceptance NOT_VERIFIED',async()=>{
 const r=await run();assert.deepEqual(r.calls,['APPLY','READBACK']);assert.equal(r.outputs.length,1)
 assert.equal(r.outputs[0].status,'INITIALIZATION_AND_FIXED_READBACK_VERIFIED_PAGES_NOT_VERIFIED');assert.equal(r.outputs[0].pageAcceptance,'NOT_RUN_NOT_VERIFIED');assert.equal(r.outputs[0].newPageFlowEligible,true)
 assert.equal(r.commands.filter(x=>x.c==='mark-sent').length,2);assert.equal([...r.m.files.keys()].some(n=>n.startsWith('READONLY-')||n==='APPLY-SEND-ONCE.json'),false)
})
test('J03 DB guard failure retains SQLSTATE/wrapper/public RAISE stop before fixed zero readback',async()=>{
 const r=await run({value:p=>p==='APPLY'?dbError():envelope(zero())});assert.deepEqual(r.calls,['APPLY','READBACK'])
 const summary=r.outputs[0];assert.equal(summary.newPageFlowEligible,false);assert.equal(summary.status,'INITIALIZATION_OR_FIXED_READBACK_UNCONFIRMED_STOP')
 assert.equal(summary.applyErrorCapture.toolWrapperCode,'INVALID_ARGUMENT');const error=summary.applyErrorCapture.records.find(x=>x.guardName==='EVENT_HOOK_SET_METADATA_OWNER_DRIFT')
 assert.equal(error.reliableCode,'P0001');assert.equal(error.publicContext.function,'inline_code_block');assert.equal(error.publicContext.line,16);assert.equal(error.publicContext.operation,'RAISE')
 assert.equal(summary.temporaryCatalogGone,true);assert.ok(Object.values(summary.observedCounts).every(n=>n===0))
})
test('J04 tool/transport uncertainty plus observed full rows never authorizes replay or pages',async()=>{
 const r=await run({rejectApply:true});assert.deepEqual(r.calls,['APPLY','READBACK']);assert.equal(r.outputs[0].newPageFlowEligible,false)
 assert.equal(r.outputs[0].applyErrorCapture.invocationChannel,'PROMISE_REJECTION');assert.equal(r.outputs[0].noReplayPermission,true)
 assert.throws(()=>r.m.driver.prepare('APPLY'));assert.throws(()=>r.m.driver.markSent('APPLY'));assert.throws(()=>r.m.driver.prepare('READBACK'))
})
test('J05 cross-phase APPLY receipt cannot unlock pages even if fixed readback is complete',async()=>{
 const r=await run({value:p=>envelope(full('READBACK'))});assert.deepEqual(r.calls,['APPLY','READBACK']);assert.equal(r.outputs[0].applyStatus,'PHASE_MISMATCH_STOP');assert.equal(r.outputs[0].newPageFlowEligible,false)
})
test('J06 absence of new owner approval/previous apply or safe persistence stops without extra dispatch',async()=>{
 const m=memory();m.files.delete('OWNER-INTEGRATED-APPROVAL.json');assert.throws(()=>m.driver.prepare('APPLY'));assert.equal(m.events.length,0)
 const early=memory();assert.throws(()=>early.driver.prepare('READBACK'));assert.equal(early.events.length,0)
 const r=await run({failPersist:true,expectLocalStop:true});assert.deepEqual(r.calls,['APPLY']);assert.equal(r.commands.some(x=>x.c==='classify'),false);assert.equal(r.commands.some(x=>x.p==='READBACK'),false);assert.equal(r.outputs[0].code,'ENOSPC')
})
test('J07 standalone phase entries share the same new once state and safe error receiver',async()=>{
 const m=memory(),a=await run({},'apply.exec.js',m),b=await run({},'readback.exec.js',m)
 assert.deepEqual(a.calls,['APPLY']);assert.deepEqual(b.calls,['READBACK']);assert.equal(m.driver.summary().pageAcceptance,'NOT_RUN_NOT_VERIFIED')
})
test('J08 public context cannot hold arbitrary source/path/message fields',()=>{
 const e=api.captureNative(dbError(),'APPLY');assert.equal(api.isSafeEvidence(e),true)
 const r=e.errorCapture.records.find(x=>x.publicContext);assert.ok(r);r.publicContext.function='CANARY_PRIVATE_PATH';assert.equal(api.isSafeEvidence(e),false)
})
test('J09 same approved batch enables new read-only page flows only after both phases verify',async()=>{
 const success=await run();assert.equal(success.outputs[0].newPageFlowEligible,true);assert.equal(success.outputs[0].pageAcceptance,'NOT_RUN_NOT_VERIFIED')
 assert.ok(!Object.keys(success.outputs[0]).some(k=>k.includes('Separate')));assert.equal(input.pageGate,'AFTER_BOTH_NEW_PHASES_VERIFIED_CONTINUE_SAME_APPROVED_ADMIN_READONLY_FLOWS');assert.equal(hash(read('error-receiver.mjs')),input.runtimeErrorSourceSha256)
 const failure=await run({value:p=>{const r=zero();r.status=p==='APPLY'?'COMMITTED_FIXTURE_ONLY':'OBSERVED_FIXED_ROWS_ONLY';return envelope(r)}});assert.equal(failure.outputs[0].newPageFlowEligible,false)
})
test('J10 non-guard DB SQLSTATE keeps only safe inline RAISE context; unknown/tool/conflict does not',async()=>{
 const message='Failed to run sql query: ERROR:  42501: permission denied\nCONTEXT:  PL/pgSQL function inline_code_block line 42 at RAISE\n'
 const error={isError:true,content:[{type:'text',text:JSON.stringify({error:{name:'HttpException',message}})}],structuredContent:{error_code:'INVALID_ARGUMENT'}}
 const result=await run({value:p=>p==='APPLY'?error:envelope(zero())}),record=result.outputs[0].applyErrorCapture.records.find(r=>r.reliableCode==='42501')
 assert.ok(record);assert.equal(record.guardName,null);assert.equal(record.publicContext.function,'inline_code_block');assert.equal(record.publicContext.line,42);assert.equal(record.databaseStage,'INLINE_BLOCK_RAISE');assert.equal(result.outputs[0].newPageFlowEligible,false)
 const conflict=api.captureNative({error:{source:'database',sqlstate:'23505',message}},'APPLY');assert.ok(conflict.errorCapture.records.every(r=>r.publicContext===null&&r.databaseStage==='UNKNOWN'))
 const rejected=api.captureInvocationFailure(new Error(message),'APPLY','PROMISE_REJECTION');assert.ok(rejected.errorCapture.records.every(r=>r.publicContext===null&&r.databaseStage==='UNKNOWN'))
})
test('J11 explicit database source preserves previously unlisted 22023/42704 and safe stop context',async()=>{
 const variants=[
  {code:'22023',error:{message:'Failed to run sql query: ERROR:  22023: invalid parameter\nCONTEXT:  PL/pgSQL function inline_code_block line 63 at RAISE\n'}},
  {code:'42704',error:{source:'postgresql',code:'42704',message:'missing object\nCONTEXT:  PL/pgSQL function inline_code_block line 63 at RAISE\n'}},
 ]
 for(const v of variants){const r=await run({value:p=>p==='APPLY'?{error:v.error}:envelope(zero())});const found=r.outputs[0].applyErrorCapture.records.find(x=>x.reliableCode===v.code);assert.ok(found);assert.equal(found.origin,'DATABASE_REPORTED_SQLSTATE');assert.equal(found.sqlstateCategory,'UNKNOWN_CATEGORY');assert.equal(found.publicContext.line,63);assert.equal(found.databaseStage,'INLINE_BLOCK_RAISE');assert.equal(r.outputs[0].newPageFlowEligible,false)}
})
test('J12 five-character code without database source remains unknown, not a DB error',async()=>{
 const r=await run({value:p=>p==='APPLY'?{error:{code:'22023',message:'unconfirmed error\nCONTEXT: PL/pgSQL function inline_code_block line 63 at RAISE\n'}}:envelope(zero())})
 assert.equal(r.outputs[0].applyStatus,'TOOL_ERROR_DATABASE_SOURCE_UNKNOWN_STOP');assert.ok(r.outputs[0].applyErrorCapture.records.every(x=>x.reliableCode==='UNKNOWN'&&x.sqlstateCategory==='NOT_DB_REPORTED'&&x.publicContext===null));assert.equal(r.outputs[0].newPageFlowEligible,false)
})
test('J13 normal tool wrapper enum/numeric codes retained separately; untrusted code omitted',async()=>{
 for(const [code,expected] of [['UNAVAILABLE','UNAVAILABLE'],[503,503],['Bearer CANARY_TOOL_TOKEN','UNKNOWN']]){
  const r=await run({value:p=>p==='APPLY'?{structuredContent:{error_code:code}}:envelope(zero())});assert.equal(r.outputs[0].applyErrorCapture.toolWrapperCode,expected);assert.equal(r.outputs[0].applyStatus,'TOOL_ERROR_DATABASE_SOURCE_UNKNOWN_STOP');assert.ok(r.outputs[0].applyErrorCapture.records.every(x=>x.origin!=='DATABASE_REPORTED_SQLSTATE'));assert.equal(r.outputs[0].newPageFlowEligible,false)
 }
})
