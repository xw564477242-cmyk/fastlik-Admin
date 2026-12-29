import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import Module,{createRequire} from 'node:module'
import ts from 'typescript'
import React,{createElement} from 'react'
import {act,create} from 'react-test-renderer'
globalThis.IS_REACT_ACT_ENVIRONMENT=true
const require=createRequire(import.meta.url),src=fileURLToPath(new URL('../src/',import.meta.url))
function load(name,overrides={}){
 const file=path.join(src,name),mod=new Module(file)
 mod.require=key=>Object.hasOwn(overrides,key)?overrides[key]:key.startsWith('./')?load(path.relative(src,path.resolve(path.dirname(file),key))+'.ts',overrides):require(key)
 mod._compile(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,file)
 return mod.exports
}
class ApiError extends Error{constructor(status){super('unit response');this.status=status;this.traceId='unit-safe-trace'}}
const tenantId='b9_tenant_A_20261016',now=()=>Date.now()
const session={accessToken:'unit-test-unusable-session',expiresAt:'2099-01-01T00:00:00Z',user:{id:'unit_admin',tenantId,environment:'TEST',permissions:['admin:read','support:cases:read']}}
const entry={id:'unit_entry',journalId:'unit_journal',walletAccountId:'unit_account',side:'DEBIT',amount:'9007199254740993.0100',assetCode:'USD',memo:'unit memo'}
const journal={id:'unit_journal',referenceType:'UNIT_REFERENCE',referenceId:'unit_reference',idempotencyKey:'unit-hidden-idempotency',description:'unit journal',status:'POSTED',postedAt:'2026-10-01T00:00:00Z',entries:[entry]}
const {readJournalDetails}=load('ledgerReadDetail.ts')
const text=tree=>JSON.stringify(tree.toJSON())
const button=(tree,label)=>tree.root.findAllByType('button').find(n=>n.children.includes(label))

test('Journal public projection preserves decimal text and excludes idempotency/unknown fields',()=>{
 const rows=readJournalDetails([{...journal,unknownPrivate:'unit-never-display',entries:[{...entry,unknownPrivate:'unit-never-display'}]}])
 assert.equal(rows[0].entries[0].amount,entry.amount)
 assert.ok(!JSON.stringify(rows).includes('unit-hidden-idempotency'))
 assert.ok(!JSON.stringify(rows).includes('unit-never-display'))
 for(const patch of [{journalId:'other_journal'},{amount:1.2},{walletAccountId:'../other'},{side:'UNKNOWN'}])
  assert.throws(()=>readJournalDetails([{...journal,entries:[{...entry,...patch}]}]))
 assert.throws(()=>readJournalDetails([journal,journal]))
})

test('actual Ledger shows entries, links only their account and returns to freshly read original Journal',async()=>{
 let calls=0
 const client={accounts:async()=>[],trialBalance:async()=>[],journals:async()=>{calls++;return [{...journal,description:'read '+calls,entries:[{...entry,memo:'fresh '+calls}]}]}}
 const {LedgerWorkspace}=load('LedgerWorkspace.tsx',{'./productionApi':{ApiError,productionApi:{},DEFAULT_API:'/api'},
  './ledgerReadDetail':{readJournalDetails},'./WalletAccountHistoryWorkspace':{WalletAccountHistoryWorkspace:p=>createElement('div',{'data-linked-account':p.linkedAccountId},'history view')}})
 let tree;await act(async()=>{tree=create(createElement(LedgerWorkspace,{session,tenantId,client,now,invalidateSession(){}}))})
 await act(async()=>button(tree,'查看分录').props.onClick())
 assert.ok(text(tree).includes(entry.amount));assert.ok(!text(tree).includes(journal.idempotencyKey))
 await act(async()=>button(tree,'查看该分录账户历史').props.onClick())
 assert.equal(tree.root.findByProps({'data-linked-account':'unit_account'}).children[0],'history view')
 await act(async()=>button(tree,'返回账本并重新读取原 Journal').props.onClick())
 assert.equal(calls,2);assert.ok(text(tree).includes('fresh 2'));assert.ok(text(tree).includes('Journal 分录详情'))
 await act(async()=>tree.update(createElement(LedgerWorkspace,{session:{...session,expiresAt:'2000-01-01T00:00:00Z'},tenantId,client,now,invalidateSession(){}})))
 assert.ok(!text(tree).includes('fresh 2'));await act(async()=>tree.unmount())
})

