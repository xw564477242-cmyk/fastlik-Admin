import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Module, { createRequire } from 'node:module'
import ts from 'typescript'
import React, { act } from 'react'
import { create } from 'react-test-renderer'

globalThis.IS_REACT_ACT_ENVIRONMENT=true
const require=createRequire(import.meta.url)
const src=fileURLToPath(new URL('../src/',import.meta.url))
const origin='https://admin.example.test'
const commit='a'.repeat(40),snapshot='b'.repeat(64)
const source={appOrigin:origin,requestUrl:origin+'/api/admin/tenants',apiBase:'/api',sourceCommit:commit,sourceSnapshot:snapshot}
const proof={'x-fastlink-source-commit':commit,'x-fastlink-source-snapshot':snapshot}
const accessUrl='https://quiet-dew-107b.cloudflareaccess.com/cdn-cgi/access/login/admin.example.test'
const localTrace='local-safe-trace'
const serverTrace='10000000-0000-4000-8000-000000000001'

function loadModules(config={}){
 const cache=new Map()
 const load=name=>{
  const file=path.resolve(src,name)
  if(cache.has(file))return cache.get(file).exports
  const mod=new Module(file);cache.set(file,mod)
  mod.require=key=>{
   if(key==='./runtimeConfig')return {runtimeConfig:{apiUrl:'/api',previewReadOnly:true,buildIdentity:{sourceCommit:commit,sourceSnapshot:snapshot},...config}}
   if(key==='./launch/preview-readonly-policy')return {previewBrowserRequestAllowed:()=>true}
   if(key==='./launchReadOnlyContract')return {launchAdminRequestAllowed:()=>true}
   if(!key.startsWith('.'))return require(key)
   const target=path.resolve(path.dirname(file),key)
   return load(path.extname(target)?target:existsSync(target+'.tsx')?target+'.tsx':target+'.ts')
  }
  const transformed=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true})
  assert.equal((transformed.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0)
  mod._compile(transformed.outputText,file)
  return mod.exports
 }
 return load
}
const helper=loadModules()('authBoundary.ts')
function response(status=200,body={ok:true},options={}){
 const headers={'content-type':'application/json',...options.headers}
 const r=new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers})
 Object.defineProperties(r,{
  url:{value:options.url??source.requestUrl},
  redirected:{value:options.redirected??false},
  type:{value:options.type??'basic'},
 })
 return r
}
function world(t,config={}){
 const saved={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch}
 let time=0,nextTimer=0
 const timers=new Map(),calls=[],opens=[],panels=[]
 const document={createElement(tag){return {tag,children:[],style:{},setAttribute(){},append(...nodes){this.children.push(...nodes)},remove(){const index=panels.indexOf(this);if(index>=0)panels.splice(index,1)}}},body:{append(panel){panels.push(panel)}}}
 const window={location:Object.freeze({origin}),setTimeout(fn,ms){timers.set(++nextTimer,{at:time+ms,fn});return nextTimer},clearTimeout(id){timers.delete(id)},open(...args){opens.push(args);return null}}
 Object.defineProperty(window,'localStorage',{get(){throw new Error('storage forbidden')}})
 Object.defineProperty(window,'sessionStorage',{get(){throw new Error('storage forbidden')}})
 globalThis.window=window;globalThis.document=document
 let serve=async()=>response()
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return serve(url,options)}
 const modules=loadModules(config),api=modules('productionApi.ts'),boundary=modules('authBoundary.ts')
 t.after(()=>{globalThis.window=saved.window;globalThis.document=saved.document;globalThis.fetch=saved.fetch})
 return {api,boundary,calls,opens,panels,window,serve(fn){serve=fn},advance(ms){time+=ms;for(const [id,timer]of timers)if(timer.at<=time){timers.delete(id);timer.fn()}},get time(){return time},get timers(){return timers.size}}
}
async function boundaryFailure(w,status,body,options={},classification='unknown'){
 w.serve(async()=>response(status,body,options))
 await assert.rejects(w.api.apiRequest('/admin/tenants','mock-unusable-token'),error=>{
  assert.ok(error instanceof w.boundary.AuthBoundaryError)
  assert.ok(!(error instanceof w.api.ApiError))
  assert.equal('status'in error,false)
  assert.equal(error.classification,classification)
  assert.equal(error.originalStatus,status)
  return true
 })
}

