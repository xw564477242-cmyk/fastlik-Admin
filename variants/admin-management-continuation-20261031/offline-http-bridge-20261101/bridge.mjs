// In-memory HTTP-contract bridge. No listener, real fetch, Prisma client or engine.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import Module,{createRequire} from 'node:module'
import {fileURLToPath,pathToFileURL} from 'node:url'
import crypto from 'node:crypto'
const here=path.dirname(fileURLToPath(import.meta.url)),base=path.dirname(here)
export const frontend=path.join(base,'followup-source/src')
export const backend=path.resolve(base,'../FL-LAUNCH-B17-20261018/admin-default-readonly-fix-20261025/full-admin-completion-20261026/execution/combined-continuation-20261027/diagnosis-recovery/admin-inline-final/readiness-final/wallet-transaction-record-20261029/revenue-read-package/complete-source-payload/dist-preview')
const require=createRequire(path.join(base,'followup-source/package.json')),ts=require('typescript')
export const data=JSON.parse(fs.readFileSync(path.join(base,'offline-data-20261101/data.json'),'utf8'))
const plan=JSON.parse(fs.readFileSync(path.join(base,'dev-merged-candidate-20261101/PLAN.json'),'utf8'))
export const sources=new Map(),methodSources=[]
const text=file=>{const bytes=fs.readFileSync(file);sources.set(file,crypto.createHash('sha256').update(bytes).digest('hex'));return bytes.toString()}
// Only Decimal's wire operations are replaced. No arithmetic/Prisma runtime is exercised.
class WireDecimal{
 constructor(value){if(typeof value!=='string'||!/^\d+(?:\.\d+)?$/.test(value))throw Error('FIXED_DECIMAL_STRING_REQUIRED');this.value=value}
 toFixed(){return this.value.includes('.')?this.value.replace(/0+$/,'').replace(/\.$/,''):this.value}
 toJSON(){return this.toFixed()}
}
const decimalNames=new Set(['amount','postedBalance','pendingBalance','sponsorReserve','requiredReserve','availableBalance','authorizationHold','pendingSettlement'])
function hydrate(row){return Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v!==null&&decimalNames.has(k)?new WireDecimal(v):v!==null&&/At$/.test(k)?new Date(v):v]))}
const rows={walletAccount:plan.rows.WalletAccount.map(hydrate),walletOperation:plan.rows.WalletOperation.map(hydrate),journal:plan.rows.Journal.map(hydrate),treasuryPosition:plan.rows.TreasuryPosition.map(hydrate)}
for(const j of rows.journal)j.entries=plan.rows.JournalEntry.filter(e=>e.journalId===j.id).map(hydrate)
const matches=(row,where={})=>Object.entries(where).every(([k,v])=>k==='OR'?v.some(x=>matches(row,x)):v&&typeof v==='object'&&'in'in v?v.in.includes(row[k]):row[k]===v)
function project(row,select){if(!row)return null;if(!select)return {...row};return Object.fromEntries(Object.entries(select).filter(([,v])=>v).map(([k,v])=>[k,v===true?row[k]:sort(row[k]??[],v.orderBy).map(x=>project(x,v.select))]))}
function sort(input,orderBy){const orders=orderBy?(Array.isArray(orderBy)?orderBy:[orderBy]):[];return [...input].sort((a,b)=>{for(const order of orders)for(const[k,dir]of Object.entries(order)){const av=a[k]instanceof Date?a[k].getTime():a[k],bv=b[k]instanceof Date?b[k].getTime():b[k];if(av!==bv)return(av>bv?1:-1)*(dir==='desc'?-1:1)}return 0})}
class NotFoundException extends Error{status=404}
function methods(relative,className,names,scope={}){
 const file=path.join(backend,relative),source=text(file),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS)
 let cls;function visit(node){if((ts.isClassExpression(node)||ts.isClassDeclaration(node))&&node.name?.text===className)cls=node;ts.forEachChild(node,visit)}visit(ast)
 if(!cls)throw Error('EXACT_BACKEND_CLASS_MISSING')
 const chosen=names.map(name=>{const m=cls.members.find(n=>ts.isMethodDeclaration(n)&&n.name?.getText(ast)===name);if(!m)throw Error('EXACT_BACKEND_METHOD_MISSING');methodSources.push({file,className,name,line:ast.getLineAndCharacterOfPosition(m.getStart(ast)).line+1,sha256:crypto.createHash('sha256').update(m.getText(ast)).digest('hex')});return m.getText(ast)})
 return vm.runInNewContext('({'+chosen.join(',\n')+'})',{...scope},{filename:file,timeout:1000})
}
const client_1={WalletAccountPurpose:{CUSTOMER:'CUSTOMER'},Environment:{SANDBOX:'SANDBOX'},Prisma:{sql:(strings,...values)=>({strings,values})}}
const shared={client_1,common_1:{NotFoundException},preview_profile_1:{adminOnlyPreview:()=>true}}
const wallet=methods('src/wallet/wallet-accounting.service.js','WalletAccountingService',['history','operation','operationView'],shared)
const ledger=methods('src/ledger/ledger.service.js','LedgerService',['listAccounts','listJournals'])
const wc=methods('src/wallet/wallet.controller.js','WalletController',['accountHistory','operation'],shared)
const lc=methods('src/ledger/ledger.controller.js','LedgerController',['accounts','journals'],shared)
const frontendCache=new Map()
export function load(name){
 const file=path.resolve(frontend,name)
 if(frontendCache.has(file))return frontendCache.get(file).exports
 if(!file.startsWith(frontend+path.sep))throw Error('FRONTEND_SCOPE_REFUSED')
 const mod=new Module(file);frontendCache.set(file,mod)
 mod.require=key=>{
  if(key==='./runtimeConfig')return {runtimeConfig:Object.freeze({apiUrl:'/api',previewReadOnly:true,environment:'TEST'})}
  if(!key.startsWith('.'))throw Error('UNAPPROVED_FRONTEND_IMPORT')
  const target=path.resolve(path.dirname(file),key);return load(path.relative(frontend,path.extname(target)?target:target+'.ts'))
 }
 mod._compile(ts.transpileModule(text(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file)
 return mod.exports
}
export const {productionApi,ApiError}=load('productionApi.ts')
export const {parseAdminWalletOperationPage}=load('walletOperationListContract.ts')
export const {parseWalletOperationDetail}=load('walletOperationParser.ts')
export const {readJournalDetails}=load('ledgerReadDetail.ts')
const workerRouteFile=path.join(base,'followup-build/modules/admin-restored-read-routing.mjs');text(workerRouteFile)
const workerRoute=await import(pathToFileURL(workerRouteFile))
const backendRouteFile=path.join(backend,'src/launch/admin-restored-read-routing.js')
const backendRoute=new Module(backendRouteFile);backendRoute._compile(text(backendRouteFile),backendRouteFile)
const rootFetch=globalThis.fetch,rootWindow=globalThis.window
let requests=[],delegates=[],responseHook=null,forced=null
function fakePrisma(){
 const p={}
 for(const[model,list]of Object.entries(rows)){
  const findMany=async(args={})=>{delegates.push({model,kind:'findMany',where:args.where,take:args.take,skip:args.skip});const found=sort(list.filter(r=>matches(r,args.where)),args.orderBy);return found.slice(args.skip??0,args.take===undefined?undefined:(args.skip??0)+args.take).map(r=>project(r,args.select))}
  p[model]={findMany,findFirst:async args=>(await findMany({...args,take:1}))[0]??null,count:async args=>list.filter(r=>matches(r,args.where)).length,findUniqueOrThrow:async args=>{const r=(await findMany({...args,take:1}))[0];if(!r)throw new NotFoundException('Fixed object absent');return r}}
 }
 p.$queryRaw=async tag=>{delegates.push({model:'treasuryPosition',kind:'INERT_TAGGED_READ'});if(tag.values.length!==3||!tag.strings.join('').includes('public."TreasuryPosition"'))throw Error('UNEXPECTED_READ_TAG');return rows.treasuryPosition.filter(r=>r.tenantId===tag.values[0]&&r.environment===tag.values[1]&&r.assetCode===tag.values[2])}
 return p
}
export function reset(){requests=[];delegates=[];responseHook=null;forced=null;wallet.prisma=fakePrisma();ledger.prisma=wallet.prisma;wc.wallet=wallet;lc.ledger=ledger}
export const calls=()=>({requests:[...requests],delegates:[...delegates]})
export const setResponseHook=fn=>{responseHook=fn}
export const forceResponse=response=>{forced=response}
export function install(){
 globalThis.window={setTimeout,clearTimeout}
 globalThis.fetch=async(target,options)=>{
  // This function is the entire transport; the original fetch is never called.
  const url=new URL(target,'https://offline.invalid');if(url.origin!=='https://offline.invalid')throw Error('EXTERNAL_NETWORK_REFUSED')
  const request=new Request(url,options)
  if(request.signal.aborted)throw new DOMException('Offline caller cancelled','AbortError')
  const route=url.pathname.replace(/^\/api/,'')+url.search
  requests.push({method:request.method,path:url.pathname,query:Object.fromEntries(url.searchParams),credentials:options.credentials,cache:options.cache})
  if(request.method!=='GET'||!workerRoute.restoredAdminReadAllowed(route,'GET')||!backendRoute.exports.restoredAdminReadAllowed(route,'GET'))return Response.json({message:'Offline route refused'},{status:403})
  if(forced)return forced
  const m=url.pathname.match(/^\/api\/admin\/tenants\/([^/]+)\/(.+)$/);if(!m)throw Error('UNEXPECTED_PATH')
  const tenantId=decodeURIComponent(m[1]),tail=m[2],query=Object.fromEntries(url.searchParams)
  let body
  try{
   const h=tail.match(/^wallet\/accounts\/([^/]+)\/history$/),o=tail.match(/^wallet\/operations\/([^/]+)$/)
   if(h){query.limit=Number(query.limit);query.offset=Number(query.offset);body=await wc.accountHistory({fastlinkAuth:{environment:'TEST'}},{tenantId,accountId:decodeURIComponent(h[1])},query)}
   else if(o)body=await wc.operation({tenantId,operationId:decodeURIComponent(o[1])},query)
   else if(tail==='ledger/accounts')body=await lc.accounts(tenantId,query.environment)
   else if(tail==='ledger/journals')body=await lc.journals(tenantId,query.environment)
   else throw Error('UNEXPECTED_CONTRACT_ROUTE')
  }catch(e){if(e instanceof NotFoundException)return Response.json({message:'Not found'},{status:404});throw e}
  if(responseHook)body=responseHook(body)
  return new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json','x-trace-id':'offline-http-bridge'}})
 }
 reset()
}
export function restore(){globalThis.fetch=rootFetch;if(rootWindow===undefined)delete globalThis.window;else globalThis.window=rootWindow}
