import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
const t="/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/35cc/fastlink-prime-wallet-dev-release/deliveries/FL-LAUNCH-B17-20261018/admin-default-readonly-fix-20261025/full-admin-completion-20261026/execution/combined-continuation-20261027/diagnosis-recovery/admin-inline-final/readiness-final/wallet-transaction-record-20261029/revenue-read-package/ci-delivery/auth-continuation/white-screen-fix";
const prior=JSON.parse(await fs.readFile(path.join(t,'build-final/BUILD-RESULT.json'),'utf8'));
const isolated=path.join(t,'isolated-revenue-ui-20261030');
await fs.mkdir(isolated,{mode:0o700});
const entry=path.join(isolated,'harness.ts');
const source=prior.source;
const harness=`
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
await import(${JSON.stringify(path.join(source,'src/main.tsx'))});
`;
await fs.writeFile(entry,harness,{flag:'wx',mode:0o600});
const html='<!doctype html><html lang="zh"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>隔离模拟 Admin · 非生产验收</title><style>#isolation-banner{position:sticky;top:0;z-index:10000;background:#fff2a8;color:#241900;border:4px solid #e3a400;padding:12px;font:700 16px sans-serif}#isolation-banner label{margin-left:18px}#isolation-banner select{background:white;color:#111;padding:6px}body{margin:0}</style></head><body><aside id="isolation-banner" role="note">模拟数据 / 非真实收入 / 非生产验收 · 仅本机隔离测试，不连接数据库<label>隔离测试场景<select id="isolation-scenario" aria-label="隔离测试场景"><option value="positive">正向合成数据</option><option value="empty">空态</option><option value="error">服务错误</option></select></label><details><summary>本地模拟请求记录（不含认证材料）</summary><pre id="isolation-requests"></pre></details></aside><div id="root"></div><script type="module" src="./harness.ts"></script></body></html>';
await fs.writeFile(path.join(isolated,'index.html'),html,{flag:'wx',mode:0o600});
const {build}=await import(pathToFileURL(path.join(prior.dependencies,'vite/dist/node/index.js')));
const react=(await import(pathToFileURL(path.join(prior.dependencies,'@vitejs/plugin-react/dist/index.js')))).default;
const define=Object.fromEntries(Object.entries(prior.publicInput).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)]));
await build({root:isolated,configFile:false,envFile:false,envDir:false,publicDir:false,plugins:[react()],define,
 resolve:{alias:[{find:/^react(\/.*)?$/,replacement:path.join(prior.dependencies,'react')+'$1'},{find:/^react-dom(\/.*)?$/,replacement:path.join(prior.dependencies,'react-dom')+'$1'},{find:'lucide-react',replacement:path.join(prior.dependencies,'lucide-react')}]},
 build:{outDir:path.join(isolated,'public'),emptyOutDir:false,sourcemap:false}});
const files=new Map();
async function index(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())await index(f);else{const b=await fs.readFile(f);files.set('/'+path.relative(path.join(isolated,'public'),f),b)}}}
await index(path.join(isolated,'public'));
const contentTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'||u.pathname.startsWith('/api/')){res.writeHead(405);res.end('ISOLATED_API_NETWORK_FORBIDDEN');return}
 const key=u.pathname==='/'?'/index.html':u.pathname;
 const bytes=files.get(key);
 if(!bytes){res.writeHead(404);res.end('NOT_FOUND');return}
 res.writeHead(200,{'content-type':contentTypes[path.extname(key)]||'application/octet-stream',
 'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'",
 'cache-control':'no-store'});res.end(bytes);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const output={status:'ISOLATED_REAL_ADMIN_UI_READY',url:'http://127.0.0.1:'+server.address().port+'/?view=revenue',source,entry,
 sourceAppSHA256:createHash('sha256').update(await fs.readFile(path.join(source,'src/AdminApp.tsx'))).digest('hex'),
 sourceRevenueSHA256:createHash('sha256').update(await fs.readFile(path.join(source,'src/RevenueReadWorkspace.tsx'))).digest('hex'),
 fixtureRows:11,databaseWrites:0,externalNetworkFallback:false,cspConnectSrc:'none',productionEntryModified:false};
await fs.writeFile(path.join(isolated,'LOCAL-UI-INPUT.json'),JSON.stringify(output,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify(output));

