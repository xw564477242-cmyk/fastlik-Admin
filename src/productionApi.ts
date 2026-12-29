import { MAX_WALLET_ASSET_SUMMARY_JSON_BYTES, parseWalletAssetSummaryResponse, type WalletAssetSummary, type WalletAssetSummaryEnvironment } from './walletAssetSummaryContract'
import { previewBrowserRequestAllowed } from './launch/preview-readonly-policy'
import { runtimeConfig } from './runtimeConfig'
import { launchAdminRequestAllowed } from './launchReadOnlyContract'
import { adminRoutes, type AdminCardTransactionQuery, type AdminWalletOperationQuery, type DataSource } from './adminRoutes'
import { MAX_CARD_WORKSPACE_JSON_BYTES } from './cardWorkspaceContract'
import { MAX_CARD_TRANSACTION_JSON_BYTES } from './cardTransactionContract'
import { MAX_ADMIN_CARD_TIMELINE_JSON_BYTES } from './cardTimelineContract'
import { MAX_TREASURY_RECONCILIATION_JSON_BYTES } from './treasuryReconciliationContract'
import { MAX_TREASURY_FUNDS_INSTRUCTION_JSON_BYTES } from './treasuryFundsInstructionContract'
import { MAX_WALLET_OPERATION_LIST_JSON_BYTES } from './walletOperationListContract'
import { adminKycPath, MAX_ADMIN_KYC_JSON_BYTES, parseAdminKycResponse, type AdminKycEnvironment, type AdminKycRecord } from './adminKycContract'
import { MAX_TENANT_DETAIL_JSON_BYTES, parseTenantDetailResponse, type TenantDetail } from './tenantDetailContract'
import { AUTH_JSON_LIMIT, AuthBoundaryError, ResponseContractError, authDisposition, browserAccessRecovery, explicitBackend401, safeAuthTrace, sameOriginAjaxHeaders, trustedProxyResponse, type AuthSource } from './authBoundary'

