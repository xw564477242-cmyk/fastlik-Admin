import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {data,install,restore,reset,calls,setResponseHook,forceResponse,productionApi,ApiError,parseAdminWalletOperationPage,parseWalletOperationDetail,readJournalDetails,sources,methodSources} from './bridge.mjs'
install();after(restore)
const tenant=data.tenantId,account=data.expected.customerAccountId,token='offline-placeholder-not-an-authentication-credential'
const completed={status:'COMPLETED',assetCode:'USD',limit:25,offset:25}
test('B01 actual API -> route checks -> controller/history -> wire parser, then exact Operation serialization',async()=>{
 reset()
 const wire=await productionApi.walletAccountHistory('/ignored',token,tenant,account,'TEST',completed)
 const page=parseAdminWalletOperationPage(wire,{tenantId:tenant,environment:'TEST',query:completed})
 assert.equal(page.total,26);assert.equal(page.operations.length,1);assert.equal(page.hasMore,false)
 const id=page.operations[0].id;assert.equal(id,'fl_s3_20261101_operation_001')
 const raw=await productionApi.walletOperation('/ignored',token,tenant,id,'TEST')
 const detail=parseWalletOperationDetail(raw,{tenantId:tenant,environment:'TEST',operationId:id})
 assert.equal(detail.operation.amount,'10.25');assert.equal(detail.operation.journalCount,1);assert.equal(detail.accounts.length,1);assert.equal(detail.accounts[0].id,account);assert.equal(raw.operation.sourceAccountId,null);assert.equal(detail.treasury.availableBalance,'277')
 assert.equal(detail.journals[0].entryCount,2);assert.equal(detail.journals[0].id,'fl_s3_20261101_journal_001')
 assert.ok(!JSON.stringify(detail).includes('idempotencyKey'))
 const c=calls();assert.equal(c.requests.length,2);assert.equal(c.requests[0].method,'GET');assert.equal(c.requests[0].credentials,'same-origin');assert.equal(c.requests[0].cache,'no-store')
 assert.deepEqual(c.requests[0].query,{environment:'TEST',status:'COMPLETED',assetCode:'USD',limit:'25',offset:'25'})
 assert.ok(c.requests[0].path.endsWith('/'+account+'/history'))
 const find=c.delegates.find(x=>x.model==='walletOperation'&&x.take===25)
 assert.equal(find.where.tenantId,tenant);assert.equal(find.where.environment,'TEST');assert.equal(find.skip,25)
 assert.deepEqual(JSON.parse(JSON.stringify(find.where.OR)),[{sourceAccountId:account},{destinationAccountId:account}])
})
test('B02 actual ledger read projections serialize decimals/dates into existing Journal entry parser',async()=>{
 reset()
 const accounts=await productionApi.accounts('/ignored',token,tenant,'TEST')
 const raw=await productionApi.journals('/ignored',token,tenant,'TEST'),journals=readJournalDetails(raw)
 assert.equal(accounts.length,4);assert.equal(journals.length,27)
 assert.equal(accounts.find(x=>x.id===account).postedBalance,'277')
 const journal=journals.find(x=>x.id==='fl_s3_20261101_journal_001')
 assert.equal(journal.entries.length,2);assert.ok(journal.entries.some(x=>x.walletAccountId===account));assert.equal(journal.entries[0].amount,'10.25')
 assert.equal(typeof raw[0].postedAt,'string');assert.ok(!JSON.stringify(journals).includes('idempotencyKey'))
 const c=calls();assert.equal(c.delegates.find(x=>x.model==='journal').take,100);assert.equal(c.requests[1].path.endsWith('/ledger/journals'),true)
})
test('B03 productionApi error/bounded-text/wrapper paths under in-memory Request/Response',async()=>{
 reset();forceResponse(new Response('{"message":"Service unavailable"}',{status:503,headers:{'x-trace-id':'offline-503'}}))
 await assert.rejects(()=>productionApi.walletOperation('',token,tenant,'fl_s3_20261101_operation_001','TEST'),e=>e instanceof ApiError&&e.status===503&&e.traceId==='offline-503')
 reset();forceResponse(new Response('{}',{status:200,headers:{'content-length':'262145'}}))
 await assert.rejects(()=>productionApi.walletAccountHistory('',token,tenant,account,'TEST',completed),e=>e instanceof ApiError&&e.status===0)
 reset();setResponseHook(body=>({data:body}))
 const wrapped=await productionApi.walletAccountHistory('',token,tenant,account,'TEST',completed)
 assert.throws(()=>parseAdminWalletOperationPage(wrapped,{tenantId:tenant,environment:'TEST',query:completed}))
 reset();const abort=new AbortController();abort.abort()
 await assert.rejects(()=>productionApi.walletOperation('',token,tenant,'fl_s3_20261101_operation_001','TEST',abort.signal),e=>e instanceof ApiError&&e.status===499)
 assert.equal(calls().requests.length,0)
})
after(()=>{
 const file=new URL('./SOURCE-BINDINGS.json',import.meta.url)
 const bindings={sources:[...sources].map(([path,sha256])=>({path,sha256})),exactBackendMethods:methodSources,mode:'IN_MEMORY_HTTP_CONTRACT_ONLY',limitations:['No Nest guard/DTO pipeline or Worker authentication lifecycle executed','Prisma read delegates and Decimal wire methods are synthetic doubles; no Prisma client/engine/database','No real DEV response or browser verification','No arithmetic or RLS safety verdict'],networkCalls:0,listeners:0,sqlCalls:0,dependencyInstalls:0,oldSuitesRerun:0,businessSourceChanges:0}
 if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify(bindings,null,2)+'\n',{flag:'wx',mode:0o600})
 else assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),bindings)
})