test('strict Access targets and realm: similar domains, userinfo, ports and paths fail closed',()=>{
 for(const value of [accessUrl,origin+'/cdn-cgi/access/login','/cdn-cgi/access/verify-code',accessUrl+'?unusable=not-forwarded'])assert.equal(helper.isAccessTarget(value,source),true)
 for(const value of ['https://quiet-dew-107b.cloudflareaccess.com.evil.test/cdn-cgi/access/login','http://quiet-dew-107b.cloudflareaccess.com/cdn-cgi/access/login','https://quiet-dew-107b.cloudflareaccess.com:444/cdn-cgi/access/login','https://user@quiet-dew-107b.cloudflareaccess.com/cdn-cgi/access/login',origin+'/admin/login','https://other.cloudflareaccess.com/cdn-cgi/access/login',accessUrl+'/wrong',accessUrl.replace('admin.example.test','foreign.example.test'),'https://[bad','',String.raw`https:\\quiet-dew-107b.cloudflareaccess.com/cdn-cgi/access/login`])assert.equal(helper.isAccessTarget(value,source),false,value)
 for(const value of [`Bearer realm="${accessUrl}"`,`Basic realm="${accessUrl}"`])assert.equal(helper.authDisposition(response(401,{}, {headers:{'www-authenticate':value}}),source),'access')
 for(const value of [`Bearer realm="prefix ${accessUrl}"`,`Bearer realm="https://evil.test/?next=${accessUrl}"`,`Bearer realm="${accessUrl}" injected`])assert.equal(helper.authDisposition(response(401,{}, {headers:{'www-authenticate':value}}),source),'unknown')
})

test('Access 401/302 is detected before parsing, even with matching proxy identity; raw redirect query is not forwarded',async t=>{
 const w=world(t)
 const headers={...proof,'www-authenticate':`Bearer realm="${accessUrl}?private=not-retained"`}
 await boundaryFailure(w,401,{statusCode:401},{headers},'access')
 await boundaryFailure(w,302,'',{headers:{...proof,location:accessUrl+'?private=not-retained'}},'access')
 assert.equal(w.opens.length,1)
 assert.deepEqual(w.opens[0],[origin+'/','_blank','noopener,noreferrer'])
 assert.equal(w.panels.length,1)
 assert.equal(w.panels[0].children[1].href,origin+'/')
 assert.equal(w.panels[0].children[1].rel,'noopener noreferrer')
 assert.equal(JSON.stringify(w.panels).includes('not-retained'),false)
 assert.equal(w.calls.length,2) // Only the two explicit test invocations; never replay.
 assert.equal(w.timers,0)
})

test('followed Access 302 -> HTML200 is challenge; untrusted redirected HTML200/401/302 stays unknown',async t=>{
 const w=world(t)
 await boundaryFailure(w,200,'<html>login</html>',{headers:{'content-type':'text/html'},redirected:true,url:accessUrl},'access')
 for(const status of [200,401,302])await boundaryFailure(w,status,'<html>not-data</html>',{headers:{...proof,'content-type':'text/html'},redirected:status===200,url:status===200?'https://foreign.example.test/login':source.requestUrl})
 await boundaryFailure(w,200,{secret:'never returned'},{headers:proof,redirected:true})
 assert.equal(w.opens.length,1)
})

test('opaque/opaqueredirect status0 is unknown, not backend401 and not proof of Access',()=>{
 for(const type of ['opaque','opaqueredirect','error'])assert.equal(helper.authDisposition({status:0,type,url:'',redirected:false,headers:new Headers()},source),'unknown')
})

test('opaque response is rejected by actual interceptor before any body read',async t=>{
 const w=world(t)
 w.serve(async()=>({status:0,type:'opaqueredirect',url:'',redirected:false,headers:new Headers(),get ok(){throw new Error('must classify first')},json(){throw new Error('body must not be read')}}))
 await assert.rejects(w.api.apiRequest('/admin/tenants'),e=>e instanceof w.boundary.AuthBoundaryError&&e.originalStatus===0&&e.classification==='unknown')
 assert.equal(w.opens.length,0)
})

