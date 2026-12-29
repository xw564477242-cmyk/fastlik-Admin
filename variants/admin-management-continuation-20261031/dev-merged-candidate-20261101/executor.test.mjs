import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import Module, { createRequire } from 'node:module'
import * as planModule from './plan.mjs'
import * as sqlModule from './sql-render.mjs'
const { root, inputs, data, hash, makePlan, assertApproval, simulateBatch }=planModule
const require=createRequire(path.resolve(root,'../followup-source/package.json'))
const ts=require('typescript')
// Test actual driver logic, substituting only filesystem and native executor in memory.
// No test creates the production run-intent, opens sockets or executes any SQL.
globalThis.fetch=()=>{throw Error('NETWORK_FORBIDDEN')}
function harness(tamperName=null) {
 const storage=new Map(), writes=[]
 const names=['inputs.json','plan.mjs','sql-render.mjs','driver.mjs','bridge.mjs','APPLY.sql','READBACK.sql','PLAN.json']
 const sealBytes=Buffer.from(JSON.stringify({files:Object.fromEntries(names.map(name=>[name,hash(fs.readFileSync(path.join(root,name)))])),inherited:Object.fromEntries(['data.json','validate.mjs'].map(name=>[name,hash(fs.readFileSync(path.resolve(root,'../offline-data-20261101',name)))]))}))
 const fakeFs={
  readFileSync(file, encoding) {
   if(file instanceof URL)file=String(file.pathname)
   let bytes=storage.has(file)?Buffer.from(storage.get(file)):path.basename(file)==='SEAL.json'?sealBytes:fs.readFileSync(file)
   if(tamperName && path.basename(file)===tamperName)bytes=Buffer.concat([bytes,Buffer.from('changed')])
   return encoding ? bytes.toString(encoding):bytes
  },
  writeFileSync(file,content,options) {
   assert.equal(options.flag,'wx'); assert.equal(options.mode,0o600)
   if(storage.has(file))throw Object.assign(Error('exists'),{code:'EEXIST'})
   storage.set(file,content);writes.push(path.basename(file))
  },
  existsSync:file=>storage.has(file),
 }
 const source=fs.readFileSync(path.join(root,'driver.mjs'),'utf8').replaceAll('import.meta.url',JSON.stringify(new URL('./driver.mjs',import.meta.url).href))
 const mod=new Module(path.join(root,'driver.mjs'))
 mod.require=key=>key==='node:fs'?fakeFs:key==='./plan.mjs'?planModule:key==='./sql-render.mjs'?sqlModule:require(key)
 mod._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,path.join(root,'driver.mjs'))
 const approval={batchId:inputs.batchId,projectId:inputs.target.projectId,sealSha256:hash(sealBytes),explicitOwnerApproval:true,nativePlatformApprovalStillRequired:true,acceptTemporarySetAndFiveInsertPolicies:true,acceptSyntheticFinancialStateAndAggregateChange:true,acceptRetainFinancialRowsAfterCommit:true,acceptReceiptNotProduced:true,allowOneUnknownReadback:true}
 return {driver:mod.exports,approval,storage,writes,fakeFs}
}
const receipt=status=>({fl_s3_result:{batchId:inputs.batchId,status,database:'postgres',sessionUser:'postgres',sourceDataSha256:inputs.dataSha256,realReceiptProduced:false,counts:makePlan().counts,allImagesMatch:true,temporaryCatalogGone:true}})
const baseline=()=>({projectId:inputs.target.projectId,database:'postgres',schema:'public',actor:'postgres',environment:'TEST',parentMatches:true,forceRls:true,userTriggers:false,eventTriggers:false,policyDrift:false,idCollision:false,sysKeyCollision:false,positionKeyCollision:false,tempMember:false,tempPolicies:0,rows:{},oldBalances:{old_customer_usd:{posted:'42',pending:'3',version:7}},runtimeMa:{oid:20357,readOnly:true}})

test('E01 fixed initializer projection: 115 IDs/explicit fields, no Audit/WalletTransaction/Card/Fee writes, no receipt import',()=>{
 const p=makePlan()
 assert.deepEqual(p.counts,{WalletAccount:4,WalletOperation:28,Journal:27,JournalEntry:54,TreasuryPosition:2})
 for(const name of p.order) {
  assert.equal(new Set(p.rows[name].map(x=>x.id)).size,p.counts[name])
  for(const row of p.rows[name])assert.deepEqual(Object.keys(row),p.fields[name])
 }
 assert.equal(p.realReceiptProduced,false);assert.equal(p.newAuditLog+p.newWalletTransaction+p.newFeeAssessment+p.newCard,0)
 assert.equal(p.oldRowsUpdated,0);assert.match(p.summaryEffect,/277\.00/)
 assert.ok(p.rows.WalletAccount.every(r=>r.version===0))
 assert.equal(data.accounts[0].version,undefined) // original fixture is unchanged.
})

