
if(location.hostname!=='127.0.0.1')throw Error('ISOLATED_LOOPBACK_ONLY');
const tenant='b9_tenant_A_20261016';
const prefix='/api/admin/tenants/'+tenant;
const time='2026-10-30T00:00:00.000Z';
const rows=Array.from({length:11},(_,i)=>({
 id:'B17_SYNTH_OFFLINE_FEE_'+String(11-i).padStart(2,'0'),tenantId:tenant,environment:'TEST',
 feeType:i===10?'CARD_MONTHLY':'CARD_SPEND',policyVersion:1,policySource:'TENANT',
 assetCode:i===10?'USD':'USDT',baseAmount:i===10?'1.000000000000000000':'100.000000000000000000',
 rate:i===10?'0.000000000000000000':'1.000000000000000000',feeAmount:'1.000000000000000000',
 referralRate:null,referralAmount:null,referralId:'B17_SYNTH_OFFLINE_REFERRAL',
 createdAt:new Date(Date.parse(time)-i*1000).toISOString()
}));
const ref={id:'B17_SYNTH_OFFLINE_REFERRAL',tenantId:tenant,environment:'TEST',childCustomerId:'B17_SYNTH_OFFLINE_CHILD',
 referrerCustomerId:'B17_SYNTH_OFFLINE_PARENT',status:'ACTIVE',effectiveAt:'2026-10-29T00:00:00.000Z',
 endedAt:null,createdAt:'2026-10-29T00:00:00.000Z',updatedAt:'2026-10-29T00:00:00.000Z'};
const calls=[];
const log=document.getElementById('isolation-requests');
let scenario='positive';
document.getElementById('isolation-scenario').addEventListener('change',e=>{scenario=e.target.value});
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','x-trace-id':'OFFLINE_SYNTHETIC_TRACE'}});
window.fetch=async(input,init={})=>{
 const url=new URL(typeof input==='string'?input:input.url,location.origin);
 const method=init.method||'GET';
 if(url.origin!==location.origin)throw new TypeError('EXTERNAL_NETWORK_REFUSED');
 calls.push({method,path:url.pathname,query:Object.fromEntries(url.searchParams),scenario});log.textContent=JSON.stringify(calls);
 if(method==='POST'&&url.pathname==='/api/admin/auth/login')return reply({
  accessToken:'OFFLINE_NON_AUTHENTICATING_MARKER',tokenType:'Bearer',expiresInSeconds:3600,
  expiresAt:new Date(Date.now()+3600000).toISOString(),
  user:{id:'B17_SYNTH_OFFLINE_ADMIN',email:'offline-admin@synthetic.invalid',tenantId:tenant,environment:'TEST',roles:['OFFLINE_TEST_ADMIN'],permissions:['admin:read']}
 });
 if(method!=='GET')throw new TypeError('ISOLATED_WRITE_REFUSED');
 if(url.pathname===prefix)return reply({id:tenant,legalName:'模拟租户 · 无真实业务',brandName:'隔离模拟数据',slug:'offline-synthetic',status:'ACTIVE',environment:'TEST',createdAt:time,updatedAt:time});
 if(url.pathname===prefix+'/card-products')return reply([]);
 if(url.pathname===prefix+'/fee-policy')return reply({id:'B17_SYNTH_OFFLINE_POLICY',version:1,active:true,referralFeeRateCap:'0',referralFeeRateDefault:'0',platformReferralFeeRateCap:'0',caps:{},defaults:null,effectiveAt:time});
 if(url.pathname===prefix+'/fee-assessments'){
  if(scenario==='error')return reply({message:'Isolated synthetic service failure'},503);
  const p=url.searchParams;
  const filtered=scenario==='empty'?[]:rows.filter(r=>(!p.get('feeType')||r.feeType===p.get('feeType'))&&(!p.get('assetCode')||r.assetCode===p.get('assetCode'))&&(!p.get('from')||r.createdAt>=p.get('from'))&&(!p.get('to')||r.createdAt<=p.get('to')));
  const limit=Number(p.get('limit')||10),offset=Number(p.get('offset')||0);
  return reply({data:filtered.slice(offset,offset+limit),total:filtered.length,limit,offset});
 }
 if(url.pathname===prefix+'/customers/B17_SYNTH_OFFLINE_CHILD/referral'){
  if(scenario==='error')return reply({message:'Isolated synthetic service failure'},503);
  if(scenario==='empty')return reply({message:'Read object not found'},404);
  return reply(ref);
 }
 return reply({message:'ISOLATED_UNREGISTERED_READ'},404);
};
await import("/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/35cc/fastlink-prime-wallet-dev-release/deliveries/FL-LAUNCH-B17-20261018/admin-default-readonly-fix-20261025/full-admin-completion-20261026/execution/combined-continuation-20261027/diagnosis-recovery/admin-inline-final/readiness-final/wallet-transaction-record-20261029/revenue-read-package/ci-delivery/auth-continuation/white-screen-fix/source/src/main.tsx");