test('existing snapshot/timeline failure policies do not invalidate Access/unknown errors; backend401 still invalidates',()=>{
 const modules=loadModules(),boundary=modules('authBoundary.ts'),{ApiError}=modules('productionApi.ts')
 const snapshotPolicy=modules('cardWorkspaceContract.ts').adminCardSnapshotFailurePolicy
 const timelinePolicy=modules('cardTimelineContract.ts').cardTimelineShouldInvalidateSession
 for(const classification of ['access','unknown']){
  const error=new boundary.AuthBoundaryError(classification,401,localTrace)
  assert.equal(snapshotPolicy(error).invalidateSession,false)
  assert.equal(timelinePolicy(error),false)
 }
 const error=new ApiError(401,'/admin/tenants',localTrace,'expired')
 assert.equal(snapshotPolicy(error).invalidateSession,true)
 assert.equal(timelinePolicy(error),true)
})

test('backend401 requires exact two headers, same-origin /api, exact final URL and JSON numeric401',async t=>{
 const w=world(t)
 for(const headers of [{},{server:'cloudflare','cf-ray':'ordinary-cf-ray'},{'CF-Access-Authenticate-Method':'ajax'},{'x-fastlink-source-commit':commit},{'x-fastlink-source-snapshot':snapshot},{...proof,'x-fastlink-source-commit':'c'.repeat(40)},{...proof,'x-fastlink-source-snapshot':'d'.repeat(64)},{...proof,location:'/wrong-path'},{...proof,'www-authenticate':'Bearer realm="unknown"'}])await boundaryFailure(w,401,{statusCode:401},{headers})
 for(const body of [{statusCode:'401'},{status:401},[401],null,'bad-json'])await boundaryFailure(w,401,body,{headers:proof})
 for(const url of ['https://foreign.example.test/api/admin/tenants',origin+'/api/other',''])await boundaryFailure(w,401,{statusCode:401},{headers:proof,url})
 w.serve(async()=>response(401,{statusCode:401,message:'Session expired'},{headers:{...proof,'x-trace-id':serverTrace}}))
 await assert.rejects(w.api.apiRequest('/admin/tenants','mock-unusable-token'),error=>error instanceof w.api.ApiError&&error.status===401&&error.traceId===serverTrace)
 assert.equal(w.opens.length,0)
})

test('unknown build identity, external API, non-/api and redirect cannot qualify backend401',()=>{
 const r=response(401,{statusCode:401},{headers:proof})
 for(const patch of [{sourceCommit:'unknown'},{sourceSnapshot:null},{sourceSnapshot:'bad'},{apiBase:'https://foreign.example.test/api'},{requestUrl:origin+'/apifoo/admin/tenants'},{requestUrl:'https://foreign.example.test/api/admin/tenants'},{appOrigin:'https://admin.example.test:444'}])assert.equal(helper.authDisposition(r,{...source,...patch}),'unknown')
 assert.equal(helper.authDisposition(response(401,{statusCode:401},{headers:proof,redirected:true}),source),'unknown')
})

test('malformed/oversized/truncated JSON401 and unsafe trace never reach session-clear error type',async t=>{
 const w=world(t)
 await boundaryFailure(w,401,'{"statusCode":401,',{headers:proof})
 await boundaryFailure(w,401,{statusCode:401,message:'x'.repeat(9000)},{headers:proof})
 const broken=new Response(new ReadableStream({start(controller){controller.error(new Error('stream failed'))}}),{status:401,headers:proof})
 Object.defineProperty(broken,'url',{value:source.requestUrl});broken.headers.set('content-type','application/json')
 w.serve(async()=>broken)
 await assert.rejects(w.api.apiRequest('/admin/tenants'),error=>error instanceof w.boundary.AuthBoundaryError&&error.classification==='unknown'&&error.originalStatus===401)
 assert.equal(helper.safeAuthTrace('unsafe trace with spaces',localTrace),localTrace)
 assert.equal(helper.safeAuthTrace('a'.repeat(129),localTrace),localTrace)
 assert.equal(helper.safeAuthTrace('safe-trace-123',localTrace),localTrace)
 assert.equal(helper.safeAuthTrace(serverTrace,localTrace),serverTrace)
})

