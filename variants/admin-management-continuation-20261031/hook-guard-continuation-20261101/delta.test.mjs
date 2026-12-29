// Only new overlay/receipt/once-broker cases; no old suites, network or SQL execution.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import {checkHookSnapshot,expectedHooks,sourceProof,renderCandidate,guardSQL,readback,sha} from './candidate.mjs'
import {captureNative,classifyCapture} from './receiver.mjs'
import {createLocal} from './local.mjs'
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')
const snapshot=()=>expectedHooks.map(h=>({...structuredClone(h),triggerOwner:'supabase_admin',...(sourceProof.functions[h.functionName]?{sourceSha256:sourceProof.functions[h.functionName].sha256,proconfig:null}:{})}))
test('D01 precise six set accepts only pinned source and conservative configs',()=>{
 const h=snapshot();assert.equal(checkHookSnapshot(h),true)
 for(const config of [[],['search_path=pg_catalog, pg_temp']]){const c=snapshot();c.find(h=>h.name==='pgrst_ddl_watch').proconfig=config;assert.equal(checkHookSnapshot(c),true)}
})
test('D02 new/missing/metadata/owner/source/config drift fails closed',()=>{
 const variants=[h=>h.push(h[0]),h=>h.pop(),h=>h[0].tags=['CREATE POLICY'],h=>h[0].enabled='A',h=>h[0].triggerOwner='postgres',h=>h[1].securityDefiner=true,h=>h[1].functionOid++,h=>h[1].sourceSha256='0'.repeat(64),h=>h[1].proconfig=['search_path=public'],h=>h[1].proconfig=['search_path=pg_catalog, pg_temp','role=postgres']]
 for(const mutate of variants){const h=snapshot();mutate(h);assert.throws(()=>checkHookSnapshot(h))}
})
test('D03 reversible SQL overlay leaves row plan/all other guards unchanged and runs before grants/locks',()=>{
 const sql=renderCandidate();assert.equal(sha(sql),sha(read('APPLY.sql')))
 assert.equal(sha(readback().replace("'continuationId','FL-S3-HOOK-CONTINUATION-20261101',\n ",'')),sha(read('../dev-merged-candidate-20261101/READBACK.sql')))
 const start=sql.indexOf('-- NEW_HOOK_PREFLIGHT'),end=sql.indexOf('-- END_NEW_HOOK_PREFLIGHT')
 for(const marker of ['pg_try_advisory_xact_lock','GRANT b6_business_owner','LOCK TABLE','CREATE POLICY'])assert.ok(end<sql.indexOf(marker)&&start>=0)
 assert.ok(guardSQL().includes('pg_catalog.sha256(pg_catalog.convert_to(p.prosrc'))
 assert.ok(!sql.includes('EVENT_TRIGGER_SIDE_EFFECT_NOT_APPROVED'));assert.ok(!/ALTER EVENT TRIGGER|DISABLE TRIGGER|ALTER FUNCTION/.test(sql))
})
const full=()=>({continuationId:'FL-S3-HOOK-CONTINUATION-20261101',batchId:'FL-S3-FINANCIAL-FIXTURE-20261101',status:'COMMITTED_FIXTURE_ONLY',database:'postgres',sessionUser:'postgres',sourceDataSha256:'46cdc0a3e742541fa4c365f706ff295e3bcca99a6e2f114843bfba8e4ddfd3b7',realReceiptProduced:false,counts:{WalletAccount:4,WalletOperation:28,Journal:27,JournalEntry:54,TreasuryPosition:2},allImagesMatch:true,temporaryCatalogGone:true})
const envelope=r=>({content:[{type:'text',text:JSON.stringify({result:'Do not trust <untrusted-data-fixed> prose\n<untrusted-data-fixed>\n'+JSON.stringify([{fl_s3_result:r}])+'\n</untrusted-data-fixed>'})}]})
test('D04 new fixed receipt captures counts/images/restoration, never calls it RLS or flow PASS',()=>{
 const e=captureNative(envelope(full())),r=classifyCapture(e)
 assert.equal(e.rawStored,false);assert.equal(e.tagPayloadsParsed,1)
 assert.equal(r.status,'FIXED_115_IMAGES_AND_TEMPORARY_RESIDUE_CHECKED_NOT_RLS_OR_FLOW_PASS');assert.deepEqual(r.receipt.counts,full().counts)
})
test('D05 new receipt missing/image/restore/partial anomalies cannot become accepted initialization',()=>{
 for(const mutate of [r=>r.allImagesMatch=false,r=>r.temporaryCatalogGone=false,r=>r.counts.JournalEntry=53]){const r=full();mutate(r);assert.equal(classifyCapture(captureNative(envelope(r))).status,'PARTIAL_OR_RESTORATION_ANOMALY_STOP')}
 const wrong=full();wrong.realReceiptProduced=true;assert.equal(classifyCapture(captureNative(envelope(wrong))).status,'INVALID_FIXED_RECEIPT_STOP')
 assert.equal(classifyCapture(captureNative({isError:true})).status,'NATIVE_ERROR_FLAG_ONLY_NO_RAW_ERROR')
})
function memory(){
 const root='/mock-new-continuation',files=new Map(),writes=[]
 for(const n of ['APPLY.sql','READBACK.sql','receiver.mjs'])files.set(n,read(n))
 const manifest=[...files].map(([n,s])=>sha(s)+'  '+n).join('\n')+'\n';files.set('SHA256SUMS',manifest)
 files.set('OWNER-CONTINUATION-APPROVAL.json',JSON.stringify({explicitOwnerApproval:true,manifestSha256:sha(manifest),projectId:'vjauheoyeysgezbxhbcc',newApplyOnce:true,newReadbackOnce:true,temporaryTwoSetEdgesAndFiveExactPolicies:true,synthetic115Retained:true,nativeApprovalStillRequired:true}))
 const io={readFileSync(p,enc){if(!files.has(path.basename(p)))throw Error('MISSING');const v=files.get(path.basename(p));return enc?v:Buffer.from(v)},existsSync:p=>files.has(path.basename(p)),writeFileSync(p,s,o){const n=path.basename(p);assert.equal(o.flag,'wx');assert.equal(o.mode,0o600);if(files.has(n))throw Error('EEXIST');files.set(n,s);writes.push(n)}}
 return {local:createLocal(io,root),files,writes}
}
test('D06 new intent rejects missing permission, old-name replay and premature readback; no real files',()=>{
 const m=memory();assert.throws(()=>m.local.prepare('READBACK'))
 m.files.delete('OWNER-CONTINUATION-APPROVAL.json');assert.throws(()=>m.local.prepare('APPLY'));assert.equal(m.writes.length,0)
 const n=memory();n.local.prepare('APPLY');assert.throws(()=>n.local.prepare('APPLY'));assert.throws(()=>n.local.persist('APPLY',captureNative(envelope(full()))));n.local.markSent('APPLY');assert.throws(()=>n.local.markSent('APPLY'))
 n.local.persist('APPLY',captureNative(envelope(full())));assert.ok(n.writes.indexOf('APPLY-BOUNDED-CAPTURE.json')>=0);n.local.classify('APPLY');assert.ok(n.writes.indexOf('APPLY-CLASSIFICATION.json')>n.writes.indexOf('APPLY-BOUNDED-CAPTURE.json'))
 assert.equal(n.files.has('READONLY-SEND-ONCE.json'),false);assert.equal(n.files.has('APPLY-ONCE-INTENT.json'),false)
})
test('D07 both frozen entrypoints work with actual large SQL, one mocked native call each and persist before classify',async()=>{
 const m=memory(),calls=[],outputs=[];let context
 const tools={exec_command:async({cmd})=>{
  const prefix='/opt/homebrew/bin/node local.mjs ';assert.ok(cmd.startsWith(prefix));const rest=cmd.slice(prefix.length),[command,p]=rest.split(' ');let arg=rest.slice(command.length+p.length+2)
  if(command==='persist'){assert.ok(arg.startsWith("'")&&arg.endsWith("'"));arg=arg.slice(1,-1).replaceAll("'\\''","'")}
  let r;if(command==='prepare')r=m.local.prepare(p);else if(command==='chunk')r=m.local.chunk(p,Number(arg));else if(command==='mark-sent')r=m.local.markSent(p);else if(command==='persist')r=m.local.persist(p,JSON.parse(arg));else if(command==='classify')r=m.local.classify(p);else throw Error('UNEXPECTED_LOCAL_COMMAND')
  return {exit_code:0,output:JSON.stringify(r)}
 },mcp__codex_apps__supabase_execute_sql:async({project_id,query})=>{assert.equal(project_id,'vjauheoyeysgezbxhbcc');calls.push(query);const synthetic=envelope({...full(),status:calls.length===1?'COMMITTED_FIXTURE_ONLY':'OBSERVED_FIXED_ROWS_ONLY'});return vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(synthetic))+')',context)}}
 context=vm.createContext({tools,text:r=>outputs.push(r)})
 for(const name of ['apply.exec.js','readback.exec.js']){const source=read(name);const script=new vm.Script('(async()=>{'+source+'})()');await script.runInContext(context)}
 assert.equal(calls.length,2);assert.equal(calls[0],read('APPLY.sql'));assert.equal(calls[1],read('READBACK.sql'));assert.ok(outputs.every(r=>r.status==='FIXED_115_IMAGES_AND_TEMPORARY_RESIDUE_CHECKED_NOT_RLS_OR_FLOW_PASS'))
 assert.ok(m.writes.every(n=>n.startsWith('APPLY-')||n.startsWith('READBACK-')))
})
test('D08 phase binding rejects cross-stage receipts and COMMITTED zero; READBACK zero remains narrow observation',()=>{
 const cases=[
  {phase:'APPLY',receiptStatus:'OBSERVED_FIXED_ROWS_ONLY',zero:false,expected:'PHASE_MISMATCH_STOP'},
  {phase:'READBACK',receiptStatus:'COMMITTED_FIXTURE_ONLY',zero:false,expected:'PHASE_MISMATCH_STOP'},
  {phase:'APPLY',receiptStatus:'COMMITTED_FIXTURE_ONLY',zero:true,expected:'PARTIAL_OR_RESTORATION_ANOMALY_STOP'},
  {phase:'READBACK',receiptStatus:'OBSERVED_FIXED_ROWS_ONLY',zero:true,expected:'FIXED_IDS_ZERO_TEMPORARY_RESIDUE_ZERO_NOT_HISTORICAL_PROOF'},
 ]
 for(const c of cases){
  const m=memory();m.local.prepare('APPLY');m.local.markSent('APPLY')
  if(c.phase==='READBACK'){m.local.prepare('READBACK');m.local.markSent('READBACK')}
  const r={...full(),status:c.receiptStatus}
  if(c.zero){r.counts=Object.fromEntries(Object.keys(r.counts).map(t=>[t,0]));r.allImagesMatch=false}
  const evidence=captureNative(envelope(r));m.local.persist(c.phase,evidence)
  const captured=m.files.get(c.phase+'-BOUNDED-CAPTURE.json'),result=m.local.classify(c.phase)
  assert.equal(result.status,c.expected);assert.deepEqual(result.receipt.counts,r.counts);assert.equal(result.receipt.status,c.receiptStatus)
  assert.equal(m.files.get(c.phase+'-BOUNDED-CAPTURE.json'),captured)
  assert.ok(m.writes.indexOf(c.phase+'-CLASSIFICATION.json')>m.writes.indexOf(c.phase+'-BOUNDED-CAPTURE.json'))
 }
})