test('E02 actual SQL renders 5 INSERT-only exact-image policies, grantor restoration, no target SELECT/RETURNING under writer',()=>{
 const sql=sqlModule.renderApply()
 assert.equal((sql.match(/\n INSERT INTO public\./g)??[]).length,5)
 assert.equal((sql.match(/CREATE POLICY /g)??[]).length,5)
 assert.equal((sql.match(/DROP POLICY /g)??[]).length,5)
 assert.equal((sql.match(/WITH CHECK /g)??[]).length,5)
 assert.doesNotMatch(sql,/\n\s*(UPDATE|DELETE|TRUNCATE|ALTER TABLE|CREATE ROLE|DROP TABLE)\b/)
 assert.doesNotMatch(sql,/\bON CONFLICT\b|\bRETURNING\b|FOR ALL\b/)
 const phase=sql.indexOf('-- BUSINESS_INSERT_PHASE')
 const writer=sql.slice(phase,sql.indexOf("EXECUTE 'RESET ROLE'",phase))
 assert.doesNotMatch(writer,/\bFROM public\./)
 assert.match(writer,/jsonb_populate_recordset\(NULL::public\./)
 assert.match(sql,/WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres/)
 assert.match(sql,/REVOKE b7_business_owner_20261016 FROM postgres GRANTED BY postgres RESTRICT/)
 assert.match(sql,/CATALOG_ROLE_ACL_POLICY_RESTORATION_FAILED/)
 assert.match(sql,/TRIGGER_RULE_EXPRESSION_INDEX_NOT_APPROVED/)
 assert.match(sql,/OLD_ACCOUNT_BALANCE_VERSION_CHANGED/)
 assert.match(sql,/server_version_num/)
 assert.match(sql,/REQUIRED_PARENT_FOREIGN_KEY_MISSING/)
 assert.match(sql,/CUSTOM_INDEX_METHOD_NOT_APPROVED/)
 assert.match(sql,/session_replication_role/)
})

test('E03 no approval/missing explicit side-effect acceptance refuses before native call or intent',async()=>{
 const h=harness();let calls=0
 for(const key of ['explicitOwnerApproval','acceptTemporarySetAndFiveInsertPolicies','acceptSyntheticFinancialStateAndAggregateChange','acceptRetainFinancialRowsAfterCommit','acceptReceiptNotProduced','nativePlatformApprovalStillRequired']) {
  await assert.rejects(h.driver.applyOnce({...h.approval,[key]:false},async()=>{calls++}),/OWNER_APPROVAL_REQUIRED/)
 }
 assert.throws(()=>assertApproval({...h.approval,projectId:'other'},h.approval.sealSha256),/OWNER_APPROVAL_REQUIRED/)
 assert.equal(calls,0);assert.equal(h.writes.length,0)
})

test('E04 actual driver emits fixed native invocation once, accepts matching receipt, refuses replay',async()=>{
 const h=harness();let calls=0
 const native=async args=>{calls++;assert.equal(args.project_id,'vjauheoyeysgezbxhbcc');assert.equal(args.query,fs.readFileSync(path.join(root,'APPLY.sql'),'utf8'));return receipt('COMMITTED_FIXTURE_ONLY')}
 assert.equal((await h.driver.applyOnce(h.approval,native)).status,'COMMIT_CONFIRMED')
 await assert.rejects(h.driver.applyOnce(h.approval,native),e=>e.code==='EEXIST')
 assert.equal(calls,1);assert.deepEqual(h.writes,['APPLY-ONCE-INTENT.json','COMMIT-CONFIRMED.json'])
})

test('E05 native error or unknown COMMIT stops once, preserves intent, no retry/fallback/compensation',async()=>{
 const h=harness();let calls=0
 const native=async()=>{calls++;throw Error('mock transport loss')}
 await assert.rejects(h.driver.applyOnce(h.approval,native),/STOP_COMMIT_UNKNOWN_NO_REPLAY/)
 await assert.rejects(h.driver.applyOnce(h.approval,native),e=>e.code==='EEXIST')
 assert.equal(calls,1);assert.deepEqual(h.writes,['APPLY-ONCE-INTENT.json','STOP-UNKNOWN.json'])
})

test('E06 malformed/native missing/changed-count receipt never becomes confirmed COMMIT',async()=>{
 for(const value of [{isError:true},{content:[]},{fl_s3_result:{...receipt('COMMITTED_FIXTURE_ONLY').fl_s3_result,counts:{WalletAccount:3}}}]) {
  const h=harness()
  await assert.rejects(h.driver.applyOnce(h.approval,async()=>value),/STOP_COMMIT_UNKNOWN_NO_REPLAY/)
  assert.ok(!h.writes.includes('COMMIT-CONFIRMED.json'))
 }
})

test('E07 unknown one-shot readback is SELECT only, original scope; observation never authorizes replay',async()=>{
 const h=harness();let calls=0
 await assert.rejects(h.driver.applyOnce(h.approval,async()=>{throw Error('lost')}),/STOP_COMMIT_UNKNOWN/)
 const native=async args=>{calls++;assert.equal(args.project_id,inputs.target.projectId);assert.ok(args.query.startsWith('SELECT '));assert.doesNotMatch(args.query,/\b(INSERT|UPDATE|DELETE|GRANT|REVOKE)\b/);return receipt('OBSERVED_FIXED_ROWS_ONLY')}
 assert.equal((await h.driver.unknownReadbackOnce(h.approval,native)).status,'OBSERVED_ALL_FIXED_ROWS_NOT_REPLAY_PERMISSION')
 await assert.rejects(h.driver.unknownReadbackOnce(h.approval,native),e=>e.code==='EEXIST')
 await assert.rejects(h.driver.applyOnce(h.approval,native),e=>e.code==='EEXIST')
 assert.equal(calls,1)
})

test('E08 each newly modeled table failure restores entire simulated state including old balances/roles',()=>{
 for(const table of makePlan().order) {
  const state=baseline(),before=structuredClone(state)
  const result=simulateBatch(state,{failAfterTable:table})
  assert.equal(result.status,'SIMULATED_ROLLBACK');assert.deepEqual(result.state,before);assert.deepEqual(state,before)
 }
})

test('E09 precondition scope/parent/RLS/trigger/policy/unique collision failures cannot partially initialize',()=>{
 for(const patch of [{projectId:'other'},{actor:'ma20357'},{environment:'PRODUCTION'},{parentMatches:false},{forceRls:false},{userTriggers:true},{eventTriggers:true},{policyDrift:true},{sysKeyCollision:true},{positionKeyCollision:true},{idCollision:true}]) {
  const state={...baseline(),...patch},before=structuredClone(state)
  const result=simulateBatch(state);assert.equal(result.status,'SIMULATED_ROLLBACK');assert.deepEqual(result.state,before)
 }
})

test('E10 post-COMMIT retention is explicit, simulated success changes only new objects; modified sealed file refuses call',async()=>{
 const before=baseline(),result=simulateBatch(before)
 assert.equal(result.status,'SIMULATED_COMMIT')
 assert.deepEqual(result.state.oldBalances,before.oldBalances);assert.deepEqual(result.state.runtimeMa,before.runtimeMa)
 assert.equal(result.state.tempMember,false);assert.equal(result.state.tempPolicies,0)
 assert.match(makePlan().retention,/RETAIN_ALL_115/)
 const h=harness('APPLY.sql');let calls=0
 await assert.rejects(h.driver.applyOnce(h.approval,async()=>{calls++}),/SEALED_PACKAGE_CHANGED/)
 assert.equal(calls,0);assert.equal(h.writes.length,0)
})
test('E11 inherited data/validator dependency drift refuses before native dispatch or intent',async()=>{
 for(const name of ['data.json','validate.mjs']) {
  const h=harness(name);let calls=0
  await assert.rejects(h.driver.applyOnce(h.approval,async()=>{calls++}),/INHERITED_INPUT_CHANGED/)
  assert.equal(calls,0);assert.equal(h.writes.length,0)
 }
})

function bridgeHarness() {
 const h=harness()
 const source=fs.readFileSync(path.join(root,'bridge.mjs'),'utf8').replaceAll('import.meta.url',JSON.stringify(new URL('./bridge.mjs',import.meta.url).href))
 const mod=new Module(path.join(root,'bridge.mjs'))
 mod.require=key=>key==='node:fs'?h.fakeFs:key==='./plan.mjs'?planModule:key==='./driver.mjs'?h.driver:require(key)
 mod._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,path.join(root,'bridge.mjs'))
 h.storage.set(path.join(root,'OWNER-APPROVAL.json'),JSON.stringify(h.approval))
 return {...h,bridge:mod.exports}
}
test('B01 actual local/native bridge prepares once and reassembles fixed SQL without tools or hand-copy',()=>{
 const h=bridgeHarness(),meta=h.bridge.prepare('apply')
 const parts=Array.from({length:meta.chunks},(_,i)=>h.bridge.chunk('apply',i))
 assert.ok(parts.every((p,i)=>p.index===i && p.mode==='apply' && p.part.length<=12000))
 const sql=parts.map(p=>p.part).join('')
 assert.equal(sql.length,meta.length);assert.equal(hash(sql),meta.sqlSha256)
 assert.equal(sql,fs.readFileSync(path.join(root,'APPLY.sql'),'utf8'));assert.equal(meta.projectId,inputs.target.projectId)
 assert.throws(()=>h.bridge.prepare('apply'),e=>e.code==='EEXIST')
 assert.ok(!h.writes.includes('NATIVE-SEND-ONCE.json'))
})
test('B02 send marker is exclusive; matching native receipt archives confirmation; second finish refused',()=>{
 const h=bridgeHarness();h.bridge.prepare('apply')
 assert.equal(h.bridge.markSent('apply').status,'ONE_NATIVE_DISPATCH_INTENT')
 assert.throws(()=>h.bridge.markSent('apply'),e=>e.code==='EEXIST')
 assert.throws(()=>h.bridge.chunk('apply',0),/CHUNK_OR_PHASE_REFUSED/)
 assert.equal(h.bridge.finish('apply',receipt('COMMITTED_FIXTURE_ONLY')).status,'COMMIT_CONFIRMED_FIXTURE_ONLY')
 assert.ok(h.writes.includes('COMMIT-CONFIRMED.json'))
 assert.throws(()=>h.bridge.finish('apply',{isError:true}),/RESULT_PHASE_REFUSED/)
})
test('B03 unknown bridge outcome allows only approved one-shot fixed readback, never reapply',()=>{
 const h=bridgeHarness();h.bridge.prepare('apply');h.bridge.markSent('apply')
 assert.equal(h.bridge.finish('apply',{isError:true}).status,'STOP_COMMIT_UNKNOWN_NO_REPLAY')
 const meta=h.bridge.prepare('readback')
 const query=Array.from({length:meta.chunks},(_,i)=>h.bridge.chunk('readback',i).part).join('')
 assert.ok(query.startsWith('SELECT '));assert.doesNotMatch(query,/\b(INSERT|UPDATE|DELETE|GRANT|REVOKE)\b/)
 h.bridge.markSent('readback')
 assert.equal(h.bridge.finish('readback',receipt('OBSERVED_FIXED_ROWS_ONLY')).status,'OBSERVED_ALL_FIXED_ROWS_NOT_REPLAY_PERMISSION')
 assert.throws(()=>h.bridge.prepare('readback'),e=>e.code==='EEXIST')
 assert.throws(()=>h.bridge.prepare('apply'),e=>e.code==='EEXIST')
})
test('B04 frozen V8 payload crosses local chunk bridge and one mocked native tool; rejection stops without fallback',async()=>{
 const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor
 const script=fs.readFileSync(path.join(root,'native-call.exec.js'),'utf8')
 for(const outcome of ['success','throw','nativeError']) {
  const h=bridgeHarness();let nativeCalls=0;const outputs=[]
  const tools={
   exec_command:async args=>{
    assert.ok(!args.cmd.includes('MOCK_ERROR_MUST_NOT_REACH_LOCAL_ARGS'))
    assert.equal(args.workdir,root.replace(/\/$/,''))
    const m=args.cmd.match(/^\/opt\/homebrew\/bin\/node bridge\.mjs (prepare|chunk|mark-sent|finish) (apply|readback)(?: (.*))?$/)
    assert.ok(m);const [,action,mode,arg]=m
    const result=action==='prepare'?h.bridge.prepare(mode):action==='chunk'?h.bridge.chunk(mode,Number(arg)):action==='mark-sent'?h.bridge.markSent(mode):h.bridge.finish(mode,JSON.parse(arg.slice(1,-1).replaceAll("'\\''","'")))
    return {exit_code:0,output:JSON.stringify(result)}
   },
   mcp__codex_apps__supabase_execute_sql:async args=>{
    nativeCalls++;assert.equal(args.project_id,inputs.target.projectId);assert.equal(args.query,sqlModule.renderApply())
    if(outcome==='throw')throw Error('mock native safety refusal')
    if(outcome==='nativeError')return {isError:true,content:[{type:'text',text:'MOCK_ERROR_MUST_NOT_REACH_LOCAL_ARGS'}]}
    const result=receipt('COMMITTED_FIXTURE_ONLY');result.fl_s3_result.unknownPrivate='MOCK_ERROR_MUST_NOT_REACH_LOCAL_ARGS'
    return {content:[{type:'text',text:JSON.stringify({result:'<untrusted-data-offline>\n'+JSON.stringify([result])+'\n</untrusted-data-offline>'})}]}
   },
  }
  await new AsyncFunction('tools','text','load',script)(tools,value=>outputs.push(value),()=>undefined)
  assert.equal(nativeCalls,1)
  assert.equal(outputs[0].status,outcome==='success'?'COMMIT_CONFIRMED_FIXTURE_ONLY':'STOP_COMMIT_UNKNOWN_NO_REPLAY')
  assert.ok(!h.writes.includes('READBACK-ONCE-INTENT.json'))
 }
})