test('Journal details disappear when time advances past the same unchanged session expiry',async()=>{
 let time=Date.parse('2026-10-31T00:00:00Z');const clock=()=>time
 const fixed={...session,expiresAt:'2026-10-31T00:00:01Z'}
 const client={accounts:async()=>[],trialBalance:async()=>[],journals:async()=>[journal]}
 const {LedgerWorkspace}=load('LedgerWorkspace.tsx',{'./productionApi':{ApiError,productionApi:{},DEFAULT_API:'/api'},
  './ledgerReadDetail':{readJournalDetails},'./WalletAccountHistoryWorkspace':{WalletAccountHistoryWorkspace:()=>createElement('div',{},'history view')}})
 const props={session:fixed,tenantId,client,now:clock,invalidateSession(){}}
 let tree;await act(async()=>{tree=create(createElement(LedgerWorkspace,props))})
 await act(async()=>button(tree,'查看分录').props.onClick());assert.ok(text(tree).includes(entry.amount))
 time+=1001;await act(async()=>tree.update(createElement(LedgerWorkspace,{...props})))
 assert.ok(!text(tree).includes(entry.amount));assert.ok(!button(tree,'查看该分录账户历史'))
 await act(async()=>tree.unmount())
})

const traceId='unit-support-trace'
const caseRow=(id,version=1)=>({id,version,tenantId,environment:'TEST',traceId,reason:'QUERY_UNAVAILABLE',status:'OPEN',createdBy:'unit_user',assignedTo:'unit_admin',resolution:null,createdAt:'2026-10-01T00:00:00Z',updatedAt:'2026-10-01T00:00:00Z',closedAt:null})
const reference=JSON.stringify({version:1,tenantId,environment:'TEST',traceId})
function support(api,onSelectTrace){
 const {SupportCasePanel}=load('SupportCasePanel.tsx',{'./runtimeConfig':{runtimeConfig:{previewReadOnly:true}},'./productionApi':{ApiError,productionApi:api,DEFAULT_API:'/api'}})
 return createElement(SupportCasePanel,{session,reference,scope:'unit-scope',readOnly:true,invalidateSession(){},onSelectTrace})
}
test('actual support detail keeps list context, uses read-only Trace association and returns by fresh list GET',async()=>{
 let lists=0,details=0,selected=''
 const api={supportCases:async()=>({records:[caseRow('unit_case_one'),caseRow(lists++?'unit_case_new':'unit_case_two')],truncated:false}),supportCase:async(_base,_token,tenant,id)=>{details++;assert.equal(tenant,tenantId);assert.equal(id,'unit_case_one');return caseRow(id,2)}}
 let tree;await act(async()=>{tree=create(support(api,v=>{selected=v}))})
 await act(async()=>button(tree,'查询客服工单').props.onClick())
 await act(async()=>button(tree,'重新读取工单详情').props.onClick())
 assert.equal(details,1);assert.ok(text(tree).includes('版本 '));assert.ok(!text(tree).includes('unit_case_two'))
 await act(async()=>button(tree,'查看该工单关联查询审计').props.onClick());assert.equal(selected,traceId)
 assert.ok(button(tree,'创建客服工单').props.disabled)
 assert.ok(button(tree,'接手处置').props.disabled)
 await act(async()=>button(tree,'返回工单列表并重新读取').props.onClick())
 assert.equal(lists,2);assert.ok(text(tree).includes('unit_case_new'));await act(async()=>tree.unmount())
})
test('support rejected detail exposes a return path and never presents retained list as successful detail',async()=>{
 const api={supportCases:async()=>({records:[caseRow('unit_case_one')],truncated:false}),supportCase:async()=>{throw new ApiError(403)}}
 let tree;await act(async()=>{tree=create(support(api,()=>{}))})
 await act(async()=>button(tree,'查询客服工单').props.onClick())
 await act(async()=>button(tree,'重新读取工单详情').props.onClick())
 assert.ok(text(tree).includes('HTTP 403'));assert.ok(button(tree,'返回工单列表并重新读取'))
 assert.ok(!button(tree,'查看该工单关联查询审计'));assert.ok(!text(tree).includes('工单 unit_case_one'))
 await act(async()=>tree.unmount())
})
