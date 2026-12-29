// Only this new diagnostic projection/receiver. All native invocations are memory stubs.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import vm from 'node:vm'
import {createDiagnosticBase} from './diagnostic-base.mjs'
import {createLocal} from './local.mjs'
const read=n=>fs.readFileSync(new URL(n,import.meta.url),'utf8'),expected=JSON.parse(read('EXPECTED.json'))
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const base=createDiagnosticBase(expected),canon=v=>JSON.stringify(v),eq=(a,b)=>canon(a)===canon(b),type=v=>v===undefined?'MISSING':v===null?'null':Array.isArray(v)?'array':typeof v
function packet(change=()=>{}){
 const actual=expected.rows.map(r=>({...structuredClone(r),functionOid:String(r.functionOid)})),owners=actual.map(()=>expected.eventOwner)
 change(actual,owners)
 const items=actual.map((a,n)=>{const e=expected.rows.find(r=>r.name===a.name)??null,normalized={...a,functionOid:Number(a.functionOid)};return {name:a.name,presence:e?'BOTH':'ACTUAL_ONLY',actualRaw:a,actualNormalized:normalized,expected:e,rawMatches:eq(a,e),normalizedMatches:eq(normalized,e),eventOwner:{actual:owners[n],expected:expected.eventOwner,actualType:'string',expectedType:'string',matches:owners[n]===expected.eventOwner},fields:expected.fields.map(k=>({field:k,actual:a[k]??null,normalized:normalized[k]??null,expected:e?.[k]??null,actualType:type(a[k]),normalizedType:type(normalized[k]),expectedType:type(e?.[k]),equalRaw:eq(a[k],e?.[k]),equalNormalized:eq(normalized[k],e?.[k])}))}})
 return {kind:expected.kind,status:'OBSERVED_FIXED_ROWS_ONLY',expectedProjectId:'vjauheoyeysgezbxhbcc',database:'postgres',sessionUser:'postgres',currentUser:'postgres',sessionOid:16388,currentOid:16388,serverVersion:'17.11',expectedCount:6,actualCount:items.length,totalItems:items.length,truncated:false,missingHooks:[],extraHooks:items.filter(i=>!i.expected).map(i=>i.name),items}
}
const classify=p=>base.classifyCapture(base.captureNative({result:[{fl_hook_compare:p}]}))
test('Q01 all six only OID raw string vs expected number: full values/types retained',()=>{
 const r=classify(packet());assert.equal(r.status,'ONLY_OID_JSON_REPRESENTATION_DIFFERENCE');assert.equal(r.patchAllowed,true)
 assert.equal(r.receipt.items.length,6);assert.ok(r.receipt.items.every(i=>i.fields.length===11&&i.fields.filter(f=>!f.equalRaw).length===1&&i.normalizedMatches&&i.eventOwner.matches))
})
test('Q02 actual metadata or hook set drift cannot be hidden by OID conversion',()=>{
 for(const p of [packet(a=>a[0].functionOwner='postgres'),packet(a=>a[1].tags=['CREATE POLICY']),packet(a=>a[0].name='unexpected_hook')]){const r=classify(p);assert.equal(r.patchAllowed??false,false);assert.ok(r.status.endsWith('STOP'))}
})
test('Q03 evtowner and actor/PG context each gate patch permission',()=>{
 const o=classify(packet((a,owners)=>owners[0]='postgres'));assert.equal(o.ownerDrift,true);assert.equal(o.patchAllowed,false)
 for(const [k,v] of [['currentOid',10],['sessionUser','supabase_admin'],['serverVersion','18.0']]){const p=packet();p[k]=v;assert.equal(classify(p).patchAllowed,false)}
})
test('Q04 missing fields, truncation and fewer than six OID type differences stop',()=>{
 const missing=packet();missing.items[0].fields.pop();assert.equal(classify(missing).status,'DIAGNOSTIC_ERROR_OR_INCOMPLETE_STOP')
 const partial=packet(a=>a[0].functionOid=Number(a[0].functionOid));assert.equal(classify(partial).status,'OID_PATTERN_NOT_COMPLETE_STOP')
 const cut=packet();cut.truncated=true;assert.equal(classify(cut).status,'DIAGNOSTIC_ERROR_OR_INCOMPLETE_STOP')
})
function memory(){
 const root='/memory-compare',files=new Map(),writes=[]
 for(const n of ['COMPARE.sql','EXPECTED.json','INHERITED-SOURCES.json','diagnostic-base.mjs'])files.set(n,read(n))
 for(const n of ['../hook-guard-continuation-20261101/guard.sql','../hook-guard-continuation-20261101/HOOK-SNAPSHOT.json','../dev-merged-candidate-20261101/inputs.json','../error-capture-increment-20261101/receiver.mjs','../error-capture-increment-20261101/ERROR-CONTRACT.json'])files.set(n,read(n))
 const manifest=['COMPARE.sql','EXPECTED.json','INHERITED-SOURCES.json','diagnostic-base.mjs'].map(n=>hash(files.get(n))+'  '+n).join('\n')+'\n';files.set('SHA256SUMS',manifest)
 files.set('OWNER-FIELD-COMPARE-APPROVAL.json',JSON.stringify({explicitOwnerApproval:true,oneReadOnlySelect:true,noInitialization:true,nativeApprovalStillRequired:true,projectId:'vjauheoyeysgezbxhbcc',manifestSha256:hash(manifest)}))
 const key=p=>path.relative(root,p),io={readFileSync(p,enc){const s=files.get(key(p));if(s===undefined)throw Error('MOCK_MISSING');return enc?s:Buffer.from(s)},existsSync:p=>files.has(key(p)),writeFileSync(p,s,o){assert.equal(o.mode,0o600);assert.equal(o.flag,'wx');if(files.has(key(p)))throw Error('EEXIST');files.set(key(p),s);writes.push(key(p))}}
 return {local:createLocal(io,root),files,writes}
}
test('Q05 actual single diagnostic entry persists complete data/error before classification and never retries',async()=>{
 for(const failed of [false,true]){
  const m=memory(),out=[];let calls=0,context
  const tools={exec_command:async({cmd})=>{const prefix='/opt/homebrew/bin/node local.mjs ';assert.ok(cmd.startsWith(prefix));const rest=cmd.slice(prefix.length),command=rest.split(' ')[0];let arg=rest.slice(command.length+1)
   if(command==='persist')arg=arg.slice(1,-1).replaceAll("'\\''","'")
   const r=command==='prepare'?m.local.prepare():command==='chunk'?m.local.chunk(Number(arg)):command==='mark-sent'?m.local.markSent():command==='persist'?m.local.persist(JSON.parse(arg)):m.local.classify();return {exit_code:0,output:JSON.stringify(r)}
  },mcp__codex_apps__supabase_execute_sql({project_id,query}){calls++;assert.equal(project_id,'vjauheoyeysgezbxhbcc');assert.equal(hash(query),hash(read('COMPARE.sql')));const raw=failed?{isError:true,content:[{type:'text',text:JSON.stringify({error:{name:'HttpException',message:'Failed to run sql query: ERROR:  P0001: EVENT_HOOK_SET_METADATA_OWNER_DRIFT\nCONTEXT:  PL/pgSQL function inline_code_block line 16 at RAISE\n'}})}],structuredContent:{error_code:'INVALID_ARGUMENT'}}:{content:[{type:'text',text:JSON.stringify({result:'<untrusted-data-q>\n'+JSON.stringify([{fl_hook_compare:packet()}])+'\n</untrusted-data-q>'})}]};return vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(raw))+')',context)}}
  context=vm.createContext({tools,text:x=>out.push(x)});await new vm.Script('(async()=>{'+read('compare.exec.js')+'})()').runInContext(context)
  assert.equal(calls,1);assert.ok(m.writes.indexOf('BOUNDED-CAPTURE.json')<m.writes.indexOf('CLASSIFICATION.json'));assert.throws(()=>m.local.prepare());assert.throws(()=>m.local.markSent())
  const c=JSON.parse(m.files.get('CLASSIFICATION.json'));assert.equal(c.status,failed?'DATABASE_ERROR_CAPTURED_STOP':'ONLY_OID_JSON_REPRESENTATION_DIFFERENCE')
  if(!failed)assert.equal(c.receipt.items[0].fields.length,11);else assert.equal(c.errorCapture.toolWrapperCode,'INVALID_ARGUMENT')
  assert.equal(out.length,1)
 }
})