export const DEFAULT_API = runtimeConfig.apiUrl
export type { DataSource } from './adminRoutes'
export type ThreddConfiguration = {status:'READY'|'BLOCKED';reason?:string;mode:string;missingVariables?:string[]}
export type Health = {
 status:string;service:string;environment?:string;release:string
 checks:{process?:string;database?:string;schema?:string;threddConfiguration?:string}
 responseTimeMs?:number;timestamp:string;threddConfigurationStatus?:ThreddConfiguration
}
export type AdminSession = {accessToken:string;tokenType:'Bearer';expiresInSeconds:number;expiresAt:string;user:{id:string;email:string;tenantId:string;environment:'SANDBOX'|'TEST'|'UAT'|'PRODUCTION';roles:string[];permissions:string[]}}
export type Tenant = TenantDetail
export type CardFeeValues={cardIssueFee?:string;cardMonthlyFee?:string;usdtDepositRate?:string;cardSpendRate?:string;assetWithdrawRate?:string;cashWithdrawRate?:string;thirdPartyPayRate?:string;referralFeeRate?:string}
export type CardProductTemplate={ [K in keyof CardFeeValues]?: string | null }&{id:string;tenantId:string;environment:'SANDBOX'|'TEST'|'PRODUCTION';code:string;name:string;cardType:'VIRTUAL'|'PHYSICAL';currency:string;active:boolean}
export type UpdatedCardProductTemplate=CardProductTemplate&{journalId:string;externalProviderCalled:false}
export type TenantFeePolicy={id:string;version:number;active:boolean;referralFeeRateCap:string;referralFeeRateDefault:string;platformReferralFeeRateCap:string;caps:Required<CardFeeValues>;defaults?:Required<CardFeeValues>;effectiveAt:string}
export type UpdatedTenantFeePolicy=TenantFeePolicy&{journalId:string;externalProviderCalled:false}
export type CardApplication={id:string;status:'APPROVED'|'FEE_WAIVED';cardId:string;cardType:'VIRTUAL'|'PHYSICAL';currency:string;productTemplateId:string;templateOpeningFee:string;approvedOpeningFee:string;feeAdjustmentReason?:string|null;openingFeeJournalId?:string|null;externalProviderCalled:false;card:{id:string;status:string;last4?:string;alias?:string}}
export type TrialBalance = {assetCode:string;debit:string;credit:string;balanced:boolean}
export type TreasuryPosition = {assetCode:string;sponsorReserve:string;requiredReserve:string;availableBalance:string;authorizationHold:string;pendingSettlement:string;totalControlled?:string;liquidityRatio:string|null;updatedAt?:string}
export type Reconciliation = {generatedAt:string;dataSource:string;evidencePresent:boolean;status:'MATCHED'|'DISCREPANCY'|'NO_DATA';pendingChecks:Array<{assetCode:string;expectedPendingSettlement:string;treasuryPendingSettlement:string;difference:string;matched:boolean}>;authorizationHoldChecks:Array<{assetCode:string;expectedAuthorizationHold:string;treasuryAuthorizationHold:string;difference:string;matched:boolean}>;clearingDifferenceChecks:Array<{assetCode:string;clearingDifference:string;expectedAuthorizationHold:string;matched:boolean}>;journalChecks:Array<{assetCode:string;debit:string;credit:string;matched:boolean}>;trialBalance:TrialBalance[];externalReconciliation:{bank:{status:'BLOCKED';blocker:string};processor:{status:'BLOCKED';blocker:string}}}
export type Contamination = {tenantId:string;environment:string;dataSource:string;status:'CLEAN'|'CONTAMINATED';total:number;counts:Record<string,number>;generatedAt:string}
export type WalletAccount = {id:string;accountCode:string;name:string;customerId?:string;assetCode:string;purpose:string;status:string;postedBalance:string;pendingBalance:string}
export type Journal = {id:string;referenceType:string;referenceId?:string;idempotencyKey:string;description:string;status:string;postedAt:string;entries:Array<{id:string;walletAccountId:string;side:'DEBIT'|'CREDIT';amount:string;assetCode:string;memo?:string}>}
export type Merchant = {id:string;externalMerchantId:string;name:string;mcc:string;settlementAssetCode:string;status:string;createdAt:string}
export type MerchantPayment = {id:string;merchantId:string;walletAccountId:string;cardId?:string;status:string;assetCode:string;amount:string;journalIds:string[];settlementBatchId?:string;createdAt:string;merchant?:Merchant}
export type Page<T> = {data:T[];total:number;limit:number;offset:number}
export type TraceReport = {traceId:string;tenantId:string;environment:string;dataSource:string;generatedAt:string;status:'CONSISTENT'|'DISCREPANCY';operationalStatus:'READY'|'BLOCKED';externalEvidenceRequirements:Array<{provider:string;classification:string;status:'BLOCKED';blocker:string}>;checks:{journalBalanced:boolean;trialBalanceBalanced:boolean;webhookFinanciallyPosted:boolean;auditPresent:boolean};summary:Record<string,number>;customers:Array<Record<string,unknown>>;wallets:Array<Record<string,unknown>>;cards:Array<Record<string,unknown>>;cardTransactions:Array<Record<string,unknown>>;walletOperations:Array<Record<string,unknown>>;merchantPayments:Array<Record<string,unknown>>;merchants:Array<Record<string,unknown>>;journals:Array<Record<string,unknown>>;treasury:Array<Record<string,unknown>>;settlements:Array<Record<string,unknown>>;webhooks:Array<Record<string,unknown>>;audits:Array<Record<string,unknown>>;trialBalance:TrialBalance[]}
export type IntegrationReadiness={status:'PASS'|'BLOCKED';externalUatEntryStatus:'READY'|'BLOCKED';generatedAt:string;providers:Record<string,{target:string;classification:string;status:'PASS'|'BLOCKED';configurationStatus:'PASS'|'BLOCKED';verificationStatus:'PASS'|'BLOCKED'}>;releaseGate:Record<string,'PASS'|'BLOCKED'>;disclosure:string}
export type EvidenceSummary={generatedAt:string;dataSource:string;status:'PASS'|'BLOCKED';artifactCount:number;immutable:true;categories:Array<{category:string;status:'PASS'|'BLOCKED';missing:string[];operations:Array<{operation:string;evidence:null|{result:'PASS'|'FAIL'|'BLOCKED';capturedAt:string;contentHash:string}}>}>}
export type FinancialOperationalReport={reportType:'FINANCIAL_OPERATIONAL_REPORT';generatedAt:string;businessDate:string;dataSource:string;status:'PASS'|'BLOCKED';internalFinancialStatus:'PASS'|'BLOCKED';externalReconciliationStatus:'PASS'|'BLOCKED';activity:Record<string,number>;blockers:string[]}

