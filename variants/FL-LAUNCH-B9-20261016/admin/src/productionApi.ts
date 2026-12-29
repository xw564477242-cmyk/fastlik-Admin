import {runtimeConfig} from './runtimeConfig'
import {adminRoutes,type DataSource} from './adminRoutes'
import {MAX_TREASURY_RECONCILIATION_JSON_BYTES} from './treasuryReconciliationContract'
import {launchAdminRequestAllowed} from './launchReadOnlyContract'
export type {DataSource} from './adminRoutes'
export const DEFAULT_API = runtimeConfig.apiUrl
export type AdminSession = {accessToken:string;tokenType:'Bearer';expiresInSeconds:number;expiresAt:string;user:{id:string;email:string;tenantId:string;environment:'SANDBOX'|'TEST'|'UAT'|'PRODUCTION';roles:string[];permissions:string[]}}
export class ApiError extends Error {
 constructor(public readonly status:number,public readonly path:string,public readonly traceId:string,message:string){super(message)}
}
const newTrace=()=>crypto.randomUUID()
type ApiResponsePolicy =
 | Readonly<{format:'json'}>
 | Readonly<{format:'bounded-text';maxBytes:number}>
const jsonResponsePolicy:ApiResponsePolicy={format:'json'}
const readBoundedResponseText=async(response:Response,maxBytes:number):Promise<string>=>{
 const contentLength=response.headers.get('content-length')
 if(contentLength!==null){
  const declaredBytes=Number(contentLength)
  if(Number.isFinite(declaredBytes)&&declaredBytes>maxBytes)throw new Error('API response exceeds the allowed size')
 }
 if(!response.body){
  const text=await response.text()
  if(new TextEncoder().encode(text).byteLength>maxBytes)throw new Error('API response exceeds the allowed size')
  return text
 }
 const reader=response.body.getReader();const chunks:Uint8Array[]=[];let totalBytes=0
 try{
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   if(!value)continue
   totalBytes+=value.byteLength
   if(totalBytes>maxBytes){await reader.cancel();throw new Error('API response exceeds the allowed size')}
   chunks.push(value)
  }
 }finally{reader.releaseLock()}
 const bytes=new Uint8Array(totalBytes);let offset=0
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
}
export async function apiRequest<T>(path:string,token?:string,method='GET',body?:unknown,responsePolicy:ApiResponsePolicy=jsonResponsePolicy,externalSignal?:AbortSignal):Promise<T>{
 if(!launchAdminRequestAllowed(path,method.toUpperCase()))throw new ApiError(0,path,'b9-readonly','本批只读后台不支持此业务操作')

 const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),20_000);const trace=newTrace()
 const abortFromCaller=()=>controller.abort()
 if(externalSignal?.aborted)controller.abort()
 else externalSignal?.addEventListener('abort',abortFromCaller,{once:true})
 try{
  const response=await fetch(`${DEFAULT_API}${path}`,{
   mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal,method,
   headers:{Accept:'application/json','X-Trace-Id':trace,...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  })
  const returned=response.headers.get('x-trace-id')||trace
  if(!response.ok){
   let message=`API ${response.status}`
   try{
    const payload=responsePolicy.format==='bounded-text'
     ? JSON.parse(await readBoundedResponseText(response,responsePolicy.maxBytes))
     : await response.json()
    message=Array.isArray(payload.message)?payload.message.join(', '):(payload.message||message)
   }catch{}
   throw new ApiError(response.status,path,returned,`${message} · HTTP ${response.status} · Trace ${returned}`)
  }
  if(responsePolicy.format==='bounded-text')return await readBoundedResponseText(response,responsePolicy.maxBytes) as T
  return response.json() as Promise<T>
 }catch(error){
  if(error instanceof ApiError)throw error
  if(error instanceof DOMException&&error.name==='AbortError'){
   if(externalSignal?.aborted)throw new ApiError(499,path,trace,`API request cancelled · HTTP 499 · Trace ${trace}`)
   throw new ApiError(408,path,trace,`API timeout · HTTP 408 · Trace ${trace}`)
  }
  const message=error instanceof Error?error.message:'Network failure'
  throw new ApiError(0,path,trace,`${message} · HTTP 0 · Trace ${trace}`)
 }finally{window.clearTimeout(timeout);externalSignal?.removeEventListener('abort',abortFromCaller)}
}
export const productionApi={
login:(_base:string,tenantId:string,email:string,password:string)=>apiRequest<AdminSession>('/admin/auth/login',undefined,'POST',{tenantId,email,password}),
logout:(_base:string,token:string)=>apiRequest<{revoked:true}>('/admin/auth/logout',token,'POST'),
me:(_base:string,token:string)=>apiRequest<Record<string,unknown>>('/admin/auth/me',token),
treasuryLiquidity:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryLiquidity(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
treasuryReconciliation:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryReconciliation(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
treasuryTrialBalance:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryTrialBalance(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
treasuryDailyClosing:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryDailyClosing(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
}
