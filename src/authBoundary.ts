// Authentication provenance at the current same-origin /api proxy boundary.
// Neither a caller-supplied AJAX header nor generic Cloudflare headers prove it.
const ACCESS_TEAM_ORIGIN = 'https://quiet-dew-107b.cloudflareaccess.com'
const AUTH_JSON_LIMIT = 8192
export { AUTH_JSON_LIMIT }

export type AuthSource = Readonly<{
 appOrigin:string;requestUrl:string;apiBase:string
 sourceCommit:string;sourceSnapshot:string|null
}>
export type PublicResponse = Pick<Response,'status'|'type'|'url'|'redirected'|'headers'>
export type AuthDisposition = 'access'|'unknown'|'backend-candidate'|'invalid-response'|'none'

export class AuthBoundaryError extends Error {
 // Deliberately not ApiError, and no .status: legacy 401 handlers must not logout.
 constructor(public readonly classification:'access'|'unknown',public readonly originalStatus:number,public readonly traceId:string){
  super(`${classification==='access'?'Access验证需要恢复，请在独立窗口完成后返回当前页面；当前应用会话保留':'认证响应来源未确认，已停止本次读取；当前应用会话保留'} · HTTP ${originalStatus} · Trace ${traceId}`)
  this.name='AuthBoundaryError'
 }
}

export class ResponseContractError extends Error {
 constructor(public readonly originalStatus:number,public readonly traceId:string){
  super(`响应格式无效，已停止本次读取 · HTTP ${originalStatus} · Trace ${traceId}`)
  this.name='ResponseContractError'
 }
}

export function safeAuthTrace(value:string|null,fallback:string):string{
 return value!==null&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)?value:fallback
}

function safeUrl(value:string,base?:string):URL|null{
 try{
  if(/[\u0000-\u0020\u007f\\]/.test(value))return null
  const url=new URL(value,base)
  return url.protocol==='https:'&&!url.username&&!url.password?url:null
 }catch{return null}
}

function currentApi(source:AuthSource):URL|null{
 const app=safeUrl(source.appOrigin)
 const request=safeUrl(source.requestUrl)
 return app&&request&&source.apiBase==='/api'&&app.origin===request.origin&&request.pathname.startsWith('/api/')?request:null
}

export function isAccessTarget(value:string,source:AuthSource):boolean{
 const app=safeUrl(source.appOrigin)
 const target=app&&safeUrl(value,app.origin)
 if(!app||!target||(target.origin!==app.origin&&target.origin!==ACCESS_TEAM_ORIGIN))return false
 // Exact origin (including port) and login path; never match a hostname substring.
 return ['/cdn-cgi/access/login','/cdn-cgi/access/verify-code'].some(path=>
  target.pathname===path||target.pathname===`${path}/${app.host}`)
}

function accessRealm(header:string|null,source:AuthSource):boolean{
 // Conservative supported public challenge form. Unrecognized syntax stays unknown.
 const match=header?.match(/^(?:Bearer|Basic)\s+realm="(https:\/\/[^"\s]+)"$/i)
 return !!match&&isAccessTarget(match[1],source)
}

const isJson=(response:PublicResponse)=>/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type')||'')

export function trustedProxyResponse(response:PublicResponse,source:AuthSource):boolean{
 const request=currentApi(source)
 const final=safeUrl(response.url)
 return !!request&&!!final&&final.href===request.href&&!response.redirected&&
  !['opaque','opaqueredirect','error'].includes(response.type)&&
  /^[a-f0-9]{40}$/.test(source.sourceCommit)&&typeof source.sourceSnapshot==='string'&&/^[a-f0-9]{64}$/.test(source.sourceSnapshot)&&
  response.headers.get('x-fastlink-source-commit')===source.sourceCommit&&
  response.headers.get('x-fastlink-source-snapshot')===source.sourceSnapshot
}

export function authDisposition(response:PublicResponse,source:AuthSource):AuthDisposition{
 const redirect=response.status>=300&&response.status<400
 const html=/^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type')||'')
 if(response.type==='opaque'||response.type==='opaqueredirect'||response.type==='error')return 'unknown'
 const boundary=response.status===401||redirect||response.redirected
 if((boundary||html)&&currentApi(source)&&(
  accessRealm(response.headers.get('www-authenticate'),source)||
  isAccessTarget(response.headers.get('location')||'',source)||
  (response.redirected&&isAccessTarget(response.url,source))
 ))return 'access'
 if(response.status===401&&trustedProxyResponse(response,source)&&isJson(response)&&
  !response.headers.has('location')&&!response.headers.has('www-authenticate'))return 'backend-candidate'
 if(boundary)return 'unknown'
 return html&&response.status>=200&&response.status<300?'invalid-response':'none'
}

export function explicitBackend401(payload:unknown):boolean{
 return typeof payload==='object'&&payload!==null&&!Array.isArray(payload)&&
  (payload as Record<string,unknown>).statusCode===401
}

export function sameOriginAjaxHeaders(source:AuthSource):Record<string,string>{
 return currentApi(source)?{'CF-Access-Authenticate-Method':'ajax','X-Requested-With':'XMLHttpRequest'}:{}
}

type RecoveryHost={open:(href:string)=>void;show:(href:string)=>void;hide:()=>void}
export function createAccessRecovery(host:RecoveryHost){
 let epoch=0;let active=false
 return {
  capture:()=>epoch,
  require:(ticket:number,source:AuthSource)=>{
   if(active||ticket!==epoch||!currentApi(source))return
   active=true;epoch++
   const href=new URL('/',source.appOrigin).href
   // No raw challenge query, token, session material or popup state is retained.
   // UI recovery failure cannot change the authentication classification.
   try{host.show(href)}catch{}
   try{host.open(href)}catch{}
  },
  confirm:(ticket:number)=>{
   // Only a later caller-initiated, proven proxy success may clear the notice.
   // A pre-challenge in-flight success or popup-close event proves nothing.
   if(!active||ticket!==epoch)return
   active=false;epoch++
   try{host.hide()}catch{}
  },
 }
}

export function browserAccessRecovery(){
 let notice:HTMLElement|null=null
 return createAccessRecovery({
  open:href=>{window.open(href,'_blank','noopener,noreferrer')},
  show:href=>{
   if(notice)return
   const panel=document.createElement('aside')
   panel.setAttribute('role','alert')
   panel.setAttribute('aria-label','Access认证恢复')
   panel.style.cssText='position:fixed;bottom:16px;left:16px;right:16px;z-index:2147483647;padding:16px;background:#fff;color:#17212b;border:2px solid #526776;border-radius:8px;font:16px/1.5 sans-serif'
   const message=document.createElement('span')
   message.textContent='需要恢复Access验证。仅在独立窗口完成Access验证，然后返回本页继续；无需在新窗口登录后台。当前页面与应用会话保留。若浏览器阻止弹窗，请使用以下入口。 '
   const link=document.createElement('a')
   link.href=href;link.target='_blank';link.rel='noopener noreferrer'
   link.textContent='打开Access验证窗口'
   panel.append(message,link)
   document.body.append(panel);notice=panel
  },
  hide:()=>{notice?.remove();notice=null},
 })
}