type RawHealth = {
 status:string;service:string;environment?:string;release?:string;releaseSha?:string
 checks?:{process?:string;database?:string;schema?:string;threddConfiguration?:string}
 databaseStatus?:string;schemaStatus?:string;threddConfigurationStatus?:ThreddConfiguration
 responseTimeMs?:number;timestamp:string
}

export class ApiError extends Error {
 constructor(public readonly status:number,public readonly path:string,public readonly traceId:string,message:string){super(message)}
}

const newTrace=()=>crypto.randomUUID()

type ApiResponsePolicy =
 | Readonly<{format:'json'}>
 | Readonly<{format:'bounded-text';maxBytes:number}>

const jsonResponsePolicy:ApiResponsePolicy={format:'json'}
const accessRecovery=browserAccessRecovery()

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
  if (runtimeConfig.previewReadOnly && !previewBrowserRequestAllowed(path, method)) throw new Error('Preview business mutation or route refused')

 if(!launchAdminRequestAllowed(path,method.toUpperCase()))throw new ApiError(0,path,'launch-readonly','首发只读后台不支持此业务操作')
 const source:AuthSource={appOrigin:window.location.origin,requestUrl:new URL(`${DEFAULT_API}${path}`,window.location.origin).href,apiBase:DEFAULT_API,
  sourceCommit:runtimeConfig.buildIdentity.sourceCommit,sourceSnapshot:runtimeConfig.buildIdentity.sourceSnapshot}
 const recoveryTicket=accessRecovery.capture()
 const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),20_000);const trace=newTrace()
 const abortFromCaller=()=>controller.abort()
 if(externalSignal?.aborted)controller.abort()
 else externalSignal?.addEventListener('abort',abortFromCaller,{once:true})
 try{
  const response=await fetch(`${DEFAULT_API}${path}`,{
   mode:'cors',...(runtimeConfig.previewReadOnly && DEFAULT_API==='/api' ? {credentials:'same-origin' as const} : {credentials:'omit' as const}),cache:'no-store',signal:controller.signal,method,
   headers:{Accept:'application/json','X-Trace-Id':trace,...sameOriginAjaxHeaders(source),...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  })
  const returned=safeAuthTrace(response.headers.get('x-trace-id'),trace)
  const disposition=authDisposition(response,source)
  if(disposition==='access'){
   accessRecovery.require(recoveryTicket,source)
   throw new AuthBoundaryError('access',response.status,returned)
  }
  if(disposition==='unknown')throw new AuthBoundaryError('unknown',response.status,returned)
  if(disposition==='invalid-response')throw new ResponseContractError(response.status,returned)
  if(disposition==='backend-candidate'){
   let payload:unknown
   try{payload=JSON.parse(await readBoundedResponseText(response,Math.min(AUTH_JSON_LIMIT,responsePolicy.format==='bounded-text'?responsePolicy.maxBytes:AUTH_JSON_LIMIT)))}
   catch(error){
    if(controller.signal.aborted)throw new DOMException('API request aborted','AbortError')
    if(error instanceof DOMException&&error.name==='AbortError')throw error
    throw new AuthBoundaryError('unknown',response.status,returned)
   }
   if(!explicitBackend401(payload))throw new AuthBoundaryError('unknown',response.status,returned)
   const raw=(payload as {message?:unknown}).message
   const message=typeof raw==='string'?raw:Array.isArray(raw)&&raw.every(item=>typeof item==='string')?raw.join(', '):'API 401'
   throw new ApiError(401,path,returned,`${message} · HTTP 401 · Trace ${returned}`)
  }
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
  let result:unknown
  try{result=responsePolicy.format==='bounded-text'?await readBoundedResponseText(response,responsePolicy.maxBytes):await response.json()}
  catch(error){
   if(controller.signal.aborted)throw new DOMException('API request aborted','AbortError')
   if(error instanceof DOMException&&error.name==='AbortError')throw error
   throw new ResponseContractError(response.status,returned)
  }
  if(trustedProxyResponse(response,source))accessRecovery.confirm(recoveryTicket)
  return result as T
 }catch(error){
  if(error instanceof ApiError||error instanceof AuthBoundaryError||error instanceof ResponseContractError)throw error
  if(error instanceof DOMException&&error.name==='AbortError'){
   if(externalSignal?.aborted)throw new ApiError(499,path,trace,`API request cancelled · HTTP 499 · Trace ${trace}`)
   throw new ApiError(408,path,trace,`API timeout · HTTP 408 · Trace ${trace}`)
  }
  const message=error instanceof Error?error.message:'Network failure'
  throw new ApiError(0,path,trace,`${message} · HTTP 0 · Trace ${trace}`)
 }finally{window.clearTimeout(timeout);externalSignal?.removeEventListener('abort',abortFromCaller)}
}