test('ordinary HTML403/500/503 keeps original error status; HTML200 and invalid JSON200 are response contract errors',async t=>{
 const w=world(t)
 for(const status of [403,500,503]){
  w.serve(async()=>response(status,'<html>service error</html>',{headers:{'content-type':'text/html','x-trace-id':serverTrace}}))
  await assert.rejects(w.api.apiRequest('/admin/tenants'),e=>e instanceof w.api.ApiError&&e.status===status&&e.traceId===serverTrace)
 }
 for(const [body,type]of [['<html>not JSON</html>','text/html'],['{bad-json','application/json']]){
  w.serve(async()=>response(200,body,{headers:{'content-type':type,'x-trace-id':serverTrace}}))
  await assert.rejects(w.api.apiRequest('/admin/tenants'),e=>e instanceof w.boundary.ResponseContractError&&e.originalStatus===200&&e.traceId===serverTrace&&'status'in e===false)
 }
 assert.equal(w.opens.length,0);assert.equal(w.calls.length,5)
})

test('normal JSON/bounded JSON text and known non401 errors keep their existing contracts; headers are same-origin only',async t=>{
 const w=world(t)
 w.serve(async()=>response(200,{ok:true},{headers:proof}))
 assert.deepEqual(await w.api.apiRequest('/admin/tenants'),{ok:true})
 assert.equal(w.calls[0].options.headers['CF-Access-Authenticate-Method'],'ajax')
 assert.equal(w.calls[0].options.headers['X-Requested-With'],'XMLHttpRequest')
 assert.equal(w.calls[0].options.credentials,'same-origin')
 assert.equal(await w.api.apiRequest('/admin/tenants',undefined,'GET',undefined,{format:'bounded-text',maxBytes:1024}),'{"ok":true}')
 w.serve(async()=>response(403,{message:'Forbidden'}))
 await assert.rejects(w.api.apiRequest('/admin/tenants'),e=>e instanceof w.api.ApiError&&e.status===403)
 assert.deepEqual(helper.sameOriginAjaxHeaders({...source,apiBase:'https://external.example.test/api'}),{})
})

test('network failure, timeout and caller abort preserve distinct status; no automatic recovery or retry',async t=>{
 const w=world(t)
 w.serve(async()=>{throw new TypeError('Failed to fetch')})
 await assert.rejects(w.api.apiRequest('/admin/tenants'),e=>e instanceof w.api.ApiError&&e.status===0)
 w.serve((_url,{signal})=>new Promise((_done,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true})))
 const timeout=w.api.apiRequest('/admin/tenants');w.advance(20000)
 await assert.rejects(timeout,e=>e instanceof w.api.ApiError&&e.status===408)
 const controller=new AbortController()
 const cancelled=w.api.apiRequest('/admin/tenants',undefined,'GET',undefined,undefined,controller.signal);controller.abort()
 await assert.rejects(cancelled,e=>e instanceof w.api.ApiError&&e.status===499)
 assert.equal(w.calls.length,3);assert.equal(w.opens.length,0);assert.equal(w.timers,0)
})

test('timeout and caller abort during backend401 body read remain 408/499, not auth401 or unknown',async t=>{
 const w=world(t)
 let bodyStarted
 w.serve(async(_url,{signal})=>{
  const r=new Response(new ReadableStream({start(controller){
   signal.addEventListener('abort',()=>controller.error(new DOMException('aborted','AbortError')),{once:true})
   bodyStarted?.()
  }}),{status:401,headers:{...proof,'content-type':'application/json'}})
  Object.defineProperty(r,'url',{value:source.requestUrl})
  return r
 })
 let ready=new Promise(done=>{bodyStarted=done})
 const timeout=w.api.apiRequest('/admin/tenants');await ready;await Promise.resolve();w.advance(20000)
 await assert.rejects(timeout,e=>e instanceof w.api.ApiError&&e.status===408)
 ready=new Promise(done=>{bodyStarted=done})
 const controller=new AbortController()
 const cancelled=w.api.apiRequest('/admin/tenants',undefined,'GET',undefined,undefined,controller.signal)
 await ready;await Promise.resolve();controller.abort()
 await assert.rejects(cancelled,e=>e instanceof w.api.ApiError&&e.status===499)
 assert.equal(w.calls.length,2);assert.equal(w.opens.length,0);assert.equal(w.timers,0)
})

