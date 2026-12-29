import { useEffect, useRef, useState } from 'react'
import type { AdminSession } from './productionApi'
import { ApiError } from './productionApi'
import { FEE_TYPES, feeQuery, revenueSessionScope, revenueReadPath, parseFeePage, parseReferral, type FeePage, type FeeQuery, type Referral, type RevenueTransport } from './adminRevenueReadContract'
import { adminRevenueReadClient } from './adminRevenueReadClient'
export function revenueReadError(error:unknown,kind:'fees'|'referral'):string{
 const label=kind==='fees'?'费用记录':'推荐关系'
 if(error instanceof ApiError){
  const status=Number.isInteger(error.status)&&error.status>=0&&error.status<=599?error.status:0
  const trace=typeof error.traceId==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(error.traceId)?' · Trace '+error.traceId:''
  const category=status===401?'会话已失效':status===403?'当前会话无读取权限':status===404?(kind==='referral'?'NO_ACTIVE_REFERRAL：当前作用域没有可读取的有效推荐关系':'当前作用域没有可读取的费用入口或记录'):status===0||status===408||status>=500?'服务或网络暂不可用':'请求未成功'
  return `${label}：${category} · HTTP ${status}${trace}；未确认物理对象缺失。`
 }
 if(error instanceof TypeError)return `${label}：网络不可用；未使用回退数据。`
 return `${label}：响应合同不匹配；未使用回退数据。`
}
type View={scope:string;page:FeePage|null;referral:Referral|null;message:string;busy:boolean}
const initial:FeeQuery={limit:10,offset:0}
export function RevenueReadWorkspace({session,tenantId,onUnauthorized,client=adminRevenueReadClient,now=Date.now}:{session:AdminSession;tenantId:string;onUnauthorized:()=>void;client?:RevenueTransport;now?:()=>number}){
 const [query,setQuery]=useState<FeeQuery>(initial),[customer,setCustomer]=useState('')
 const [view,setView]=useState<View>({scope:'',page:null,referral:null,message:'',busy:false})
 const [asset,setAsset]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState('')
 let scope='';try{scope=revenueSessionScope(session,tenantId,now())+'|'+feeQuery(query)}catch{scope=''}
 const marker=useRef({token:session.accessToken,id:0});if(marker.current.token!==session.accessToken)marker.current={token:session.accessToken,id:marker.current.id+1}
 scope=scope?scope+'|'+marker.current.id:''
 const current=useRef(scope);current.current=scope
 const abort=useRef<AbortController|null>(null),generation=useRef(0),mounted=useRef(false)
 const shown=scope&&view.scope===scope?view:null
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;abort.current?.abort()}},[])
 useEffect(()=>{const ms=Date.parse(session.expiresAt)-now();const timer=window.setTimeout(()=>{generation.current++;abort.current?.abort();setView({scope:'',page:null,referral:null,message:'',busy:false})},Math.max(0,Math.min(ms,2147483647)));return()=>window.clearTimeout(timer)},[session.expiresAt,now])
 async function load(kind:'fees'|'referral'){
  if(!scope)return
  let path:string;try{path=revenueReadPath(session,tenantId,kind,kind==='fees'?query:customer,now())}catch{setView({scope,page:null,referral:null,message:'请输入有效的筛选条件或客户 ID。',busy:false});return}
  abort.current?.abort();const ctrl=new AbortController();abort.current=ctrl;const ticket=++generation.current;const token=session.accessToken,captured=scope
  const valid=()=>mounted.current&&!ctrl.signal.aborted&&ticket===generation.current&&current.current===captured&&marker.current.token===token&&Date.parse(session.expiresAt)>now()
  setView(v=>({scope:captured,page:kind==='referral'&&v.scope===captured?v.page:null,referral:null,message:'',busy:true}))
  try{const raw=await client(path,token,ctrl.signal);if(!valid())return
   if(kind==='fees'){const page=parseFeePage(raw,tenantId,query);setView({scope:captured,page,referral:null,message:page.data.length?'':'当前筛选页没有费用记录；不代表已实现收入。',busy:false})}
   else{const referral=parseReferral(raw,tenantId,customer,now());setView(v=>({...v,scope:captured,referral,message:'',busy:false}))}
  }catch(e){if(!valid())return;if(e instanceof ApiError&&e.status===401){setView({scope:'',page:null,referral:null,message:'',busy:false});onUnauthorized();return}
   setView(v=>({...v,scope:captured,page:kind==='fees'?null:v.page,referral:null,message:revenueReadError(e,kind),busy:false}))
  }
 }
 useEffect(()=>{generation.current++;abort.current?.abort();setView({scope,page:null,referral:null,message:'',busy:false});if(scope)void load('fees');return()=>{generation.current++;abort.current?.abort()}},[scope]) // eslint-disable-line react-hooks/exhaustive-deps
 const filters=()=>{try{const next:FeeQuery={...query,offset:0,assetCode:asset||undefined,from:from?new Date(from+'Z').toISOString():undefined,to:to?new Date(to+'Z').toISOString():undefined};feeQuery(next);setQuery(next)}catch{setView({scope,page:null,referral:null,message:'筛选条件无效。',busy:false})}}
 return <section data-admin-revenue-read><h2>费用记录与推荐关系 · 只读</h2><p>仅显示当前 TEST 租户的已持久化公开字段；不计算收入汇总，不写入或绑定推荐关系。</p>
 {!scope?<p role="alert">当前会话不具备此 TEST 只读范围。</p>:<>
 <div className="card-transaction-filters"><label>费用类型<select value={query.feeType??''} onChange={e=>setQuery({...query,feeType:e.target.value||undefined,offset:0})}><option value="">全部</option>{FEE_TYPES.map(t=><option key={t}>{t}</option>)}</select></label><label>资产<input value={asset} onChange={e=>setAsset(e.target.value)} maxLength={12}/></label><label>开始 UTC<input type="datetime-local" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>结束 UTC<input type="datetime-local" value={to} onChange={e=>setTo(e.target.value)}/></label><button disabled={shown?.busy} onClick={filters}>应用筛选</button><button disabled={shown?.busy} onClick={()=>void load('fees')}>刷新费用</button></div>
 {shown?.busy&&<p>正在读取…</p>}{shown?.message&&<p role="status">{shown.message}</p>}
 {shown?.page&&<article className="panel"><div className="table-wrap"><table><thead><tr><th>ID / 时间</th><th>类型 / 来源</th><th>资产</th><th>基数</th><th>费率</th><th>费用</th><th>推荐费率 / 金额</th><th>推荐 ID</th></tr></thead><tbody>{shown.page.data.map(r=><tr key={r.id}><td>{r.id}<br/>{r.createdAt}</td><td>{r.feeType} / {r.policySource} v{r.policyVersion}</td><td>{r.assetCode}</td><td>{r.baseAmount}</td><td>{r.rate}</td><td>{r.feeAmount}</td><td>{r.referralRate??'未设置'} / {r.referralAmount??'未设置'}</td><td>{r.referralId??'未关联'}</td></tr>)}</tbody></table></div><button disabled={shown.busy||query.offset===0} onClick={()=>setQuery({...query,offset:Math.max(0,query.offset-query.limit)})}>上一页</button><span>当前 {shown.page.data.length} 条 / {shown.page.total}</span><button disabled={shown.busy||query.offset+query.limit>=shown.page.total} onClick={()=>setQuery({...query,offset:query.offset+query.limit})}>下一页</button></article>}
 <article className="panel"><h3>查看客户有效推荐关系</h3><input aria-label="客户 ID" value={customer} maxLength={128} onChange={e=>{generation.current++;abort.current?.abort();setCustomer(e.target.value);setView(v=>({...v,referral:null,busy:false,message:''}))}}/><button disabled={shown?.busy} onClick={()=>void load('referral')}>只读查询</button>{shown?.referral&&<dl>{Object.entries(shown.referral).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v??'未设置'}</dd></div>)}</dl>}</article>
 </>}
 </section>
}