async function health(path:string):Promise<Health>{
 const raw=await apiRequest<RawHealth>(path)
 const thredd=raw.threddConfigurationStatus
 return {
  status:raw.status,
  service:raw.service,
  environment:raw.environment,
  release:raw.releaseSha||raw.release||'unknown',
  checks:{
   process:raw.checks?.process,
   database:raw.databaseStatus||raw.checks?.database,
   schema:raw.schemaStatus||raw.checks?.schema,
   threddConfiguration:thredd?`${thredd.status}${thredd.reason?` · ${thredd.reason}`:''}`:raw.checks?.threddConfiguration,
  },
  responseTimeMs:raw.responseTimeMs,
  timestamp:raw.timestamp,
  threddConfigurationStatus:thredd,
 }
}

export type AdminReadQuery = {limit?:number;offset?:number;status?:string;search?:string;merchantId?:string;assetCode?:string;from?:string;to?:string;category?:string;result?:string;operation?:string;traceId?:string;kycStatus?:string;resource?:string;action?:string;requestId?:string}
const readQuery=(environment:DataSource,filters:AdminReadQuery={})=>new URLSearchParams(Object.entries({environment,limit:25,offset:0,...filters}).filter(([,v])=>v!==undefined&&v!=='').map(([k,v])=>[k,String(v)])).toString()
const query=(environment:DataSource)=>`environment=${encodeURIComponent(environment)}`
export const productionApi={
 managementRoleRelated:(_base:string,token:string,tenantId:string,environment:DataSource,roleId:string,kind:'members'|'permissions',filters:AdminReadQuery={},signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/management/roles/${encodeURIComponent(roleId)}/${kind}?${readQuery(environment,filters)}`,token,'GET',undefined,jsonResponsePolicy,signal),
 evidenceDetail:(_base:string,token:string,tenantId:string,environment:DataSource,id:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/evidence/${encodeURIComponent(id)}?${query(environment)}`,token,'GET',undefined,jsonResponsePolicy,signal),
 managementRead:(_base:string,token:string,tenantId:string,environment:DataSource,kind:'branding'|'products'|'audit'|'capabilities'|'roles',filters:AdminReadQuery={},signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/management/${kind}?${kind==='products'||kind==='audit'||kind==='roles'?readQuery(environment,filters):query(environment)}`,token,'GET',undefined,jsonResponsePolicy,signal),
 managementDetail:(_base:string,token:string,tenantId:string,environment:DataSource,kind:'products'|'audit'|'roles',id:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/management/${kind}/${encodeURIComponent(id)}?${query(environment)}`,token,'GET',undefined,jsonResponsePolicy,signal),
 supportCases:(_base:string,token:string,tenantId:string,traceId:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/support-cases?traceId=${encodeURIComponent(traceId)}`,token,'GET',undefined,jsonResponsePolicy,signal),
 supportCase:(_base:string,token:string,tenantId:string,id:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/support-cases/${encodeURIComponent(id)}`,token,'GET',undefined,jsonResponsePolicy,signal),
 createSupportCase:(_base:string,token:string,tenantId:string,body:{traceId:string;reason:string},signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/support-cases`,token,'POST',body,jsonResponsePolicy,signal),
 manageSupportCase:(_base:string,token:string,tenantId:string,id:string,body:{status:string;resolution:string|null;version:number},signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/support-cases/${encodeURIComponent(id)}`,token,'PATCH',body,jsonResponsePolicy,signal),
 cardSupportAudit:(_base:string,token:string,tenantId:string,traceId:string,signal?:AbortSignal)=>apiRequest<string>(`/admin/tenants/${encodeURIComponent(tenantId)}/operations/card-support/${encodeURIComponent(traceId)}`,token,'GET',undefined,{format:'bounded-text',maxBytes:32768},signal),
 health:(_base:string)=>health('/health'),
 systemReadiness:(_base:string)=>health('/health/readiness'),
 login:(_base:string,tenantId:string,email:string,password:string)=>apiRequest<AdminSession>('/admin/auth/login',undefined,'POST',{tenantId,email,password}),
 logout:(_base:string,token:string)=>apiRequest<{revoked:true}>('/admin/auth/logout',token,'POST'),
 me:(_base:string,token:string)=>apiRequest<Record<string,unknown>>('/admin/auth/me',token),
 tenants:(_base:string,token:string)=>apiRequest<Tenant[]>('/admin/tenants',token),
 createTenant:(_base:string,token:string,body:{legalName:string;brandName:string;slug:string;initialAdminEmail:string})=>apiRequest<Tenant&{initialization:Record<string,string>}>('/admin/tenants',token,'POST',body),
 tenant:async(_base:string,token:string,tenantId:string,environment:Tenant['environment'],signal?:AbortSignal):Promise<Tenant>=>parseTenantDetailResponse(await apiRequest<string>(adminRoutes.tenant(tenantId),token,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TENANT_DETAIL_JSON_BYTES},signal),tenantId,environment),
 readiness:(_base:string,token:string,tenantId:string)=>apiRequest<IntegrationReadiness>(adminRoutes.readiness(tenantId),token),
 treasury:(_base:string,key:string,tenantId:string,environment:DataSource)=>apiRequest<{generatedAt:string;positions:TreasuryPosition[]}>(`/admin/tenants/${tenantId}/dashboards/treasury?${query(environment)}`,key),
 settlementDashboard:(_base:string,key:string,tenantId:string,environment:DataSource)=>apiRequest<Record<string,unknown>>(`/admin/tenants/${tenantId}/dashboards/settlement?${query(environment)}`,key),
 riskDashboard:(_base:string,key:string,tenantId:string,environment:DataSource)=>apiRequest<Record<string,unknown>>(`/admin/tenants/${tenantId}/dashboards/risk?${query(environment)}`,key),
 reconciliation:(_base:string,key:string,tenantId:string,environment:DataSource)=>apiRequest<Reconciliation>(`/admin/tenants/${tenantId}/settlement/reconciliation?${query(environment)}`,key),
 trialBalance:(_base:string,key:string,tenantId:string,environment:DataSource,signal?:AbortSignal)=>apiRequest<TrialBalance[]>(`/admin/tenants/${tenantId}/ledger/trial-balance?${query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 treasuryLiquidity:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryLiquidity(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
 treasuryReconciliation:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryReconciliation(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
 treasuryTrialBalance:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryTrialBalance(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
 treasuryDailyClosing:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryDailyClosing(tenantId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_RECONCILIATION_JSON_BYTES},signal),
 treasuryFundsInstruction:(_base:string,key:string,tenantId:string,operationId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.treasuryFundsInstruction(tenantId,operationId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_TREASURY_FUNDS_INSTRUCTION_JSON_BYTES},signal),
 accounts:(_base:string,key:string,tenantId:string,environment:DataSource,signal?:AbortSignal)=>apiRequest<WalletAccount[]>(`/admin/tenants/${tenantId}/ledger/accounts?${query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 journals:(_base:string,key:string,tenantId:string,environment:DataSource,signal?:AbortSignal)=>apiRequest<Journal[]>(`/admin/tenants/${tenantId}/ledger/journals?${query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 walletOperations:(_base:string,key:string,tenantId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,query:AdminWalletOperationQuery,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.walletOperations(tenantId,environment,query),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_WALLET_OPERATION_LIST_JSON_BYTES},signal),
 walletTransactions:(_base:string,key:string,tenantId:string,environment:DataSource)=>apiRequest<unknown>(adminRoutes.walletTransactions(tenantId,environment),key),
 walletOperation:(_base:string,key:string,tenantId:string,operationId:string,environment:DataSource,signal?:AbortSignal)=>apiRequest<unknown>(adminRoutes.walletOperation(tenantId,operationId,environment),key,'GET',undefined,jsonResponsePolicy,signal),
 contamination:(_base:string,key:string,tenantId:string,environment:DataSource)=>apiRequest<Contamination>(`/admin/tenants/${tenantId}/operations/mock-contamination?${query(environment)}`,key),
 adminUsers:(_base:string,key:string,tenantId:string,environment:DataSource,filters:AdminReadQuery={},signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/users?${readQuery(environment,filters)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 adminUserDirectoryDetail:(_base:string,key:string,tenantId:string,environment:DataSource,id:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/users/${encodeURIComponent(id)}?${query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 merchants:(_base:string,key:string,tenantId:string,environment:DataSource,filters:AdminReadQuery={},signal?:AbortSignal)=>apiRequest<Page<Merchant>>(`/admin/tenants/${encodeURIComponent(tenantId)}/merchants?${readQuery(environment,filters)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 merchantPayments:(_base:string,key:string,tenantId:string,environment:DataSource,filters:AdminReadQuery={},signal?:AbortSignal)=>apiRequest<Page<MerchantPayment>>(`/admin/tenants/${encodeURIComponent(tenantId)}/merchant/payments?${readQuery(environment,filters)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 merchantDetail:(_base:string,key:string,tenantId:string,environment:DataSource,merchantId:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/merchants/${encodeURIComponent(merchantId)}?${query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 merchantPaymentDetail:(_base:string,key:string,tenantId:string,environment:DataSource,paymentId:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/merchant/payments/${encodeURIComponent(paymentId)}?${query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 apiClients:(_base:string,key:string,tenantId:string,filters?:AdminReadQuery,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/api-clients${filters?'?'+new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==undefined&&v!=='').map(([k,v])=>[k,String(v)])).toString():''}`,key,'GET',undefined,jsonResponsePolicy,signal),
 apiClient:(_base:string,key:string,tenantId:string,id:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/api-clients/${encodeURIComponent(id)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 events:(_base:string,key:string,tenantId:string,environment:DataSource,filters?:AdminReadQuery,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/events?${filters?readQuery(environment,filters):query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 event:(_base:string,key:string,tenantId:string,environment:DataSource,id:string,signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/events/${encodeURIComponent(id)}?${query(environment)}`,key,'GET',undefined,jsonResponsePolicy,signal),
 adminKyc:async(_base:string,key:string,tenantId:string,environment:AdminKycEnvironment,userId:string,signal?:AbortSignal):Promise<AdminKycRecord>=>parseAdminKycResponse(await apiRequest<string>(adminKycPath(tenantId,userId,environment),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_ADMIN_KYC_JSON_BYTES},signal),userId),
 cardSnapshot:(_base:string,key:string,tenantId:string,cardId:string,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.cardSnapshot(tenantId,cardId),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_CARD_WORKSPACE_JSON_BYTES},signal),
 cardProducts:(_base:string,key:string,tenantId:string)=>apiRequest<CardProductTemplate[]>(adminRoutes.cardProducts(tenantId),key),
 createCardProduct:(_base:string,key:string,tenantId:string,body:{code:string;name:string;cardType:'VIRTUAL'|'PHYSICAL';currency:string}&CardFeeValues)=>apiRequest<CardProductTemplate>(adminRoutes.cardProducts(tenantId),key,'POST',body),
 updateCardProduct:(_base:string,key:string,tenantId:string,productId:string,body:{name:string;cardType:'VIRTUAL'|'PHYSICAL';currency:string;reason:string}&CardFeeValues)=>apiRequest<UpdatedCardProductTemplate>(adminRoutes.cardProduct(tenantId,productId),key,'PUT',body),
 feePolicy:(_base:string,key:string,tenantId:string)=>apiRequest<TenantFeePolicy>(adminRoutes.feePolicy(tenantId),key),
 setReferralCap:(_base:string,key:string,tenantId:string,body:{referralFeeRateCap:string;reason:string})=>apiRequest<UpdatedTenantFeePolicy>(adminRoutes.referralCap(tenantId),key,'PUT',body),
 createCardApplication:(_base:string,key:string,tenantId:string,body:{customerId:string;productTemplateId:string;alias?:string;openingFee?:string;feeAdjustmentReason?:string;idempotencyKey:string})=>apiRequest<CardApplication>(adminRoutes.cardApplications(tenantId),key,'POST',body),
 setCardFees:(_base:string,key:string,tenantId:string,cardId:string,body:({mode:'INHERIT';reason:string}|({mode:'OVERRIDE';reason:string}&Required<CardFeeValues>)))=>apiRequest<{mode:'INHERIT'|'OVERRIDE';effective:unknown}>(adminRoutes.cardFees(tenantId,cardId),key,'PUT',body),
 cardBalanceSnapshot:(_base:string,key:string,tenantId:string,cardId:string,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.cardBalanceSnapshot(tenantId,cardId),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_CARD_WORKSPACE_JSON_BYTES},signal),
 cardLimitsSnapshot:(_base:string,key:string,tenantId:string,cardId:string,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.cardLimitsSnapshot(tenantId,cardId),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_CARD_WORKSPACE_JSON_BYTES},signal),
 cardTimeline:(_base:string,key:string,tenantId:string,cardId:string,cursor?:string,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.cardTimeline(tenantId,cardId,cursor),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_ADMIN_CARD_TIMELINE_JSON_BYTES},signal),
 cardTransactions:(_base:string,key:string,tenantId:string,cardId:string,query:AdminCardTransactionQuery,cursor?:string,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.cardTransactions(tenantId,cardId,query,cursor),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_CARD_TRANSACTION_JSON_BYTES},signal),
 cardTransaction:(_base:string,key:string,tenantId:string,cardId:string,transactionId:string,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.cardTransaction(tenantId,cardId,transactionId),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_CARD_TRANSACTION_JSON_BYTES},signal),
 freezeCard:(_base:string,key:string,tenantId:string,cardId:string)=>apiRequest<string>(adminRoutes.freezeCard(tenantId,cardId),key,'POST',{idempotencyKey:crypto.randomUUID()},{format:'bounded-text',maxBytes:MAX_CARD_WORKSPACE_JSON_BYTES}),
 unfreezeCard:(_base:string,key:string,tenantId:string,cardId:string)=>apiRequest<string>(adminRoutes.unfreezeCard(tenantId,cardId),key,'POST',{idempotencyKey:crypto.randomUUID()},{format:'bounded-text',maxBytes:MAX_CARD_WORKSPACE_JSON_BYTES}),
 trace:(_base:string,key:string,tenantId:string,environment:DataSource,id:string)=>apiRequest<TraceReport>(`/admin/tenants/${tenantId}/operations/traces/${encodeURIComponent(id)}?${query(environment)}`,key),
 evidence:(_base:string,token:string,tenantId:string,environment:DataSource,filters:AdminReadQuery={},signal?:AbortSignal)=>apiRequest<unknown>(`/admin/tenants/${encodeURIComponent(tenantId)}/evidence?${readQuery(environment,filters)}`,token,'GET',undefined,jsonResponsePolicy,signal),
 evidenceSummary:(_base:string,token:string,tenantId:string,environment:DataSource)=>apiRequest<EvidenceSummary>(`/admin/tenants/${tenantId}/evidence/summary?${query(environment)}`,token),
 dailyClosing:(_base:string,token:string,tenantId:string,environment:DataSource)=>apiRequest<FinancialOperationalReport>(`/admin/tenants/${tenantId}/settlement/daily-closing?${query(environment)}`,token),
  walletAccountHistory:(_base:string,key:string,tenantId:string,accountId:string,environment:Extract<DataSource,'SANDBOX'|'TEST'>,query:AdminWalletOperationQuery,signal?:AbortSignal)=>apiRequest<string>(adminRoutes.walletAccountHistory(tenantId,accountId,environment,query),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_WALLET_OPERATION_LIST_JSON_BYTES},signal),
  walletAssetSummary:async(_base:string,key:string,tenantId:string,environment:WalletAssetSummaryEnvironment,customerId?:string,signal?:AbortSignal):Promise<WalletAssetSummary>=>parseWalletAssetSummaryResponse(await apiRequest<string>(adminRoutes.walletAssetSummary(tenantId,environment,customerId),key,'GET',undefined,{format:'bounded-text',maxBytes:MAX_WALLET_ASSET_SUMMARY_JSON_BYTES},signal),{tenantId,environment,customerId}),
}