test('concurrent challenges single-flight; late old success/challenge cannot falsely complete or reopen recovery',async t=>{
 const w=world(t),pending=[]
 w.serve(()=>new Promise(done=>pending.push(done)))
 const requests=[w.api.apiRequest('/admin/tenants'),w.api.apiRequest('/admin/tenants'),w.api.apiRequest('/admin/tenants')]
 const settled=Promise.allSettled(requests)
 pending[0](response(401,{}, {headers:{location:accessUrl}}));await Promise.resolve();await Promise.resolve()
 pending[1](response(401,{}, {headers:{location:accessUrl}}))
 pending[2](response(200,{ok:true},{headers:proof}));await settled
 assert.equal(w.opens.length,1);assert.equal(w.panels.length,1)
 w.serve(async()=>response(200,{ok:true},{headers:proof}))
 await w.api.apiRequest('/admin/tenants') // New explicit request proves proxy success, not window.open/close.
 assert.equal(w.panels.length,0)
 assert.equal(w.calls.length,4)
 const events=[],recovery=helper.createAccessRecovery({open:href=>events.push(href),show(){},hide(){events.push('hide')}})
 const old=recovery.capture();recovery.require(old,source);recovery.confirm(old)
 assert.equal(events.length,1)
 recovery.confirm(recovery.capture());recovery.require(old,source)
 assert.deepEqual(events,[origin+'/','hide'])
})

test('blocked or closed popup is not authentication success; explicit user reopen is safe and never navigates main tab',async t=>{
 const w=world(t)
 w.window.open=()=>{throw new Error('popup blocked')}
 await boundaryFailure(w,401,{}, {headers:{location:accessUrl}},'access')
 assert.equal(w.panels.length,1)
 const link=w.panels[0].children[1]
 assert.equal(link.href,origin+'/');assert.equal(link.target,'_blank')
 assert.equal(w.window.location.origin,origin)
 assert.equal(w.calls.length,1)
})

test('30-minute virtual Access expiry preserves same mounted React session; only proven backend401 logs out',async t=>{
 const w=world(t),session={accessToken:'mock-not-a-credential',expiresAt:new Date(2*60*60*1000).toISOString()}
 let current,perform,mounts=0
 function MemoryApp(){
  const [value,setValue]=React.useState(session)
  React.useEffect(()=>{mounts++},[])
  current=value
  perform=async()=>{try{await w.api.apiRequest('/admin/tenants',value?.accessToken)}catch(error){if(error instanceof w.api.ApiError&&error.status===401)setValue(null)}}
  return React.createElement('div',null,value?'same app session':'Admin login')
 }
 let tree;await act(async()=>{tree=create(React.createElement(MemoryApp))})
 w.serve(async()=>w.time>=30*60*1000?response(401,{}, {headers:{location:accessUrl}}):response(200,{ok:true},{headers:proof}))
 await act(async()=>perform());w.advance(30*60*1000)
 await act(async()=>perform())
 assert.equal(current,session);assert.equal(mounts,1);assert.equal(w.opens.length,1)
 assert.ok(Date.parse(session.expiresAt)>w.time)
 assert.equal(w.calls.length,2)
 w.serve(async()=>response(401,{statusCode:401})) // Unknown origin keeps memory too.
 await act(async()=>perform());assert.equal(current,session)
 w.serve(async()=>response(200,{ok:true},{headers:proof})) // Caller explicitly resumes, no automatic replay.
 await act(async()=>perform());assert.equal(current,session);assert.equal(mounts,1)
 w.serve(async()=>response(401,{statusCode:401},{headers:proof}))
 await act(async()=>perform());assert.equal(current,null)
 assert.equal(tree.toJSON().children[0],'Admin login')
 await act(async()=>tree.unmount())
})
