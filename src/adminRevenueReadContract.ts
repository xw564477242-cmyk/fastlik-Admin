import type { AdminSession } from './productionApi'
export const REVENUE_MAX_BYTES = 131072
export const FEE_TYPES = ['CARD_ISSUANCE','CARD_MONTHLY','USDT_DEPOSIT','CARD_SPEND','FX_CONVERSION','DIGITAL_ASSET_WITHDRAWAL','CASH_WITHDRAWAL','REFERRAL_SETTLEMENT','THIRD_PARTY_PAYMENT'] as const
export type FeeQuery = Readonly<{feeType?:string;assetCode?:string;from?:string;to?:string;limit:number;offset:number}>
export type Referral = Readonly<{id:string;tenantId:string;environment:'TEST';childCustomerId:string;referrerCustomerId:string;status:'ACTIVE';effectiveAt:string;endedAt:null;createdAt:string;updatedAt:string}>
export type Fee = Readonly<{id:string;tenantId:string;environment:'TEST';feeType:string;policyVersion:number;policySource:'TENANT'|'TEMPLATE'|'CARD';assetCode:string;baseAmount:string;rate:string;feeAmount:string;referralRate:string|null;referralAmount:string|null;referralId:string|null;createdAt:string}>
export type FeePage = Readonly<{data:readonly Fee[];total:number;limit:number;offset:number}>
export type RevenueTransport = (path:string,token:string,signal:AbortSignal)=>Promise<string>
const fail=():never=>{throw new Error('只读响应或作用域不匹配')}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{2,128}$/.test(v)
const iso=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
const decimal=(v:unknown):v is string=>typeof v==='string'&&/^\d{1,36}(?:\.\d{1,18})?$/.test(v)
function exact(v:unknown,keys:readonly string[]):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.getPrototypeOf(v)!==Object.prototype)return fail()
 const ds=Object.getOwnPropertyDescriptors(v);if(Object.keys(ds).length!==keys.length||keys.some(k=>!ds[k]||!('value' in ds[k])||!ds[k].enumerable))return fail()
 return v as Record<string,unknown>
}
function json(text:string):unknown{if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>REVENUE_MAX_BYTES)return fail();try{return JSON.parse(text)}catch{return fail()}}
export function revenueSessionScope(s:AdminSession,tenant:string,now=Date.now()):string{
 if(tenant!=='b9_tenant_A_20261016'||s.user.tenantId!==tenant||s.user.environment!=='TEST'||!id(s.user.id)||!s.accessToken||!Number.isFinite(Date.parse(s.expiresAt))||Date.parse(s.expiresAt)<=now||!s.user.permissions.some(p=>['*','admin:*','admin:read'].includes(p)))return fail()
 return [tenant,s.user.id,s.user.environment,s.expiresAt].join('|')
}
export function feeQuery(q:FeeQuery):string{
 if(Object.keys(q).some(k=>!['feeType','assetCode','from','to','limit','offset'].includes(k))||!Number.isInteger(q.limit)||q.limit<1||q.limit>50||!Number.isInteger(q.offset)||q.offset<0||q.offset>100000)return fail()
 if(q.feeType!==undefined&&!FEE_TYPES.includes(q.feeType as typeof FEE_TYPES[number]))return fail()
 if(q.assetCode!==undefined&&!/^[A-Z0-9]{2,12}$/.test(q.assetCode))return fail()
 if((q.from!==undefined&&!iso(q.from))||(q.to!==undefined&&!iso(q.to))||(q.from&&q.to&&q.from>q.to))return fail()
 const qs=new URLSearchParams({environment:'TEST',limit:String(q.limit),offset:String(q.offset)})
 for(const k of ['feeType','assetCode','from','to'] as const)if(q[k]!==undefined)qs.set(k,q[k]!)
 return qs.toString()
}
export function revenueReadPath(s:AdminSession,tenant:string,kind:'fees'|'referral',input:FeeQuery|string,now=Date.now()):string{
 revenueSessionScope(s,tenant,now)
 const base='/admin/tenants/'+tenant
 if(kind==='fees'&&typeof input!=='string')return base+'/fee-assessments?'+feeQuery(input)
 if(kind==='referral'&&id(input))return base+'/customers/'+input+'/referral?environment=TEST'
 return fail()
}
const scopeRow=(r:Record<string,unknown>,tenant:string)=>{if(!id(r.id)||r.tenantId!==tenant||r.environment!=='TEST')fail()}
export function parseFeePage(text:string,tenant:string,q:FeeQuery):FeePage{
 feeQuery(q);const p=exact(json(text),['data','total','limit','offset'])
 if(!Array.isArray(p.data)||p.data.length>q.limit||!Number.isSafeInteger(p.total)||Number(p.total)<0||p.limit!==q.limit||p.offset!==q.offset||Number(p.total)<q.offset+p.data.length&&p.data.length>0)return fail()
 const seen=new Set<string>();const data=p.data.map(v=>{const r=exact(v,['id','tenantId','environment','feeType','policyVersion','policySource','assetCode','baseAmount','rate','feeAmount','referralRate','referralAmount','referralId','createdAt']);scopeRow(r,tenant)
 if(seen.has(r.id as string)||!FEE_TYPES.includes(r.feeType as typeof FEE_TYPES[number])||!Number.isSafeInteger(r.policyVersion)||Number(r.policyVersion)<1||!['TENANT','TEMPLATE','CARD'].includes(String(r.policySource))||typeof r.assetCode!=='string'||!/^[A-Z0-9]{2,12}$/.test(r.assetCode)||!['baseAmount','rate','feeAmount'].every(k=>decimal(r[k]))||!['referralRate','referralAmount'].every(k=>r[k]===null||decimal(r[k]))||!(r.referralId===null||id(r.referralId))||!iso(r.createdAt))return fail()
 if(q.feeType&&r.feeType!==q.feeType||q.assetCode&&r.assetCode!==q.assetCode||q.from&&String(r.createdAt)<q.from||q.to&&String(r.createdAt)>q.to)return fail()
 seen.add(r.id as string);return Object.freeze(r) as unknown as Fee})
 for(let i=1;i<data.length;i++)if(data[i-1].createdAt<data[i].createdAt||(data[i-1].createdAt===data[i].createdAt&&data[i-1].id<data[i].id))return fail()
 return Object.freeze({data:Object.freeze(data),total:Number(p.total),limit:q.limit,offset:q.offset})
}
export function parseReferral(text:string,tenant:string,customerId:string,now=Date.now()):Referral{
 if(!id(customerId))return fail();const r=exact(json(text),['id','tenantId','environment','childCustomerId','referrerCustomerId','status','effectiveAt','endedAt','createdAt','updatedAt']);scopeRow(r,tenant)
 if(r.childCustomerId!==customerId||!id(r.referrerCustomerId)||r.childCustomerId===r.referrerCustomerId||r.status!=='ACTIVE'||!iso(r.effectiveAt)||Date.parse(r.effectiveAt)>now||r.endedAt!==null||!iso(r.createdAt)||!iso(r.updatedAt))return fail()
 return Object.freeze(r) as unknown as Referral
}
